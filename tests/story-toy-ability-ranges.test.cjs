const test=require('node:test'),assert=require('node:assert/strict');
require('../story-toy-battle-core.js');
const core=globalThis.ZargotaToyBattleCore;

function battle(kind='minion',aspect=1.6){
  const role=kind==='minion'?'wizard':'knight',state=core.create(role,7,false,aspect,'interception');
  state.props=[];state.houses=[];state.combatHope=6;
  const actor=core.findTarget(state,kind==='minion'?'minion':'knight');
  if(kind==='spearman')Object.assign(actor,{kind:'spearman',damage:2,hp:3,maxHp:3});
  const target=core.findTarget(state,role==='wizard'?'knight':'minion');
  Object.assign(actor,{x:40,y:50,bodyRadius:3});Object.assign(target,{x:50,y:50,bodyRadius:3,guard:false});
  return {state,actor,target,action:{type:'strike',actorId:actor.id,targetId:target.id}};
}
function atDistance(state,actor,target,length){target.x=actor.x+length*core.metricScale(state.fieldAspect)/state.fieldAspect;target.y=actor.y;}

test('summoning reaches thirty units, a quarter farther, and the exact range edge remains legal',()=>{
  assert.equal(core.rules.summonRange,30);assert.equal(core.rules.summonRange,24*1.25);
  for(const aspect of [.7,1.6,2.8]){
    const state=core.create('wizard',7,false,aspect,'interception',{stageId:'meadow'});
    state.skipOpening=true;state.meadow.openingPending=false;state.props=[];state.houses=[];
    state.entities=state.entities.filter(e=>['knight','wizard','mother','other'].includes(e.id));
    const actor=core.findTarget(state,'wizard'),body=core.findTarget(state,'other');
    Object.assign(actor,{x:35,y:50});Object.assign(body,{hp:0,status:'fallen'});
    Object.assign(core.findTarget(state,'knight'),{x:15,y:20});Object.assign(core.findTarget(state,'mother'),{x:15,y:80});
    assert.equal(core.abilityRange(state,'summon',actor),30);
    for(const length of [24.5,29.9,30]){
      atDistance(state,actor,body,length);assert.equal(core.check(state,{type:'summon',actorId:actor.id,targetId:body.id}).ok,true,aspect+' aspect: '+length+' range');
    }
    atDistance(state,actor,body,30.01);assert.equal(core.check(state,{type:'summon',actorId:actor.id,targetId:body.id}).error,'out-of-range');
  }
});

test('small portraits retain the original melee reach instead of receiving an unconditional buff',()=>{
  for(const kind of ['knight','minion','spearman']){
    const {state,actor,target,action}=battle(kind),base=kind==='spearman'?15:11;
    assert.equal(core.abilityRange(state,'strike',actor),base);assert.equal(core.abilityRange(state,'strike',actor,target),base);
    atDistance(state,actor,target,base);assert.equal(core.check(state,action).ok,true);
    atDistance(state,actor,target,base+.01);assert.equal(core.check(state,action).error,'out-of-range');
  }
});

test('enlarged touching portraits get only a small edge tolerance, shared by preview and the real attack',()=>{
  for(const aspect of [.7,1.6,2.8])for(const kind of ['knight','minion','spearman']){
    const {state,actor,target,action}=battle(kind,aspect);actor.bodyRadius=10;target.bodyRadius=9;state.contactGap=1.2;
    const contact=actor.bodyRadius+target.bodyRadius+state.contactGap,effective=core.abilityRange(state,'strike',actor,target);
    assert(Math.abs(effective-(contact+.8))<1e-8);
    atDistance(state,actor,target,contact+.7);assert.equal(core.check(state,action).ok,true,'visible edges almost touch');
    const result=core.act(state,action);assert.equal(result.error,null);assert(core.findTarget(result.state,target.id).hp<target.hp);
    atDistance(state,actor,target,effective+.01);assert.equal(core.check(state,action).error,'out-of-range','tolerance does not authorize a genuinely distant hit');
  }
});

test('melee edge tolerance does not extend arrows, spells or guard and does not swallow long-reach upgrades',()=>{
  const {state,actor,target}=battle('knight');actor.bodyRadius=20;target.bodyRadius=20;state.contactGap=1;
  for(const [type,range] of [['shoot',40],['cast',44],['guard',26],['summon',30]])assert.equal(core.abilityRange(state,type,actor,target),range);
  actor.bodyRadius=3;target.bodyRadius=3;state.upgrades={knight:['longreach'],wizard:[]};
  assert.equal(core.abilityRange(state,'strike',actor,target),19);
  atDistance(state,actor,target,19);assert.equal(core.check(state,{type:'strike',actorId:actor.id,targetId:target.id}).ok,true);
});
