const test=require('node:test'),assert=require('node:assert/strict');
require('../story-toy-battle-core.js');const core=globalThis.ZargotaToyBattleCore;
const get=core.findTarget;
const create=(role='knight',practice=false,ruleset='interception')=>core.create(role,5,practice,1.6,ruleset,{houses:true});
const act=(s,type,id,extra={})=>{const r=core.act(s,{type,actorId:id,...extra});assert.equal(r.error,null);return r;};
function occupied(){return act(create(),'enter','villager',{targetId:'house-north'}).state;}
test('houses opt in; entry consumes only the resident action and rejects a second occupant atomically',()=>{
  assert.equal(core.create('knight').houses.length,0);
  const start=create();assert.equal(start.houses.length,2);assert.equal(start.houses[0].hp,3);
  const s=occupied();assert.equal(get(s,'villager').houseId,'house-north');assert.equal(get(s,'villager').actionsLeft,0);
  assert.equal(get(s,'knight').movesLeft,1);assert.equal(get(s,'mother').actionsLeft,1);
  const before=JSON.stringify(s),r=core.act(s,{type:'enter',actorId:'mother',targetId:'house-north'});
  assert.equal(r.error,'house-occupied');assert.equal(JSON.stringify(s),before);
  assert.equal(core.check(start,{type:'enter',actorId:'knight',targetId:'house-north'}).ok,false);
  assert.equal(core.controlled(create('wizard',true),start.houses[0]),false);
});
test('entry cannot teleport; houses obstruct movement and summoning',()=>{
  const s=create();get(s,'villager').x=6;get(s,'villager').y=90;
  assert.equal(core.check(s,{type:'enter',actorId:'villager',targetId:'house-north'}).error,'house-unreachable');
  s.role='wizard';Object.assign(get(s,'wizard'),{x:47,y:20});
  assert.equal(core.check(s,{type:'summon',actorId:'wizard',x:37,y:20}).ok,false);
  assert.equal(core.check(s,{type:'move',actorId:'wizard',x:37,y:20}).ok,false);
});
test('wizard and spirits damage the house, keep guard intact, and release a living occupant on destruction',()=>{
  let s=occupied();s.role='wizard';get(s,'knight').guard=true;
  Object.assign(get(s,'wizard'),{x:50,y:20});Object.assign(get(s,'minion'),{x:44,y:20});
  assert.equal(core.check(s,{type:'cast',actorId:'wizard',targetId:'villager'}).error,'inside-house');
  assert.equal(core.check(s,{type:'strike',actorId:'minion',targetId:'mother'}).ok,false);
  s=act(s,'cast','wizard',{targetId:'house-north'}).state;
  assert.equal(get(s,'house-north').hp,2);assert.equal(get(s,'knight').guard,true);
  s=act(s,'strike','minion',{targetId:'house-north'}).state;
  assert.equal(get(s,'house-north').hp,1);assert.equal(get(s,'minion').actionsLeft,0);assert.equal(get(s,'minion').movesLeft,1);assert.equal(get(s,'minion').reactionReady,true,'manual strike preserves the independent reaction');
  get(s,'wizard').actionsLeft=1;const result=act(s,'cast','wizard',{targetId:'house-north'});s=result.state;
  assert.equal(get(s,'house-north').status,'ruined');assert.equal(get(s,'villager').houseId,null);assert.equal(get(s,'villager').hp,1);assert.equal(s.lost,0);
  assert(result.events.some(e=>e.type==='house-destroyed'&&e.residentId==='villager'));
  get(s,'villager').actionsLeft=1;s.role='knight';assert(core.planMove(s,'villager',{x:25,y:20}));
});
test('an occupant can leave; a spirit intercepts only outside the house, matching the preview',()=>{
  let s=occupied();const resident=get(s,'villager'),house=get(s,'house-north');resident.actionsLeft=1;
  Object.assign(get(s,'minion'),{x:27,y:18,bodyRadius:1});
  const route=core.planLeave(s,resident.id);assert(route);
  // If another door avoids the ambush, the exit planner uses it. Block those
  // doors to verify that a forced crossing still shares the interception preview.
  s.props=[{id:'exit-block-n',x:37,y:12,bodyRadius:3},{id:'exit-block-s',x:37,y:28,bodyRadius:3},{id:'exit-block-e',x:42,y:20,bodyRadius:3}];
  const forced=core.planLeave(s,resident.id);assert(forced);
  const risk=core.interceptionPreview(s,resident.id,forced.path);assert(risk);
  assert(core.distance(house,risk.at,s.fieldAspect)>=house.bodyRadius);
  const r=act(s,'leave',resident.id);const hit=r.events.find(e=>e.type==='intercept');assert(hit);
  assert(Math.abs(hit.to.x-risk.at.x)<1e-8);assert.equal(get(r.state,resident.id).houseId,null);
});
test('entry exposes the approach to interception; a killed resident never occupies the house',()=>{
  const s=create();Object.assign(get(s,'villager'),{x:27,y:20,bodyRadius:1});Object.assign(get(s,'minion'),{x:30,y:13,bodyRadius:1});
  const route=core.planEnter(s,'villager','house-north');assert(route);assert(core.interceptionPreview(s,'villager',route.path));
  const r=act(s,'enter','villager',{targetId:'house-north'});assert.equal(get(r.state,'villager').status,'fallen');assert.equal(core.occupant(r.state,get(r.state,'house-north')),undefined);
});
test('practice preserves house HP and neither AI side stalls the round with occupied houses',()=>{
  const p=create('wizard',true);Object.assign(get(p,'wizard'),{x:50,y:20});const hit=act(p,'cast','wizard',{targetId:'house-north'});assert.equal(get(hit.state,'house-north').hp,3);
  for(const ruleset of ['classic','interception'])for(const role of ['knight','wizard']){
    let s=create(role,false,ruleset);Object.assign(get(s,'villager'),{houseId:'house-north',x:37,y:20});
    for(let i=0;i<4&&s.phase!=='ended';i++){const r=core.endTurn(s);assert.equal(r.error,null);assert(r.events.length<200);s=r.state;}
    assert(s.turn>1||s.phase==='ended');
  }
});
