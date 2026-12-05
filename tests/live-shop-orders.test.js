'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const shop=require('../live-shop-orders'),domain=require('../functions/character-domain');
const stock=[{key:'bread',unit:3},{key:'cheese',unit:10}];
const open={type:'open',id:'visit-001',stock,name:'Market',nameUk:'Ринок'};
const submit={type:'submit',id:'order-001',visitId:open.id,lines:[{key:'bread',qty:2},{key:'cheese',qty:1}]};
const approve={type:'approve',visitId:open.id,requestId:submit.id,lines:[{key:'bread',qty:2,unit:4}]};
const def=key=>({id:key,name:key,price:{md:1}}),convert=(d,itemId,qty)=>({itemId,name:d.name,qty});
function setup(){
  const c={id:12,name:'Tester',coins:{copper:10},inventoryItems:[]};
  assert(shop.apply(c,open).changed);assert(shop.apply(c,submit).changed);return c;
}
test('mixed prices use the wallet exchange rates and remember the agreed denominations',()=>{
  assert.deepEqual(shop.coinsFor(1234),{pl:1,zl:2,sr:3,md:4});
  assert.equal(shop.copper(shop.coinsFor(1234)),1234);
  assert.equal(shop.copper({}),null);assert.equal(shop.copper({other:5}),null);
  assert.equal(shop.copper({sr:0}),0);assert.deepEqual(shop.coinsFor(0),{md:0});
  assert.equal(shop.copper({zl:1.5}),null);
  assert.equal(shop.copper({pl:Number.MAX_SAFE_INTEGER}),null);
  const c=setup();c.coins={gold:3};
  const line={key:'bread',qty:2,unit:125,price:{sr:12,md:5}};
  assert.equal(shop.apply(c,{...approve,lines:[{...line,unit:120}]},def,convert).reason,'invalid-purchase');
  assert(shop.apply(c,{...approve,lines:[line]},def,convert).changed);
  assert.deepEqual(c.shopVisit.result.lines,[line]);assert.equal(c.coins.silver,5);
});
test('only the final basket is charged, granted and acknowledged together',()=>{
  const c=setup(),before=structuredClone(c);
  assert.deepEqual(c.inventoryItems,[]);assert.equal(c.coins.copper,10);
  assert.equal(shop.apply(c,{...approve,lines:[{key:'bread',qty:2,unit:6}]},def,convert).reason,'insufficient-funds');
  assert.equal(shop.apply(c,{...approve,lines:[{key:'bread',qty:3,unit:2}]},def,convert).reason,'invalid-purchase');
  assert.deepEqual(c,before);assert(shop.apply(c,approve,def,convert).changed);
  assert.equal(c.coins.copper,2);assert.equal(c.inventoryItems.length,1);assert.equal(c.inventoryItems[0].qty,2);
  assert.deepEqual(c.shopVisit.result.lines,approve.lines);assert.equal(c.shopRequest,undefined);
  assert(shop.applied(c,approve));assert(!shop.apply(c,approve,def,convert).changed);
  assert.equal(c.inventoryItems.length,1);
});
test('declining leaves money and inventory intact and a new order can be sent',()=>{
  const c=setup();assert(!shop.apply(c,{...open,id:'other-visit'}).changed);
  assert(shop.apply(c,{...approve,type:'decline'}).changed);assert.equal(c.shopVisit.result.approved,false);
  assert.deepEqual(c.inventoryItems,[]);assert.equal(c.coins.copper,10);
  assert(shop.apply(c,{...submit,id:'order-002'}).changed);assert(!shop.apply(c,approve,def,convert).changed);
});
test('the shared-sheet domain accepts an offered basket and reserves the decision for its master',()=>{
  let sheet=domain.initial({id:12,name:'Tester',shopVisit:{id:open.id,name:open.name,stock}},'gm','player','code',1);
  const base=JSON.parse(sheet.state.characterJson),request={id:submit.id,visitId:open.id,lines:submit.lines};
  const save=(c,uid,op)=>domain.commit(sheet,uid,{operationId:op,source:'sheet',expectedRevision:sheet.state.revision,character:c},2);
  const deny=c=>assert.throws(()=>save(c,'player','test-deny'),/access-denied/);
  deny({...base,shopVisit:{...base.shopVisit,stock:[]}});
  deny({...base,shopRequest:{...request,lines:[{key:'bread',qty:2,unit:0}]}});
  deny({...base,shopRequest:{...request,lines:[{key:'unknown',qty:1}]}});
  deny({...base,shopRequest:request,coins:{copper:7}});
  sheet=save({...base,shopRequest:request},'player','test-send');
  deny(base);deny({...base,shopRequest:{...request,id:'order-002'}});
});
