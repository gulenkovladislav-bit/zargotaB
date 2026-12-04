'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let playwright;
try { playwright = require('playwright'); }
catch (err) {
  if (err.code !== 'MODULE_NOT_FOUND') throw err;
  playwright = require('/Users/merkov/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
}

const root = path.resolve(__dirname, '..');
const world = JSON.parse(fs.readFileSync(path.join(root, 'data.json')));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json')));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
function source(start, end) {
  const a = html.indexOf(start), b = html.indexOf(end, a);
  assert.ok(a >= 0 && b > a);
  return html.slice(a, b);
}
const roadId = Object.keys(world.referenceUpdate.previous.atlas)[0];
const oldFields = world.referenceUpdate.previous.atlas[roadId];
const newRoad = world.atlas.objects.find(row => row.id === roadId);
const oldAtlas = structuredClone(world.atlas);
const road = oldAtlas.objects.find(row => row.id === roadId);
road.geometry = Object.assign({}, road.geometry, oldFields.geometry);
Object.assign(road.meta, oldFields.meta);
const newArticle = 'enc_eliana_veir';
const oldEnc = structuredClone(world.encyclopedia);
oldEnc.entries = oldEnc.entries.filter(row => row.id !== newArticle);
oldEnc.entries.find(row => row.id === 'e11').details = 'Рукописная заметка';
const code = [
  "var worldAtlasUnsaved = false, worldAtlasPublishedInMemory = null, WORLD_ATLAS_STORAGE_KEY = 'grimoire_world_atlas_v5';",
  "let entries = [], customSchools = {};",
  source('const zgCatalogKey =', '//  UTILS'),
  source('function readStoredWorldAtlas()', 'function loadWorldAtlas()'),
  source('window.zgData = (function()', '//  LOADER UI')
].join('\n');

async function run(browser, mode) {
  const ctx = await browser.newContext();
  try {
    const page = await ctx.newPage();
    const dataRequests = [];
    await ctx.route('http://127.0.0.1/**', async route => {
      const u = new URL(route.request().url());
      if (u.pathname === '/data.json') {
        dataRequests.push(u.searchParams.get('v'));
        return route.fulfill({json: world});
      }
      if (u.pathname === '/manifest.json') return route.fulfill({json: manifest});
      return route.fulfill({contentType:'text/html', body:'<!DOCTYPE html><title>Reference update test</title>'});
    });
    await page.goto('http://127.0.0.1/');
    if (mode !== 'fresh') {
      const atlas = structuredClone(oldAtlas);
      atlas.objects[0].name = 'Правка мастера';
      atlas.objects.find(row => row.id === roadId).meta.description = 'Мой тракт';
      await page.evaluate(async ({mode, atlas, enc, version}) => {
        if (mode === 'existing') localStorage.setItem('zg_data_version', version);
        localStorage.setItem('grimoire_world_atlas_v5', JSON.stringify(atlas));
        localStorage.setItem('grimoire_enc_v1', JSON.stringify(enc));
        localStorage.setItem('grimoire_v3', JSON.stringify({entries:[{id:'my-spell'}]}));
        localStorage.setItem('grimoire_chars','["hero"]');
        localStorage.setItem('zargota_episodes_v1','{"id":"campaign"}');
        await new Promise((resolve,reject) => {
          const db=indexedDB.open('zargota_beasts',1);
          db.onupgradeneeded=()=>db.result.createObjectStore('data');
          db.onsuccess=()=>{
            const tx=db.result.transaction('data','readwrite');
            tx.objectStore('data').put('my-bestiary','beasts_data');
            tx.oncomplete=()=>{db.result.close();resolve();};
            tx.onabort=()=>reject(tx.error);
          };
        });
      }, {mode, atlas, enc:oldEnc, version:manifest.version});
    }
    await page.addScriptTag({content:code});
    const getState = () => page.evaluate(async () => {
      await new Promise(resolve => zgData.start(resolve));
      const beasts = await new Promise(resolve => {
        const db=indexedDB.open('zargota_beasts',1);
        db.onupgradeneeded=()=>db.result.createObjectStore('data');
        db.onsuccess=()=>{
          const get=db.result.transaction('data').objectStore('data').get('beasts_data');
          get.onsuccess=()=>{db.result.close();resolve(get.result);};
        };
      });
      return {atlas:JSON.parse(localStorage.getItem('grimoire_world_atlas_v5')),
        enc:JSON.parse(localStorage.getItem('grimoire_enc_v1')), spells:entries.map(row=>row.id),
        beasts, beastsLocal:localStorage.getItem('grimoire_beasts'), heroes:localStorage.getItem('grimoire_chars'),
        episodes:localStorage.getItem('zargota_episodes_v1'), revision:localStorage.getItem('zg_world_reference_revision_v1')};
    });
    const state = await getState();
    assert.equal(state.revision, manifest.referenceRevision);
    assert.equal(state.enc.entries.length, world.encyclopedia.entries.length);
    assert.equal(state.atlas.objects.length, world.atlas.objects.length);
    const received = state.atlas.objects.find(row => row.id === roadId);
    assert.deepEqual(received.geometry, newRoad.geometry);
    if (mode === 'fresh') {
      assert.equal(state.spells.length,116);
      assert.equal(JSON.parse(state.beasts).beasts.length, world.beasts.length);
      assert.equal(received.meta.description, newRoad.meta.description);
    } else {
      assert.equal(state.atlas.objects[0].name,'Правка мастера');
      assert.equal(received.meta.description,'Мой тракт');
      assert.equal(state.enc.entries.find(row=>row.id==='e11').details,'Рукописная заметка');
      assert.equal(state.beasts,'my-bestiary');
      assert.equal(state.beastsLocal,null);
      assert.deepEqual(state.spells,['my-spell']);
      assert.equal(state.heroes,'["hero"]');
      assert.equal(state.episodes,'{"id":"campaign"}');
    }
    await getState();
    assert.deepEqual(dataRequests,[manifest.referenceRevision]);
  } finally { await ctx.close(); }
}

(async () => {
  const browser = await playwright.chromium.launch({channel:'msedge', headless:true});
  try {
    for (const mode of ['fresh','existing','version-lost']) await run(browser,mode);
    console.log('Edge: fresh world, selective reference migration, partial cache, IDB-only author data and repeat load passed');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
