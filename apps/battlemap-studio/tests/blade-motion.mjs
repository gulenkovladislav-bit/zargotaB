// A flat ground tile has no source detail to warp. Any changing silhouette
// in this test comes from the bent blade mesh itself.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const browser = await chromium.launch({
  headless: true, executablePath: process.env.BROWSER_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
});

try {
  const page = await browser.newPage();
  await page.route('https://blades.test/**', async route => {
    const name = new URL(route.request().url()).pathname;
    if (name === '/') return route.fulfill({ contentType: 'text/html', body: '<canvas></canvas>' });
    if (!/^\/src\/[a-z-]+\.mjs$/.test(name)) return route.abort();
    return route.fulfill({ contentType: 'text/javascript', body: await readFile(new URL('..' + name, import.meta.url)) });
  });
  await page.goto('https://blades.test/');
  const report = await page.evaluate(async () => {
    const { BattlemapRenderer } = await import('/src/renderer.mjs');
    const { createProject, createLayer } = await import('/src/model.mjs');
    const canvas = document.querySelector('canvas');
    const renderer = new BattlemapRenderer(canvas), gl = renderer.gl;
    if (!gl) throw Error('The mesh test requires WebGL2');
    const width = 800, height = 560;
    renderer.resize(width, height);
    const art = document.createElement('canvas');
    art.width = width; art.height = height;
    const ctx = art.getContext('2d');
    ctx.fillStyle = '#293d38'; ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#8a423c'; ctx.fillRect(305, 235, 90, 66);
    const scene = { ...createProject(), asset: { id: 'ink', width, height, src: art.toDataURL() }, layers: [], grid: { enabled: false } };
    const grass = createLayer('grass');
    const mesh = { ...grass, mask: { ...grass.mask, polygons: [
      { mode: 'add', feather: 0, points: [[.18, .12], [.78, .12], [.78, .89], [.18, .89]] },
      { mode: 'erase', feather: 0, points: [[.36, .38], [.52, .38], [.52, .58], [.36, .58]] }
    ] }, params: { ...grass.params, profile: 'blades', scale: 1.5, speed: .68, strength: .9, gust: .85, direction: 15 }};
    const frame = time => {
      renderer.render(time);
      const bytes = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      return bytes;
    };
    function count(a, b, rect = [0, 0, width, height], threshold = 0) {
      let changed = 0;
      const [left, top, right, bottom] = rect;
      for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
        const i = 4 * ((height - 1 - y) * width + x);
        if ([0,1,2].some(c => Math.abs(a[i+c] - b[i+c]) > threshold)) changed++;
      }
      return changed;
    }
    const set = (layers, extra = {}) => renderer.setProject({ ...scene, layers, ...extra });
    await set([]);
    const base = frame(0);
    await set([mesh]);
    const first = frame(.93), second = frame(2.15);
    const originalPatch = renderer.blades.layers.get(grass.id);
    const roots = originalPatch.count;
    const created = count(base, first, undefined, 3), bent = count(first, second, undefined, 3);
    const clipped = count(base, second, [292, 219, 410, 320]) + count(base, second, [0, 0, 137, height]);
    await set([mesh], { playback: {paused: true} });
    const frozenAt = renderer.frozenAt;
    const enteredPause = frame(2.16);
    const pause = count(enteredPause, frame(1500));
    await set([mesh], { playback: {paused: false} });
    const beforeStop = frame(1500.8);
    const change = params => ({ ...mesh, params: {...mesh.params, ...params} });
    await set([change({ speed: 0 })]);
    const afterStop = frame(1510);
    const stopped = count(beforeStop, afterStop);
    await set([change({ speed: 0, direction: 115 })]);
    const steered = count(afterStop, frame(1510), undefined, 3);
    await set([change({ speed: 0, direction: 115, scale: .5 })]);
    const resized = count(base, frame(1510), undefined, 3);
    const reused = originalPatch === renderer.blades.layers.get(grass.id);
    await set([change({strength: 0})]);
    const zero = count(base, frame(1510));
    await set([change({profile: 'tall'})]);
    const released = renderer.blades.layers.size === 0;
    const flatUnchanged = count(base, frame(1510), [427, 82, 589, 444]);
    // Grid centers are exactly opaque at these half-pixel offsets. Verify
    // the physical miniatures grid still draws above every crossing leaf.
    const grid = {enabled:true, cellMm:16, pixelsPerMm:2, referenceWidth:width,
      offsetX:.5, offsetY:.5, opacity:1, color:'#fff168'};
    await set([], {grid});
    const plainGrid = frame(1510);
    await set([mesh], {grid});
    const grassyGrid = frame(1510);
    let coveredGrid = 0;
    for (let x = 160; x < 620; x += 32) coveredGrid += count(plainGrid, grassyGrid, [x, 75, x+1, 484]);
    // Camera panning and rotation must move blade roots with their original illustration.
    const view = {...scene.view, rotation: 90, zoom: 1.21, panX: .06, panY: -.04};
    await set([], {view});
    const rotatedBase = frame(1510);
    await set([mesh], {view});
    const rotated = frame(1511);
    let escaped = 0, rotatedMotion = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = 4 * ((height-1-y)*width+x);
      if (rotatedBase[i] === rotated[i] && rotatedBase[i+1] === rotated[i+1] && rotatedBase[i+2] === rotated[i+2]) continue;
      rotatedMotion++;
      const p = renderer.screenToImage(x+.5, y+.5);
      if (p.x < .177 || p.x > .783 || p.y < .117 || p.y > .893 ||
          (p.x > .363 && p.x < .517 && p.y > .383 && p.y < .577)) escaped++;
    }
    const error = gl.getError();
    renderer.destroy();
    return { roots, created, bent, clipped, pause, frozenAt, stopped, steered, resized, reused,
      zero, released, flatUnchanged, coveredGrid, rotatedMotion, escaped, error };
  });
  console.log(JSON.stringify(report));
  assert.ok(report.roots > 500);
  assert.ok(report.created > 1500 && report.bent > 750);
  assert.ok(report.steered > 300);
  assert.ok(report.resized < report.created * .55);
  assert.ok(report.rotatedMotion > 900);
  assert.equal(report.reused, true);
  assert.equal(report.released, true);
  assert.equal(report.frozenAt, 2.15);
  for (const key of ['clipped','pause','stopped','zero','flatUnchanged','coveredGrid','escaped','error']) assert.equal(report[key], 0, key);
} finally {
  await browser.close();
}
