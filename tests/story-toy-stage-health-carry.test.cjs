const test=require('node:test'),assert=require('node:assert/strict');
require('../story-toy-battle-core.js');require('../story-toy-layouts.js');
const core=globalThis.ZargotaToyBattleCore,get=core.findTarget;
const stages=['meadow','approach','village','outskirts'];
const authored={version:1,opening:false,objects:[
 {id:'knight',kind:'knight',x:30,y:40,hp:7},
 {id:'wizard',kind:'wizard',x:80,y:40,hp:8},
 {id:'mother',kind:'mother',x:30,y:70,hp:1}
]};
const create=(stageId,carry,layout,upgrades)=>core.create('knight',1,false,1.6,'interception',{stageId,carry,layout,upgrades});

test('both heroes heal on each new field, knight maximum grows, same-field resume keeps wounds and finale starts the knight at one HP',()=>{
 for(const layout of [undefined,authored]){
  let state=create('meadow',undefined,layout),base=get(state,'knight').maxHp;
  get(state,'knight').hp=2;get(state,'wizard').hp=3;
  const wizardMax=get(state,'wizard').maxHp;
  for(let i=1;i<stages.length;i++){
   const carry=core.campaignCarry(state),before=JSON.stringify(carry);
   state=create(stages[i],carry,layout);
   assert.equal(JSON.stringify(carry),before);
   assert.equal(get(state,'knight').maxHp,base+i);
   assert.equal(get(state,'knight').hp,base+i);
   assert.equal(get(state,'wizard').maxHp,wizardMax);assert.equal(get(state,'wizard').hp,wizardMax);
   get(state,'knight').hp=2;get(state,'wizard').hp=3;
   const same=create(stages[i],core.campaignCarry(state),layout);
   assert.equal(get(same,'knight').maxHp,base+i,'reapplying same stage cannot farm health');
   assert.equal(get(same,'knight').hp,2);assert.equal(get(same,'wizard').hp,3);
  }
  const finale=create('finale',core.campaignCarry(state));
  assert.equal(get(finale,'knight').maxHp,get(state,'knight').maxHp,'cinematic does not award a fifth level');
  assert.equal(get(finale,'knight').hp,1);assert.equal(get(finale,'wizard').hp,3);
 }
});

test('edited hero receives new upgrade health once alongside stage growth',()=>{
 const state=create('meadow',undefined,authored);get(state,'knight').hp=2;
 const upgrades={knight:['reinforce'],wizard:[]},next=create('approach',core.campaignCarry(state),authored,upgrades);
 assert.equal(get(next,'knight').maxHp,10);assert.equal(get(next,'knight').hp,10);
 const third=create('village',core.campaignCarry(next),authored,upgrades);
 assert.equal(get(third,'knight').maxHp,11);assert.equal(get(third,'knight').hp,11);
});

test('a fallen hero is not revived by stage growth, and absent legacy army is not replaced',()=>{
 const state=create('meadow');get(state,'knight').hp=0;get(state,'knight').status='fallen';
 const carry=core.campaignCarry(state);delete carry.spirits;
 for(const layout of [undefined,authored]){
  const next=create('approach',carry,layout);
  assert.equal(get(next,'knight').hp,0);assert.equal(get(next,'knight').status,'fallen');
  assert.equal(next.entities.filter(e=>e.kind==='minion').length,0);
 }
});

test('only the rolled unraised casualties join the surviving army after combat',()=>{
 const state=create('approach');
 for(const e of state.entities.filter(e=>e.team==='civilian'||['archer','spearman'].includes(e.kind))){e.status='fallen';e.hp=0;}
 get(state,'mother').status='escaped';get(state,'mother').hp=1;
 state.lost=4;state.souls=6;
 const carry=core.campaignCarry(state),next=create('village',carry);
 assert.equal(carry.souls,6);assert.equal(carry.spirits.length,2);
 assert.equal(carry.spirits[1].sourceCorpseId,'resident4');
 assert.deepEqual(core.campaignCarry(state),carry,'building a preview twice does not duplicate the army');
 assert.equal(new Set(carry.spirits.map(e=>e.id)).size,2);
 assert.deepEqual(next.entities.filter(e=>e.kind==='minion').map(e=>e.id),carry.spirits.map(e=>e.id));
 assert.equal(state.entities.filter(e=>e.raised).length,0);
});


test('used corpses and destroyed spirits never return; fresh raised spirits honor sturdy',()=>{
 const state=create('approach',undefined,undefined,{wizard:['sturdy'],knight:[]});
 state.recruitSeed=3;
 const humans=state.entities.filter(e=>e.team==='civilian');
 for(const e of humans.slice(0,3)){e.hp=0;e.status='fallen';}
 humans[0].raised=true;
 const spirit=state.entities.find(e=>e.kind==='minion');spirit.id='summoned-1';spirit.hp=0;spirit.status='fallen';
 state.summons=0;
 const before=JSON.stringify(state),carry=core.campaignCarry(state);
 assert.equal(JSON.stringify(state),before,'carry calculation does not mutate played battle');
 assert.deepEqual(carry.spirits.map(e=>e.id),['summoned-2']);
 assert.equal(carry.spirits[0].sourceCorpseId,'other');
 assert(carry.spirits.every(e=>e.hp===3&&e.maxHp===3));assert.equal(carry.summons,2);
 const next=create('village',carry);assert.equal(core.campaignCarry(next).spirits.length,1);
});

test('post-battle recruitment is 25% per body, stable after reload and independent of survivors and combat rolls',()=>{
 let recruited=0,bodies=0;const counts=new Set(),kinds=new Set();
 for(let seed=0;seed<1000;seed++){
  const state=core.create('knight',seed,false,1.6,'interception',{stageId:'approach'});
  const humans=state.entities.filter(e=>e.team==='civilian'||['archer','spearman'].includes(e.kind));
  for(const human of humans){human.hp=0;human.status='fallen';}
  state.entities.push({...state.entities.find(e=>e.kind==='minion'),id:'summoned-90',hp:1});state.summons=90;
  const before=JSON.stringify(state),carry=core.campaignCarry(state);
  assert.equal(JSON.stringify(state),before);
  assert(carry.spirits.some(e=>e.id==='summoned-90'&&e.hp===1),'wounded manually raised survivors always carry');
  assert(carry.spirits.some(e=>e.id==='minion'));
  const rolled=carry.spirits.filter(e=>e.sourceCorpseId);recruited+=rolled.length;bodies+=humans.length;counts.add(rolled.length);
  for(const e of rolled)kinds.add(get(state,e.sourceCorpseId).kind);
  const reloaded=JSON.parse(before);reloaded.randomSeed=123456;
  assert.deepEqual(core.campaignCarry(reloaded),carry);
 }
 assert(recruited/bodies>.23&&recruited/bodies<.27,'observed rate must remain near 25%, not a fixed quota');
 assert(counts.has(0)&&counts.size>3,'the actual reinforcement count varies');
 assert(kinds.has('archer')&&kinds.has('villager'),'both defenders and civilians participate');
});
