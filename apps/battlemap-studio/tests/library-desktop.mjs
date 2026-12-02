import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp, mkdir, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const require = createRequire(import.meta.url);
const {_electron} = require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packaged = process.argv[2];
const executablePath = packaged ? path.join(path.resolve(packaged), 'Contents/MacOS/Electron') : require('electron');
const profile = await mkdtemp(path.join(tmpdir(), 'zargota-library-desktop-'));
const output = path.join(root, 'test-results', 'library');
await mkdir(output, {recursive:true});
const env = {...process.env, ZARGOTA_BATTLEMAP_DATA:profile};
delete env.ELECTRON_RUN_AS_NODE;
const errors = [];
let app, page, conn;

async function openApp() {
  app = await _electron.launch({executablePath, args:packaged ? [] : [root], env});
  page = await findWindow('editor');
  page.setDefaultTimeout(25000);
  page.on('pageerror', error => errors.push(error.message));
  await page.waitForFunction(() => window.ZargotaBattlemapUI?.getState().libraryRevision >= 1);
  conn = JSON.parse(await readFile(path.join(profile, 'connection.json'), 'utf8'));
}
async function findWindow(mode) {
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    const match = app.windows().find(win => win.url().includes('mode=' + mode));
    if (match) return match;
    await delay(60);
  }
  throw new Error('Missing window: ' + mode);
}
async function api(route, body) {
  const response = await fetch(conn.baseUrl + '/api/' + route, {
    method:body ? 'POST' : 'GET', headers:{Authorization:'Bearer ' + conn.token, 'Content-Type':'application/json'},
    body:body ? JSON.stringify(body) : undefined
  });
  const result = await response.json();
  assert.ok(response.ok, result.error?.message);
  return result;
}
const libraryButton = key => page.locator('[data-library-action="' + key + '"]');
const dialog = () => page.locator('#map-library');
const form = () => page.locator('#library-form-dialog');
async function submitForm() {
  await form().locator('[data-library-confirm]').click();
  await form().waitFor({state:'hidden'});
}
async function show(stage) {
  await page.locator('[data-library-present="' + stage.id + '"]').click();
  const player = await findWindow('player');
  await player.waitForFunction(id => {
    const ui = window.ZargotaBattlemapUI;
    const state = ui?.getState();
    return state?.presentation.librarySource?.variantId === id && ui.getRenderedState().ready &&
      ui.getRenderedState().sequence >= state.sequence;
  }, stage.id);
  return player;
}
async function sampleWindow(player) {
  const handle = await app.browserWindow(player);
  try {
    return await handle.evaluate(async win => {
      const image = (await win.webContents.capturePage()).resize({width:48,height:48});
      return Array.from(image.toBitmap());
    });
  } finally { await handle.dispose(); }
}
try {
  await openApp();
  const initial = await api('library');
  assert.equal(initial.maps.length, 1);
  const spit = initial.maps[0];
  assert.deepEqual(spit.variants.map(v => v.name), ['День у маяка','После пира','Сумерки','Ночь']);
  await page.locator('[data-action="demo"]').click();
  await page.waitForFunction(() => window.ZargotaBattlemapUI.getState().project.asset);
  const draft = (await api('state')).project;
  await page.locator('[data-action="library"]').click();
  await dialog().waitFor({state:'visible'});
  let previousPlayer, firstPixels, lastPixels;
  for (const stage of spit.variants) {
    const player = await show(stage);
    if (previousPlayer) assert.equal(player, previousPlayer);
    previousPlayer = player;
    const state = await api('state');
    assert.deepEqual(state.project, draft);
    assert.equal(state.presentation.project.asset.id, stage.asset.id);
    assert.equal(await player.locator('button, input:visible, dialog[open]').count(), 0);
    const pixels = await sampleWindow(player);
    if (!firstPixels) firstPixels = pixels;
    lastPixels = pixels;
  }
  const difference = lastPixels.reduce((sum, value, i) => sum + Math.abs(value - firstPixels[i]), 0) / lastPixels.length;
  assert.ok(difference > 4, 'Day and night should visibly differ on the player canvas');
  const displayed = (await api('state')).presentation;

  await libraryButton('create').click();
  await form().locator('[name="name"]').fill('Лесной брод');
  await form().locator('[name="caption"]').fill('Ручей и лесная переправа');
  await form().locator('[name="variantName"]').fill('У ручья');
  await submitForm();
  const woodland = (await api('library')).maps.find(m => m.id !== spit.id);
  assert.equal(woodland.variants[0].name, 'У ручья');

  await libraryButton('add').click();
  await form().locator('[name="name"]').fill('После дождя');
  await submitForm();
  await libraryButton('up').click();
  await page.waitForFunction(() => document.querySelector('.library-stage-text strong')?.textContent === 'После дождя');
  const catalog = await api('library');
  assert.deepEqual(catalog.maps.find(m => m.id === woodland.id).variants.map(v => v.name), ['После дождя', 'У ручья']);
  assert.deepEqual((await api('state')).presentation, displayed);
  // Cues follow the actual player even while the master is browsing another card.
  const livePrevious=page.locator('[data-library-step="live-previous"]');
  const liveNext=page.locator('[data-library-step="live-next"]');
  const waitStage=id=>page.waitForFunction(id=>window.ZargotaBattlemapUI.getState().presentation?.librarySource?.variantId===id,id);
  assert.equal(await liveNext.getAttribute('aria-disabled'),'true');
  await livePrevious.click();await waitStage(spit.variants[2].id);
  assert.equal(await page.locator('[data-library-map][aria-pressed="true"]').getAttribute('data-library-map'),woodland.id);
  assert.ok(await livePrevious.evaluate(button=>button.matches(':focus')));
  await livePrevious.press('Enter');await waitStage(spit.variants[1].id);
  await liveNext.click();await waitStage(spit.variants[2].id);
  await liveNext.press('Enter');await waitStage(spit.variants[3].id);
  assert.equal(await liveNext.getAttribute('aria-disabled'),'true');
  const resumed = (await api('state')).presentation;
  assert.notEqual(resumed.fog.id,displayed.fog.id);
  assert.deepEqual(resumed,{...displayed,fog:{...displayed.fog,id:resumed.fog.id}});
  assert.deepEqual((await api('state')).project,draft);
  await api('blackout',{blackout:true});
  await page.waitForFunction(()=>document.querySelector('[data-library-step="live-previous"]')?.getAttribute('aria-disabled')==='true');
  await api('blackout',{blackout:false});
  await page.locator('[data-library-map="' + spit.id + '"]').click();
  await page.locator('[data-library-stage="' + spit.variants[2].id + '"]').click();
  await libraryButton('inspect').click();
  const artwork=page.locator('#library-image-dialog'), full=artwork.locator('.library-full-image');
  await artwork.waitFor({state:'visible'});
  assert.ok((await full.getAttribute('src')).includes(spit.variants[2].asset.id));
  await page.keyboard.press('ArrowLeft');
  await full.evaluate(img=>img.decode());
  assert.equal(await artwork.locator('h2').innerText(),spit.variants[1].name);
  assert.equal(await full.evaluate(img=>getComputedStyle(img).objectFit),'contain');
  assert.deepEqual((await api('state')).presentation,resumed);
  await artwork.screenshot({path:path.join(output,'full-stage-preview.png')});
  await page.keyboard.press('Escape');await artwork.waitFor({state:'hidden'});
  assert.ok(await libraryButton('inspect').evaluate(button=>button.matches(':focus')));
  await page.locator('[data-library-stage="' + spit.variants[2].id + '"]').click();
  await dialog().locator('img:visible').evaluateAll(images => Promise.all(images.map(img => img.decode())));
  await dialog().screenshot({path:path.join(output, 'storm-spit-ru.png')});

  await libraryButton('close').click();
  await page.locator('[data-locale="uk"]').click();
  await page.locator('[data-action="library"]').click();
  assert.equal(await page.locator('#library-title').innerText(), 'Бібліотека мап');
  await app.close(); app = null;

  await openApp();
  assert.deepEqual(await api('library'), catalog);
  const after = await api('state');
  assert.deepEqual(after.project, draft);
  await page.locator('[data-action="library"]').click();
  await page.locator('[data-library-map="' + spit.id + '"]').click();
  await page.locator('[data-library-stage="' + spit.variants[2].id + '"]').click();
  await libraryButton('open').click();
  await dialog().waitFor({state:'hidden'});
  const opened = await api('state');
  assert.equal(opened.project.asset.id, spit.variants[2].asset.id);
  assert.equal(opened.presentation.project, null);
  await page.locator('[data-action="undo"]').click();
  await page.waitForFunction(id => window.ZargotaBattlemapUI.getState().project.id === id, draft.id);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({packaged:!!packaged, stages:4, persistentCards:catalog.maps.length, dayNightPixelDifference:difference.toFixed(1), screenshot:path.join(output,'storm-spit-ru.png')}));
} catch (error) {
  const message = String(error.stack || error);
  console.error(conn?.token ? message.split(conn.token).join('[session]') : message);
  process.exitCode = 1;
} finally {
  if (app) await app.close();
  await rm(profile, {recursive:true,force:true});
}
