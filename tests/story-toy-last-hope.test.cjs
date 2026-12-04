const test=require('node:test'),assert=require('node:assert/strict');
require('../story-toy-battle-core.js');const core=globalThis.ZargotaToyBattleCore,get=core.findTarget;
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
function prepare(s){s.skipOpening=true;s.meadow.openingPending=false;s.props=[];s.houses=[];s.combatHope=1;Object.assign(get(s,'knight'),{x:48,y:50,hp:1});Object.assign(get(s,'wizard'),{x:64,y:50});}
test('last hope is consumed before the finishing blow, no health is lost and retreat keeps zero hope',()=>{
 for(const stageId of ['meadow','approach','village','outskirts']){
  const s=core.create('wizard',1,false,1.6,'interception',{stageId,deferFinale:true});prepare(s);
  const r=core.act(s,{type:'cast',actorId:'wizard',targetId:'knight'});assert.equal(r.error,null);
  assert.equal(r.state.combatHope,0);assert.equal(r.state.outcome.hope,0);assert.equal(get(r.state,'knight').hp,1);assert.equal(get(r.state,'knight').status,'retreated');
  const paid=r.events.findIndex(e=>e.type==='hope'&&e.cause==='last-guard'),contact=r.events.findIndex(e=>e.type==='cast'&&e.lastHopeGuard),retreat=r.events.findIndex(e=>e.type==='retreat');
  assert(paid>=0&&contact>paid&&retreat>contact);assert.equal(r.events[paid].amount,-1);assert(!r.events.some(e=>e.type==='hit'&&e.targetId==='knight'));
  const departure=r.events.findIndex(e=>e.type==='move'&&e.retreating);
  assert(departure>contact&&departure<retreat,'every stage visibly moves the knight after the shield');
  assert(r.events[departure].to.x < -5,'the complete token exits the image, not just the playable field');
  assert.equal(r.events[departure].state.entities.find(e=>e.id==='knight').status,'active');
  assert.notEqual(r.events[departure].state.phase,'ended');
  assert.equal(r.events[retreat].completed,true);
  assert.equal(r.events[departure].state.combatHope,0);assert.equal(core.playerDefeated(r.state,'knight'),false);
  assert.equal(core.act(r.state,{type:'cast',actorId:'wizard',targetId:'knight'}).error,'ended');
 }
});
test('ordinary hits, practice and an empty reserve cannot trigger the last-hope rescue',()=>{
 for(const mode of ['ordinary','practice','empty']){
  const s=core.create('wizard',1,false,1.6,'interception',{stageId:'approach'});prepare(s);
  if(mode==='ordinary')get(s,'knight').hp=3;if(mode==='practice')s.practice=true;if(mode==='empty')s.combatHope=0;
  const r=core.act(s,{type:'cast',actorId:'wizard',targetId:'knight'});assert.equal(r.error,null);assert(!r.events.some(e=>e.lastHopeGuard));
  if(mode==='empty')assert.equal(get(r.state,'knight').status,'fallen');
 }
});
test('the final scene spends the same last spark on attack, never on a rescue shield',()=>{
 const s=core.create('knight',1,false,1.6,'interception',{stageId:'finale',finale:true});
 const r=core.act(s,{type:'last-charge',actorId:'knight'});assert.equal(r.error,null);assert.equal(r.state.combatHope,0);
 assert.equal(r.events.filter(e=>e.type==='hope'&&e.cause==='last-charge').length,1);assert(!r.events.some(e=>e.lastHopeGuard||e.cause==='last-guard'));
});
test('hope flies from its slots before the white shield, then all temporary effects are released',async()=>{
 const h=harness(false,'wizard','ru',prepare,false,'interception',false,false,null,{stageId:'approach'});
 h.action('cast').click();h.token('knight').click();await settle();
 assert(h.byClass('zg-toy-hope-flight'));assert(h.sounds.includes('hope-flight'));assert(!h.byClass('zg-toy-last-hope-shield'));
 let found=false;
 for(let i=0;i<70;i++){await h.advance(40);if(h.byClass('zg-toy-last-hope-shield')){found=true;break;}}
 assert(found,'shield appears at contact');assert.equal(h.sounds.filter(c=>c==='hope-shield').length,1);assert(!h.sounds.includes('hurt'));
 assert.equal(h.byClass('zg-toy-stage-hope').getAttribute('aria-valuenow'),'0','the upper-left meter is empty while the shield blocks the blow');
 h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.byClass('zg-toy-hope-flight'),null);assert.equal(h.byClass('zg-toy-last-hope-shield'),null);
});
test('ordinary skill payment flies the correct two sparks without invoking the rescue',async()=>{
 const h=harness(false,'knight','uk',s=>{prepare(s);s.combatHope=3;Object.assign(get(s,'minion'),{x:52,y:50});},false,'interception',false,false,null,{stageId:'approach',upgrades:{knight:['sweep'],wizard:[]}});
 h.action('sweep').click();await settle();assert.equal(h.host.querySelectorAll('.zg-toy-hope-flight').length,2);
 await h.advance(1600);assert.equal(h.state.combatHope,1);assert(!h.sounds.includes('hope-shield'));h.stop();await settle();assert.equal(h.frames.size,0);
});
test('reduced motion retains semantic hope sounds with no flight particles or orphan frames',async()=>{
 const h=harness(true,'wizard','uk',prepare,false,'interception',false,false,null,{stageId:'approach'});
 h.action('cast').click();h.token('knight').click();await settle();assert.equal(h.state.combatHope,0);assert.equal(h.byClass('zg-toy-hope-flight'),null);assert.equal(h.sounds.filter(c=>c==='hope-shield').length,1);h.stop();await settle();assert.equal(h.frames.size,0);
});

test('last shield exits even at the exit line or surrounded with no ordinary move available',()=>{
 for(const stageId of ['meadow','approach','village','outskirts'])for(const surrounded of [false,true]){
  const s=core.create('wizard',1,false,1.6,'interception',{stageId,deferFinale:true});prepare(s);
  const knight=get(s,'knight');Object.assign(knight,{x:12,y:50,movesLeft:0,actionsLeft:0});Object.assign(get(s,'wizard'),{x:28,y:50});
  if(surrounded)s.props=[{id:'blocked-editor-exit',x:12,y:50,bodyRadius:30,blocking:true}];
  const r=core.act(s,{type:'cast',actorId:'wizard',targetId:'knight'});assert.equal(r.error,null);
  const departure=r.events.find(e=>e.type==='move'&&e.retreating),retreat=r.events.find(e=>e.type==='retreat');
  assert(departure);assert.deepEqual(departure.path[0],departure.from);assert.deepEqual(departure.path.at(-1),departure.to);
  assert(departure.to.x < -5);assert.equal(retreat.completed,true);assert.equal(r.events.at(-1).type,'end');
  assert.equal(r.state.outcome.reason,stageId==='outskirts'?'finale-ready':'escaped');
 }
});
test('retreat follows a scenery detour rather than the old direct segment through it',()=>{
 const s=core.create('wizard',1,false,1.6,'interception',{stageId:'approach'});prepare(s);
 s.entities=s.entities.filter(e=>['knight','wizard'].includes(e.id));
 s.props=[{id:'retreat-obstacle',x:28,y:50,bodyRadius:8,blocking:true}];
 const r=core.act(s,{type:'cast',actorId:'wizard',targetId:'knight'});assert.equal(r.error,null);
 const path=r.events.find(e=>e.type==='move'&&e.retreating).path;
 assert(path.length>2);assert(path.some(p=>Math.abs(p.y-50)>5));assert(path.at(-1).x<0);
});
test('all four stages keep the knight visible while withdrawing and delay results until off-map, also after an area hit',async()=>{
 for(const stageId of ['meadow','approach','village','outskirts'])for(const area of [false,true]){
  const h=harness(false,'wizard','ru',prepare,false,'interception',false,false,null,{stageId,deferFinale:true,upgrades:{wizard:area?['wide-magic']:[],knight:[]}});
  h.action('cast').click();h.token('knight').click();await settle();
  const positions=[];let finished=false;
  for(let i=0;i<250;i++){
   await h.advance(40);const token=h.token('knight'),x=parseFloat(token.style.left);
   if(token.dataset.moving==='true'){
    positions.push(x);assert.equal(token.dataset.status,'active');assert(!h.byClass('zg-toy-stage-outcome'),'results must wait for the visible departure');
   }
   if(h.byClass('zg-toy-stage-outcome')){assert(x < -5);finished=true;break;}
  }
  assert(finished,stageId+' eventually shows results');
  assert(positions.length>100,'a half-field retreat must remain visible for several seconds, not collapse into a dash');
  assert(positions.slice(1).every((x,i)=>Math.abs(x-positions[i])<1),'retreat advances at ordinary walking speed between 40 ms frames');
  assert(positions.some(x=>x>0&&x<40),'knight crosses the field');assert(positions.some(x=>x<0),'knight crosses the image edge');
  h.stop();await settle();assert.equal(h.frames.size,0);
 }
});

test('killing the last resident still animates the living knight off all four campaign fields',()=>{
 for(const stageId of ['meadow','approach','village','outskirts']){
  const s=core.create('wizard',1,false,1.6,'interception',{stageId,deferFinale:true});prepare(s);
  const people=s.entities.filter(e=>e.team==='civilian');for(const resident of people){resident.hp=0;resident.status='fallen';}
  const last=people[0];Object.assign(last,{hp:1,status:'active',x:60,y:60,escapeShield:false});s.lost=people.length-1;
  Object.assign(get(s,'knight'),{hp:3,guard:false});s.combatHope=1;
  const r=core.act(s,{type:'cast',actorId:'wizard',targetId:last.id});assert.equal(r.error,null);
  assert.equal(r.state.lost,people.length);assert.equal(r.state.rescued,0);assert.equal(get(r.state,'knight').hp,3);
  const movement=r.events.find(e=>e.type==='move'&&e.retreating);
  assert(movement&&movement.to.x<0);assert.equal(get(movement.state,'knight').status,'active');
  assert.equal(r.events.at(-2).type,'retreat');assert.equal(r.events.at(-1).type,'end');
  assert.equal(r.state.outcome.knightRetreated,true);assert.equal(r.state.outcome.reason,stageId==='outskirts'?'finale-ready':'escaped');
  assert.equal(r.state.outcome.result,stageId==='outskirts'?'finale-ready':'none-saved');
  assert.equal(core.campaignCarry(r.state).survivorIds.length,0);
 }
});
