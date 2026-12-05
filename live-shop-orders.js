/* In-person shop visits and their single pending basket live on the shared character. */
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./character-item-grants'));
  else root.ZargotaShopOrders = factory(root.ZargotaItemGrants);
})(typeof window === 'object' ? window : globalThis, function(grants) {
  'use strict';
  const fail = reason => ({changed:false, reason});
  const coinValues = grants.coinValues;
  function copper(price) {
    if (!price || !Object.keys(coinValues).some(key => Object.hasOwn(price,key))) return null;
    let total = 0;
    for (const [key, value] of Object.entries(coinValues)) {
      const n = Number(price[key] ?? 0);
      if (!Number.isSafeInteger(n) || n < 0) return null;
      total += n * value;
    }
    return Number.isSafeInteger(total) ? total : null;
  }
  function coinsFor(unit) {
    if (!Number.isSafeInteger(unit) || unit < 0) return null;
    if (!unit) return {md:0};
    const parts = {};
    for (const [key,value] of Object.entries(coinValues)) {
      const count = Math.floor(unit/value);
      if (count) parts[key] = count;
      unit %= value;
    }
    return parts;
  }
  function validLines(lines, stock) {
    return Array.isArray(lines) && lines.length > 0 && lines.length <= stock.length &&
      new Set(lines.map(line => line?.key)).size === lines.length &&
      lines.every(line => line && Number.isInteger(line.qty) && line.qty >= 1 && line.qty <= 999 && stock.some(item => item.key === line.key));
  }
  function apply(c, cmd, lookup, convert) {
    const visit = c.shopVisit, request = c.shopRequest;
    if (cmd.type === 'open') {
      if (request) return fail('pending');
      if (!cmd.stock?.length) return fail('empty');
      c.shopVisit = {id:cmd.id, name:cmd.name, nameUk:cmd.nameUk, stock:cmd.stock};
      return {changed:true};
    }
    if (!visit || visit.id !== cmd.visitId) return fail('changed-since');
    if (cmd.type === 'submit') {
      if (request) return fail('pending');
      if (!validLines(cmd.lines, visit.stock)) return fail('invalid-purchase');
      c.shopRequest = {id:cmd.id, visitId:visit.id, lines:cmd.lines.map(({key,qty}) => ({key,qty}))};
      return {changed:true};
    }
    if (!request || request.visitId !== visit.id || request.id !== cmd.requestId) return fail('changed-since');
    let lines = [];
    if (cmd.type === 'approve') {
      if (!validLines(cmd.lines, request.lines)) return fail('invalid-purchase');
      const purchase = [];
      for (const {key,qty,unit,price} of cmd.lines) {
        if (qty > request.lines.find(line => line.key === key).qty || !Number.isSafeInteger(unit) || unit < 0) return fail('invalid-purchase');
        if (price != null && copper(price) !== unit) return fail('invalid-purchase');
        const item = lookup(key);
        if (!item?.id) return fail('unknown-item');
        purchase.push({item:Object.assign({},item,{price:price || coinsFor(unit)}),qty});
        lines.push(price ? {key,qty,unit,price} : {key,qty,unit});
      }
      const result = grants.purchase(c,purchase,request.id,convert);
      if (!result.changed) return result;
    } else if (cmd.type !== 'decline') return fail('invalid-purchase');
    c.shopVisit = Object.assign({}, visit, {result:{id:request.id, approved:cmd.type==='approve', lines}});
    delete c.shopRequest;
    return {changed:true};
  }
  function applied(c, cmd) {
    if (cmd.type === 'open') return c.shopVisit?.id === cmd.id;
    if (cmd.type === 'submit') return c.shopRequest?.id === cmd.id || c.shopVisit?.result?.id === cmd.id;
    const result = c.shopVisit?.result;
    return result?.id === cmd.requestId && result.approved === (cmd.type === 'approve');
  }
  return {apply, applied, copper, coinsFor, coinValues};
});
