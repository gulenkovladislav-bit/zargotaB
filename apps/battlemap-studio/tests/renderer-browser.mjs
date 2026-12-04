// Focused pixel-level verification; no user session or network services involved.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = createServer(async (request, response) => {
  if (request.url === '/') {
    response.setHeader('content-type', 'text/html');
    response.end('<!doctype html><html><body style="margin:0;background:#0a0806"><canvas id="canvas" width="512" height="256" style="width:512px;height:256px"></canvas></body></html>');
    return;
  }
  const file = path.resolve(root, '.' + new URL(request.url, 'http://local').pathname);
  if (!file.startsWith(root + path.sep)) { response.writeHead(403); response.end(); return; }
  try { response.setHeader('content-type', 'application/javascript'); response.end(await readFile(file)); }
  catch { response.writeHead(404); response.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.ZG_EDGE_EXECUTABLE || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('http://127.0.0.1:' + server.address().port);
  const result = await page.evaluate(async () => {
    const { BattlemapRenderer } = await import('/src/renderer.mjs');
    const { rasterizeMask } = await import('/src/masks.mjs');
    const artwork = document.createElement('canvas');
    artwork.width = 512; artwork.height = 256;
    const ctx = artwork.getContext('2d');
    for (let y = 0; y < 256; y += 4) for (let x = 0; x < 512; x += 4) {
      ctx.fillStyle = (x / 4 + y / 4) % 2 ? '#23557a' : '#53839a';
      ctx.fillRect(x, y, 4, 4);
    }
    ctx.fillStyle = '#f32b16'; ctx.fillRect(0, 0, 12, 12);
    const asset = { id: 'test-map', name: 'Test', src: artwork.toDataURL(), width: 512, height: 256, mime: 'image/png' };
    const mask = {
      raster: null,
      polygons: [{ order: 1, mode: 'add', points: [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]], feather: 0 }],
      strokes: [{ order: 2, mode: 'erase', points: [[0.5, 0.5]], radius: 0.1, softness: 0 }]
    };
    const layer = { id: 'water', type: 'water', enabled: true, opacity: 1, mask, flow: [{ points: [[0.2, 0.4], [0.8, 0.4]], strength: 1 }],
      params: { speed: 0.7, strength: 0.85, scale: 1, direction: 0, foam: 0.5, gust: 0.5 } };
    const project = { asset, layers: [layer], view: { zoom: 1, panX: 0, panY: 0, rotation: 0 }, grid: { enabled: false }, playback: { paused: false } };
    const renderer = new BattlemapRenderer(document.querySelector('#canvas'));
    renderer.resize(512, 256);
    await renderer.setProject(project);
    const gl = renderer.gl;
    if (!gl) throw new Error('Expected WebGL2 for shader tests.');
    const capture = time => {
      renderer.render(time);
      const pixels = new Uint8Array(512 * 256 * 4);
      gl.readPixels(0, 0, 512, 256, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return pixels;
    };
    const first = capture(0), second = capture(3);
    const indexAt = (x, y) => ((255 - y) * 512 + x) * 4;
    const sumDifference = (a, b, left, top, right, bottom) => {
      let result = 0;
      for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
        const index = indexAt(x, y);
        for (let c = 0; c < 3; c++) result += Math.abs(a[index + c] - b[index + c]);
      }
      return result;
    };
    const output = {
      backend: renderer.backend,
      animatedDifference: sumDifference(first, second, 65, 50, 180, 210),
      protectedDifference: sumDifference(first, second, 235, 110, 277, 146),
      outsideDifference: sumDifference(first, second, 0, 0, 40, 256),
      sourceTopLeft: Array.from(first.slice(indexAt(4, 4), indexAt(4, 4) + 3)),
      glError: gl.getError()
    };
    await renderer.setProject({ ...project, playback: { paused: true } });
    const pausedA = capture(10), pausedB = capture(50);
    output.pausedDifference = sumDifference(pausedA, pausedB, 0, 0, 512, 256);
    const grass = { ...project, layers: [{ ...layer, type: 'grass' }] };
    await renderer.setProject(grass);
    const grassA = capture(55), grassB = capture(60);
    output.grassDifference = sumDifference(grassA, grassB, 65, 50, 180, 210);
    output.grassProtectedDifference = sumDifference(grassA, grassB, 235, 110, 277, 146);
    output.otherMaterials = {};
    for (const type of ['fire', 'smoke', 'fog', 'light']) {
      await renderer.setProject({ ...project, layers: [{ ...layer, type }] });
      const a = capture(61), b = capture(65);
      output.otherMaterials[type] = {
        movement: sumDifference(a, b, 65, 50, 180, 210),
        protected: sumDifference(a, b, 235, 110, 277, 146),
        outside: sumDifference(a, b, 0, 0, 40, 256)
      };
    }
    const flame = { ...layer, type: 'fire' };
    const fireAt = async direction => {
      await renderer.setProject({ ...project, layers: [{...flame, params:{...flame.params,direction}}] });
      return capture(65);
    };
    output.fireDirection = sumDifference(await fireAt(-70),await fireAt(70),65,50,180,210);
    // With the atmospheric pass removed, a painted plume must still move.
    // Uniform paint cannot generate texture; saturated cool terrain stays put.
    const plume = document.createElement('canvas');
    plume.width = 512; plume.height = 256;
    const pc = plume.getContext('2d');
    output.paintedAir = {};
    for (const type of ['fire','smoke','fog']) {
      const shades = type === 'fire' ? ['#f1ad47','#c97322'] : ['#e5e5df','#b2b4b5'];
      pc.fillStyle = shades[0]; pc.fillRect(0,0,512,256);
      for (let y = 32; y < 225; y += 6) for (let x = 60; x < 192; x += 6) {
        pc.fillStyle = shades[(x / 6 + (y - 32) / 6) % 2]; pc.fillRect(x,y,6,6);
      }
      for (let x = 326; x < 450; x += 5) {
        pc.fillStyle = (x - 326) % 10 ? '#14699e' : '#207fbb'; pc.fillRect(x,30,5,190);
      }
      const paintScene = { ...project, asset: { ...asset, id: type, src: plume.toDataURL() },
        layers: [{ ...layer, type, params: { ...layer.params, strength: 1, surfaceDetail: 0 } }] };
      await renderer.setProject(paintScene);
      const a = capture(0.2), b = capture(1.1);
      output.paintedAir[type] = {
        pigment: sumDifference(a,b,72,55,180,199), flat: sumDifference(a,b,205,50,228,85),
        coolTerrain: sumDifference(a,b,341,90,415,171)
      };
    }
    await renderer.setProject(grass);
    const maskCanvas = await rasterizeMask(mask, 512, 256);
    const mc = maskCanvas.getContext('2d');
    output.holeAlpha = mc.getImageData(256, 128, 1, 1).data[3];
    output.selectedAlpha = mc.getImageData(100, 100, 1, 1).data[3];
    const restoredMask = { ...mask, strokes: [...mask.strokes, { order: 3, mode: 'add', points: [[0.5, 0.5]], radius: 0.02, softness: 0 }] };
    const restored = await rasterizeMask(restoredMask, 512, 256);
    output.restoredAlpha = restored.getContext('2d').getImageData(256, 128, 1, 1).data[3];
    const raster = document.createElement('canvas');
    raster.width = 2; raster.height = 1;
    const rc = raster.getContext('2d');
    rc.fillStyle = '#000'; rc.fillRect(0, 0, 1, 1);
    rc.fillStyle = '#fff'; rc.fillRect(1, 0, 1, 1);
    const imported = await rasterizeMask({ raster: { src: raster.toDataURL() }, strokes: [], polygons: [] }, 100, 50);
    const ic = imported.getContext('2d');
    output.rasterBlackAlpha = ic.getImageData(0, 25, 1, 1).data[3];
    output.rasterWhiteAlpha = ic.getImageData(99, 25, 1, 1).data[3];
    const fallbackCanvas = document.createElement('canvas');
    const fallback = new BattlemapRenderer(fallbackCanvas, { force2D: true });
    fallback.resize(512, 256);
    await fallback.setProject(project);
    fallback.render(0);
    output.fallbackTopLeft = Array.from(fallback.context.getImageData(4, 4, 1, 1).data.slice(0, 3));
    const fallbackFrames = fallback.frames;
    for (let frame = 0; frame < 90; frame++) fallback.render(frame / 60);
    output.fallbackIdleDraws = fallback.frames - fallbackFrames;
    fallback.destroy();
    output.textureReuse = renderer.layers.get('water').maskTexture;
    const oldTexture = renderer.layers.get('water').maskTexture;
    await renderer.setProject({ ...grass, view: { ...grass.view, panX: 0.1 } });
    output.textureReuse = oldTexture === renderer.layers.get('water').maskTexture;
    // Pointer-driven preview snapshots share immutable geometry but vary uniforms.
    const beforeGesture = renderer.getDiagnostics();
    const nativeStringify = JSON.stringify;
    let geometrySerializations = 0;
    JSON.stringify = function(value, ...args) {
      if (value === grass.layers[0].mask || value === grass.layers[0].flow) geometrySerializations++;
      return nativeStringify(value, ...args);
    };
    const timings = [];
    let finalPreview;
    try {
      for (let frame = 0; frame < 90; frame++) {
        finalPreview = {
          ...grass, view: { ...grass.view, zoom: 1 + frame / 900, panX: frame / 1800 },
          layers: [{ ...grass.layers[0], params: { ...grass.layers[0].params, strength: frame / 100 } }]
        };
        const start = performance.now();
        await renderer.setProject(finalPreview, { deferRender: true });
        timings.push(performance.now() - start);
      }
    } finally { JSON.stringify = nativeStringify; }
    const afterGesture = renderer.getDiagnostics();
    output.gesture = {
      previews: timings.length, geometrySerializations,
      textureUploads: afterGesture.textureUploads - beforeGesture.textureUploads,
      maskBuilds: afterGesture.maskBuilds - beforeGesture.maskBuilds,
      flowBuilds: afterGesture.flowBuilds - beforeGesture.flowBuilds,
      immediateDraws: afterGesture.frames - beforeGesture.frames,
      medianMs: [...timings].sort((a, b) => a - b)[Math.floor(timings.length / 2)],
      maximumMs: Math.max(...timings)
    };
    renderer.render(71);
    output.gesture.scheduledDraws = renderer.frames - afterGesture.frames;
    renderer.render(71);
    output.gesture.duplicateTimeDraws = renderer.frames - afterGesture.frames - 1;
    // Fresh, structurally identical service snapshots retain the cache; changing
    // their actual geometry must rebuild, even if IDs and revision are unchanged.
    const fresh = structuredClone(finalPreview);
    const beforeFresh = renderer.getDiagnostics();
    await renderer.setProject(fresh);
    output.freshSnapshotMaskBuilds = renderer.maskBuilds - beforeFresh.maskBuilds;
    const maskPreview = renderer.getMaskPreview('water');
    output.maskPreviewMatches = maskPreview.canvas === renderer.layers.get('water').maskCanvas &&
      maskPreview.mask === fresh.layers[0].mask && maskPreview.assetId === fresh.asset.id;
    output.missingMaskPreview = renderer.getMaskPreview('missing');
    const changed = structuredClone(fresh);
    changed.layers[0].mask.strokes.push({ order: 99, mode: 'erase', points: [[0.2, 0.4]], radius: 0.01, softness: 0 });
    await renderer.setProject(changed);
    output.changedGeometryMaskBuilds = renderer.maskBuilds - beforeFresh.maskBuilds;
    // Two view updates awaiting the same raster decode should build it once and
    // retain the last requested view. Earlier async work must not restore it.
    const originalResolver = renderer.resolveAsset;
    let releaseRaster;
    const gate = new Promise(resolve => { releaseRaster = resolve; });
    renderer.resolveAsset = async item => {
      if (item.id === 'delayed-raster') await gate;
      return originalResolver(item);
    };
    const delayed = structuredClone(finalPreview);
    delayed.layers[0].mask = { strokes: [], polygons: [], raster: { id: 'delayed-raster', src: raster.toDataURL() } };
    delayed.view.zoom = 1.3;
    const newest = structuredClone(delayed); newest.view.zoom = 1.7;
    const beforeRace = renderer.maskBuilds;
    const olderTask = renderer.setProject(delayed, { deferRender: true });
    const newerTask = renderer.setProject(newest, { deferRender: true });
    output.pendingPreviewMatchesPrevious = renderer.getMaskPreview('water').mask === changed.layers[0].mask;
    releaseRaster();
    await Promise.all([olderTask, newerTask]);
    output.asyncRaceMaskBuilds = renderer.maskBuilds - beforeRace;
    output.asyncRaceFinalZoom = renderer.project.view.zoom;
    output.latestPreviewMatches = renderer.getMaskPreview('water').mask === newest.layers[0].mask;
    renderer.resolveAsset = originalResolver;
    await renderer.setProject({ ...grass, playback: { paused: true } });
    const pausedFrames = renderer.frames;
    for (let frame = 0; frame < 90; frame++) renderer.render(200 + frame / 60);
    output.pausedIdleDraws = renderer.frames - pausedFrames;
    renderer.resize(640, 320);
    renderer.render(210);
    output.pausedResizeDraws = renderer.frames - pausedFrames;
    renderer.resize(512, 256);
    await renderer.setProject({ ...grass, layers: [] });
    const staticFrames = renderer.frames;
    for (let frame = 0; frame < 90; frame++) renderer.render(300 + frame / 60);
    output.staticIdleDraws = renderer.frames - staticFrames;
    await renderer.setProject(grass);
    window.testRenderer = renderer;
    return output;
  });
  assert.equal(result.backend, 'webgl2');
  assert.equal(result.glError, 0);
  assert.ok(result.animatedDifference > 10000, 'water genuinely changes source texture inside its mask');
  assert.equal(result.protectedDifference, 0, 'protected island must stay pixel-stable');
  assert.equal(result.outsideDifference, 0, 'unselected terrain must stay pixel-stable');
  assert.equal(result.pausedDifference, 0, 'pause freezes the complete rendered frame');
  assert.ok(result.grassDifference > 1000, 'grass has local movement');
  assert.equal(result.grassProtectedDifference, 0);
  assert.ok(result.fireDirection > 1000, 'opposite vertical winds must visibly change the flame');
  for (const [type, value] of Object.entries(result.otherMaterials)) {
    assert.ok(value.movement > 0, type + ' should animate inside its mask');
    assert.equal(value.protected, 0, type + ' must respect protected holes');
    assert.equal(value.outside, 0, type + ' must not alter unselected terrain');
  }
  for (const [type, value] of Object.entries(result.paintedAir)) {
    assert.ok(value.pigment > 1000, type + ' moves original pigment with the added pass off');
    assert.equal(value.flat, 0, type + ' adds no pattern to uniform paint');
    assert.equal(value.coolTerrain, 0, type + ' preserves saturated cool terrain');
  }
  assert.deepEqual(result.sourceTopLeft, [243, 43, 22], 'source image must not be vertically flipped');
  assert.deepEqual(result.fallbackTopLeft, [243, 43, 22]);
  assert.equal(result.holeAlpha, 0);
  assert.equal(result.selectedAlpha, 255);
  assert.equal(result.restoredAlpha, 255);
  assert.equal(result.rasterBlackAlpha, 0);
  assert.equal(result.rasterWhiteAlpha, 255);
  assert.equal(result.textureReuse, true, 'camera edits must not reallocate mask textures');
  assert.equal(result.fallbackIdleDraws, 0);
  assert.equal(result.gesture.geometrySerializations, 0, 'retained geometry must not be serialized during a gesture');
  assert.equal(result.gesture.textureUploads, 0);
  assert.equal(result.gesture.maskBuilds, 0);
  assert.equal(result.gesture.flowBuilds, 0);
  assert.equal(result.gesture.immediateDraws, 0, 'deferred previews must not draw twice per animation frame');
  assert.equal(result.gesture.scheduledDraws, 1);
  assert.equal(result.gesture.duplicateTimeDraws, 0);
  assert.equal(result.freshSnapshotMaskBuilds, 0);
  assert.equal(result.maskPreviewMatches, true, 'overlay reuse identifies the exact committed geometry');
  assert.equal(result.missingMaskPreview, null);
  assert.equal(result.changedGeometryMaskBuilds, 1);
  assert.equal(result.asyncRaceMaskBuilds, 1, 'in-flight decoding/raster work should be shared');
  assert.equal(result.asyncRaceFinalZoom, 1.7, 'stale async work must not restore an old view');
  assert.equal(result.pendingPreviewMatchesPrevious, true, 'pending masks must not be labelled as committed');
  assert.equal(result.latestPreviewMatches, true);
  assert.equal(result.pausedIdleDraws, 0);
  assert.equal(result.pausedResizeDraws, 1, 'a paused frame still redraws after resize');
  assert.equal(result.staticIdleDraws, 0);
  assert.deepEqual(errors, []);
  await mkdir(path.join(root, 'test-results'), { recursive: true });
  await page.screenshot({ path: path.join(root, 'test-results/renderer-pixels.png') });
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
