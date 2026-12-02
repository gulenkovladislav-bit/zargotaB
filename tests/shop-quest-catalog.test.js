const fs = require('fs');
const assert = require('assert');

const html = fs.readFileSync('index.html', 'utf8');
const delivery = fs.readFileSync('gm-delivery.js', 'utf8');

assert(html.includes("var ZG_QUEST_SHOP_KEY = 'zargota_gm_quest_items_v1'"), 'quest catalog must use a separate storage key');
assert(html.includes("zgShopSetTab(\\'quest\\')"), 'shop must expose the GM quest-items tab');
assert(html.includes("zgShopEdit(null,\\'quest\\')"), 'quest tab must allow creating a quest item');
assert(html.includes("if (isQuest) saveQuestShopItems(arr); else saveShopItems(arr);"), 'quest items must not be saved into the commercial shop');
assert(html.includes("function zgCleanupLegacyPlayerShopItems()"), 'legacy player-item cleanup must exist');
assert(html.includes("return !item || !ids[String(item.id || '')];"), 'cleanup must remove only exact legacy item ids');
assert(html.includes("localStorage.getItem('zargota_armory_v1_backup_before_products')"), 'cleanup must use the pre-merge armory snapshot');
assert(!html.includes("['zargota_armory_v1_backup_before_products','zargota_armory_v1']"), 'current shared armory must never be used as a shop deletion list');

const loadItemsMatch = html.match(/function loadItems\(owner\) \{([\s\S]*?)\n  \}/);
assert(loadItemsMatch, 'armory compatibility loader must exist');
assert(!loadItemsMatch[1].includes('migrateLegacyArmoryOnce'), 'legacy armory items must no longer be imported into the shop');

const vm = require('node:vm');
const shop = [{id:'shared', name:'Shared'}];
const stores = {
  zargota_armory_v1:[{id:'a', name:'Cloak'}, {id:'shared', name:'Old shared'}],
  zargota_armory_v1_backup_before_products:[{id:'a', name:'Older cloak'}, {id:'b', name:'Quill'}]
};
const context = vm.createContext({
  global:{loadShopItems:()=>shop}, shopItemToArmory:x=>({...x}), sanitizeArmoryItem:x=>({...x}),
  localStorage:{getItem:key=>JSON.stringify(stores[key])}, _itemsCache:null
});
vm.runInContext(loadItemsMatch[0], context);
const withOwner = context.loadItems({arenaEquipSlots:{cloak:'a', artifact:'b', weapon:'shared', ring:'unknown'}});
assert.deepStrictEqual(Array.from(withOwner, item=>item.name), ['Shared','Cloak','Quill']);
assert.deepStrictEqual(Array.from(context._itemsCache, item=>item.id), ['shared']);
assert.deepStrictEqual(Array.from(context.loadItems(), item=>item.id), ['shared']);

assert(delivery.includes("if (source === 'quest')"), 'session delivery must read the quest catalog');
assert(delivery.includes("zgGmDeliveryImportOpen(\\'quest\\')"), 'session delivery must expose quest items as a separate source');
assert(delivery.includes("importSource = source === 'quest' ? 'quest' : 'shop';"), 'session delivery must preserve the selected source');

console.log('shop quest catalog test passed');
