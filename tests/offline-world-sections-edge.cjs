'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
let playwright;
try { playwright = require('playwright'); }
catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  playwright = require('/Users/merkov/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
}

const root = path.resolve(__dirname, '..');
const base = new URL(process.env.ZG_TEST_URL || 'http://127.0.0.1:8876/');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'Use a local test server');
const world = JSON.parse(fs.readFileSync(path.join(root, 'data.json'), 'utf8'));
assert.equal(fs.readFileSync(path.join(root, 'offline-world-sections.js'), 'utf8'),
  require('../offline-world-format.js')(world), 'Rebuild the file-mode snapshot after changing the catalog or atlas');
const codex = world.catalog.entries.filter(spell => spell.spellType === 'kodex');
const renamedSpell = 'Проверка сохранённого заклинания';
const renamedPlace = 'Проверка сохранённой локации';

async function openSections(page, edited = false) {
  await page.locator('#zg-data-loader-splash').waitFor({state:'hidden', timeout:45000});
  await page.evaluate(() => { ZargotaI18n.setLocale('ru'); showPage('catalog'); });
  await page.waitForFunction(n => document.querySelectorAll('#cards-grid .spell-card').length === n, world.catalog.entries.length);
  await page.locator('#filter-type-pills [data-val="kodex"]').click();
  assert.equal(await page.locator('#filter-count').innerText(), codex.length + ' из ' + world.catalog.entries.length);
  assert.equal(await page.locator('#cards-grid .spell-card').count(), codex.length);
  const spell = codex[0];
  await page.locator('#cards-grid .spell-card[data-id="' + spell.id + '"]').click();
  assert.equal(await page.locator('#detail-name').innerText(), edited ? renamedSpell : spell.name);

  await page.evaluate(() => { showPage('world'); setWorldTab('map'); });
  await page.locator('#world-map-canvas').waitFor({state:'visible'});
  await page.waitForFunction(() => worldMapImageAsset?.naturalWidth > 1 && worldCanvasReady && window.__worldBackgroundDraws > 0);
  const atlas = await page.evaluate(() => ({ count:worldAtlasState.objects.length, name:worldAtlasState.objects[0].name }));
  assert.equal(atlas.count, world.atlas.objects.length);
  if (edited) assert.equal(atlas.name, renamedPlace);
}

async function runScenario(browser, fileMode) {
  const context = await browser.newContext({ viewport:{width:1360,height:920}, serviceWorkers:'block' });
  try {
    await context.routeWebSocket(/.*/, socket => socket.close());
    await context.route(/^https?:/, route => {
      const url = new URL(route.request().url());
      return !fileMode && url.origin === base.origin && route.request().method() === 'GET'
        ? route.continue() : route.abort();
    });
    await context.addInitScript(() => {
      window.__worldBackgroundDraws = 0;
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function(...args) {
        const result = draw.apply(this, args);
        if (this.canvas.id === 'world-map-canvas') window.__worldBackgroundDraws++;
        return result;
      };
    });
    if (!fileMode) {
      await context.addInitScript(version => {
        if (sessionStorage.getItem('test-initialized')) return;
        sessionStorage.setItem('test-initialized','1');
        localStorage.setItem('zg_data_version', version);
        localStorage.setItem('grimoire_chars', JSON.stringify([{id:987654321, name:'Test hero'}]));
        localStorage.setItem('grimoire_v3', '{"entries":[]}');
        localStorage.setItem('grimoire_world_atlas_v5', '{"objects":[]}');
      }, world.version);
    }
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(fileMode ? pathToFileURL(path.join(root,'index.html')).href : base.href, {waitUntil:'domcontentloaded'});
    await openSections(page);
    if (!fileMode) {
      await page.evaluate(({id, spellName, placeName}) => {
        entries.find(entry => entry.id === id).name = spellName;
        save();
        worldAtlasState.objects[0].name = placeName;
        saveWorldAtlas();
      }, {id:codex[0].id, spellName:renamedSpell, placeName:renamedPlace});
      await page.reload({waitUntil:'domcontentloaded'});
      await openSections(page, true);
    }
    console.log(fileMode ? 'Edge file (network offline)' : 'Edge HTTP (partial cache, local edits, reload)',
      world.catalog.entries.length + ' spells, ' + codex.length + ' codex cards, ' + world.atlas.objects.length + ' map objects');
  } finally { await context.close(); }
}

(async function main() {
  const browser = await playwright.chromium.launch({channel:'msedge', headless:true});
  try {
    await runScenario(browser, true);
    await runScenario(browser, false);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
