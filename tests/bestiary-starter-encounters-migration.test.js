const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const html = read('index.html');
const seed = JSON.parse(read('data.json')).beasts;
const clone = value => JSON.parse(JSON.stringify(value));
const cat = '1775678137839.2095';
const dog = '1775678137839.249';
const rat = '1775678137839.942';
const ids = [cat, dog, rat];
const backups = new Map();
let locale = 'ru';
const context = vm.createContext({
  window: {
    ZargotaI18n: { getLocale: () => locale },
    ZargotaI18nBestiaryUk: require('../zargota-i18n-bestiary-uk.js')
  },
  localStorage: {
    getItem: key => backups.get(key) ?? null,
    setItem: (key, value) => backups.set(key, value)
  }
});

function loadInline(start, end) {
  const from = html.indexOf(start);
  const to = html.indexOf(end, from);
  assert(from >= 0 && to > from, start);
  vm.runInContext(html.slice(from, to), context);
}

const moduleTag = html.indexOf('<script src="bestiary-starter-encounters.js?');
assert(moduleTag >= 0 && moduleTag < html.indexOf('window.zgData ='), 'load encounter data before catalog initialization');
vm.runInContext(read('bestiary-starter-encounters.js'), context);
loadInline('var ZG_BESTIARY_DESIGN_REVISION', 'function beastEntrySkipAttr(');
loadInline('var ZG_STARTER_BEAST_ORIGINAL_FIELDS', 'function saveBeasts()');

const packet = context.window.ZargotaStarterEncounters;
assert.deepEqual(Object.keys(packet.patches).sort(), ids.slice().sort());
const previous = context.ZG_BESTIARY_DESIGN_PATCHES;
function source(id) {
  return clone(seed.find(entry => String(entry.id) === id));
}
function migrate(...beasts) {
  context.beasts = beasts;
  return context.applyBestiaryDesignRevisions();
}

for (const id of ids) {
  const fresh = source(id);
  const old = Object.assign(source(id), clone(previous[id]));
  assert(migrate(fresh, old));
  assert.deepEqual(clone(fresh), clone(old), 'pristine seed and previous redesign must converge');
  assert.equal(fresh.starterEncounterRevision, packet.revision);
  const expected = Object.assign({}, clone(previous[id]), clone(packet.patches[id]));
  if (expected.portrait) expected.portrait = expected.portrait.to;
  for (const [key, value] of Object.entries(expected)) assert.deepEqual(clone(fresh[key]), value, key);
  const backupKey = 'zargota_beast_backup_' + id + '_before_' + packet.revision;
  assert.deepEqual(JSON.parse(backups.get(backupKey)), source(id));
  assert(!migrate(fresh, old), 'opening or importing an updated catalog again is a no-op');
  const name = fresh.attacks[0].name;
  fresh.attacks[0].name = 'Мой приём';
  assert(!migrate(fresh));
  assert.equal(fresh.attacks[0].name, 'Мой приём');
  assert.equal(old.attacks[0].name, name);
  assert.equal(packet.patches[id].attacks[0].name, name);
  assert.deepEqual(JSON.parse(backups.get(backupKey)), source(id));
  locale = 'ru';
  assert.equal(context.beastEntryText(old, name), name);
  locale = 'uk';
  assert.equal(context.beastEntryText(old, name), packet.translations[name]);
  assert.equal(context.beastEntryText(old, old.variants), packet.translations[old.variants]);
  assert.equal(context.beastEntryText(old, 'Текст мастера'), 'Текст мастера');
}

const customMove = {name: 'Особый наскок', desc: 'Домашнее правило'};
for (const versioned of [false, true]) {
  const custom = source(cat);
  if (versioned) Object.assign(custom, clone(previous[cat]));
  const oldAttacks = clone(custom.attacks);
  const oldVariants = custom.variants;
  Object.assign(custom, {
    name: 'Кот мастера', family: 'Старая семья', type: 'my-type', hp: 42,
    traits: [customMove], behavior: 'Ждёт звонка.',
    portrait: 'images/custom-cat.png', loot: [{name: 'Старый ключ'}]
  });
  assert(migrate(custom));
  assert.equal(custom.hp, 42);
  assert.equal(custom.name, 'Кот мастера');
  assert.equal(custom.family, 'Старая семья');
  assert.equal(custom.type, 'my-type');
  assert.deepEqual(custom.traits, [customMove]);
  assert.deepEqual(custom.attacks, oldAttacks, 'attacks must not start requiring a missing GM-edited trait');
  assert.equal(custom.variants, oldVariants);
  assert.equal(custom.behavior, 'Ждёт звонка.');
  assert.equal(custom.portrait, 'images/custom-cat.png');
  assert.deepEqual(custom.loot, [{name: 'Старый ключ'}]);
}

const appended = Object.assign(source(dog), clone(previous[dog]));
appended.traits.push(customMove);
assert(migrate(appended));
assert.deepEqual(clone(appended.traits), [...clone(packet.patches[dog].traits), customMove]);
assert.deepEqual(clone(appended.attacks), clone(packet.patches[dog].attacks));
const collision = Object.assign(source(dog), clone(previous[dog]));
collision.traits.push({name: packet.patches[dog].traits[0].name, desc: 'Версия мастера'});
const oldTraits = clone(collision.traits);
assert(migrate(collision));
assert.deepEqual(collision.traits, oldTraits);

const cropped = Object.assign(source(cat), {portraitFocusY: 27});
assert(migrate(cropped));
assert.equal(cropped.portrait, packet.patches[cat].portrait.from);
assert.equal(cropped.portraitFocusY, 27);
const removed = Object.assign(source(rat), clone(previous[rat]), {attacks: [], variants: ''});
assert(migrate(removed));
assert.deepEqual(removed.attacks, []);
assert.equal(removed.variants, '');
const other = Object.assign(source(cat), {id: 'gm-cat'});
const future = Object.assign(source(cat), {designRevision: 'future-redesign'});
const before = clone([other, future]);
assert(!migrate(other, future));
assert.deepEqual([other, future], before);

console.log('Starter encounter seeds, migrations, local edits and both locales: OK');
