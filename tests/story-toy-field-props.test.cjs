const test=require('node:test'),assert=require('node:assert/strict');
require('../story-toy-battle-core.js');const core=globalThis.ZargotaToyBattleCore;
const create=(stageId,aspect=1.6)=>core.create('wizard',42,true,aspect,'interception',{stageId});
test('haystacks leave starting units and houses clear at reference and wide aspects',()=>{
 for(const aspect of [1.6,2.8])for(const stage of ['meadow','approach','village','outskirts']){
  const s=create(stage,aspect);
  for(const prop of s.props)for(const body of [...s.entities,...s.houses])assert(core.distance(prop,body,aspect)>=prop.bodyRadius+(body.bodyRadius||3),stage+' '+prop.id+' overlaps '+body.id);
 }
 assert.equal(create('meadow').props.length,3);assert.equal(create('outskirts').props.length,0);
 assert.equal(core.create('knight').props,undefined,'legacy non-campaign layouts stay unchanged');
});
test('path preview and committed movement go around hay; summon and direct movement cannot occupy it',()=>{
 for(const aspect of [1.6,2.8]){
  const s=create('meadow',aspect),prop={...s.props[0],x:45,y:50};s.props=[prop];s.houses=[];
  const actor=core.findTarget(s,'wizard');s.entities.filter(e=>e!==actor).forEach((e,i)=>Object.assign(e,{x:14,y:16+i*12}));Object.assign(actor,{x:38,y:50,bodyRadius:3});
  assert.equal(core.check(s,{type:'summon',actorId:actor.id,x:45,y:50}).error,'occupied');
  assert.equal(core.check(s,{type:'move',actorId:actor.id,x:45,y:50}).error,'occupied');
  const route=core.planMove(s,actor.id,{x:52,y:50});assert(route);assert(route.path.length>2,'route bends around prop');
  for(let i=1;i<route.path.length;i++){
   const a=route.path[i-1],b=route.path[i];
   for(let n=0;n<=40;n++){const f=n/40,p={x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f};assert(core.distance(p,prop,aspect)>=7-1e-6,'route crosses hay');}
  }
  const result=core.act(s,{type:'move',actorId:actor.id,...route});assert.equal(result.error,null);
  assert.equal(core.findTarget(result.state,actor.id).x,route.x);
  assert.equal(core.findTarget(result.state,actor.id).y,route.y);
 }
});
