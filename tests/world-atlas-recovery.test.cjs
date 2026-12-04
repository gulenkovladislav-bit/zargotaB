const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const bundled = JSON.parse(fs.readFileSync(path.join(root, 'data.json'), 'utf8')).atlas;
const original = JSON.stringify(bundled);
const key = 'grimoire_world_atlas_v5';

function block(start, end) {
  const a = html.indexOf(start);
  const b = html.indexOf(end, a + start.length);
  assert.ok(a !== -1 && b !== -1, start);
  return html.slice(a, b);
}

function page({local, cached, quota = false} = {}) {
  const store = new Map(local == null ? [] : [[key, typeof local === 'string' ? local : JSON.stringify(local)]]);
  const messages = [];
  const ctx = vm.createContext({
    window: {ZGOfflineWorldSections: {atlas: bundled}, zgReadPublishedWorldSnapshot: () => cached && {atlas: cached}},
    localStorage: {getItem: k => store.get(k) ?? null, setItem(k, v) { if (quota) throw Error('quota'); store.set(k,v); }},
    showToast: message => messages.push(message),
    WORLD_ATLAS_STORAGE_KEY: key,
    createWorldLayerState: () => [],
    worldAtlasLoaded: false,
    worldAtlasUnsaved: false,
    worldAtlasPublishedInMemory: null,
    checkpointWorldHistory() {}
  });
  vm.runInContext(block('function createEmptyWorldAtlasState()', 'function loadWorldCustomOptions()') +
    block('function saveWorldAtlas()', '// ── Хранение изображения карты') +
    block('function mutateWorldAtlas(', 'function makeWorldObjectId()'), ctx);
  ctx.loadWorldAtlas();
  return {ctx, store, messages};
}

const raw = page();
assert.equal(raw.ctx.worldAtlasState.objects.length, bundled.objects.length);
assert.equal(raw.store.size, 0, 'file-mode viewing does not write over storage');
raw.ctx.worldAtlasState.objects[0].name = 'Changed in RAM';
assert.equal(JSON.stringify(bundled), original);

const own = {layers:[{id:'zones', visible:false}], objects:[{id:'my-place', name:'Остров мастера'}], factions:[]};
const authored = page({local: own});
authored.ctx.zgAcceptPublishedAtlas(bundled);
assert.deepEqual(JSON.parse(authored.store.get(key)), own);
assert.equal(authored.ctx.worldAtlasState.layers[0].visible, false);

const tailored = {layers:[{id:'zones', visible:false}], factions:[{id:'guild', name:'Гильдия'}], objects:[]};
const legacy = page({local: tailored, cached: own});
assert.equal(legacy.ctx.worldAtlasState.objects[0].id, 'my-place');
assert.equal(legacy.ctx.worldAtlasState.layers[0].visible, false);
assert.equal(legacy.ctx.worldAtlasState.factions[0].name, 'Гильдия');

const corrupt = page({local: 'broken json'});
corrupt.ctx.zgAcceptPublishedAtlas(bundled);
assert.equal(corrupt.store.get(key), 'broken json');
assert.equal(corrupt.ctx.worldAtlasState.objects.length, bundled.objects.length);

const fresh = page({local: bundled, cached: bundled});
fresh.ctx.zgAcceptPublishedAtlas(own);
fresh.ctx.loadWorldAtlas();
assert.equal(fresh.ctx.worldAtlasState.objects[0].id, 'my-place');

const cleared = page({local: own});
cleared.ctx.mutateWorldAtlas(state => { state.objects = []; }, {render:false});
cleared.ctx.zgAcceptPublishedAtlas(bundled);
cleared.ctx.loadWorldAtlas();
assert.equal(cleared.ctx.worldAtlasState.objects.length, 0);
assert.equal(JSON.parse(cleared.store.get(key)).objectsCleared, true);

const full = page({local: own, quota: true});
full.ctx.worldAtlasState.objects[0].name = 'New field notes';
assert.equal(full.ctx.saveWorldAtlas(), false);
full.ctx.zgAcceptPublishedAtlas(bundled);
full.ctx.loadWorldAtlas();
assert.equal(full.ctx.worldAtlasState.objects[0].name, 'New field notes');
assert.deepEqual(JSON.parse(full.store.get(key)), own);
assert.ok(full.messages.length);

const button = {};
const status = {};
const intro = vm.createContext({document: {getElementById: id => id === 'world-intro-status' ? status : button},
  window: {},worldMapLoadState:'loading'});
button.style = {};
vm.runInContext(block('function updateWorldIntroOpenBtn()', 'function dismissWorldIntro()'), intro);
intro.updateWorldIntroOpenBtn();
assert.equal(button.disabled,true);
intro.worldMapLoadState = 'ready';
intro.updateWorldIntroOpenBtn();
assert.equal(button.disabled,false, 'a decoded bundled map is openable without any local image');
console.log('World atlas recovery, local edits, published versions, quota, explicit clear and image readiness: OK');
