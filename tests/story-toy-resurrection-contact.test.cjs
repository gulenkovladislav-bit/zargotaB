const test=require('node:test'),assert=require('node:assert/strict');
require('../story-toy-battle-core.js');
const core=globalThis.ZargotaToyBattleCore;
function setup(automatic=false){
 const s=core.create('wizard',9,false,1.6,'interception',{stageId:'approach'});
 s.houses=[];s.props=[];s.meadow.openingPending=false;
 s.entities=s.entities.filter(e=>['knight','wizard','villager','mother','minion'].includes(e.id));
 const set=(id,v)=>Object.assign(core.findTarget(s,id),v);
 set('knight',{x:18,y:20,bodyRadius:6});set('mother',{x:20,y:75,bodyRadius:4});
 set('wizard',{x:65,y:50,bodyRadius:6});set('villager',{x:50,y:50,bodyRadius:4});
 set('minion',{x:56.25,y:50,bodyRadius:6});
 if(automatic)s.upgrades.wizard=['auto-raise'];
 return s;
}
for(const automatic of [false,true])test(`contact kill by a measured spirit can be raised (${automatic?'automatic':'manual'})`,()=>{
 let s=setup(automatic);const killed=core.act(s,{type:'strike',actorId:'minion',targetId:'villager'});
 assert.equal(killed.error,null);s=killed.state;
 const result=automatic?killed:core.act(s,{type:'summon',actorId:'wizard',targetId:'villager'});
 assert.equal(result.error,null);const event=result.events.find(e=>e.type==='summon');assert(event,'a spirit emerges from the killed resident');
 const spirit=core.findTarget(result.state,event.targetId),corpse=core.findTarget(result.state,'villager');
 assert.equal(event.corpseId,corpse.id);assert(corpse.raised);assert.equal(result.state.souls,1);
 assert(core.distance(spirit,corpse,s.fieldAspect)<=6,'emergence stays next to the body');
 for(const e of result.state.entities.filter(e=>e.status==='active'&&e.id!==spirit.id))assert(core.distance(spirit,e,s.fieldAspect)>=spirit.bodyRadius+e.bodyRadius-1e-7,`overlaps ${e.id}`);
 assert.equal(spirit.actionsLeft,automatic?1:0);assert.equal(spirit.movesLeft,automatic?1:0);
});
test('a resident killed by interception also leaves a summonable body',()=>{
 const s=setup();s.role='knight';const resident=core.findTarget(s,'villager');resident.x=45;
 const killed=core.act(s,{type:'move',actorId:resident.id,x:50,y:50});assert.equal(killed.error,null);
 assert(killed.events.some(e=>e.type==='intercept'));assert(core.isRaisable(core.findTarget(killed.state,resident.id)));
 killed.state.role='wizard';
 const raised=core.act(killed.state,{type:'summon',actorId:'wizard',targetId:resident.id});assert.equal(raised.error,null);
 assert(raised.events.some(e=>e.type==='summon'));
});
test('local emergence respects blocked ground and the range to the corpse',()=>{
 const s=setup();Object.assign(core.findTarget(s,'villager'),{status:'fallen',hp:0});
 const action={type:'summon',actorId:'wizard',targetId:'villager'},before=JSON.stringify(s);
 assert(core.check(s,action).ok);assert.equal(JSON.stringify(s),before,'preview does not consume a corpse or move pieces');
 core.findTarget(s,'wizard').x=80;assert.equal(core.check(s,action).error,'out-of-range');
 core.findTarget(s,'wizard').x=65;
 s.props=[{id:'blocked-ground',x:50,y:50,bodyRadius:30,blocking:true}];
 assert.equal(core.act(s,action).error,'occupied');assert(!core.findTarget(s,'villager').raised);
});
test('UI selects a body beside a spirit and completes raising without occupied error',async()=>{
 const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
 const h=harness(false,'wizard','ru',s=>{
   s.necromancy=true;s.houses=[];s.props=[];if(s.meadow)s.meadow.openingPending=false;
   s.entities=s.entities.filter(e=>['knight','wizard','villager','mother','minion'].includes(e.id));
   const set=(id,v)=>Object.assign(s.entities.find(e=>e.id===id),v);
   set('knight',{x:18,y:20});set('mother',{x:20,y:75});set('wizard',{x:65,y:50});
   set('villager',{x:50,y:50,hp:0,status:'fallen'});set('minion',{x:52.5,y:50});
 },false,'interception');
 await h.advance(5000);h.action('summon').click();
 assert.equal(h.token('villager').disabled,false);assert.equal(h.token('villager').title,'Поднять духа');
 h.token('villager').click();await h.advance(3200);await settle();
 assert.equal(h.state.summons,1);assert(h.state.entities.find(e=>e.id==='villager').raised);
 assert(h.sounds.includes('summon'));assert(h.token('summoned-1'));h.stop();
});
