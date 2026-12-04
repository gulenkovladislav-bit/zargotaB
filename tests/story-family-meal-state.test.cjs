const { test } = require('node:test');
const assert = require('node:assert/strict');
const meal = require('../story-family-meal-state.js');
const config = { id: 'dinner', shares: 6, ingredientIds: ['roots', 'eggs'], requiresFlag: 'lit', finishedFlag: 'prepared', emptyFlag: 'empty' };
const data = { storyItems: [{ itemId: 'roots', name: 'Roots' }] };
const make = () => ({ flags: { lit: true }, character: { hp: 8, inventoryItems: [
  { itemId: 'roots', qty: 1 }, { itemId: 'eggs', qty: 2 }, { itemId: 'shell', qty: 1 }, { itemId: 'toy', qty: 1 }
] } });
const allocation = { mother: 3, father: 2, self: 1 };
test('only actual eligible food is offered; inspecting it does not consume it', () => {
  const run = make(), before = structuredClone(run), offered = meal.ingredients(data, run, config);
  assert.deepEqual(offered.map(i => [i.itemId, i.qty]), [['roots', 1], ['eggs', 2]]);
  assert.equal(offered[0].name, 'Roots'); assert.deepEqual(run, before);
});
test('confirmation consumes food once, preserves health and non-food, and records exact shares', () => {
  const run = make(), offered = meal.ingredients(data, run, config);
  assert(meal.commit(data, run, config, offered, allocation));
  assert.deepEqual(run.character.inventoryItems.map(i => i.itemId), ['shell', 'toy']);
  assert.equal(run.character.hp, 8); assert(run.flags.prepared);
  assert.deepEqual(meal.record(run, config).allocation, allocation);
  const saved = JSON.parse(JSON.stringify(run));
  assert(!meal.commit(data, saved, config, offered, allocation)); assert.deepEqual(saved, run);
});
test('a stale tray is rejected atomically when the inventory changes', () => {
  const run = make(), offered = meal.ingredients(data, run, config);
  run.character.inventoryItems[0].qty = 2;
  const before = structuredClone(run);
  assert(!meal.commit(data, run, config, offered, allocation)); assert.deepEqual(run, before);
});
test('empty, unfinished, malformed and pre-stove allocation cannot consume anything', () => {
  for (const candidate of [{mother: 1, father: 1, self: 1}, {mother: -1, father: 6, self: 1}, {mother: 2.5, father: 2.5, self: 1}, null]) {
    const run = make(), before = structuredClone(run);
    assert(!meal.commit(data, run, config, meal.ingredients(data, run, config), candidate)); assert.deepEqual(run, before);
  }
  const run = make(); run.flags.lit = false;
  assert(!meal.commit(data, run, config, meal.ingredients(data, run, config), allocation));
  run.flags.lit = true; run.character.inventoryItems = [{ itemId: 'shell', qty: 1 }];
  assert(!meal.commit(data, run, config, [], allocation));
});
test('duplicate food stacks are counted and consumed together without touching the catalogue', () => {
  const run = make(); run.character.inventoryItems.push({ itemId: 'eggs', qty: 3 });
  const before = structuredClone(data), offered = meal.ingredients(data, run, config);
  assert.equal(offered.find(i => i.itemId === 'eggs').qty, 5);
  assert(meal.commit(data, run, config, offered, { mother: 6, father: 0, self: 0 }));
  assert.deepEqual(data, before); assert.equal(meal.record(run, config).ingredients[1].qty, 5);
});
test('explicit empty ending is persistent and cannot silently turn into a second dinner', () => {
  const run = make(); assert(!meal.leaveEmpty(data, run, config));
  run.character.inventoryItems = [{ itemId: 'shell', qty: 1 }];
  const before = structuredClone(run.character);
  assert(meal.leaveEmpty(data, run, config)); assert.deepEqual(run.character, before);
  assert.equal(meal.record(run, config).status, 'empty'); assert(run.flags.empty);
  run.character.inventoryItems.push({ itemId: 'eggs', qty: 1 });
  const saved = JSON.parse(JSON.stringify(run));
  assert(!meal.commit(data, saved, config, meal.ingredients(data, saved, config), allocation));
  assert(!meal.leaveEmpty(data, saved, config)); assert.deepEqual(saved, run);
});

const ROOTS = 'esteros-food-roots', EGGS = 'esteros-food-eggs', MUSSEL = 'esteros-food-mussel';
const WORMS = 'esteros-food-worms', BERRIES = 'esteros-martyuk-berries';
const soupConfig = { ...config, ingredientIds: [ROOTS, EGGS, MUSSEL, WORMS, BERRIES] };
const makeSoup = () => ({ flags: { lit: true }, resolve: { hope: 4, fatalism: 2 }, character: { hp: 8, inventoryItems: [
  { itemId: ROOTS, qty: 2 }, { itemId: EGGS, qty: 1 }, { itemId: EGGS, qty: 1 },
  { itemId: MUSSEL, qty: 1 }, { itemId: WORMS, qty: 3 }, { itemId: BERRIES, qty: 1 },
  { itemId: 'shell', qty: 1 }, { itemId: 'toy', qty: 1 }
] } });
const toppings = () => ({ mother: { [EGGS]: 2, [ROOTS]: 1 }, father: { [BERRIES]: 1, [MUSSEL]: 1 }, self: { [WORMS]: 2 } });

test('stock expands actual packages and combines duplicate stacks without inventing food', () => {
  const run = makeSoup(), before = structuredClone(run), raw = run.character.inventoryItems;
  assert.deepEqual(meal.toppingStock(raw), [
    { itemId: ROOTS, qty: 2 }, { itemId: EGGS, qty: 4 }, { itemId: MUSSEL, qty: 1 },
    { itemId: WORMS, qty: 3 }, { itemId: BERRIES, qty: 3 }
  ]);
  assert.deepEqual(meal.toppingStock([{ itemId: EGGS }, { itemId: BERRIES }]), [
    { itemId: EGGS, qty: 2 }, { itemId: BERRIES, qty: 3 }
  ]);
  assert.deepEqual(meal.toppingStock([{ itemId: 'unopened-shell', qty: 100 }]), []);
  assert.deepEqual(run, before);
});

test('each empty toppings map and each person have independent objects', () => {
  const first = meal.emptyToppings(), second = meal.emptyToppings();
  assert.deepEqual(first, { mother: {}, father: {}, self: {} });
  first.mother[EGGS] = 1;
  assert.deepEqual(first.father, {}); assert.deepEqual(first.self, {});
  assert.deepEqual(second, { mother: {}, father: {}, self: {} });
});

test('plain topping maps from another JavaScript realm remain valid', () => {
  const vm = require('node:vm');
  const tray = vm.runInNewContext('({ mother: {}, father: {}, self: {} })');
  tray.mother[EGGS] = 1;
  assert(meal.validToppings([{ itemId: EGGS, qty: 1 }], allocation, tray));
  assert.equal(meal.hungerLevel(1, tray.mother), 1);
});

test('toppings share one finite stock across people, including duplicate ingredient stacks', () => {
  const offered = [{ itemId: EGGS, qty: 1 }, { itemId: EGGS, qty: 2 }];
  const tray = { mother: { [EGGS]: 3 }, father: { [EGGS]: 3 }, self: {} };
  assert(meal.validToppings(offered, allocation, tray));
  tray.self[EGGS] = 1;
  assert(!meal.validToppings(offered, allocation, tray));
  tray.self[EGGS] = 0;
  assert(meal.validToppings(offered, allocation, tray));
  const noBroth = { mother: 6, father: 0, self: 0 };
  assert(!meal.validToppings(offered, noBroth, tray));
  tray.mother[EGGS] = 6; tray.father[EGGS] = 0;
  assert(meal.validToppings(offered, noBroth, tray));
});

test('malformed, foreign, fractional and nonfinite toppings are rejected atomically', () => {
  const bad = [null, [], {}, { mother: {}, father: {}, self: {}, guest: {} },
    { mother: [], father: {}, self: {} }, { mother: { foreign: 0 }, father: {}, self: {} },
    { mother: { [EGGS]: '1' }, father: {}, self: {} }];
  for (const qty of [-1, .5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    bad.push({ mother: { [EGGS]: qty }, father: {}, self: {} });
  }
  for (const tray of bad) {
    const run = makeSoup(), before = structuredClone(run), offered = meal.ingredients(data, run, soupConfig);
    assert(!meal.validToppings(offered, allocation, tray));
    assert(!meal.commit(data, run, soupConfig, offered, allocation, tray));
    assert.deepEqual(run, before);
  }
  const offered = [{ itemId: ROOTS, qty: 1 }];
  assert(!meal.validToppings(offered, allocation, { mother: { [EGGS]: 0 }, father: {}, self: {} }));
  assert(!meal.validToppings(offered, { ...allocation, guest: 0 }, meal.emptyToppings()));
});

test('invalid package sizes and overflowing stocks cannot create available pieces', () => {
  for (const qty of [0, -1, .5, NaN, Infinity, '2', Number.MAX_SAFE_INTEGER]) {
    const offered = [{ itemId: EGGS, qty }];
    assert.deepEqual(meal.toppingStock(offered), []);
    assert(!meal.validToppings(offered, allocation, meal.emptyToppings()));
  }
  const offered = [{ itemId: ROOTS, qty: Number.MAX_SAFE_INTEGER }, { itemId: ROOTS, qty: 1 }];
  assert.deepEqual(meal.toppingStock(offered), []);
  assert(!meal.validToppings(offered, allocation, meal.emptyToppings()));
  assert.deepEqual(meal.toppingStock(null), []);
});

test('hunger preview has exact 0/1/2/3 levels and the agreed ingredient weights', () => {
  assert.deepEqual([0, 1, 2, 3, 6].map(broth => meal.hungerLevel(broth, {})), [0, 1, 2, 3, 3]);
  assert.equal(meal.hungerLevel(1, { [EGGS]: 2 }), 2);
  assert.equal(meal.hungerLevel(1, { [EGGS]: 2, [BERRIES]: 2 }), 3);
  assert.equal(meal.hungerLevel(1, { [ROOTS]: 2 }), 2);
  assert.equal(meal.hungerLevel(1, { [MUSSEL]: 2 }), 2);
  assert.equal(meal.hungerLevel(1, { [WORMS]: 10 }), 2);
  assert.equal(meal.hungerLevel(0, { [WORMS]: 5, [BERRIES]: 1 }), 1);
  assert.equal(meal.hungerLevel(0, { [EGGS]: 1, [BERRIES]: 1 }), 1);
  assert.equal(meal.hungerLevel(1, { [ROOTS]: Number.MAX_SAFE_INTEGER }), 3);
  for (const invalid of [NaN, Infinity, -Infinity, -1, .5, '2']) {
    assert.equal(meal.hungerLevel(invalid, {}), 0);
    assert.equal(meal.hungerLevel(1, { [EGGS]: invalid }), 0);
  }
  assert.equal(meal.hungerLevel(1, null), 0);
  assert.equal(meal.hungerLevel(1, { foreign: 100 }), 0);
});

test('confirmed toppings are copied, leftovers recorded, inventory consumed once and hero stats unchanged', () => {
  const run = makeSoup(), offered = meal.ingredients(data, run, soupConfig), tray = toppings(), shares = { ...allocation };
  const oldResolve = structuredClone(run.resolve), oldData = structuredClone(data);
  assert(meal.commit(data, run, soupConfig, offered, shares, tray));
  const receipt = meal.record(run, soupConfig);
  assert.deepEqual(receipt.toppings, tray);
  assert.deepEqual(receipt.hungerLevels, { mother: 3, father: 2, self: 1 });
  assert.deepEqual(receipt.unservedToppings, { [ROOTS]: 1, [EGGS]: 2, [MUSSEL]: 0, [WORMS]: 1, [BERRIES]: 2 });
  assert.deepEqual(run.character.inventoryItems.map(i => i.itemId), ['shell', 'toy']);
  assert.equal(run.character.hp, 8); assert.deepEqual(run.resolve, oldResolve); assert.deepEqual(data, oldData);
  tray.mother[EGGS] = 99; shares.mother = 99; offered[0].qty = 99;
  assert.equal(receipt.toppings.mother[EGGS], 2); assert.equal(receipt.allocation.mother, 3);
  assert.equal(receipt.ingredients.find(i => i.itemId === ROOTS).qty, 2);
  const saved = structuredClone(run);
  assert(!meal.commit(data, run, soupConfig, offered, allocation, toppings()));
  assert.deepEqual(run, saved);
});

test('toppings do not weaken stale-inventory atomicity or allow food into an empty broth bowl', () => {
  const run = makeSoup(), offered = meal.ingredients(data, run, soupConfig);
  run.character.inventoryItems[0].qty += 1;
  let before = structuredClone(run);
  assert(!meal.commit(data, run, soupConfig, offered, allocation, toppings()));
  assert.deepEqual(run, before);
  const now = meal.ingredients(data, run, soupConfig), tray = meal.emptyToppings();
  tray.self[EGGS] = 1; before = structuredClone(run);
  assert(!meal.commit(data, run, soupConfig, now, { mother: 6, father: 0, self: 0 }, tray));
  assert.deepEqual(run, before);
});

test('omitting toppings preserves the legacy receipt, including explicit undefined', () => {
  for (const useUndefined of [false, true]) {
    const run = makeSoup(), offered = meal.ingredients(data, run, soupConfig);
    const args = [data, run, soupConfig, offered, allocation];
    if (useUndefined) args.push(undefined);
    assert(meal.commit(...args));
    assert.deepEqual(Object.keys(meal.record(run, soupConfig)).sort(), ['allocation', 'ingredients', 'shares', 'status']);
  }
  const run = makeSoup(), before = structuredClone(run);
  assert(!meal.commit(data, run, soupConfig, meal.ingredients(data, run, soupConfig), allocation, null));
  assert.deepEqual(run, before);
});
