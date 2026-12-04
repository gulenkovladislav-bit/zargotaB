'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../character-item-grants'),E=require('../item-economy'),D=require('../functions/character-domain');
const convert=E.definitionToInventorySnapshot;
const def={id:'potion',name:'Зелье',nameUk:'Зілля',desc:'Описание',descUk:'Опис',image:'images/potion.png',stackable:true};
test('grant and receipt share one valid sheet; retry is idempotent; customized copies untouched',()=>{
 const c={id:1,name:'Test',inventoryItems:[{itemId:'custom',name:'Custom',qty:3,equipped:true}]};
 assert.equal(G.apply(c,def,2,'grant-a',convert).changed,true);
 assert.equal(c.inventoryItems[0].qty,3);assert.equal(c.inventoryItems[1].qty,2);assert.equal(c.inventoryItems[1].equipped,false);
 assert.equal(c.inventoryItems[1].nameUk,'Зілля');assert.equal(G.pending(c)[0].qty,2);
 assert.equal(G.apply(c,def,2,'grant-a',convert).changed,false);assert.equal(c.inventoryItems.length,2);D.clean(c);
});
test('acknowledgement only clears chosen receipt, new grants retain unread deliveries',()=>{
 const c={id:1,name:'Test'};
 G.apply(c,def,1,'a',convert);G.apply(c,def,3,'b',convert);
 G.accept(c,['a','unknown']);assert.deepEqual(G.pending(c).map(x=>x.id),['b']);
 G.apply(c,def,1,'c',convert);assert.deepEqual(G.pending(c).map(x=>x.id),['b','c']);
 assert.equal(c.inventoryItems.length,3);D.clean(c);
});
test('nonstackable copies are separate; invalid quantity and capacity are nonmutating',()=>{
 const c={id:1,name:'Test'};G.apply(c,{...def,stackable:false},3,'a',convert);
 assert.equal(new Set(c.inventoryItems.map(i=>i.itemId)).size,3);assert.ok(c.inventoryItems.every(i=>i.qty===1));
 const before=JSON.stringify(c);assert.equal(G.apply(c,def,0,'b',convert).changed,false);assert.equal(JSON.stringify(c),before);
 c.inventoryItems=Array(1000).fill({name:'x'});assert.equal(G.apply(c,def,1,'b',convert).reason,'inventory-full');
});

test('minted coins credit their denomination, keep receipt and never become inventory',()=>{
 for(const [suffix,key] of Object.entries({copper:'copper',silver:'silver',gold:'gold',platinum:'platinum'})){
  const c={id:1,name:'Test',coins:{[key]:100},inventoryItems:[]};
  const r=G.apply(c,{...def,id:'shp_currency_'+suffix,category:'currency'},350,'coin-'+suffix,convert);
  assert.equal(c.coins[key],450);assert.equal(c.inventoryItems.length,0);assert.equal(r.receipt.currency,key);assert.equal(r.receipt.qty,350);D.clean(c);
  G.apply(c,{...def,id:'shp_currency_'+suffix},350,'coin-'+suffix,convert);assert.equal(c.coins[key],450);
 }
 const c={id:1,name:'Test'};G.apply(c,{...def,id:'magic-coin'},1,'magic',convert);assert.equal(c.inventoryItems.length,1);assert.equal(c.coins,undefined);
});

test('deleted grants leave inbox; partial stacks and nonstackable survivors show remaining count',()=>{
 const c={id:1,name:'Test'};
 G.apply(c,{...def,rarity:'rare'},5,'first',convert);
 G.apply(c,def,1,'second',convert);
 c.inventoryItems[0].qty=2;
 assert.equal(G.pending(c)[0].qty,2);assert.equal(G.pending(c)[0].rarity,'rare');
 c.inventoryItems=c.inventoryItems.filter(i=>i.itemId!=='gm-item-first-0');
 assert.deepEqual(G.pending(c).map(r=>r.id),['second'],'same catalog item does not keep deleted grant alive');
 G.apply(c,{...def,stackable:false},3,'separate',convert);
 c.inventoryItems=c.inventoryItems.filter(i=>i.itemId!=='gm-item-separate-0');
 assert.equal(G.pending(c).find(r=>r.id==='separate').qty,2);
 c.equipItems=[c.inventoryItems.find(i=>i.itemId==='gm-item-second-0')];
 c.inventoryItems=c.inventoryItems.filter(i=>i.itemId!=='gm-item-second-0');
 assert.ok(G.pending(c).some(r=>r.id==='second'),'equipping does not cancel receipt');
 c.inventoryItems=[];c.equipItems=[];assert.deepEqual(G.pending(c),[]);
});
test('wallet receipts survive absence of inventory rows',()=>{
 const c={id:1,name:'Test'};G.apply(c,{...def,id:'shp_currency_copper'},4,'money',convert);
 assert.equal(G.pending(c)[0].qty,4);
});

test('paid basket exchanges legacy mixed coins atomically and retries once',()=>{
 const c={id:91,name:'Buyer',coins:{plat:1,gold:1,silv:2,bron:3}};
 const lines=[{item:{...def,price:{zl:3,sr:1,md:1}},qty:2},{item:{...def,id:'tea',price:{md:1}},qty:1}];
 const initial=JSON.stringify(c);
 assert.equal(G.purchase(c,[...lines,{...lines[0],qty:99}],'big-order',convert).reason,'insufficient-funds');
 assert.equal(JSON.stringify(c),initial);
 assert.equal(G.purchase(c,[...lines,{item:{price:{}},qty:1}],'bad-order',convert).changed,false);
 assert.equal(JSON.stringify(c),initial);
 assert.ok(G.purchase(c,lines,'paid-order',convert).changed);
 assert.deepEqual(c.coins,{platinum:0,gold:5,silver:0,copper:0});
 assert.deepEqual(G.pending(c).map(r=>r.qty),[2,1]);
 G.accept(c,G.pending(c).map(r=>r.id));
 assert.equal(G.purchase(c,lines,'paid-order',convert).reason,'already-granted');
 assert.equal(c.inventoryItems.length,2);
});

test('export moves the selected whole stack once and rejects a stale quantity',()=>{
 const stack={name:'Herbs',qty:7},source={field:'inventoryItems',index:1,item:{...stack}};
 const c={inventoryItems:[{name:'Map'},{...stack},{...stack}]};
 c.inventoryItems[1].qty=6;
 assert.equal(G.extract(c,source,'move-a').reason,'changed-since');
 assert.equal(c.inventoryItems.length,3);
 c.inventoryItems[1].qty=7;
 assert.ok(G.extract(c,source,'move-a').changed);
 assert.deepEqual(c.inventoryItems,[{name:'Map'},stack]);
 assert.equal(G.extract(c,source,'move-a').changed,false);
 assert.equal(c.inventoryItems.length,2);
 assert.deepEqual(c.gmTableExports,['move-a']);
});

test('removing the last migrated stack prevents the text inventory from recreating it',()=>{
 const item={name:'Herbs',qty:3,migratedFrom:'inventory-text'};
 const c={inventory:'3 × Herbs',inventoryItems:[item]};
 G.extract(c,{field:'inventoryItems',index:0,item:{...item}},'move-herbs');
 require('../character-store').normalizeCharacterInventory(c);
 assert.deepEqual(c.inventoryItems,[]);
});
