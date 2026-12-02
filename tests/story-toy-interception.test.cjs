const test=require('node:test'),assert=require('node:assert/strict');
require('../story-toy-battle-core.js');const core=globalThis.ZargotaToyBattleCore;
const unit=(s,id)=>s.entities.find(e=>e.id===id);
const create=(role='knight',practice=false,aspect=1.6)=>core.create(role,1,practice,aspect,'interception');
function act(s,type,id,extra={}){const r=core.act(s,{type,actorId:id,...extra});assert.equal(r.error,null);return r;}
function contact(practice=false){
  const s=create('knight',practice);s.entities=s.entities.filter(e=>['knight','mother','minion','other'].includes(e.id));
  Object.assign(unit(s,'mother'),{x:40,y:50,bodyRadius:1});Object.assign(unit(s,'minion'),{x:47,y:44,bodyRadius:1});
  Object.assign(unit(s,'knight'),{x:20,y:80,bodyRadius:1});Object.assign(unit(s,'other'),{x:20,y:20,bodyRadius:1});return s;
}
test('trial is opt-in; each figure retains its own step and ability',()=>{
  assert.equal(core.interception(core.create('knight')),false);
  let s=create();s=act(s,'move','knight',{x:43,y:50}).state;
  assert.equal(core.actionAvailable(s,unit(s,'knight'),'move'),false);
  assert(core.actionAvailable(s,unit(s,'knight'),'guard'));assert(core.actionAvailable(s,unit(s,'mother'),'move'));
  s=act(s,'guard','knight',{targetId:'mother'}).state;assert.equal(s.combatHope,2);
  assert.equal(core.actionAvailable(s,unit(s,'knight'),'strike'),true);
  assert(core.actionAvailable(s,unit(s,'mother'),'hide'));
  assert.equal(core.check(s,{type:'move',actorId:'knight',x:42,y:50}).error,'unit-action-spent');
});
test('wizard and both minions retain individual moves; manual attacks still obey range',()=>{
  let s=create('wizard');
  for(const id of ['wizard','minion','minion2']){const a=unit(s,id);s=act(s,'move',id,{x:a.x-3,y:a.y}).state;}
  assert(core.actionAvailable(s,unit(s,'wizard'),'cast'));
  assert.equal(core.check(s,{type:'strike',actorId:'minion',targetId:'mother'}).error,'out-of-range');
});
test('resident chooses step or shelter, uses shorter range, and no longer flees automatically',()=>{
  let s=create();s=act(s,'hide','mother').state;assert.equal(core.actionAvailable(s,unit(s,'mother'),'move'),false);
  const before=unit(s,'mother').x;s=core.endTurn(s).state;assert.equal(unit(s,'mother').x,before);
  assert.equal(core.check(create(),{type:'move',actorId:'mother',x:20,y:50}).error,'out-of-range');
  s=create();s=act(s,'move','mother',{x:30,y:50}).state;assert.equal(core.actionAvailable(s,unit(s,'mother'),'hide'),false);
});
test('preview and contact agree; a lethal interception stops at entry rather than finishing the path',()=>{
  const s=contact(),before=JSON.stringify(s),path=[{x:40,y:50},{x:45,y:50}];
  const risk=core.interceptionPreview(s,'mother',path);assert(risk&&risk.lethal);assert(risk.at.x>40&&risk.at.x<45);
  assert.equal(JSON.stringify(s),before,'preview never changes the seed, charge or state');
  const r=act(s,'move','mother',{x:45,y:50,path});assert.equal(JSON.stringify(s),before);
  assert.equal(unit(r.state,'mother').status,'fallen');assert.equal(unit(r.state,'mother').x,risk.at.x);
  assert.equal(r.events.filter(e=>e.type==='intercept').length,1);assert(!unit(r.state,'minion').reactionReady);
  assert(r.events.findIndex(e=>e.type==='move')<r.events.findIndex(e=>e.type==='strike'));
});
test('knight takes the hit at the crossing; survivor continues the remaining path',()=>{
  const s=contact();Object.assign(unit(s,'knight'),{x:40,y:65,guard:true,guardTargetId:'mother'});
  const risk=core.interceptionPreview(s,'mother',[{x:40,y:50},{x:45,y:50}]);assert.equal(risk.protectedBy,'knight');
  const r=act(s,'move','mother',{x:45,y:50});assert.equal(unit(r.state,'knight').hp,4);assert(!unit(r.state,'knight').guard);
  assert.equal(unit(r.state,'mother').hp,1);assert.equal(unit(r.state,'mother').x,45);assert.equal(r.events.filter(e=>e.type==='move').length,2);
});
test('each overlapping spirit intercepts once, and charges reset on a new round',()=>{
  const s=contact(true);s.entities.push({...unit(s,'minion'),id:'second',y:56});
  let r=act(s,'move','mother',{x:45,y:50});assert.equal(r.events.filter(e=>e.type==='intercept').length,2);
  assert.equal(r.state.entities.filter(e=>e.kind==='minion'&&e.reactionReady).length,0);
  r.state.entities=r.state.entities.filter(e=>e.id!=='second');
  r=act(r.state,'move','mother',{x:40,y:50});assert.equal(r.events.filter(e=>e.type==='intercept').length,0);
  const reset=core.endTurn(r.state);assert(unit(reset.state,'minion').reactionReady);
});
test('moving a spirit beside a resident never triggers a free attack; new summons wait',()=>{
  let s=create('wizard');Object.assign(unit(s,'minion'),{x:40,y:42});
  let r=act(s,'move','minion',{x:35,y:42});assert(!r.events.some(e=>e.type==='hit'||e.type==='intercept'));
  s=create('wizard',true);r=act(s,'summon','wizard',{x:77,y:65});const newborn=unit(r.state,'summoned-1');
  assert.equal(newborn.movesLeft,0);assert.equal(newborn.reactionReady,false);
  r.state.practice=false;assert.equal(core.actionAvailable(r.state,newborn,'move'),false);
});
test('safe routes never trigger interception',()=>{
  const s=contact();assert.equal(core.interceptionPreview(s,'mother',[{x:40,y:50},{x:36,y:55}]),null);
});
test('manual strike leaves one independent interception; a second passer cannot spend it twice',()=>{
 let s=contact();s.role='wizard';Object.assign(unit(s,'other'),{x:47,y:35,hp:3,maxHp:3});
 s=act(s,'strike','minion',{targetId:'other'}).state;
 assert.equal(unit(s,'minion').actionsLeft,0);assert.equal(unit(s,'minion').reactionReady,true);
 s.role='knight';let r=act(s,'move','mother',{x:45,y:50});
 assert.equal(r.events.filter(e=>e.type==='intercept').length,1);
 assert.equal(unit(r.state,'minion').reactionReady,false);
 Object.assign(unit(r.state,'other'),{x:40,y:50,actionsLeft:1});
 r=act(r.state,'move','other',{x:45,y:50});assert(!r.events.some(e=>e.type==='intercept'));
});
for(const kind of ['knight','archer','spearman'])test('passive intercepts a passing '+kind+' once and matches the preview',()=>{
 const s=contact();Object.assign(unit(s,'mother'),{x:20,y:35});
 const target=kind==='knight'?unit(s,'knight'):{...unit(s,'knight'),id:kind,kind,hp:3,maxHp:3};
 if(kind!=='knight')s.entities.push(target);
 Object.assign(target,{x:40,y:50});const hp=target.hp,path=[{x:40,y:50},{x:45,y:50}];
 const risk=core.interceptionPreview(s,target.id,path);assert(risk);assert.equal(risk.targetId,target.id);
 const result=act(s,'move',target.id,{x:45,y:50,path});
 assert.equal(unit(result.state,target.id).hp,hp-1);assert.equal(unit(result.state,target.id).x,45);
 assert.equal(result.events.filter(e=>e.type==='intercept').length,1);
 assert.equal(unit(result.state,'minion').reactionReady,false);assert.equal(unit(result.state,'minion').actionsLeft,1);
});
test('reaction radius is circular in screen space on wide and tall boards',()=>{
  for(const aspect of [.8,3]){
    const s=contact(),a=unit(s,'mother'),spirit=unit(s,'minion');s.fieldAspect=aspect;Object.assign(spirit,{x:50,y:50});
    const scale=core.metricScale(aspect);
    for(const angle of [0,Math.PI/2,Math.PI/3]){
      const point=r=>({x:50+Math.cos(angle)*r*scale/aspect,y:50+Math.sin(angle)*r*scale});Object.assign(a,point(15));
      const risk=core.interceptionPreview(s,a.id,[point(15),point(7)]);assert(risk);assert(Math.abs(core.distance(risk.at,spirit,aspect)-11)<1e-7);
    }
  }
});
test('opponent uses multiple units and returns control without exceeding per-unit budgets',()=>{
  const s=create('knight'),before=JSON.stringify(s),r=core.endTurn(s);assert.equal(JSON.stringify(s),before);
  const movers=r.events.filter(e=>e.type==='intent'&&e.action==='move').map(e=>e.actorId);
  assert(movers.includes('minion')&&movers.includes('minion2'));assert.equal(new Set(movers).size,movers.length);
  assert(!r.events.some(e=>e.type==='strike'&&!e.reaction));assert.equal(r.state.turn,2);
  assert(r.events.length<50);
});
test('residents can escape through a manually selected path and shelter expires normally',()=>{
  let s=create();Object.assign(unit(s,'mother'),{x:16,y:50});const r=act(s,'move','mother',{x:13,y:50});
  assert.equal(unit(r.state,'mother').status,'escaped');assert.equal(r.state.rescued,1);
  s=create('wizard');unit(s,'mother').sheltered=true;const next=core.endTurn(s);assert(next.events.some(e=>e.type==='shelter-end'));
});

test('shared shield stops the first of two interceptors; preview warns of the remaining fatal hit',()=>{
 const s=contact();s.entities.push({...unit(s,'minion'),id:'second',y:56});
 Object.assign(unit(s,'knight'),{x:40,y:65,guard:true,guardTargetId:'mother'});
 const path=[{x:40,y:50},{x:45,y:50}],before=JSON.stringify(s);
 const risk=core.interceptionPreview(s,'mother',path);
 assert.equal(risk.contacts.length,2);assert.equal(risk.unsafe,true);
 assert.equal(risk.contacts[0].protectedBy,'knight');assert.equal(risk.contacts[1].targetId,'mother');
 assert.equal(JSON.stringify(s),before);
 const r=act(s,'move','mother',{x:45,y:50,path});
 assert.equal(unit(r.state,'knight').hp,4);assert.equal(unit(r.state,'mother').status,'fallen');
 assert.deepEqual(r.events.filter(e=>e.type==='intercept').map(e=>e.actorId),risk.contacts.map(e=>e.interceptorId));
 assert.equal(r.events.filter(e=>e.type==='block').length,1);
 assert.equal(unit(r.state,'mother').x,risk.contacts[1].at.x);
});
