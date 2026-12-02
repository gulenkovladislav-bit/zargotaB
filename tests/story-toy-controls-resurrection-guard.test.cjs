const test=require('node:test'),assert=require('node:assert/strict');
require('../story-toy-battle-core.js');
const core=globalThis.ZargotaToyBattleCore,get=core.findTarget;
function scene(role='wizard',ruleset='interception'){
 const s=core.create(role,9,false,1.6,ruleset,{stageId:'approach'});s.houses=[];s.props=[];if(s.meadow)s.meadow.openingPending=false;
 s.entities=s.entities.filter(e=>['knight','wizard','villager','mother','minion'].includes(e.id));
 Object.assign(get(s,'knight'),{x:30,y:50});Object.assign(get(s,'wizard'),{x:75,y:50});Object.assign(get(s,'villager'),{x:35,y:65});Object.assign(get(s,'mother'),{x:15,y:75});Object.assign(get(s,'minion'),{x:36,y:50,hp:8,maxHp:8});s.combatHope=6;return s;
}
test('resurrection works above three spirits and finds room outside a crowded corpse footprint',()=>{
 const s=scene();Object.assign(get(s,'wizard'),{x:65,y:50,bodyRadius:6});Object.assign(get(s,'villager'),{x:50,y:50,hp:0,status:'fallen',bodyRadius:4});
 Object.assign(get(s,'minion'),{x:76,y:80,bodyRadius:6});
 s.entities.push({...get(s,'minion'),id:'army2',x:88,y:20},{...get(s,'minion'),id:'army3',x:88,y:80});
 s.props=[{id:'hay',x:50,y:50,bodyRadius:9,blocking:true}];
 const action={type:'summon',actorId:'wizard',targetId:'villager'},before=JSON.stringify(s);
 assert.equal(core.check(s,action).ok,true);assert.equal(JSON.stringify(s),before);
 const r=core.act(s,action);assert.equal(r.error,null);const e=r.events.find(e=>e.type==='summon'),spirit=get(r.state,e.targetId);
 assert.equal(r.state.entities.filter(e=>e.kind==='minion'&&e.hp>0).length,4);
 assert(core.distance(spirit,get(s,'villager'),1.6)>12,'expanded search is actually needed');
 for(const obstacle of [...r.state.entities.filter(e=>e.status==='active'&&e.id!==spirit.id),...s.props])assert(core.distance(spirit,obstacle,1.6)>=spirit.bodyRadius+(obstacle.bodyRadius||2)-1e-7,'new body must not overlap '+obstacle.id);
});
for(const order of ['strike-first','guard-first'])for(const ruleset of ['classic','interception'])test('shield keeps main attack, '+order+' / '+ruleset,()=>{
 let s=scene('knight',ruleset);s.ap=1;
 const strike={type:'strike',actorId:'knight',targetId:'minion'},guard={type:'guard',actorId:'knight',targetId:'villager'};
 assert.equal(core.check(s,guard).cost,0);
 for(const a of order==='strike-first'?[strike,guard]:[guard,strike]){const r=core.act(s,a);assert.equal(r.error,null);s=r.state;}
 assert.equal(get(s,'minion').hp,6);assert.equal(get(s,'knight').guardTargetId,'villager');assert.equal(s.combatHope,5);
 if(ruleset==='classic')assert.equal(s.ap,0);else assert.equal(get(s,'knight').actionsLeft,0);
 get(s,'knight').guard=false;assert.equal(core.actionAvailable(s,get(s,'knight'),'guard'),false,'consumed shield cannot be recast in the same turn');
 const next=core.endTurn(s).state;assert.equal(get(next,'knight').guardUsedThisTurn,false);
});
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
for(const role of ['wizard','knight'])test('visible numeric keys select hero skills without mass-highlighting buildings: '+role,async()=>{
 const h=harness(true,role,'ru',s=>{if(s.meadow)s.meadow.openingPending=false;},false,'interception',false,false,null,{stageId:'approach'});
 const modes=role==='wizard'?['move','cast','summon']:['move','strike','guard'],panel=h.byClass('zg-toy-stage');
 for(let i=0;i<3;i++){
  assert.equal(h.action(modes[i]).querySelector('.zg-toy-skill-shortcut').textContent,String(i+1));
  panel.dispatch('keydown',{key:String(i+1),code:'Digit'+(i+1)});assert.equal(h.action(modes[i]).getAttribute('aria-pressed'),'true');
  if(i===1)for(const house of h.host.all().filter(e=>e.classList.contains('zg-toy-house')))assert(!house.classList.contains('is-targetable'));
 }
 panel.dispatch('keydown',{key:'1',ctrlKey:true});assert.equal(h.action(modes[2]).getAttribute('aria-pressed'),'true');
 panel.dispatch('keydown',{key:'End',code:'Numpad1'});assert.equal(h.action('move').getAttribute('aria-pressed'),'true');
 h.stop();await settle();
});
