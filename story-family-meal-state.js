(function (w) {
  'use strict';
  const copy = value => JSON.parse(JSON.stringify(value));
  const count = item => Number.isSafeInteger(Number(item.qty ?? 1)) && Number(item.qty ?? 1) > 0 ? Number(item.qty ?? 1) : 0;
  const people = ['mother', 'father', 'self'];
  // Hunger units are twentieths, avoiding floating-point errors at floor boundaries.
  const toppingRules = Object.freeze({
    'esteros-food-roots': { pieces: 1, hunger: 10 },
    'esteros-food-eggs': { pieces: 2, hunger: 15 },
    'esteros-food-mussel': { pieces: 1, hunger: 10 },
    'esteros-food-worms': { pieces: 1, hunger: 3 },
    'esteros-martyuk-berries': { pieces: 3, hunger: 5 }
  });
  const isRecord = value => value !== null && typeof value === 'object' &&
    Object.prototype.toString.call(value) === '[object Object]';
  const quantity = value => Number.isSafeInteger(value) && value >= 0;
  function stockInfo(ingredients) {
    const stock = new Map();
    if (!Array.isArray(ingredients)) return { valid: false, stock };
    for (const item of ingredients) {
      if (!item || typeof item.itemId !== 'string') return { valid: false, stock };
      const rule = Object.hasOwn(toppingRules, item.itemId) && toppingRules[item.itemId];
      if (!rule) continue;
      const packages = item.qty ?? 1;
      if (!quantity(packages) || !packages) return { valid: false, stock };
      const total = (stock.get(item.itemId) || 0) + packages * rule.pieces;
      if (!Number.isSafeInteger(total)) return { valid: false, stock };
      stock.set(item.itemId, total);
    }
    return { valid: true, stock };
  }
  function toppingStock(ingredients) {
    const result = stockInfo(ingredients);
    return result.valid ? Array.from(result.stock, ([itemId, qty]) => ({ itemId, qty })) : [];
  }
  function emptyToppings() { return Object.fromEntries(people.map(person => [person, {}])); }
  function validToppings(offered, allocation, toppings) {
    if (!isRecord(allocation) || Object.keys(allocation).length !== people.length ||
        people.some(person => !Object.hasOwn(allocation, person) || !quantity(allocation[person]))) return false;
    if (!isRecord(toppings) || Object.keys(toppings).length !== people.length ||
        people.some(person => !Object.hasOwn(toppings, person) || !isRecord(toppings[person]))) return false;
    const { valid, stock } = stockInfo(offered), used = new Map();
    if (!valid) return false;
    for (const person of people) {
      for (const [itemId, qty] of Object.entries(toppings[person])) {
        if (!stock.has(itemId) || !quantity(qty) || qty > 0 && allocation[person] === 0) return false;
        const total = (used.get(itemId) || 0) + qty;
        if (!Number.isSafeInteger(total) || total > stock.get(itemId)) return false;
        used.set(itemId, total);
      }
    }
    return true;
  }
  function hungerLevel(brothCount, toppingsForPerson = {}) {
    if (!quantity(brothCount) || !isRecord(toppingsForPerson)) return 0;
    let units = Math.min(60, brothCount * 20);
    for (const [itemId, qty] of Object.entries(toppingsForPerson)) {
      if (!Object.hasOwn(toppingRules, itemId) || !quantity(qty)) return 0;
      units = Math.min(60, units + qty * toppingRules[itemId].hunger);
    }
    return Math.floor(units / 20);
  }
  function ingredients(data, run, config) {
    const allowed = new Set(config.ingredientIds || []), result = new Map();
    for (const item of run.character?.inventoryItems || []) {
      if (!allowed.has(item.itemId) || !count(item)) continue;
      const old = result.get(item.itemId);
      if (old) old.qty += count(item);
      else result.set(item.itemId, Object.assign({}, (data.storyItems || []).find(i => i.itemId === item.itemId), item, { qty: count(item) }));
    }
    return Array.from(result.values());
  }
  function record(run, config) { return run.familyMeals?.[config.id || config.startNodeId] || null; }
  function commit(data, run, config, offered, allocation, toppings) {
    if (record(run, config) || config.requiresFlag && !run.flags?.[config.requiresFlag]) return false;
    const shares = config.shares || 6, keys = ['mother', 'father', 'self'];
    if (!allocation || keys.some(key => !Number.isSafeInteger(allocation[key]) || allocation[key] < 0) || keys.reduce((n, key) => n + allocation[key], 0) !== shares) return false;
    if (!Array.isArray(offered) || offered.some(item => !item || typeof item.itemId !== 'string')) return false;
    if (toppings !== undefined && !validToppings(offered, allocation, toppings)) return false;
    const current = ingredients(data, run, config);
    const signature = list => JSON.stringify(list.map(item => [item.itemId, item.qty]).sort((a, b) => a[0].localeCompare(b[0])));
    if (!current.length || signature(current) !== signature(offered)) return false;
    const used = new Set(current.map(item => item.itemId));
    const next = copy(run.character);
    next.inventoryItems = next.inventoryItems.filter(item => !used.has(item.itemId));
    const meal = { status: 'prepared', allocation: Object.fromEntries(keys.map(key => [key, allocation[key]])), shares, ingredients: current.map(item => ({ itemId: item.itemId, qty: item.qty })) };
    if (toppings !== undefined) {
      meal.toppings = copy(toppings);
      meal.hungerLevels = Object.fromEntries(keys.map(key => [key, hungerLevel(allocation[key], toppings[key])]));
      meal.unservedToppings = Object.fromEntries(toppingStock(current).map(({ itemId, qty }) => [
        itemId, qty - keys.reduce((sum, key) => sum + (toppings[key][itemId] || 0), 0)
      ]));
    }
    run.character = next;
    run.familyMeals = run.familyMeals || {};
    run.familyMeals[config.id || config.startNodeId] = meal;
    run.flags = run.flags || {};
    if (config.finishedFlag) run.flags[config.finishedFlag] = true;
    return true;
  }
  function leaveEmpty(data, run, config) {
    if (record(run, config) || config.requiresFlag && !run.flags?.[config.requiresFlag] || ingredients(data, run, config).length) return false;
    run.familyMeals = run.familyMeals || {};
    run.familyMeals[config.id || config.startNodeId] = { status: 'empty', allocation: { mother: 0, father: 0, self: 0 }, shares: config.shares || 6, ingredients: [] };
    run.flags = run.flags || {};
    if (config.emptyFlag) run.flags[config.emptyFlag] = true;
    return true;
  }
  const api = { ingredients, record, commit, leaveEmpty, toppingStock, emptyToppings, validToppings, hungerLevel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  w.ZargotaFamilyMealState = api;
})(typeof window !== 'undefined' ? window : globalThis);
