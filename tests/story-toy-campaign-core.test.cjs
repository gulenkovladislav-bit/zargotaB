const test=require('node:test'),assert=require('node:assert/strict');
require('../story-toy-battle-core.js');const core=globalThis.ZargotaToyBattleCore,get=core.findTarget;
const create=(role='knight',stageId='approach',upgrades={knight:[],wizard:[]},carry)=>core.create(role,19,false,1.6,'interception',{stageId,upgrades,carry});
const action=(state,type,id,extra={})=>{const r=core.act(state,{type,actorId:id,...extra});assert.equal(r.error,null);return r;};
const alive=(s,team)=>s.entities.filter(e=>e.team===team&&e.status==='active');
test('four campaign layouts preserve all five original residents and use houses only at approaches and village',()=>{
 const states=['meadow','approach','village','outskirts'].map(stage=>create('knight',stage));
 assert.deepEqual(states.map(s=>s.houses.length),[0,2,3,0]);
 assert.equal(new Set(states.map(s=>JSON.stringify(s.entities.map(e=>[e.id,e.x,e.y])))).size,4);
 for(const s of states){assert.equal(s.initialResidents,5);assert.equal(alive(s,'civilian').length,5);assert(!s.outcome);for(const h of s.houses)assert.equal(h.hp,3);const bodies=[...s.entities.filter(e=>e.status==='active'),...s.houses];for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++)assert(core.distance(bodies[i],bodies[j],s.fieldAspect)>=(bodies[i].bodyRadius||3)+(bodies[j].bodyRadius||3),'start overlap '+s.stageId+' '+bodies[i].id+' '+bodies[j].id);}
});
test('carry preserves casualties and hope while healing heroes, without resurrecting or marking endangered residents saved',()=>{
 const s=create();get(s,'villager').status='fallen';s.lost=1;get(s,'mother').status='escaped';s.rescued=1;get(s,'knight').hp=2;s.combatHope=1;
 const carry=core.campaignCarry(s),next=create('knight','village',s.upgrades,carry);
 assert.deepEqual(carry.survivorIds,['mother','other','resident4','resident5']);assert.equal(next.entities.some(e=>e.id==='villager'),false);assert.equal(next.rescued,0);assert.equal(next.initialResidents,4);assert.equal(next.previousLost,1);assert.equal(get(next,'knight').hp,7);assert.equal(next.combatHope,1);
});
test('reinforce grants health only on acquisition; longreach changes the authoritative target range',()=>{
 const s=create(),carry=core.campaignCarry(s);carry.knightHp=1;
 const upgrades={knight:['reinforce','longreach'],wizard:['longreach']};
 const next=create('knight','village',upgrades,carry),again=create('knight','outskirts',upgrades,core.campaignCarry(next));
 assert.equal(get(next,'knight').hp,9);assert.equal(get(next,'knight').maxHp,9);assert.equal(get(again,'knight').hp,10);assert.equal(get(again,'knight').maxHp,10);
 assert.equal(core.abilityRange(next,'strike',get(next,'knight')),19);assert.equal(core.abilityRange(next,'cast',get(next,'wizard')),52);
 assert.equal(core.abilityRange(next,'strike',get(next,'minion')),11);
});
test('lethal fire destroys occupied house and resident and leaves two charges, with loss and feedback events',()=>{
 const s=create('wizard','approach',{knight:[],wizard:['burn']});delete s.meadow.openingPending;
 const house=s.houses[0],resident=get(s,'villager');house.hp=2;resident.houseId=house.id;resident.x=house.x;resident.y=house.y;get(s,'wizard').x=45;get(s,'wizard').y=28;
 const result=action(s,'burn','wizard',{targetId:house.id});
 assert.equal(get(result.state,house.id).status,'ruined');assert.equal(get(result.state,house.id).burned,true);assert.equal(get(result.state,'villager').status,'fallen');assert.equal(result.state.lost,1);assert.equal(result.state.combatHope,1);
 assert(result.events.some(e=>e.type==='house-destroyed'&&e.burned));assert(result.events.some(e=>e.type==='fall'&&e.targetId==='villager'));
 assert.equal(core.skillCharges(result.state,get(result.state,'wizard'),'burn'),2);
 assert.equal(core.check(create('wizard'),{type:'burn',actorId:'wizard',targetId:'house-0'}).error,'skill-locked');
});
test('snare halves precisely the next step and consumes one use; it cannot target a house occupant',()=>{
 const s=create('wizard','approach',{knight:[],wizard:['snare']});get(s,'wizard').x=65;get(s,'wizard').y=25;
 const hit=action(s,'snare','wizard',{targetId:'villager'}).state;
 const resident=get(hit,'villager');assert.equal(core.moveRange(hit,resident),5);assert(core.skillUsed(hit,get(hit,'wizard'),'snare'));
 hit.role='knight';const route=core.planMove(hit,resident.id,{x:resident.x+2,y:resident.y+2});const moved=action(hit,'move',resident.id,route).state;
 assert.equal(get(moved,'villager').slowed,false);assert.equal(core.moveRange(moved,get(moved,'villager')),10);
});
test('dash preview and execution share extended range; rally is limited and never fills hope automatically',()=>{
 const s=create('knight','approach',{knight:['dash','rally'],wizard:[]});s.entities=s.entities.filter(e=>e.kind!=='minion');s.houses=[];get(s,'knight').x=45;get(s,'knight').y=50;
 const route=core.planMove(s,'knight',{x:70,y:60},null,'dash');assert(route);assert(core.distance(get(s,'knight'),route)>24);
 const moved=action(s,'dash','knight',route);assert.equal(moved.state.combatHope,2);assert.equal(get(moved.state,'knight').movesLeft,1);assert.equal(get(moved.state,'knight').actionsLeft,0);assert(moved.events.some(e=>e.type==='move'&&e.dash));
 get(moved.state,'knight').actionsLeft=1;const rallied=action(moved.state,'rally','knight').state;assert.equal(rallied.combatHope,4);get(rallied,'knight').actionsLeft=1;assert.equal(core.check(rallied,{type:'rally',actorId:'knight'}).error,'skill-used');
});
test('early lethal knight hit forces retreat and carries living civilians; finale damage remains lethal',()=>{
 for(const stage of ['approach','outskirts']){
  const s=create('wizard',stage),knight=get(s,'knight'),wizard=get(s,'wizard');delete s.meadow.openingPending;knight.hp=1;wizard.x=knight.x+8;wizard.y=knight.y;
  const result=action(s,'cast','wizard',{targetId:'knight'});
  assert.equal(result.state.phase,'ended');
  if(stage==='approach'){assert.equal(get(result.state,'knight').hp,1);assert.equal(result.state.outcome.retreatCause,'forced-back');assert.equal(result.state.outcome.carry.survivorIds.length,5);assert.equal(result.state.outcome.result,'unfinished');}
  else{assert.equal(get(result.state,'knight').status,'fallen');assert.equal(result.state.outcome.result,'knight-fallen');}
 }
});
function lastResident(role){const s=create(role,'outskirts');delete s.meadow.openingPending;s.entities=s.entities.filter(e=>e.kind!=='minion'&&e.team!=='civilian'||e.id==='villager');s.initialResidents=1;get(s,'villager').x=15;get(s,'villager').y=25;return s;}
test('standalone knight chooses final charge after escape using the last hope, while wizard watches the same charge',()=>{
 let s=lastResident('knight');s.combatHope=1;
 s=action(s,'move','villager',{x:13,y:25}).state;
 assert.equal(s.finaleReady,true);assert.equal(s.phase,'player');assert(core.availableSkills(s,get(s,'knight')).includes('last-charge'));
 const charged=action(s,'last-charge','knight');assert.equal(charged.state.outcome.reason,'last-charge');assert.equal(charged.state.outcome.result,'all-saved');assert.equal(charged.state.combatHope,0);assert(charged.events.some(e=>e.type==='last-charge'&&e.stepBack));
 s=lastResident('wizard');const ended=core.endTurn(s);assert.equal(ended.state.outcome.reason,'last-charge');assert(ended.events.some(e=>e.type==='last-charge'));
});
test('all-resident loss yields defeat and never manufactures a survivor or final charge',()=>{
 const s=lastResident('wizard'),wizard=get(s,'wizard');get(s,'villager').escapeShield=false;wizard.x=20;wizard.y=25;
 const r=action(s,'cast','wizard',{targetId:'villager'});assert.equal(r.state.outcome.result,'none-saved');assert(!r.events.some(e=>e.type==='last-charge'));assert.deepEqual(core.campaignCarry(r.state).survivorIds,[]);
 const next=create('wizard','outskirts',s.upgrades,core.campaignCarry(r.state));assert.equal(next.phase,'ended');assert.equal(alive(next,'civilian').length,0);
});
test('campaign stages stay active past turn six and AI can use equipped burn on an occupied house',()=>{
 const s=create('knight','approach',{knight:[],wizard:['burn']});const house=s.houses[0],resident=get(s,'villager');Object.assign(resident,{houseId:house.id,x:house.x,y:house.y});Object.assign(get(s,'wizard'),{x:45,y:28});s.turn=7;
 const r=core.endTurn(s);assert(r.events.some(e=>e.type==='house-destroyed'&&e.burned));assert.notEqual(r.state.outcome?.reason,'nightfall');
});
test('legacy zero-hope injured carry receives the last reserve and has an escape opening on later stages',()=>{
 for(const aspect of [1.6,2.8])for(const stageId of ['approach','village','outskirts']){
  const carry={survivorIds:['mother'],knightHp:1,knightMaxHp:5,wizardHp:5,wizardMaxHp:5,combatHope:0,lost:2};
  let s=core.create('knight',1,false,aspect,'interception',{stageId,carry,upgrades:{knight:['dash'],wizard:['burn','longreach']}});
  assert.equal(s.combatHope,1);assert.equal(get(s,'knight').hp,6);
  const resident=get(s,'mother'),route=core.planMove(s,resident.id,{x:12,y:resident.y});
  s=action(s,'move',resident.id,route).state;s=core.endTurn(s).state;
  assert.equal(s.phase,'player',stageId+' aspect '+aspect);assert.equal(get(s,'mother').status,'active');assert.equal(get(s,'knight').status,'active');
 }
});
test('four-stage routes retain real survivors and allow the outnumbered player wizard to lose',()=>{
 // Exercise the actual opponent policy on both sides without adding a test API
 // to the browser runtime. All actions still pass through the public validator.
 const fs=require('node:fs'),vm=require('node:vm'),ctx={};
 const source=fs.readFileSync(require.resolve('../story-toy-battle-core.js'),'utf8').replace('w.ZargotaToyBattleCore = {','w.ZargotaToyBattleCore = { tacticalAction,');
 vm.runInNewContext(source,ctx);const engine=ctx.ZargotaToyBattleCore;
 for(const [role,seed,aspect,secondUpgrade] of [['knight',1,1.6,'reinforce'],['wizard',21,1.6,'reinforce'],['knight',1,2.8,'longreach']]){
  let carry,previousIds=['villager','mother','other','resident4','resident5'];const upgrades={knight:[],wizard:[]};const completed=[];
  for(const [i,stageId] of ['meadow','approach','village','outskirts'].entries()){
   if(i===1){upgrades.knight.push('rally');upgrades.wizard.push('sturdy');}
   if(i===2){upgrades.knight.push(secondUpgrade);upgrades.wizard.push('burn');}
   if(i===3){upgrades.knight.push('dash');upgrades.wizard.push('snare');}
   let s=engine.create(role,seed,false,aspect,'interception',{stageId,upgrades,carry});
   if(carry){assert.equal(s.combatHope,carry.combatHope);assert(s.entities.filter(e=>e.team==='civilian').every(e=>previousIds.includes(e.id)));}
   s=engine.begin(s).state;
   for(let rounds=0;rounds<20&&s.phase!=='ended';rounds++){
    if(s.deployment){const b=s.meadow.deploymentBounds;for(const y of[26,74]){const r=engine.act(s,{type:'deploy',actorId:'wizard',x:(b.left+b.right)/2,y});assert.equal(r.error,null);s=r.state;}}
    for(let actions=0;actions<32&&s.phase!=='ended';actions++){
     const choice=s.finaleReady&&role==='knight'?{type:'last-charge',actorId:'knight'}:engine.tacticalAction(s,role);
     if(!choice)break;const r=engine.act(s,choice);assert.equal(r.error,null);s=r.state;
    }
    if(s.phase!=='ended')s=engine.endTurn(s).state;
   }
   assert(s.outcome,role+' stalled in '+stageId);carry=engine.campaignCarry(s);
   assert(carry.survivorIds.length>0,role+' lost every resident in '+stageId);assert(carry.survivorIds.every(id=>previousIds.includes(id)));
   previousIds=Array.from(carry.survivorIds);completed.push(s);
  }
  assert.equal(completed.length,4);
  assert.equal(completed[3].outcome.reason,role==='wizard'?'wizard-fallen':'last-charge');
  assert.equal(engine.playerDefeated(completed[3]),role==='wizard');
  assert.equal(engine.findTarget(completed[3],'knight').hp>0,true);
  assert(completed.some(s=>engine.findTarget(s,'knight').hp<engine.findTarget(s,'knight').maxHp),'route must actually take damage within battles');
 }
});

test('two fourth-stage civilian shields survive direct lethal hits and are counted as escaped exactly once',()=>{
 const s=create('wizard','outskirts');delete s.meadow.openingPending;
 const residents=s.entities.filter(e=>e.escapeShield);assert.equal(residents.length,2);
 const target=residents[0],wizard=get(s,'wizard');target.hp=1;target.x=50;target.y=50;wizard.x=57;wizard.y=50;
 const r=action(s,'cast','wizard',{targetId:target.id});
 assert.equal(get(r.state,target.id).status,'escaped');assert.equal(get(r.state,target.id).hp,1);assert.equal(get(r.state,target.id).escapeShield,false);
 assert.equal(r.state.rescued,s.rescued+1);assert.equal(r.state.lost,s.lost);
 assert.deepEqual(r.events.filter(e=>['rescue-shield','resident-escape'].includes(e.type)).map(e=>e.type),['rescue-shield','resident-escape']);
 assert(!r.events.some(e=>e.type==='fall'&&e.targetId===target.id));
});
test('a protected civilian also escapes a lethally burning house',()=>{
 const s=create('wizard','outskirts',{knight:[],wizard:['burn']});delete s.meadow.openingPending;
 const house={...create().houses[0],x:50,y:50,hp:1};s.houses=[house];
 const resident=s.entities.find(e=>e.escapeShield);Object.assign(resident,{houseId:house.id,x:50,y:50});Object.assign(get(s,'wizard'),{x:57,y:50});
 const r=action(s,'burn','wizard',{targetId:house.id});assert.equal(get(r.state,resident.id).status,'escaped');assert.equal(r.state.lost,s.lost);
 assert(r.events.some(e=>e.type==='rescue-shield'));assert.equal(r.state.houses[0].status,'ruined');
});
