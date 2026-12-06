const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'item-icon-catalog.js'), 'utf8');
const context = { window: { document: { baseURI: 'https://game.example/zargotaB/index.html' } }, URL };
vm.runInNewContext(source, context, { filename: 'item-icon-catalog.js' });

const icons = context.window.ZargotaItemIcons;
assert.ok(icons, 'shared item icon catalog must be exported');
assert.ok(icons.catalog.length >= 50, 'catalog must contain a broad media set');
assert.strictEqual(new Set(icons.catalog.map((entry) => entry.key)).size, icons.catalog.length, 'icon keys must be unique');
assert.strictEqual(new Set(icons.catalog.map((entry) => entry.path)).size, icons.catalog.length, 'icon paths must be unique');

icons.catalog.forEach((entry) => {
  const file = path.join(root, entry.path);
  assert.ok(fs.existsSync(file), `missing item icon media: ${entry.path}`);
  const png = fs.readFileSync(file);
  assert.strictEqual(png.toString('ascii', 1, 4), 'PNG', `${entry.path} must be PNG`);
  assert.strictEqual(png.readUInt32BE(16), 192, `${entry.path} must be 192px wide`);
  assert.strictEqual(png.readUInt32BE(20), 192, `${entry.path} must be 192px high`);
});

assert.strictEqual(icons.resolveKey('🍞'), 'rations', 'legacy food emoji must migrate to media');
assert.strictEqual(icons.resolveKey('📦'), 'backpack', 'legacy package emoji must migrate to media');
assert.strictEqual(icons.resolveKey('sword'), 'sword', 'plain AI/catalog keys must resolve to media');
assert.strictEqual(icons.valueFor({ name: 'Кольцо ветров' }), 'art:ring', 'item names must infer a useful icon');
assert.strictEqual(icons.valueFor({ category: 'weapon' }), 'art:sword', 'item categories must infer a useful icon');
assert.match(icons.markup({ name: 'Зелье', image: 'images/shop/custom.png' }), /images\/shop\/custom\.png/, 'real item art must take priority');
assert.match(icons.markup({ name: 'Зелье' }), /src="images\/ui\/item-icons\/campaign-oil-v1\/thumbs\/inventory-potion\.webp"/, 'missing item art must use the painted potion thumbnail');
assert.strictEqual(icons.imageSources('images/ui/item-icons/potion.png').full, 'images/ui/item-icons/campaign-oil-v1/inventory-potion.webp', 'saved generic potion art must open the full painting');

const painted = 'images/ui/item-icons/campaign-oil-v1/';
const oldSpear = 'images/shop/road-guard-spear.png';
const fullSpear = painted + 'guard-spear.webp';
const smallSpear = painted + 'thumbs/guard-spear.webp';
const uploaded = 'data:image/png;base64,custom';
for (const old of [oldSpear, './' + oldSpear + '?v=1', '/zargotaB/' + oldSpear,
  'https://game.example/zargotaB/' + oldSpear, 'images/shop/thumbs/road-guard-spear.jpg',
  icons.pathFor('spear'), smallSpear, fullSpear]) {
  const art = icons.imageSources(old, old);
  assert.equal(art.thumb, smallSpear, 'old sheet paths resolve to the small painting');
  assert.equal(art.full, fullSpear, 'even a saved thumbnail can open the full painting');
}
assert.equal(icons.imageSources(oldSpear, uploaded).thumb, uploaded);
assert.equal(icons.imageSources(uploaded, smallSpear).full, uploaded);
assert.equal(icons.imageSources('', smallSpear).full, fullSpear);
const external = 'https://other.example/zargotaB/' + oldSpear;
assert.equal(icons.imageSources(external).full, external);
assert.match(icons.markup({icon:'art:spear'}), /thumbs\/guard-spear\.webp/);

// These two saved finds had the same stock art before they got their own paintings.
vm.runInNewContext(fs.readFileSync(path.join(root, 'gm-morelesye-items.js'), 'utf8'), context);
const finds = context.window.ZargotaMorelesyeItems.finds;
const oldPouch = 'images/ui/item-icons/material-pouch.png';
const plainPouch = icons.imageSources(oldPouch);
for (const id of ['morelesye-archive-sand', 'morelesye-fish-weights']) {
  const item = finds.find(entry => entry.id === id);
  assert.ok(fs.existsSync(path.join(root, item.image)) && fs.existsSync(path.join(root, item.imageThumb)));
  assert.notEqual(item.image, plainPouch.full);
  assert.equal(icons.imageSources('./' + oldPouch + '?v=1', '', {definitionId:id}).full, item.image);
  assert.equal(icons.imageSources(oldPouch, '', {catalogItemId:id}).thumb, item.imageThumb);
  assert.equal(icons.imageSources(oldPouch, uploaded, item).thumb, uploaded);
  assert.equal(icons.imageSources(uploaded, oldPouch, item).full, uploaded);
  assert.equal(icons.imageSources(item.imageThumb).full, item.image);
}
assert.equal(icons.imageSources(oldPouch, '', {id:'unrelated-item'}).full, plainPouch.full);
assert.notEqual(finds.find(i => i.id === 'morelesye-archive-sand').image,
  finds.find(i => i.id === 'morelesye-fish-weights').image);

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const delivery = fs.readFileSync(path.join(root, 'gm-delivery.js'), 'utf8');
assert.ok(html.indexOf('item-icon-catalog.js') < html.indexOf('character-store.js'), 'catalog must load before item storage/UI');
assert.doesNotMatch(html, /INV_EMOJI_SET/, 'inventory item picker must not expose the old emoji palette');
assert.doesNotMatch(html, /SHOP_EMOJI_POOL/, 'shop item picker must not retain a parallel emoji palette');
assert.doesNotMatch(html, /data-emoji=/, 'item creation UI must not expose emoji choices');
assert.doesNotMatch(html, /id="emoji-custom"/, 'item creation UI must not accept custom emoji icons');
assert.match(html, /data-icon=/, 'item creation UI must select shared media keys');
assert.match(html, /window\.ZargotaItemIcons \? window\.ZargotaItemIcons\.catalog/, 'item editors must consume the shared catalog');
assert.match(html, /class="char-inventory-equip-art"/, 'equipped catalog cards must wrap media in a bounded art frame');
assert.match(html, /\.char-inventory-equip-art\{[^}]*width:34px;[^}]*height:34px;[^}]*overflow:hidden/, 'equipped catalog art must not expand the equipment column');
assert.doesNotMatch(delivery, /<select id="zg-gm-delivery-icon">/, 'GM item editor must use the visual media picker');
assert.match(delivery, /zg-gm-delivery-icon-grid/, 'GM item editor must expose the visual media grid');

console.log(`item icon catalog tests passed (${icons.catalog.length} media icons)`);
