'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {test} = require('node:test');
const vm = require('node:vm');

const root = join(__dirname, '..');
const storageKey = 'zg-gm-ability-templates-v1:master';
const mapKey = 'document:ebg-map-v1';

function openLibrary(store) {
  const window = {ZargotaPersistentCharacters: {tableIdentity: () => ({uid: 'master', role: 'admin'})}};
  const localStorage = {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
  };
  const context = vm.createContext({window, localStorage, document: {readyState: 'loading', addEventListener() {}}});
  for (const filename of ['gm-campaign-seeds.js', 'gm-status-library.js']) {
    vm.runInContext(readFileSync(join(root, filename), 'utf8'), context, {filename});
  }
  return window.ZargotaGmStatusLibrary.preparationState().templates;
}

const personKeys = rows => Array.from(rows.filter(row => row._special === 'person'), row => row.key);

for (const revision of ['people-oil-v1', 'people-oil-v2']) {
  test('published ' + revision + ' keeps deleted contacts and edited portraits when adding the map', () => {
    const customPortrait = 'images/my-portrait.webp';
    const edited = {key: 'person:ebg-pluviy', _special: 'person', label: 'Моя подпись', iconPath: customPortrait,
      ability: {name: 'Плувий', description: 'Заметка мастера', iconAsset: customPortrait}};
    const personal = {key: 'person:my-npc', _special: 'person', label: 'My NPC', ability: {name: 'My NPC'}};
    const store = new Map([[storageKey, JSON.stringify([edited, personal])], [storageKey + ':' + revision, '1']]);
    const rows = openLibrary(store);
    assert.deepEqual(personKeys(rows), [edited.key, personal.key]);
    const current = rows.find(row => row.key === edited.key);
    assert.equal(current.ability.description, edited.ability.description);
    assert.equal(current.label, edited.label);
    assert.equal(current.iconPath, customPortrait);
    assert.equal(current.ability.iconAsset, customPortrait);
    assert.equal(rows.filter(row => row.key === mapKey).length, 1);
    assert.equal(JSON.stringify(openLibrary(store)), JSON.stringify(rows));
  });
}

test('fresh library receives the campaign contacts and map exactly once', () => {
  const store = new Map();
  const rows = openLibrary(store);
  const people = personKeys(rows);
  assert.equal(people.length, 12);
  assert.equal(new Set(people).size, people.length);
  assert.ok(rows.some(row => row.key === mapKey));
  store.set(storageKey, JSON.stringify(rows.filter(row => row.key !== 'person:ebg-trakeld')));
  assert.ok(!openLibrary(store).some(row => row.key === 'person:ebg-trakeld'));
});
