// Each instance is one curved ribbon. Six ribbons share a fixed, painted
// root; the furthest leaves draw first and the camera rotates the whole tuft.
const BLADES = 6;
const VERTICES = 10;

function scatter(x, y, salt) {
  let bits = Math.imul(x + 1, 2654435761) ^ Math.imul(y + 3, 1597334677) ^ salt;
  bits = Math.imul(bits ^ (bits >>> 16), 2246822507);
  bits = Math.imul(bits ^ (bits >>> 13), 3266489909);
  return ((bits ^ (bits >>> 16)) >>> 0) / 4294967296;
}

function collectRoots(mask, imageWidth, imageHeight) {
  const { width, height } = mask;
  const pixels = mask.getContext('2d').getImageData(0, 0, width, height).data;
  // Limit work on ultra-wide maps as well as normal landscape/portrait art.
  const spacing = Math.max(Math.min(imageWidth, imageHeight) * .016, Math.max(imageWidth, imageHeight) / 180);
  const columns = Math.ceil(imageWidth / spacing), rows = Math.ceil(imageHeight / spacing);
  const roots = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const u = (col + .05 + .9 * scatter(col, row, 11)) / columns;
      const v = (row + .05 + .9 * scatter(col, row, 37)) / rows;
      const alpha = pixels[4 * (Math.floor(v * height) * width + Math.floor(u * width)) + 3] / 255;
      if (alpha <= .04 + .86 * scatter(col, row, 79)) continue;
      roots.push(u, v, scatter(col, row, 97), scatter(col, row, 127));
    }
  }
  return new Float32Array(roots);
}

const bladeVertex = `#version 300 es
precision highp float;
layout(location=0) in vec2 shape;
layout(location=1) in vec4 tuft;
uniform sampler2D artwork;
uniform sampler2D maskImage;
uniform vec2 size;
uniform mat3 mapToClip;
uniform vec2 wind;
uniform float clock;
uniform float strength;
uniform float gust;
uniform float featureScale;
uniform float pixelWidth;
out vec2 uv;
out float lateral;
out float halfWidth;
out float height;
out vec3 ink;
flat out float leafShade;

float hash(float x) {
  x = fract(x * .1031);
  x *= x + 33.33;
  return fract(x * (x + x));
}

void main() {
  int slot = gl_InstanceID % ${BLADES};
  float seed = tuft.z * 157. + float(slot) * 13.7;
  float turn = hash(seed + 13.2);
  float depth = (float(slot) + turn) / ${BLADES}.;
  float side = ((slot & 1) == 0 ? -1. : 1.) * mix(.5, 1., hash(seed + 4.));
  float signedDepth = 2. * depth - 1.;
  vec2 fan = vec2(side * sqrt(max(.02, 1. - signedDepth * signedDepth)), signedDepth * .48);
  float bladeLength = min(size.x, size.y) * .014 * mix(.66, 1.36, tuft.w)
                    * mix(.68, 1.22, turn) * pow(featureScale, .72);
  vec2 root = tuft.xy * size + fan * bladeLength * .10;
  height = shape.x;
  // A broad travelling gust and a small, delayed tip response. Deflection
  // grows quadratically from zero. Every ribbon keeps its own resting arc.
  float field = dot(root, wind) / min(size.x, size.y);
  float phase = field * 13. - clock * 1.5;
  float gustFront = smoothstep(-.65, .85, sin(field * 7. - clock * .71 + tuft.z * .3));
  float load = sin(phase + .55 * sin(tuft.z * 6.) - height * .28) * (.15 + .26 * gust * gustFront)
             + gust * gustFront * .27
             + .055 * sin(phase * 2.18 + turn * 5. - height * .75);
  vec2 basal = vec2(0., -.90) + fan * .16;
  vec2 bow = fan * mix(.38, .90, hash(seed + 30.)) + vec2(0., .15);
  bow += strength * (wind * load + vec2(0., abs(load) * .11));
  vec2 midline = root + bladeLength * height * (basal + height * bow);
  vec2 tangent = basal + 2. * height * bow;
  vec2 across = vec2(-tangent.y, tangent.x) / max(.001, length(tangent));
  halfWidth = bladeLength * mix(.055, .09, hash(seed + 5.)) * (1. - height)
            * mix(.70, 1., sin(height * 3.14159));
  // One physical output pixel of support makes subpixel leaves stable even
  // when the WebGL canvas has no multisample buffer.
  lateral = shape.y * (halfWidth + pixelWidth);
  vec2 position = midline + across * lateral;
  uv = position / size;
  gl_Position = vec4((mapToClip * vec3(uv, 1.)).xy, 0., 1.);

  // Take pigment from the *resting* tuft. It never changes as a tip sweeps
  // over a bright stone. A clipped neighbour cannot lend its colour.
  vec2 neighbour = (root + bladeLength * (.58 * basal + .28 * fan)) / size;
  vec3 base = textureLod(artwork, tuft.xy, 0.).rgb;
  vec3 sampleInk = textureLod(artwork, neighbour, 0.).rgb;
  float safe = smoothstep(.12, .92, textureLod(maskImage, neighbour, 0.).a);
  ink = mix(base, sampleInk, .62 * safe);
  float luma = dot(ink, vec3(.2126, .7152, .0722));
  ink = mix(ink, luma * vec3(.83, 1.16, .91), .34);
  leafShade = mix(.86, 1.22, hash(seed + 23.)) * mix(.87, 1.05, depth);
}`;

const bladeFragment = `#version 300 es
precision highp float;
uniform sampler2D maskImage;
uniform float opacity;
in vec2 uv;
in float lateral;
in float halfWidth;
in float height;
in vec3 ink;
flat in float leafShade;
out vec4 pixel;
void main() {
  if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) discard;
  float mask = texture(maskImage, uv).a;
  float dx = max(.001, fwidth(lateral));
  float cover = clamp(.5 + (halfWidth - lateral) / dx, 0., 1.)
              - clamp(.5 + (-halfWidth - lateral) / dx, 0., 1.);
  // Two faces of a folded leaf catch different amounts of local light.
  float fold = smoothstep(-dx * .55, dx * .55, lateral + halfWidth * .12);
  float illumination = mix(.59, 1.55, pow(height, .67)) * mix(.76, 1.25, fold);
  vec3 pigment = ink * leafShade * illumination
               + vec3(.023, .039, .027) * height * (.35 + .65 * fold);
  pixel = vec4(pigment, opacity * mask * cover);
}`;

export class BladePass {
  constructor(gl, compile) {
    this.gl = gl;
    this.compile = compile;
    this.layers = new Map();
  }

  initialize() {
    const gl = this.gl;
    const vertex = this.compile(gl, gl.VERTEX_SHADER, bladeVertex);
    const fragment = this.compile(gl, gl.FRAGMENT_SHADER, bladeFragment);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const detail = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error('Grass blade program link failed: ' + detail);
    }
    this.program = program;
    this.ribbon = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbon);
    const shape = [];
    for (let row = 0; row < VERTICES / 2; row++) shape.push(row / 4, -1, row / 4, 1);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(shape), gl.STATIC_DRAW);
    const names = ['size', 'mapToClip', 'wind', 'clock', 'strength', 'gust', 'featureScale', 'pixelWidth', 'opacity'];
    this.uniforms = Object.fromEntries(names.map(name => [name, gl.getUniformLocation(program, name)]));
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, 'artwork'), 0);
    gl.uniform1i(gl.getUniformLocation(program, 'maskImage'), 1);
  }

  release(id) {
    const entry = this.layers.get(id);
    if (!entry) return;
    this.gl.deleteBuffer(entry.buffer);
    this.gl.deleteVertexArray(entry.vao);
    this.layers.delete(id);
  }

  geometry(id, mask, width, height) {
    const prior = this.layers.get(id);
    if (prior?.mask === mask && prior.width === width && prior.height === height) return prior;
    this.release(id);
    const gl = this.gl;
    const roots = collectRoots(mask, width, height);
    const buffer = gl.createBuffer(), vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbon);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, roots, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(1, BLADES);
    const entry = { mask, width, height, buffer, vao, count: roots.length / 4 };
    this.layers.set(id, entry);
    return entry;
  }

  draw(renderer, layer, cache, view, time) {
    const { strength, scale, direction, gust } = layer.params;
    if (!strength) return;
    const gl = this.gl;
    if (!this.program) this.initialize();
    const patch = this.geometry(layer.id, cache.maskCanvas, view.imageWidth, view.imageHeight);
    gl.useProgram(this.program);
    gl.bindVertexArray(patch.vao);
    const u = this.uniforms;
    const sx = 2 * view.imageWidth * view.scale, sy = 2 * view.imageHeight * view.scale;
    const ax = sx * view.cos / view.width, bx = -sy * view.sin / view.width;
    const ay = -sx * view.sin / view.height, by = -sy * view.cos / view.height;
    gl.uniformMatrix3fv(u.mapToClip, false, [
      ax, ay, 0, bx, by, 0,
      2 * view.centerX / view.width - 1 - (ax + bx) * .5,
      1 - 2 * view.centerY / view.height - (ay + by) * .5, 1
    ]);
    gl.uniform2f(u.size, view.imageWidth, view.imageHeight);
    // Wild grass combines the meadow with a finer, slightly oblique upper
    // layer of blades, in the proportions authored on Storm Spit.
    const meadow = layer.params.profile === 'wildgrass';
    const angle = (direction + (meadow ? 9 : 0)) * Math.PI / 180;
    gl.uniform2f(u.wind, Math.cos(angle), Math.sin(angle));
    gl.uniform1f(u.pixelWidth, 1 / (renderer.dpr * view.scale));
    gl.uniform1f(u.clock, meadow ? time * 1.07 : time);
    gl.uniform1f(u.strength, strength);
    gl.uniform1f(u.featureScale, meadow ? scale * (.82 / .6) : scale);
    gl.uniform1f(u.gust, gust);
    gl.uniform1f(u.opacity, layer.opacity * (meadow ? .8 / .98 : 1) * Math.min(1, strength / .1));
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, VERTICES, patch.count * BLADES);
    gl.useProgram(renderer.program);
    gl.bindVertexArray(renderer.vao);
  }

  destroy() {
    for (const id of this.layers.keys()) this.release(id);
    if (this.ribbon) this.gl.deleteBuffer(this.ribbon);
    if (this.program) this.gl.deleteProgram(this.program);
  }
}
