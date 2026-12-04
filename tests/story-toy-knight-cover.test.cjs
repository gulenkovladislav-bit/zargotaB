const test = require('node:test'), assert = require('node:assert/strict');
require('../story-toy-battle-core.js');
const core = globalThis.ZargotaToyBattleCore, get = core.findTarget;
function scene() {
 const s = core.create('knight', 19, false, 1.6, 'interception', {stageId:'meadow'});
 s.meadow.openingPending = false; s.houses = []; s.props = [];
 s.entities = s.entities.filter(e => ['knight','wizard','villager','mother'].includes(e.id));
 Object.assign(get(s,'knight'), {x:50,y:50});
 Object.assign(get(s,'wizard'), {x:90,y:80});
 Object.assign(get(s,'villager'), {x:48,y:65,hesitatesUntil:s.turn+2});
 Object.assign(get(s,'mother'), {x:30,y:80,hesitatesUntil:s.turn+2});
 s.combatHope=6;
 return s;
}
test('cover restores a hesitant resident normal step; preview and actual movement agree', () => {
 let s=scene();
 assert.equal(core.moveRange(s,get(s,'villager')),6);
 const guarded=core.act(s,{type:'guard',actorId:'knight',targetId:'villager'});
 assert.equal(guarded.error,null);s=guarded.state;
 assert.equal(core.moveRange(s,get(s,'villager')),10);
 assert.equal(core.moveRange(s,get(s,'mother')),6,'only the selected resident benefits');
 const resident=get(s,'villager'),requested={x:resident.x-5.5,y:resident.y};
 const plan=core.planMove(s,resident.id,requested);
 assert(plan);assert.equal(plan.x,requested.x);assert.equal(plan.y,requested.y);
 const moved=core.act(s,{type:'move',actorId:resident.id,...requested});
 assert.equal(moved.error,null);
 assert.equal(get(moved.state,resident.id).x,requested.x);
 assert.equal(get(moved.state,'knight').actionsLeft,get(s,'knight').actionsLeft,'resident movement keeps knight attack');
 assert.equal(moved.state.combatHope,5,'no extra hope charge for the step');
});
test('cover boost ends when shield is spent, knight is out of range or resident is inside a house', () => {
 const guarded=core.act(scene(),{type:'guard',actorId:'knight',targetId:'villager'}).state;
 for(const change of [s=>get(s,'knight').guard=false,s=>get(s,'knight').x=90,s=>get(s,'villager').houseId='house-1']) {
  const s=JSON.parse(JSON.stringify(guarded));change(s);
  assert.equal(core.moveRange(s,get(s,'villager')),6);
 }
});
test('cover preserves wound slowdown and limited house exit step', () => {
 const s=core.act(scene(),{type:'guard',actorId:'knight',targetId:'villager'}).state,r=get(s,'villager');
 r.slowed=true;assert.equal(core.moveRange(s,r),5);
 r.slowed=false;r.houseExitStep=true;r.actionsLeft=0;
 assert.equal(core.moveRange(s,r),core.rules.shelterBonusRange);
});
