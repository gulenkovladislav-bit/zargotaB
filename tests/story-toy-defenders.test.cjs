const test=require('node:test'),assert=require('node:assert/strict');
require('../story-toy-battle-core.js');
require('../story-toy-layouts.js');
const core=globalThis.ZargotaToyBattleCore,find=core.findTarget;
const create=(stageId='approach',role='knight')=>core.create(role,17,false,1.6,'interception',{stageId});
const act=(state,type,actorId,targetId)=>{
  const result=core.act(state,{type,actorId,targetId});assert.equal(result.error,null);return result;
};

test('archers and spearmen are local knight defenders with their own health and damage',()=>{
  const approach=create(),village=create('village');
  const archers=approach.entities.filter(e=>e.kind==='archer'),spearmen=village.entities.filter(e=>e.kind==='spearman');
  assert.equal(archers.length,2);assert.equal(spearmen.length,2);
  assert(archers.every(e=>e.team==='knight'&&e.hp===2&&e.maxHp===2&&e.damage===1));
  assert(spearmen.every(e=>e.team==='knight'&&e.hp===3&&e.maxHp===3&&e.damage===2));
  for(const stageId of ['meadow','outskirts'])assert(!create(stageId).entities.some(e=>['archer','spearman'].includes(e.kind)));
  assert.equal(core.hopeRegen(approach),5,'armed defenders are not extra sources of hope');
  const carry=core.campaignCarry(approach);
  assert(!carry.residents.some(e=>e.kind==='archer'));assert(!carry.spirits.some(e=>e.kind==='archer'));
  const later=core.create('knight',17,false,1.6,'interception',{stageId:'village',carry});
  assert(!later.entities.some(e=>e.kind==='archer'));assert.equal(later.entities.filter(e=>e.kind==='spearman').length,2);
  const layout=globalThis.ZargotaToyLayouts.defaults('approach');layout.objects=layout.objects.filter(e=>!['archer','spearman'].includes(e.kind));
  const authored=core.create('knight',17,false,1.6,'interception',{stageId:'approach',layout});
  assert(!authored.entities.some(e=>['archer','spearman'].includes(e.kind)),'an authored layout chooses its own local defenders');
});

test('an archer fires a real one-damage shoot event without spending the knight turn or hope',()=>{
  const state=create(),archer=find(state,'archer-north'),target=find(state,'minion');
  Object.assign(archer,{x:45,y:40});Object.assign(target,{x:65,y:40});state.combatHope=0;
  const result=act(state,'shoot',archer.id,target.id),next=result.state;
  assert.equal(find(next,target.id).hp,1);assert.equal(find(next,archer.id).actionsLeft,0);
  assert.equal(find(next,archer.id).movesLeft,1);assert.equal(find(next,'knight').actionsLeft,1);assert.equal(find(next,'knight').movesLeft,1);
  assert.equal(next.combatHope,0);assert.equal(core.hopeCost('shoot',archer),0);
  const shot=result.events.find(e=>e.type==='shoot');assert(shot);
  assert.deepEqual({actorId:shot.actorId,targetId:shot.targetId,from:shot.from,to:shot.to,damage:shot.damage},{actorId:archer.id,targetId:target.id,from:{x:45,y:40},to:{x:65,y:40},damage:1});
  assert(result.events.some(e=>e.type==='hit'&&e.targetId===target.id&&e.amount===1));
  assert.equal(core.check(next,{type:'shoot',actorId:archer.id,targetId:target.id}).ok,false,'a second shot needs a new turn');
  assert(core.actionAvailable(next,find(next,archer.id),'move'));
});

test('weapon ranges differ and neither kind gains the other weapon or civilian abilities',()=>{
  const state=create(),archer=find(state,'archer-north'),wizard=find(state,'wizard');
  Object.assign(archer,{x:40,y:50});Object.assign(wizard,{x:65,y:50});
  assert.equal(core.abilityRange(state,'shoot',archer),40);
  assert.equal(core.check(state,{type:'shoot',actorId:archer.id,targetId:wizard.id}).ok,true);
  wizard.x=65.1;assert.equal(core.check(state,{type:'shoot',actorId:archer.id,targetId:wizard.id}).error,'out-of-range');
  for(const type of ['strike','hide','enter','cast','guard','summon'])assert.equal(core.check(state,{type,actorId:archer.id,targetId:'villager'}).error,'invalid-action');
  assert.equal(core.check(state,{type:'shoot',actorId:archer.id,targetId:'villager'}).error,'invalid-target');
  const spears=create('village'),spear=find(spears,'spearman-north'),spirit=find(spears,'minion');
  Object.assign(spear,{x:40,y:50});Object.assign(spirit,{x:40,y:64.5});spears.combatHope=0;
  assert.equal(core.abilityRange(spears,'strike',spear),15);
  const result=act(spears,'strike',spear.id,spirit.id);
  assert.equal(find(result.state,spirit.id).status,'fallen');assert.equal(find(result.state,spirit.id).hp,0);
  assert.equal(result.state.combatHope,0);assert.equal(find(result.state,spear.id).actionsLeft,0);assert.equal(find(result.state,spear.id).movesLeft,1);
  assert.equal(core.check(spears,{type:'shoot',actorId:spear.id,targetId:spirit.id}).error,'invalid-action');
});

test('troops and a numerically superior knight can hit the wizard',()=>{
  for(const [stageId,kind,type]of[['approach','archer','shoot'],['village','spearman','strike']]){
    const state=create(stageId),troop=state.entities.find(e=>e.kind===kind),wizard=find(state,'wizard');
    Object.assign(troop,{x:65,y:50});Object.assign(wizard,{x:70,y:50});
    const result=act(state,type,troop.id,wizard.id);assert.equal(find(result.state,'wizard').hp,5-troop.damage);
    Object.assign(find(state,'knight'),{x:65,y:50});
    state.entities=state.entities.filter(e=>e.kind!=='minion');
    assert.equal(core.check(state,{type:'strike',actorId:'knight',targetId:'wizard'}).error,null);
  }
});

test('enemy attacks can kill a defender without a civilian loss or hope penalty, leaving a raisable corpse',()=>{
  const state=create('approach','wizard'),archer=find(state,'archer-north');
  state.meadow.openingPending=false;Object.assign(archer,{x:55,y:50,hp:1});Object.assign(find(state,'wizard'),{x:65,y:50});
  const beforeHope=state.combatHope,result=act(state,'cast','wizard',archer.id),next=result.state;
  assert.equal(find(next,archer.id).status,'fallen');assert.equal(next.lost,0);assert.equal(next.combatHope,beforeHope);
  assert(result.events.some(e=>e.type==='fall'&&e.kind==='archer'));assert(!result.events.some(e=>e.type==='hope'));
  find(next,'wizard').actionsLeft=1;
  assert.equal(core.isRaisable(find(next,archer.id)),true);
  assert.equal(core.check(next,{type:'summon',actorId:'wizard',targetId:archer.id}).ok,true);
});

test('defender AI uses both archers while the knight retains and uses his own action',()=>{
  const state=create('approach','wizard');state.meadow.openingPending=false;state.houses=[];state.props=[];
  const set=(id,props)=>Object.assign(find(state,id),props);
  set('archer-north',{x:45,y:35});set('archer-south',{x:45,y:65});set('minion',{x:55,y:50,hp:10,maxHp:10});
  set('knight',{x:30,y:50});set('wizard',{x:88,y:20});
  state.entities.filter(e=>e.team==='civilian').forEach((e,i)=>Object.assign(e,{x:25+i*5,y:80}));
  const result=core.endTurn(state);assert.equal(result.error,null);
  assert.equal(result.events.filter(e=>e.type==='shoot').length,2);
  assert.deepEqual(new Set(result.events.filter(e=>e.type==='shoot').map(e=>e.actorId)),new Set(['archer-north','archer-south']));
  assert(result.events.some(e=>e.actorId==='knight'&&['guard','strike','move'].includes(e.type)),'support actions do not replace the knight turn');
  assert(result.state.entities.filter(e=>e.team==='civilian').every(e=>e.status==='escaped'||e.actionsLeft===0),'all five residents receive their own action');
  assert(!result.events.some(e=>e.type==='move'&&e.actorId.startsWith('archer-')),'archers hold after firing instead of spending a step on a pursuit');
  assert(result.events.length<100,'two defenders do not loop or consume the AI safety bound');
});

test('defenders finish a wounded spirit and advance against an isolated distant wizard',()=>{
  const state=create('approach','wizard');state.meadow.openingPending=false;state.houses=[];state.props=[];
  Object.assign(find(state,'archer-north'),{x:45,y:35});Object.assign(find(state,'archer-south'),{x:45,y:65});
  Object.assign(find(state,'minion'),{x:55,y:35,hp:3,maxHp:3});
  state.entities.push({...find(state,'minion'),id:'wounded-spirit',x:55,y:65,hp:1});
  Object.assign(find(state,'wizard'),{x:88,y:20});
  const result=core.endTurn(state);
  assert.equal(result.events.find(e=>e.type==='shoot').targetId,'wounded-spirit');
  assert.equal(find(result.state,'wounded-spirit').status,'fallen');
  const quiet=create('approach','wizard');quiet.meadow.openingPending=false;quiet.houses=[];quiet.props=[];
  quiet.entities=quiet.entities.filter(e=>e.kind!=='minion');
  Object.assign(find(quiet,'wizard'),{x:88,y:50});
  Object.assign(find(quiet,'archer-north'),{x:20,y:20});Object.assign(find(quiet,'archer-south'),{x:20,y:80});
  assert(core.endTurn(quiet).events.some(e=>e.type==='move'&&e.actorId.startsWith('archer-')),'defenders advance when their side outnumbers the isolated wizard');
});
