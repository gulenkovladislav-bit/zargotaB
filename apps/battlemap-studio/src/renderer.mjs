import { makeFogVolume } from './fog-volume.mjs';
import { profileCode, defaultBankWidth, defaultImpact } from './brush-profiles.mjs';
import { createCanvas, loadImage, maskSize, rasterizeMask, rasterizeFlow } from './masks.mjs';
import { createGrassField } from './grass-shader.mjs';
import { ConcealmentBank, isConcealment } from './concealment.mjs';
import { BladePass } from './blade-pass.mjs';
import { createConiferField } from './conifer-shader.mjs';
import { PrecipitationPass } from './precipitation-pass.mjs';
import { createWaterField } from './water-field.mjs';
import { vertexShader, fragmentShader } from './shaders.mjs';
import { MATERIAL_TYPES, defaultSurfaceDetail } from './model.mjs';
import {maskHasContent} from './live-effects.mjs';
export {maskHasContent};

const MAX_ART_SIZE = 4096;
const MAX_RENDER_SIZE = 4096;

function fieldKind(layer) {
  if (isConcealment(layer)) return 'concealment';
  if (layer.type === 'light' && layer.params.profile === 'beacon') return 'beacon';
  if (layer.type !== 'grass') return layer.type;
  if (['conifer','canopy','blades','wildgrass'].includes(layer.params.profile)) return layer.params.profile;
  return 'grass';
}

function paintedBounds(canvas) {
  const { width, height } = canvas;
  const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let first = 0, last = width - 1;
    while (first <= last && !pixels[(row + first)*4 + 3]) first++;
    if (first > last) continue;
    while (last > first && !pixels[(row + last)*4 + 3]) last--;
    left = Math.min(left, first); right = Math.max(right, last);
    top = Math.min(top, y); bottom = y;
  }
  if (right < left) return null;
  // GL_LINEAR samples a half texel beyond the last covered texel. Include
  // a full texel on either side, even after large camera zooms.
  return [Math.max(0,(left-1)/width), Math.max(0,(top-1)/height),
    Math.min(1,(right+2)/width), Math.min(1,(bottom+2)/height)];
}

function layerScissor(layer, view, width, height) {
  const cached = layer.clip;
  if (cached?.view === view && cached.width === width && cached.height === height) return cached.rect;
  const [u0,v0,u1,v1] = layer.bounds;
  const center = imageToScreenPoint(view, (u0+u1)/2, (v0+v1)/2);
  const halfWidth = (u1-u0)*view.imageWidth*view.scale/2;
  const halfHeight = (v1-v0)*view.imageHeight*view.scale/2;
  const rx = Math.abs(view.cos)*halfWidth + Math.abs(view.sin)*halfHeight;
  const ry = Math.abs(view.sin)*halfWidth + Math.abs(view.cos)*halfHeight;
  const sx = width/view.width, sy = height/view.height;
  const left = Math.max(0, Math.floor((center.x-rx)*sx)-1);
  const right = Math.min(width, Math.ceil((center.x+rx)*sx)+1);
  const top = Math.max(0, Math.floor((center.y-ry)*sy)-1);
  const bottom = Math.min(height, Math.ceil((center.y+ry)*sy)+1);
  const rect = left < right && top < bottom ? [left,height-bottom,right-left,bottom-top] : null;
  layer.clip = {view,width,height,rect};
  return rect;
}

export function computeBackingSize(width, height, dpr = 1) {
  const ratio = Math.max(1 / 16, Math.min(dpr || 1, 2, MAX_RENDER_SIZE / Math.max(width, height, 1)));
  return { dpr: ratio, width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
}

export function computeViewTransform(imageWidth, imageHeight, width, height, view = {}) {
  const angle = (view.rotation || 0) * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const rotatedWidth = Math.abs(cos) * imageWidth + Math.abs(sin) * imageHeight;
  const rotatedHeight = Math.abs(sin) * imageWidth + Math.abs(cos) * imageHeight;
  const fit = Math.min(width / Math.max(1, rotatedWidth), height / Math.max(1, rotatedHeight));
  const scale = Math.max(0.00001, fit * (view.zoom ?? 1));
  const centerX = width * (0.5 + (view.panX || 0));
  const centerY = height * (0.5 + (view.panY || 0));
  return {
    imageWidth, imageHeight, width, height, cos, sin, scale, centerX, centerY,
    rotation: view.rotation || 0,
    inverse: new Float32Array([
      cos / (scale * imageWidth), -sin / (scale * imageHeight), 0,
      sin / (scale * imageWidth), cos / (scale * imageHeight), 0,
      0.5 - (cos * centerX + sin * centerY) / (scale * imageWidth),
      0.5 - (-sin * centerX + cos * centerY) / (scale * imageHeight), 1
    ])
  };
}

export function imageToScreenPoint(transform, x, y) {
  const dx = (x - 0.5) * transform.imageWidth, dy = (y - 0.5) * transform.imageHeight;
  return {
    x: transform.centerX + (dx * transform.cos - dy * transform.sin) * transform.scale,
    y: transform.centerY + (dx * transform.sin + dy * transform.cos) * transform.scale
  };
}

export function screenToImagePoint(transform, x, y) {
  const dx = (x - transform.centerX) / transform.scale;
  const dy = (y - transform.centerY) / transform.scale;
  return {
    x: (dx * transform.cos + dy * transform.sin) / transform.imageWidth + 0.5,
    y: (-dx * transform.sin + dy * transform.cos) / transform.imageHeight + 0.5
  };
}

export function calibratedGrid(grid, viewportWidth) {
  const ratio = viewportWidth / Math.max(1, grid.referenceWidth || 1920);
  return {
    spacing: grid.cellMm * grid.pixelsPerMm * ratio,
    offsetX: (grid.offsetX || 0) * ratio,
    offsetY: (grid.offsetY || 0) * ratio
  };
}

function parseColor(hex) {
  const match = /^#([a-f\d]{6})$/i.exec(hex || '');
  if (!match) return [0.91, 0.75, 0.38];
  const value = Number.parseInt(match[1], 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const detail = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw Object.assign(new Error('Battlemap shader compilation failed: ' + detail), { code: 'RENDERER_INIT_FAILED' });
  }
  return shader;
}

/** All effects are derived anew from immutable artwork; frames never accumulate. */
export class BattlemapRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.options = options;
    this.resolveAsset = options.resolveAsset || (asset => asset.src);
    this.onError = options.onError || (() => {});
    this.width = Math.max(1, canvas.clientWidth || canvas.width || 1);
    this.height = Math.max(1, canvas.clientHeight || canvas.height || 1);
    this.dpr = 1;
    this.project = null;
    this.art = null;
    this.artKey = null;
    this.layers = new Map();
    this.layerClocks = new Map();
    this.imageCache = new Map();
    this.pendingMasks = new Map();
    this.generation = 0;
    this.destroyed = false;
    this.lost = false;
    this.frames = 0;
    this.skippedRenders = 0;
    this.textureUploads = 0;
    this.maskBuilds = 0;
    this.flowBuilds = 0;
    this.resourceVersion = 0;
    this.dirty = true;
    this.visualKey = null;
    this.lastDrawnTime = null;
    this.activeLayers = [];
    this.concealment = new ConcealmentBank();
    this.holdCover = false;
    this.transformCache = null;
    this.lastEffectiveTime = null;
    this.frozenAt = null;
    this.clockOffset = 0;
    this.gl = options.force2D ? null : canvas.getContext('webgl2', {
      alpha: false, antialias: false, depth: false, stencil: false,
      preserveDrawingBuffer: true, powerPreference: 'high-performance'
    });
    this.context = this.gl ? null : canvas.getContext('2d', { alpha: false });
    this.backend = this.gl ? 'webgl2' : 'canvas2d';
    this._contextLost = event => {
      event.preventDefault();
      this.lost = true;
      this.onError(Object.assign(new Error('The graphics context was interrupted.'), { code: 'WEBGL_CONTEXT_LOST' }));
    };
    this._contextRestored = () => {
      this.lost = false;
      try {
        this.initializeGL();
        if (this.art) this.artTexture = this.makeTexture(this.art);
        for (const value of this.layers.values()) {
          if (value.fieldKind==='concealment')continue;
          value.maskTexture = this.makeTexture(value.maskCanvas);
          value.flowTexture = this.makeTexture(value.flowCanvas);
          if (value.bankField) value.bankTexture = this.makeTexture(value.bankField);
        }
        this.contactWater = null;
        if (this.concealment.image) this.concealment.texture = this.makeTexture(this.concealment.image);
        this.updateContactWater();
        this.dirty = true;
        this.render(this.lastInputTime || 0);
      } catch (error) { this.onError(error); }
    };
    canvas.addEventListener('webglcontextlost', this._contextLost);
    canvas.addEventListener('webglcontextrestored', this._contextRestored);
    if (this.gl) this.initializeGL();
    if (!this.gl && !this.context) throw new Error('Canvas rendering is unavailable.');
    this.resize(this.width, this.height);
  }

  initializeGL() {
    const gl = this.gl;
    const vertex = compile(gl, gl.VERTEX_SHADER, vertexShader);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentShader);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const detail = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error('Battlemap program link failed: ' + detail);
    }
    this.program = program;
    this.precipitation = new PrecipitationPass(gl,compile);
    this.blades = new BladePass(gl, compile);
    this.buffer = gl.createBuffer();
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    this.uniforms = Object.fromEntries([
      'artwork', 'maskImage', 'flowImage', 'inverseView', 'viewport', 'imageSize',
      'clock', 'material', 'opacity', 'speed', 'strength', 'featureScale', 'direction',
      'brushProfile', 'rockyShore', 'beaconGuide', 'bankWidth', 'impact', 'foam', 'surfaceDetail', 'gust', 'grid', 'gridColor','revealProgress'
    ].map(name => [name, gl.getUniformLocation(program, name)]));
    gl.useProgram(program);
    gl.uniform1i(this.uniforms.artwork, 0);
    gl.uniform1i(this.uniforms.maskImage, 1);
    gl.uniform1i(this.uniforms.flowImage, 2);
    gl.uniform1i(gl.getUniformLocation(program, 'bankImage'), 3);
    this.uniforms.weatherWaterMask = gl.getUniformLocation(program, 'weatherWaterMask');
    gl.uniform1i(this.uniforms.weatherWaterMask, 4);
    gl.uniform1i(gl.getUniformLocation(program, 'fogVolume'), 5);
    gl.activeTexture(gl.TEXTURE5);
    this.fogVolume = makeFogVolume(gl);
    gl.activeTexture(gl.TEXTURE0);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.blankTexture = this.makeTexture(createCanvas(1, 1));
    gl.bindVertexArray(null);
  }

  makeTexture(source) {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (source.data instanceof Uint8Array) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, source.width, source.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, source.data);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    }
    this.textureUploads++;
    return texture;
  }

  async loadAsset(asset) {
    const key = asset.id + ':' + asset.src;
    if (!this.imageCache.has(key)) {
      this.imageCache.set(key, Promise.resolve(this.resolveAsset(asset)).then(loadImage).catch(error => {
        this.imageCache.delete(key);
        throw error;
      }));
    }
    return this.imageCache.get(key);
  }

  // Weather reads the painted surface at the event's landing site. The common
  // one-river case borrows its texture. Only overlapping water layers need a
  // new union texture, rebuilt when their masks or active membership change.
  updateContactWater() {
    if (!this.gl || this.lost) return;
    const weather = this.activeLayers.some(layer => layer.type === 'rain' || layer.type === 'snow');
    const rivers = weather ? this.activeLayers.filter(layer => layer.type === 'water').map(layer => this.layers.get(layer.id)) : [];
    const sources = rivers.map(river => river.maskTexture);
    const previous = this.contactWater;
    if (previous && sources.length === previous.sources.length &&
        sources.every((texture,i) => texture === previous.sources[i])) return;
    if (previous?.owned) this.gl.deleteTexture(previous.texture);
    let texture = sources[0] || this.blankTexture;
    if (rivers.length > 1) {
      const {width,height} = rivers[0].maskCanvas;
      const combined = createCanvas(width,height);
      const ctx = combined.getContext('2d');
      for (const river of rivers) ctx.drawImage(river.maskCanvas,0,0,width,height);
      texture = this.makeTexture(combined);
    }
    this.contactWater = {sources,texture,owned:sources.length > 1};
  }

  // Snapshot geometry is immutable. Local camera/parameter previews retain its
  // object identities; a fresh service snapshot still receives structural checks.
  commitProject(project, { deferRender = false } = {}) {
    this.updateLayerClocks(project);
    this.project = project;
    this.activeLayers = (project?.layers || []).filter(layer =>
      !isConcealment(layer) && layer.enabled && layer.opacity > 0 && this.layers.get(layer.id)?.hasContent
    );
    this.concealment.update(this,project,project?.asset && project.id+':'+this.artKey);
    if (this.holdCover) this.dirty=true;
    this.holdCover=false;
    this.updateContactWater();
    this.hasMotion = this.activeLayers.some(layer => this.layerClocks.get(layer.id).rate > 0);
    const visualKey = JSON.stringify([
      this.artKey, project?.asset?.width, project?.asset?.height,
      project?.view, project?.grid, !!this.options.physicalGrid?.(), project?.playback?.paused,
      (project?.layers || []).map(layer => [
        layer.id, this.layers.get(layer.id)?.version, layer.type, layer.enabled,
        layer.opacity, layer.params
      ])
    ]);
    if (visualKey !== this.visualKey) {
      this.visualKey = visualKey;
      this.dirty = true;
    }
    if (!deferRender) this.render(this.lastInputTime || 0);
  }

  // Time comes from the service epoch, shared by the editor and the player.
  // Anchor the old trajectory at the last rendered frame when the rate
  // changes. A slider changes velocity immediately without teleporting the
  // moving surface to wherever it would have reached at the new rate.
  updateLayerClocks(next) {
    if (next?.id !== this.project?.id || next?.asset?.id !== this.project?.asset?.id) {
      this.layerClocks.clear();
      this.clockOffset = 0;
      this.frozenAt = null;
      this.lastEffectiveTime = null;
      this.dirty = true;
    }
    const time = this.frozenAt ?? this.lastEffectiveTime ?? 0;
    const alive = new Set();
    for (const layer of next?.layers || []) {
      alive.add(layer.id);
      const prev = this.layerClocks.get(layer.id);
      const speed = layer.params.speed;
      let rate = speed * 1.9;
      if (layer.type === 'water' || layer.type === 'rain' || layer.type === 'snow') rate = speed;
      if (layer.type === 'grass') rate = speed * 2.25;
      if (!prev || prev.type !== layer.type) {
        this.layerClocks.set(layer.id, { type: layer.type, rate, anchor: 0, phase: 0 });
      } else if (prev.rate !== rate) {
        prev.phase += (time - prev.anchor) * prev.rate;
        prev.anchor = time;
        prev.rate = rate;
      }
    }
    for (const id of this.layerClocks.keys()) {
      if (!alive.has(id)) this.layerClocks.delete(id);
    }
  }

  async prepareMask(key, mask, width, height, artwork) {
    if (this.pendingMasks.has(key)) return this.pendingMasks.get(key);
    this.maskBuilds++;
    const pending = rasterizeMask(mask, width, height, { artwork, loadAsset: asset => this.loadAsset(asset) });
    this.pendingMasks.set(key, pending);
    try { return await pending; }
    finally { if (this.pendingMasks.get(key) === pending) this.pendingMasks.delete(key); }
  }

  async setProject(project, renderOptions = {}) {
    const generation = ++this.generation;
    if (this.destroyed) return;
    if (!project?.asset) {
      this.art = null;
      this.artKey = null;
      this.clearLayerTextures();
      this.imageCache.clear();
      if (this.gl && this.artTexture) this.gl.deleteTexture(this.artTexture);
      this.artTexture = null;
      this.commitProject(project, renderOptions);
      return;
    }
    const key = project.asset.id + ':' + project.asset.src;
    if (key === this.artKey && this.art && project.layers.length === this.layers.size &&
        project.layers.every(layer => {
          const prior = this.layers.get(layer.id);
          return prior && prior.fieldKind === fieldKind(layer) &&
            prior.maskReference === layer.mask && prior.flowReference === layer.flow;
        })) {
      // No geometry serialization, image decoding, asynchronous yield or texture
      // upload while dragging a view/parameter control.
      this.commitProject(project, renderOptions);
      return;
    }
    // Never leave a revealed copy of this artwork onscreen while decoding an
    // unknown cover mask. If the masks are ready, a re-cover can be immediate.
    const zones=project.layers.filter(isConcealment);
    if (zones.some(layer=>layer.enabled)) {
      const sameScene=key===this.artKey && project.id===this.project?.id;
      const known=sameScene && zones.every(layer=>{
        const cache=this.layers.get(layer.id);
        return cache?.fieldKind==='concealment' && (cache.maskReference===layer.mask ||
          cache.maskKey===cache.maskSpace+':'+JSON.stringify(layer.mask));
      });
      if (!known) {
        this.holdCover=true;this.dirty=true;this.render(this.lastInputTime||0);
      } else if (zones.some(zone=>zone.enabled && this.project.layers.find(l=>l.id===zone.id)?.enabled===false)) {
        this.concealment.update(this,project,project.id+':'+key);
        this.dirty=true;this.render(this.lastInputTime||0);
      }
    }
    const image = key === this.artKey ? this.art : await this.loadAsset(project.asset);
    if (generation !== this.generation || this.destroyed) return;
    let art = image;
    const naturalWidth = image.naturalWidth || image.width;
    const naturalHeight = image.naturalHeight || image.height;
    if (Math.max(naturalWidth, naturalHeight) > MAX_ART_SIZE) {
      const factor = MAX_ART_SIZE / Math.max(naturalWidth, naturalHeight);
      art = createCanvas(naturalWidth * factor, naturalHeight * factor);
      art.getContext('2d').drawImage(image, 0, 0, art.width, art.height);
    }
    const maskRaster = maskSize(project.asset.width, project.asset.height);
    const flowRaster = maskSize(project.asset.width, project.asset.height, 512);
    const geometrySpace = maskRaster.width + 'x' + maskRaster.height;
    const flowSpace = flowRaster.width + 'x' + flowRaster.height;
    const prepared = await Promise.all((project.layers || []).map(async layer => {
      const prior = this.layers.get(layer.id);
      // Strokes, polygons and external raster masks depend on their output
      // dimensions. A color selection also samples this specific illustration.
      const maskSpace = layer.mask.fills?.length ? geometrySpace + ':' + key : geometrySpace;
      const maskKey = prior?.maskSpace === maskSpace && prior.maskReference === layer.mask
        ? prior.maskKey : maskSpace + ':' + JSON.stringify(layer.mask);
      const kind = fieldKind(layer);
      const beaconAxis = kind === 'beacon' ? layer.flow.findLast(guide => guide.kind !== 'shore') : null;
      const reuseFlow = prior?.flowSpace === flowSpace && prior.materialType !== 'grass' && prior.flowReference === layer.flow;
      let flowKey;
      if (kind === 'concealment') flowKey = 'concealment';
      else if (kind === 'beacon') flowKey = 'beacon:' + JSON.stringify(beaconAxis || null);
      else if (kind === 'blades') flowKey = 'blades';
      else if (kind === 'conifer' || kind === 'canopy') {
        const guides = layer.flow.filter(guide => guide.kind !== 'shore');
        flowKey = kind + ':' + maskKey + ':' + JSON.stringify(guides);
      } else if (layer.type === 'grass') flowKey = 'grass:' + maskKey;
      else flowKey = reuseFlow && prior.fieldKind === kind ? prior.flowKey : flowSpace + ':' + JSON.stringify(layer.flow);
      const maskCanvas = prior?.maskKey === maskKey ? prior.maskCanvas : await this.prepareMask(
        maskKey, layer.mask, project.asset.width, project.asset.height, image
      );
      if (generation !== this.generation || this.destroyed) return null;
      let flowCanvas = prior?.flowKey === flowKey ? prior.flowCanvas : null;
      if (!flowCanvas) {
        this.flowBuilds++;
        if (kind === 'conifer' || kind === 'canopy') flowCanvas = createConiferField(maskCanvas, layer.flow, kind === 'canopy');
        else if (kind === 'blades' || kind === 'beacon' || kind==='concealment') flowCanvas = createCanvas(1, 1);
        else if (kind === 'grass' || kind === 'wildgrass') flowCanvas = createGrassField(maskCanvas);
        else flowCanvas = rasterizeFlow(layer.flow, project.asset.width, project.asset.height);
      }
      let bounds = null;
      if (prior?.maskCanvas === maskCanvas) bounds = prior.bounds;
      else if (this.gl && maskHasContent(layer.mask)) bounds = paintedBounds(maskCanvas);
      let shoreKey, bankField;
      let bearing;
      if (kind === 'beacon' && bounds) {
        if (beaconAxis) {
          const start = beaconAxis.points[0];
          const end = beaconAxis.points.findLast(([x,y]) => x !== start[0] || y !== start[1]);
          bearing = [...start,...end];
        }
        else {
          const [left,top,right,bottom] = bounds;
          const x = (left+right)/2, y = (top+bottom)/2;
          bearing = [x,y,x+Math.max((right-left)/2,.01),y];
        }
      }
      if (layer.type === 'water' && bounds) {
        shoreKey = prior?.flowReference === layer.flow && prior.bankField
          ? prior.shoreKey : JSON.stringify(layer.flow.filter(guide => guide.kind === 'shore'));
        bankField = prior?.maskKey === maskKey && prior.shoreKey === shoreKey && prior.bankField
          ? prior.bankField : createWaterField(maskCanvas, layer.flow);
      }
      return {
        id: layer.id, materialType: layer.type, fieldKind: kind, prior, sourceKey: key, maskSpace, flowSpace,
        maskKey, flowKey, maskCanvas, flowCanvas, shoreKey, bankField, bearing, beaconStrength:beaconAxis?.strength ?? 1,
        maskReference: layer.mask, flowReference: layer.flow, bounds, hasContent: Boolean(bounds),
        version: prior?.maskKey === maskKey && prior?.flowKey === flowKey ? prior.version : ++this.resourceVersion
      };
    }));
    if (generation !== this.generation || this.destroyed) return;
    if (key !== this.artKey) {
      if (this.gl && this.artTexture) this.gl.deleteTexture(this.artTexture);
      this.artTexture = this.gl && !this.lost ? this.makeTexture(art) : null;
      // Restrict the image cache to the current map and raster masks.
      const keep = new Set([key, ...project.layers.filter(layer => layer.mask?.raster).map(layer => layer.mask.raster.id + ':' + layer.mask.raster.src)]);
      for (const cachedKey of this.imageCache.keys()) if (!keep.has(cachedKey)) this.imageCache.delete(cachedKey);
    }
    const kept = new Set();
    for (const item of prepared) {
      kept.add(item.id);
      const next = { ...item };
      delete next.prior;
      if (!['blades','wildgrass'].includes(item.fieldKind) || item.prior?.maskCanvas !== item.maskCanvas) this.blades?.release(item.id);
      if (this.gl && !this.lost && item.fieldKind==='concealment') {
        if(item.prior?.maskTexture)this.gl.deleteTexture(item.prior.maskTexture);
        if(item.prior?.flowTexture)this.gl.deleteTexture(item.prior.flowTexture);
        if(item.prior?.bankTexture)this.gl.deleteTexture(item.prior.bankTexture);
      } else if (this.gl && !this.lost) {
        if (item.prior?.maskKey === item.maskKey && item.prior.maskTexture) next.maskTexture = item.prior.maskTexture;
        else {
          if (item.prior?.maskTexture) this.gl.deleteTexture(item.prior.maskTexture);
          next.maskTexture = this.makeTexture(item.maskCanvas);
        }
        if (item.prior?.flowKey === item.flowKey && item.prior.flowTexture) next.flowTexture = item.prior.flowTexture;
        else {
          if (item.prior?.flowTexture) this.gl.deleteTexture(item.prior.flowTexture);
          next.flowTexture = this.makeTexture(item.flowCanvas);
        }
        if (item.bankField && item.bankField === item.prior?.bankField && item.prior.bankTexture) {
          next.bankTexture = item.prior.bankTexture;
        } else {
          if (item.prior?.bankTexture) this.gl.deleteTexture(item.prior.bankTexture);
          if (item.bankField) next.bankTexture = this.makeTexture(item.bankField);
        }
      }
      this.layers.set(item.id, next);
    }
    for (const [id, item] of this.layers) {
      if (!kept.has(id)) {
        this.blades?.release(id);
        if (this.gl) {
          this.gl.deleteTexture(item.maskTexture);
          this.gl.deleteTexture(item.flowTexture);
          if (item.bankTexture) this.gl.deleteTexture(item.bankTexture);
        }
        this.layers.delete(id);
      }
    }
    this.art = art;
    this.artKey = key;
    this.commitProject(project, renderOptions);
  }

  resize(width, height, dpr = 1) {
    const nextWidth = Math.max(1, width), nextHeight = Math.max(1, height);
    const backing = computeBackingSize(nextWidth, nextHeight, dpr);
    if (nextWidth !== this.width || nextHeight !== this.height || backing.dpr !== this.dpr ||
        this.canvas.width !== backing.width || this.canvas.height !== backing.height) this.dirty = true;
    this.width = nextWidth;
    this.height = nextHeight;
    this.dpr = backing.dpr;
    const backingWidth = backing.width;
    const backingHeight = backing.height;
    if (this.canvas.width !== backingWidth) this.canvas.width = backingWidth;
    if (this.canvas.height !== backingHeight) this.canvas.height = backingHeight;
    if (this.gl) this.gl.viewport(0, 0, backingWidth, backingHeight);
  }

  getTransform() {
    const width = this.project?.asset?.width || 1, height = this.project?.asset?.height || 1, view = this.project?.view;
    const key = [width, height, this.width, this.height, view?.zoom, view?.panX, view?.panY, view?.rotation].join(':');
    if (this.transformCache?.key !== key) this.transformCache = {
      key, value: computeViewTransform(width, height, this.width, this.height, view)
    };
    return this.transformCache.value;
  }

  screenToImage(x, y) { return screenToImagePoint(this.getTransform(), x, y); }
  imageToScreen(x, y) { return imageToScreenPoint(this.getTransform(), x, y); }

  getImageRect() {
    const transform = this.getTransform();
    const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => imageToScreenPoint(transform, x, y));
    const left = Math.min(...corners.map(point => point.x)), top = Math.min(...corners.map(point => point.y));
    return {
      x: left, y: top, width: Math.max(...corners.map(point => point.x)) - left,
      height: Math.max(...corners.map(point => point.y)) - top,
      centerX: transform.centerX, centerY: transform.centerY, scale: transform.scale,
      rotation: transform.rotation, imageWidth: transform.imageWidth, imageHeight: transform.imageHeight
    };
  }

  effectTime(time) {
    this.lastInputTime = Number.isFinite(time) ? time : 0;
    if (this.project?.playback?.paused) {
      if (this.frozenAt === null) this.frozenAt = this.lastEffectiveTime ?? this.lastInputTime;
      return this.frozenAt;
    }
    if (this.frozenAt !== null) {
      this.clockOffset = this.lastInputTime - this.frozenAt;
      this.frozenAt = null;
    }
    this.lastEffectiveTime = this.lastInputTime - this.clockOffset;
    return this.lastEffectiveTime;
  }

  render(timeSeconds = 0) {
    if (this.destroyed || this.lost) return false;
    if(this.holdCover) {
      if(!this.dirty)return false;
      if(this.gl){this.gl.disable(this.gl.SCISSOR_TEST);this.gl.clearColor(.13,.18,.23,1);this.gl.clear(this.gl.COLOR_BUFFER_BIT);}
      else if(this.context){this.context.setTransform(1,0,0,1,0,0);this.context.fillStyle='#212e3b';this.context.fillRect(0,0,this.canvas.width,this.canvas.height);}
      this.dirty=false;return true;
    }
    const time = this.effectTime(timeSeconds);
    const view = this.gl && this.art ? this.getTransform() : null;
    const animating = view && this.hasMotion && this.activeLayers.some(layer =>
      this.layerClocks.get(layer.id).rate > 0 &&
      layerScissor(this.layers.get(layer.id), view, this.canvas.width, this.canvas.height)
    );
    const fog=this.concealment;
    const revealing=this.gl && fog.started!==null;
    if (!this.dirty && !revealing && (!(animating || (this.gl && fog.visible)) || this.lastDrawnTime === time)) {
      this.skippedRenders++;
      return false;
    }
    if (!this.gl) { this.renderStatic(); this.finishDraw(time); return true; }
    const gl = this.gl, uniforms = this.uniforms;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0.039, 0.031, 0.024, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!this.art || !this.project?.asset || !this.artTexture) { this.finishDraw(time); return true; }
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.artTexture);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.blankTexture);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.blankTexture);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.blankTexture);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.contactWater?.texture || this.blankTexture);
    gl.uniformMatrix3fv(uniforms.inverseView, false, view.inverse);
    gl.uniform2f(uniforms.viewport, this.width, this.height);
    gl.uniform2f(uniforms.imageSize, this.project.asset.width, this.project.asset.height);
    gl.uniform1i(uniforms.material, -1);
    if (!fog.full) gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.SCISSOR_TEST);
    for (const layer of fog.full ? [] : this.activeLayers) {
      const cache = this.layers.get(layer.id), type = MATERIAL_TYPES.indexOf(layer.type);
      if (!cache?.maskTexture || type < 0) continue;
      const rect = layerScissor(cache, view, this.canvas.width, this.canvas.height);
      if (!rect) continue;
      gl.scissor(...rect);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, cache.maskTexture);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, cache.flowTexture || this.blankTexture);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, cache.bankTexture || this.blankTexture);
      const clock = this.layerClocks.get(layer.id);
      const localTime = clock.phase + (time - clock.anchor) * clock.rate;
      if (cache.fieldKind === 'blades') {
        this.blades.draw(this, layer, cache, view, localTime);
        continue;
      }
      gl.uniform1i(uniforms.material, type);
      gl.uniform1f(uniforms.clock, localTime);
      gl.uniform1f(uniforms.opacity, layer.opacity);
      gl.uniform1f(uniforms.speed, layer.params.speed);
      gl.uniform1f(uniforms.strength, layer.params.strength * cache.beaconStrength);
      if (cache.bearing) gl.uniform4fv(uniforms.beaconGuide, cache.bearing);
      gl.uniform1f(uniforms.featureScale, layer.params.scale);
      gl.uniform1f(uniforms.direction, layer.params.direction * Math.PI / 180);
      const profile = profileCode(layer);
      gl.uniform1i(uniforms.brushProfile, profile);
      gl.uniform1i(uniforms.rockyShore, layer.params.shoreStyle === 'rocky');
      gl.uniform1f(uniforms.bankWidth, layer.params.bankWidth ?? defaultBankWidth);
      gl.uniform1f(uniforms.impact, layer.params.impact ?? defaultImpact(layer.type));
      gl.uniform1f(uniforms.foam, layer.params.foam);
      gl.uniform1f(uniforms.surfaceDetail, layer.params.surfaceDetail ?? defaultSurfaceDetail(layer.type));
      gl.uniform1f(uniforms.gust, layer.params.gust);
      const weather = layer.type === 'rain' || layer.type === 'snow';
      if (layer.type === 'light' && profile > 0) {
        // Screen the emitted light over the actual moving water or foliage.
        // A zero contribution returns the existing framebuffer exactly.
        gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      } else if (!weather || !this.precipitation.draw(this,view,rect)) {
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (cache.fieldKind === 'wildgrass') this.blades.draw(this, layer, cache, view, localTime);
    }
    gl.disable(gl.SCISSOR_TEST);
    if(fog.texture && (fog.visible || revealing)) {
      const progress=fog.progress(performance.now());
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D,fog.texture);
      gl.uniform1i(uniforms.material,9);
      gl.uniform1f(uniforms.clock,time);
      gl.uniform1f(uniforms.revealProgress,progress);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      if(progress>=1)fog.started=null;
    }
    if (this.project.grid?.enabled) {
      const grid = calibratedGrid(this.project.grid, this.options.physicalGrid?.() ? this.project.grid.referenceWidth : this.width);
      gl.uniform1i(uniforms.material, 8);
      gl.uniform4f(uniforms.grid, grid.spacing, grid.offsetX, grid.offsetY, this.project.grid.opacity);
      gl.uniform3fv(uniforms.gridColor, parseColor(this.project.grid.color));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindVertexArray(null);
    this.finishDraw(time);
    return true;
  }

  finishDraw(time) {
    this.frames++;
    this.lastDrawnTime = time;
    this.dirty = false;
  }

  renderStatic() {
    const context = this.context;
    if (!context) return;
    context.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    context.fillStyle = '#0a0806';
    context.fillRect(0, 0, this.width, this.height);
    if (!this.art || !this.project?.asset) return;
    const transform = this.getTransform();
    context.save();
    context.translate(transform.centerX, transform.centerY);
    context.rotate(transform.rotation * Math.PI / 180);
    context.scale(transform.scale, transform.scale);
    if (!this.concealment.full) context.drawImage(this.art, -transform.imageWidth / 2, -transform.imageHeight / 2, transform.imageWidth, transform.imageHeight);
    if(this.concealment.fallback) context.drawImage(this.concealment.fallback,-transform.imageWidth/2,-transform.imageHeight/2,transform.imageWidth,transform.imageHeight);
    context.restore();
    if (this.project.grid?.enabled) {
      const grid = calibratedGrid(this.project.grid, this.options.physicalGrid?.() ? this.project.grid.referenceWidth : this.width);
      const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => imageToScreenPoint(transform, x, y));
      context.save();
      context.beginPath();
      corners.forEach((point, index) => index ? context.lineTo(point.x, point.y) : context.moveTo(point.x, point.y));
      context.closePath();
      context.clip();
      context.strokeStyle = this.project.grid.color;
      context.globalAlpha = this.project.grid.opacity;
      context.lineWidth = 1;
      context.beginPath();
      const step = Math.max(2, grid.spacing);
      for (let x = ((grid.offsetX % step) + step) % step; x <= this.width; x += step) { context.moveTo(x, 0); context.lineTo(x, this.height); }
      for (let y = ((grid.offsetY % step) + step) % step; y <= this.height; y += step) { context.moveTo(0, y); context.lineTo(this.width, y); }
      context.stroke();
      context.restore();
    }
  }

  // The canvas and mask belong to the renderer's committed snapshot. Treat both
  // as read-only: copy the canvas before tinting/drawing and compare mask identity
  // plus assetId with the requested snapshot before reusing it as an overlay.
  // While setProject is pending, this may still describe the previous snapshot.
  getMaskPreview(layerId) {
    const entry = this.layers.get(layerId), asset = this.project?.asset;
    if (!entry || !asset || entry.sourceKey !== asset.id + ':' + asset.src) return null;
    return { canvas: entry.maskCanvas, mask: entry.maskReference, assetId: asset.id };
  }

  getDiagnostics() {
    return { backend: this.backend, frames: this.frames, ready: Boolean(this.art), layers: this.layers.size,
      width: this.canvas.width, height: this.canvas.height, contextLost: this.lost,
      skippedRenders: this.skippedRenders, textureUploads: this.textureUploads,
      maskBuilds: this.maskBuilds, flowBuilds: this.flowBuilds };
  }

  clearLayerTextures() {
    this.concealment.destroy(this.gl);
    if (this.blades) for (const id of this.blades.layers.keys()) this.blades.release(id);
    if (this.gl && this.contactWater?.owned) this.gl.deleteTexture(this.contactWater.texture);
    this.contactWater = null;
    if (this.gl) for (const layer of this.layers.values()) {
      this.gl.deleteTexture(layer.maskTexture);
      this.gl.deleteTexture(layer.flowTexture);
      if (layer.bankTexture) this.gl.deleteTexture(layer.bankTexture);
    }
    this.layers.clear();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.generation++;
    this.clearLayerTextures();
    this.imageCache.clear();
    this.pendingMasks.clear();
    this.layerClocks.clear();
    this.canvas.removeEventListener('webglcontextlost', this._contextLost);
    this.canvas.removeEventListener('webglcontextrestored', this._contextRestored);
    if (this.gl) {
      this.gl.deleteTexture(this.artTexture);
      this.gl.deleteTexture(this.blankTexture);
      this.gl.deleteTexture(this.fogVolume);
      this.gl.deleteBuffer(this.buffer);
      this.gl.deleteVertexArray(this.vao);
      this.gl.deleteProgram(this.program);
      this.precipitation.destroy();
      this.blades.destroy();
    }
    this.art = null;
    this.project = null;
    this.activeLayers = [];
    this.transformCache = null;
  }
}
