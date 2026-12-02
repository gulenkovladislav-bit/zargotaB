'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const storage = html.slice(html.indexOf("const zgCatalogKey ="), html.indexOf('//  UTILS', html.indexOf("const zgCatalogKey =")));
const published = JSON.parse(fs.readFileSync(path.join(root, 'data.json'), 'utf8')).catalog;
const later = {entries:[{id:'new-seed', name:'Новый приём'}], customSchools:{kodex:[], folio:[], obrad:[]}};
const custom = {entries:[{id:'home', name:'Мой выпад'}], customSchools:{kodex:['Моя школа'], folio:[], obrad:[]}};
const settle = () => new Promise(resolve => setImmediate(resolve));

function boot(raw, {mirror=null, blockCatalogWrite=false, publishedCache=null}={}) {
  const cache = new Map();
  if (raw !== null) cache.set('grimoire_v3', raw);
  const harness = {
    window:{ZGOfflineWorldSections:{catalog:published}, zgReadPublishedWorldSnapshot:()=>publishedCache},
    localStorage:{
      getItem:key=>cache.get(key) ?? null,
      setItem:(key,value)=>{
        if (blockCatalogWrite && key === 'grimoire_v3') throw Error('quota');
        cache.set(key,value);
      }
    },
    document:{getElementById:()=>null},
    mirror
  };
  vm.createContext(harness);
  vm.runInContext("let entries=[], customSchools={};\n"+storage+
    "\nzgCatalogMirror = async function(method, packet){if(method==='write'){mirror=packet;return true;}return mirror;};\nload();",harness);
  return {run:code=>vm.runInContext(code,harness), harness, cache};
}

(async () => {
  const ready=boot(null);
  assert.equal(ready.run('entries.length'),116);
  assert.equal(ready.run("entries.filter(s=>s.spellType==='kodex').length"),34);
  await settle();
  assert.equal(JSON.parse(ready.cache.get('grimoire_v3')).catalogSource,'published');

  const corrupt=boot('{invalid!');
  assert.equal(corrupt.run('entries.length'),116);
  await settle();
  assert.equal(corrupt.cache.get('grimoire_catalog_before_recovery'),'{invalid!');

  const publishedCache=boot(null,{publishedCache:{catalog:later}});
  assert.equal(publishedCache.run('entries[0].id'),'new-seed');
  const updated=boot(JSON.stringify(published));
  updated.harness.later=later;
  updated.run('zgAcceptPublishedCatalog(later)');
  assert.equal(updated.run('entries[0].id'),'new-seed');

  for (const valid of [custom, custom.entries]) {
    const edited=boot(JSON.stringify(valid));
    edited.harness.later=later;
    edited.run('zgAcceptPublishedCatalog(later)');
    assert.equal(edited.run('entries[0].id'),'home');
  }
  const empty=boot(JSON.stringify({entries:[]}));
  assert.equal(empty.run('entries.length'),116);
  empty.run('entries=[]; save({allowEmpty:true});');
  await settle();
  const intentionallyEmpty=boot(empty.cache.get('grimoire_v3'));
  intentionallyEmpty.harness.later=later;
  intentionallyEmpty.run('zgAcceptPublishedCatalog(later)');
  assert.equal(intentionallyEmpty.run('entries.length'),0);

  const quota=boot(JSON.stringify({entries:[]}),{blockCatalogWrite:true});
  quota.harness.custom=custom;
  quota.run('entries=custom.entries; customSchools=custom.customSchools; save();');
  await settle();
  const retry=boot(quota.cache.get('grimoire_v3'),{mirror:quota.harness.mirror,blockCatalogWrite:true});
  retry.harness.later=later;
  retry.run('zgAcceptPublishedCatalog(later)');
  await settle();
  assert.equal(retry.run('entries[0].id'),'home');
  assert.equal(retry.run('customSchools.kodex[0]'),'Моя школа');

  // An in-flight restore cannot undo an edit the user just made.
  const stale=boot(null,{mirror:quota.harness.mirror});
  stale.run("entries=[{id:'last-write'}]; save();");
  await settle();
  assert.equal(stale.run('entries[0].id'),'last-write');
  console.log('Spell catalog recovery and authored saves: OK');
})().catch(error=>{console.error(error);process.exitCode=1});
