import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createService } from '../desktop/service.mjs';

const require = createRequire(import.meta.url);
let chromium;
for (const location of [process.env.PLAYWRIGHT_PATH, 'playwright', '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright'].filter(Boolean)) {
  try { ({ chromium } = require(location)); break; } catch {}
}
if (!chromium) throw new Error('Playwright is required. Set PLAYWRIGHT_PATH.');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'zargota-battlemap-interactions-'));
const output = path.join(root, 'test-results', 'interactions');
await fs.mkdir(output, { recursive: true });
const service = await createService({ dataDir, staticDir: root });
const executablePath = process.env.BROWSER_PATH || ['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const errors = [], results = [];
let browser, page;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function within(promise, milliseconds, message) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), milliseconds); })]).finally(() => clearTimeout(timer));
}

async function request(route, body, expected = 200) {
  const response = await fetch(`${service.baseUrl}/api/${route}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${service.token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json();
  assert.equal(response.status, expected, JSON.stringify(result.error || {}));
  return result;
}
async function idle() {
  await page.waitForFunction(() => {
    const ui = window.ZargotaBattlemapUI, interaction = ui?.getInteractionState?.();
    return interaction && !interaction.pending && !interaction.project && ui.getRenderedState().ready;
  });
}
async function reset() {
  await page.unrouteAll({ behavior: 'wait' });
  const state = await request('state');
  await request('demo', { expectedRevision: state.project.revision });
  await page.waitForFunction(revision => window.ZargotaBattlemapUI?.getState().project.revision === revision, state.project.revision + 1);
  await idle();
  await page.locator('[data-material="water"]').click();
  await page.locator('[data-tool="brush"]').click();
  await idle();
}
async function setProject(commands) {
  const result = await service.execute(commands);
  await page.waitForFunction(revision => window.ZargotaBattlemapUI.getState().project.revision === revision, result.state.project.revision);
  await idle();
}
async function check(name, work) {
  try { await reset(); await work(); results.push({ name, passed: true }); console.log(`PASS ${name}`); }
  catch (error) {
    results.push({ name, passed: false, error: String(error.stack || error).split(service.token).join('[session]') });
    console.error(`FAIL ${name}: ${error.message}`);
    try { await page.screenshot({ path: path.join(output, `${String(results.length).padStart(2, '0')}-failure.png`) }); } catch {}
  }
}
async function point(x, y) {
  const box = await page.locator('#overlay').boundingBox();
  return { x: box.x + box.width * x, y: box.y + box.height * y };
}
async function stroke(from, to) {
  const a = await point(...from), b = await point(...to);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 }); await page.mouse.up();
}

try {
  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(service.url());
  await page.waitForFunction(() => window.ZargotaBattlemapUI?.getInteractionState);

  await check('effect slider previews pixels immediately and commits one undoable gesture', async () => {
    await setProject([{ type: 'playback.update', patch: { paused: true } }]);
    const before = await request('state');
    const water = before.project.layers.find(layer => layer.type === 'water');
    const range = await page.$('[data-control="layer.opacity"]');
    await range.focus();
    const originalPixels = await page.locator('#map-canvas').evaluate(canvas => canvas.toDataURL());
    await range.evaluate(input => { input.value = '0.1'; input.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForFunction(id => window.ZargotaBattlemapUI.getInteractionState().project?.layers.find(layer => layer.id === id)?.opacity === .1, water.id);
    await page.waitForFunction(original => document.getElementById('map-canvas').toDataURL() !== original, originalPixels);
    assert.equal((await request('state')).project.revision, before.project.revision, 'input preview must not write on every sample');
    assert.equal(await range.evaluate(input => input.isConnected && document.activeElement === input), true);
    await range.evaluate(input => input.dispatchEvent(new Event('change', { bubbles: true })));
    await page.waitForFunction(id => window.ZargotaBattlemapUI.getState().project.layers.find(layer => layer.id === id)?.opacity === .1, water.id);
    await idle();
    assert.equal((await request('state')).project.revision, before.project.revision + 1);
    assert.equal(await range.evaluate(input => input.isConnected && document.activeElement === input), true, 'committing must preserve the active input node');
    await page.locator('[data-action="undo"]').click(); await idle();
    assert.equal((await request('state')).project.layers.find(layer => layer.id === water.id).opacity, water.opacity);
  });

  await check('native fractional-step range drag survives a presentation update and commits once', async () => {
    const before = await request('state'), water = before.project.layers.find(layer => layer.type === 'water');
    const range = await page.$('[data-control="param.scale"]');
    await range.scrollIntoViewIfNeeded();
    const box = await range.boundingBox();
    assert.ok(box && box.width > 50);
    await range.evaluate(input => {
      input.__testObservedInputs = [];
      input.addEventListener('input', event => {
        input.__testObservedInputs.push({ value: input.valueAsNumber, valid: input.validity.valid, trusted: event.isTrusted });
      });
    });
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * .23, y); await page.mouse.down();
    try {
      await page.mouse.move(box.x + box.width * .42, y, { steps: 5 });
      await page.waitForFunction(() => window.ZargotaBattlemapUI.getInteractionState().key === 'param.scale');
      assert.equal((await request('state')).project.revision, before.project.revision);
      assert.equal(await page.evaluate(() => window.ZargotaBattlemapUI.getRenderedState().ready), false);
      await request('blackout', { blackout: !before.presentation.blackout });
      await page.waitForFunction(value => window.ZargotaBattlemapUI.getState().presentation.blackout === value, !before.presentation.blackout);
      assert.equal(await range.evaluate(input => input.isConnected && document.activeElement === input), true);
      assert.equal(await page.evaluate(() => window.ZargotaBattlemapUI.getInteractionState().key), 'param.scale');
      await page.mouse.move(box.x + box.width * .71, y, { steps: 6 });
      const value = await range.evaluate(input => input.valueAsNumber);
      const observations = await range.evaluate(input => input.__testObservedInputs);
      assert.ok(observations.length >= 3 && observations.every(sample => sample.valid && sample.trusted), 'native range samples must remain valid with min=0.1 and step=0.05');
      assert.ok(Math.abs((value - .1) / .05 - Math.round((value - .1) / .05)) < 1e-8);
      assert.notEqual(value, water.params.scale);
      await page.mouse.up();
      await idle();
      const after = await request('state');
      assert.equal(after.project.revision, before.project.revision + 1);
      assert.equal(after.project.layers.find(layer => layer.id === water.id).params.scale, value);
      assert.equal(await range.evaluate(input => input.isConnected && document.activeElement === input), true);
      await page.locator('[data-action="undo"]').click(); await idle();
      assert.equal((await request('state')).project.layers.find(layer => layer.id === water.id).params.scale, water.params.scale);
    } finally { await page.mouse.up(); }
  });

  await check('rapid zoom clicks accumulate and form one undo action', async () => {
    const before = await request('state');
    await page.evaluate(() => { for (let i = 0; i < 3; i++) document.querySelector('[data-action="zoom-in"]').click(); });
    await page.waitForFunction(() => Math.abs(window.ZargotaBattlemapUI.getState().project.view.zoom - 1.2 ** 3) < 1e-8);
    await idle();
    assert.equal((await request('state')).project.revision, before.project.revision + 1);
    await page.locator('[data-action="undo"]').click(); await idle();
    assert.equal((await request('state')).project.view.zoom, before.project.view.zoom);
  });

  await check('off-center wheel zoom keeps the same source point under the cursor in every rendered frame', async () => {
    await setProject([{ type: 'view.update', patch: { zoom: 1.4, panX: .12, panY: -.08, rotation: 90 } }]);
    const before = await request('state');
    const box = await page.locator('#overlay').boundingBox();
    // A native wheel event reports integral clientX/Y. Measure the source
    // pixel at those same screen coordinates, including the fractional inset.
    const cursor = {
      x: Math.round(box.x + box.width * .68) - box.x,
      y: Math.round(box.y + box.height * .38) - box.y,
    };
    const initial = await page.evaluate(() => window.ZargotaBattlemapUI.getRenderer().transform);
    assert.ok(initial && initial.scale > 0, 'renderer diagnostics must expose its actual CSS-pixel transform');
    const dx = (cursor.x - initial.centerX) / initial.scale, dy = (cursor.y - initial.centerY) / initial.scale;
    const source = { x: (dx * initial.cos + dy * initial.sin) / initial.imageWidth + .5, y: (-dx * initial.sin + dy * initial.cos) / initial.imageHeight + .5 };
    assert.ok(source.x > 0 && source.x < 1 && source.y > 0 && source.y < 1, 'test cursor should point into the image');
    await page.evaluate(({ source, cursor }) => {
      window.__wheelTrace = [];
      function sample() {
        const t = window.ZargotaBattlemapUI.getRenderer().transform;
        const x = (source.x - .5) * t.imageWidth, y = (source.y - .5) * t.imageHeight;
        const actualX = t.centerX + (x * t.cos - y * t.sin) * t.scale;
        const actualY = t.centerY + (x * t.sin + y * t.cos) * t.scale;
        window.__wheelTrace.push({ scale: t.scale, error: Math.hypot(actualX - cursor.x, actualY - cursor.y) });
        window.__wheelTraceFrame = requestAnimationFrame(sample);
      }
      window.__wheelTraceFrame = requestAnimationFrame(sample);
    }, { source, cursor });
    try {
      await page.mouse.move(box.x + cursor.x, box.y + cursor.y);
      await page.mouse.wheel(0, -120);
      await page.waitForFunction(scale => window.ZargotaBattlemapUI.getRenderer().transform.scale > scale, initial.scale);
      await idle();
      const samples = await page.evaluate(() => window.__wheelTrace);
      assert.ok(samples.some(sample => sample.scale > initial.scale), 'sample at least one zoomed frame');
      assert.ok(samples.every(sample => sample.error < .05), `cursor anchor drifted by ${Math.max(...samples.map(sample => sample.error))} CSS pixels`);
      assert.equal((await request('state')).project.revision, before.project.revision + 1);
    } finally { await page.evaluate(() => cancelAnimationFrame(window.__wheelTraceFrame)); }
  });

  await check('Space activates a focused button and pans from the canvas without painting', async () => {
    const before = await request('state');
    const button = await page.$('[data-action="pause"]');
    await button.focus();
    await page.keyboard.press('Space');
    await page.waitForFunction(paused => window.ZargotaBattlemapUI.getState().project.playback.paused !== paused, before.project.playback.paused);
    await idle();
    const afterButton = await request('state');
    assert.equal(afterButton.project.revision, before.project.revision + 1, 'one native button activation');
    assert.deepEqual(afterButton.project.view, before.project.view);
    assert.equal(await button.evaluate(node => document.activeElement === node), true);
    await page.evaluate(() => document.activeElement.blur());
    const a = await point(.55, .45), b = await point(.65, .55);
    await page.keyboard.down('Space');
    try {
      await page.mouse.move(a.x, a.y); await page.mouse.down();
      await page.mouse.move(b.x, b.y, { steps: 5 });
      const interaction = await page.evaluate(() => window.ZargotaBattlemapUI.getInteractionState());
      assert.ok(interaction.project && interaction.project.view.panX > before.project.view.panX, 'Space drag previews a pan');
      assert.equal((await request('state')).project.revision, afterButton.project.revision);
      await page.mouse.up(); await idle();
      const afterPan = await request('state');
      assert.equal(afterPan.project.revision, afterButton.project.revision + 1);
      assert.ok(afterPan.project.view.panX > before.project.view.panX);
      assert.deepEqual(afterPan.project.layers, before.project.layers, 'temporary pan must not add brush marks');
      await page.locator('[data-action="undo"]').click(); await idle();
      assert.deepEqual((await request('state')).project.view, before.project.view);
    } finally { await page.mouse.up(); await page.keyboard.up('Space'); }
  });

  await check('Escape cancels a focused slider preview without a late change commit', async () => {
    const before = await request('state'), water = before.project.layers.find(layer => layer.type === 'water');
    const input = await page.$('[data-control="layer.opacity"]');
    await input.focus();
    await input.evaluate(node => { node.value = '.2'; node.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForFunction(() => window.ZargotaBattlemapUI.getInteractionState().key === 'layer.opacity');
    await page.keyboard.press('Escape'); await idle();
    assert.equal(await input.evaluate(node => node.valueAsNumber), water.opacity);
    await input.evaluate(node => node.dispatchEvent(new Event('change', { bubbles: true })));
    await idle();
    assert.equal((await request('state')).project.revision, before.project.revision);
    assert.equal((await request('state')).project.layers.find(layer => layer.id === water.id).opacity, water.opacity);
  });

  await check('Escape cancels a held pan without committing on pointer release', async () => {
    const before = await request('state');
    await page.locator('[data-tool="pan"]').click();
    const a = await point(.5, .5), b = await point(.65, .62);
    await page.mouse.move(a.x, a.y); await page.mouse.down();
    try {
      await page.mouse.move(b.x, b.y, { steps: 5 });
      await page.waitForFunction(() => !!window.ZargotaBattlemapUI.getInteractionState().project);
      await page.keyboard.press('Escape');
      await page.mouse.up(); await idle();
      const after = await request('state');
      assert.equal(after.project.revision, before.project.revision);
      assert.deepEqual(after.project.view, before.project.view);
      assert.deepEqual(after.project.layers, before.project.layers);
    } finally { await page.mouse.up(); }
  });

  await check('Escape cancels pending zoom without a delayed write', async () => {
    const before = await request('state');
    await page.evaluate(() => {
      const button = document.querySelector('[data-action="zoom-in"]');
      button.focus(); button.click();
      button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    });
    await idle();
    // Cover the 180ms commit timer after cancellation, not just immediate state.
    await delay(300);
    const after = await request('state');
    assert.equal(after.project.revision, before.project.revision);
    assert.deepEqual(after.project.view, before.project.view);
  });

  await check('rapid toggle and rotate actions compute against the latest state', async () => {
    const before = await request('state');
    await page.evaluate(() => { for (let i = 0; i < 2; i++) document.querySelector('[data-action="pause"]').click(); });
    await page.waitForFunction(({ revision, paused }) => {
      const p = window.ZargotaBattlemapUI.getState().project;
      return p.revision >= revision + 2 && p.playback.paused === paused;
    }, { revision: before.project.revision, paused: before.project.playback.paused });
    await idle();
    await page.evaluate(() => { for (let i = 0; i < 3; i++) document.querySelector('[data-action="rotate"]').click(); });
    await page.waitForFunction(() => window.ZargotaBattlemapUI.getState().project.view.rotation === 270);
    await idle();
    const layer = (await request('state')).project.layers.find(item => item.type === 'water');
    await page.evaluate(id => { for (let i = 0; i < 2; i++) document.querySelector(`[data-toggle-layer="${id}"]`).click(); }, layer.id);
    await idle();
    assert.equal((await request('state')).project.layers.find(item => item.id === layer.id).enabled, layer.enabled);
  });

  await check('rapid material selection creates only one new layer', async () => {
    const before = await request('state');
    assert.equal(before.project.layers.filter(layer => layer.type === 'fire').length, 0);
    await page.evaluate(() => { for (let i = 0; i < 3; i++) document.querySelector('[data-material="fire"]').click(); });
    await page.waitForFunction(() => window.ZargotaBattlemapUI.getState().project.layers.some(layer => layer.type === 'fire'));
    await idle();
    const after = await request('state');
    assert.equal(after.project.layers.filter(layer => layer.type === 'fire').length, 1);
    assert.equal(after.project.revision, before.project.revision + 1);
  });

  await check('fit supersedes pending wheel zoom without a delayed overwrite', async () => {
    await setProject([{ type: 'view.update', patch: { zoom: 2 } }]);
    const before = await request('state');
    await page.evaluate(() => {
      document.getElementById('overlay').dispatchEvent(new WheelEvent('wheel', { deltaY: -180, bubbles: true, cancelable: true }));
      document.querySelector('[data-action="fit"]').click();
    });
    await page.waitForFunction(() => window.ZargotaBattlemapUI.getState().project.view.zoom === 1);
    await idle();
    // A bounded wait specifically checks the cancelled 180ms wheel timer.
    await delay(300);
    assert.equal((await request('state')).project.view.zoom, 1);
    assert.equal((await request('state')).project.revision, before.project.revision + 1);
  });

  await check('a held pan survives the preceding wheel zoom committing', async () => {
    const before = (await request('state')).project;
    await page.locator('[data-tool="pan"]').click();
    const start = await point(.5, .5);
    const end = await point(.62, .58);
    const reached = Promise.withResolvers();
    const gate = Promise.withResolvers();
    let holdFirst = true;
    await page.route('**/api/apply', async route => {
      if (holdFirst) {
        holdFirst = false;
        reached.resolve();
        await gate.promise;
      }
      await route.continue();
    });
    try {
      await page.mouse.move(start.x, start.y);
      await page.mouse.wheel(0, -120);
      await within(reached.promise, 15000, 'The wheel did not reach its apply request');
      await page.mouse.down();
      await page.mouse.move(end.x, end.y, { steps: 4 });
      const target = await page.evaluate(() => window.ZargotaBattlemapUI.getInteractionState().project.view);
      gate.resolve();
      await page.waitForFunction(revision => window.ZargotaBattlemapUI.getState().project.revision === revision, before.revision + 1);
      const zoomOnly = (await request('state')).project.view;
      assert.ok(zoomOnly.zoom > before.view.zoom);
      assert.ok(target.panX > zoomOnly.panX && target.panY > zoomOnly.panY);
      await page.mouse.up();
      await idle();
      const after = (await request('state')).project;
      assert.equal(after.revision, before.revision + 2);
      assert.deepEqual(after.view, target);
      assert.equal(after.view.zoom, zoomOnly.zoom);
      await page.locator('[data-action="undo"]').click();
      await idle();
      assert.deepEqual((await request('state')).project.view, zoomOnly);
    } finally {
      gate.resolve();
      await page.mouse.up();
      await page.unrouteAll({ behavior: 'wait' });
    }
  });

  await check('a second brush gesture survives the previous local stroke committing', async () => {
    const before = await request('state'), water = before.project.layers.find(layer => layer.type === 'water');
    const count = water.mask.strokes.length;
    let release, announce, hold = true;
    const gate = new Promise(resolve => { release = resolve; });
    const reached = new Promise(resolve => { announce = resolve; });
    await page.route('**/api/apply', async route => { if (hold) { hold = false; announce(); await gate; } await route.continue(); });
    try {
      await stroke([.56, .45], [.57, .5]);
      await within(reached, 15000, 'First brush stroke did not reach its apply request');
      const a = await point(.58, .55), b = await point(.59, .62);
      await page.mouse.move(a.x, a.y); await page.mouse.down();
      await page.mouse.move(b.x, b.y, { steps: 4 });
      release();
      await page.waitForFunction(({ id, count }) => window.ZargotaBattlemapUI.getState().project.layers.find(layer => layer.id === id).mask.strokes.length === count + 1, { id: water.id, count });
      await page.mouse.move(b.x + 3, b.y + 3); await page.mouse.up();
      await page.waitForFunction(({ id, count }) => window.ZargotaBattlemapUI.getState().project.layers.find(layer => layer.id === id).mask.strokes.length === count + 2, { id: water.id, count });
      await idle();
      await page.locator('[data-action="undo"]').click(); await idle();
      assert.equal((await request('state')).project.layers.find(layer => layer.id === water.id).mask.strokes.length, count + 1);
    } finally { release(); await page.mouse.up(); await page.unrouteAll({ behavior: 'wait' }); }
  });

  await check('unfinished numeric input and focus survive a presentation-only update', async () => {
    await page.locator('[data-panel="grid"]').click();
    const input = await page.$('[data-control="grid.cellMm"]');
    await input.focus();
    await input.evaluate(node => { node.value = '31.7'; node.dispatchEvent(new Event('input', { bubbles: true })); });
    await request('blackout', { blackout: true });
    await page.waitForFunction(() => window.ZargotaBattlemapUI.getState().presentation.blackout);
    assert.equal(await input.evaluate(node => node.isConnected && document.activeElement === node), true);
    assert.equal(await input.evaluate(node => node.value), '31.7');
    await input.evaluate(node => node.dispatchEvent(new Event('change', { bubbles: true })));
    await page.waitForFunction(() => window.ZargotaBattlemapUI.getState().project.grid.cellMm === 31.7);
    await idle();
  });

  await check('an AI proposal arriving during a local slider preview cancels that unsaved edit', async () => {
    const before = await request('state'), water = before.project.layers.find(layer => layer.type === 'water');
    const input = await page.$('[data-control="layer.opacity"]');
    await input.evaluate(node => { node.value = '.2'; node.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForFunction(() => !!window.ZargotaBattlemapUI.getInteractionState().project);
    const proposal = await request('preview', { expectedRevision: before.project.revision, visible: true, commands: [{ type: 'layer.update', id: water.id, patch: { params: { strength: .77 } } }] });
    await page.waitForSelector('#ai-banner.visible');
    await page.waitForFunction(() => !window.ZargotaBattlemapUI.getInteractionState().project && window.ZargotaBattlemapUI.getRenderedState().ready);
    await input.evaluate(node => node.dispatchEvent(new Event('change', { bubbles: true })));
    assert.equal((await request('state')).project.revision, before.project.revision);
    assert.equal((await request('state')).project.layers.find(layer => layer.id === water.id).opacity, water.opacity);
    assert.equal((await request('state')).preview.id, proposal.previewId);
    await page.locator('[data-action="cancel-preview"]').click(); await idle();
  });

  assert.deepEqual(errors, [], 'No uncaught page errors');
} catch (error) {
  results.push({ name: 'suite setup or teardown', passed: false, error: String(error.stack || error).split(service.token).join('[session]') });
} finally {
  const failed = results.filter(result => !result.passed);
  await fs.writeFile(path.join(output, 'results.json'), JSON.stringify({ results, pageErrors: errors }, null, 2));
  for (const failure of failed) console.error(failure.error);
  console.log(`Interaction checks: ${results.length - failed.length}/${results.length} passed. ${output}`);
  if (failed.length || errors.length) process.exitCode = 1;
  await browser?.close(); await service.close(); await fs.rm(dataDir, { recursive: true, force: true });
}
