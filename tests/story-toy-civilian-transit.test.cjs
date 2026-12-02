const test=require('node:test'),assert=require('node:assert/strict');
require('../story-toy-battle-core.js');
const core=globalThis.ZargotaToyBattleCore;
function setup(kind='knight'){
 const s=core.create('knight',9,false,1.6,'interception',{stageId:'village'});
 s.houses=[];s.props=[];s.meadow.openingPending=false;s.skipOpening=true;s.contactGap=.1;
 s.entities=s.entities.filter(e=>['knight','wizard','villager','mother'].includes(e.id));
 Object.assign(core.findTarget(s,'knight'),{x:20,y:20,bodyRadius:1,movesLeft:0,actionsLeft:0});
 Object.assign(core.findTarget(s,'wizard'),{x:85,y:80,bodyRadius:1});
 Object.assign(core.findTarget(s,'mother'),{x:20,y:75,bodyRadius:1});
 Object.assign(core.findTarget(s,'villager'),{x:50,y:50,bodyRadius:1,hesitatesUntil:0,movesLeft:1,actionsLeft:1});
 s.entities.push({id:'blocker',kind,team:kind==='villager'?'civilian':'knight',x:47,y:50,bodyRadius:1,hp:3,maxHp:3,status:'active',movesLeft:0,actionsLeft:0});
 return s;
}
for(const kind of ['knight','archer','spearman','villager'])test(`resident preview and committed movement pass straight through allied ${kind}`,()=>{
 const s=setup(kind),goal={x:44,y:50};
 const route=core.planMove(s,'villager',goal),straight=core.resolveMove(s,'villager',goal);
 assert(route);assert.equal(route.path.length,2);assert.equal(route.x,44);assert.equal(straight.x,44);
 const result=core.act(s,{type:'move',actorId:'villager',...goal,path:route.path});
 assert.equal(result.error,null);assert.equal(core.findTarget(result.state,'villager').x,44);
 assert.equal(core.findTarget(result.state,'blocker').x,47);
});
test('allied transit includes intermediate waypoints, but never an occupied final destination',()=>{
 const s=setup();
 assert.equal(core.act(s,{type:'move',actorId:'villager',x:44,y:50,path:[{x:50,y:50},{x:47,y:50},{x:44,y:50}]}).error,null);
 assert.equal(core.check(s,{type:'move',actorId:'villager',x:47,y:50}).error,'occupied');
 const route=core.planMove(s,'villager',{x:47,y:50});assert(route);assert(core.distance(route,core.findTarget(s,'blocker'),s.fieldAspect)>=2.1-1e-7);
});
test('maximum-range landing backs out of an allied formation and remains executable',()=>{
 const s=setup();core.findTarget(s,'blocker').x=43.75;
 s.entities.push({...core.findTarget(s,'blocker'),id:'overlapping-ally',x:45});
 for(const plan of [core.planMove,core.resolveMove]){
  const route=plan(s,'villager',{x:20,y:50});assert(route);assert(route.x>45);
  const result=core.act(s,{type:'move',actorId:'villager',...route});assert.equal(result.error,null);
  for(const id of ['blocker','overlapping-ally'])assert(core.distance(route,core.findTarget(s,id),s.fieldAspect)>=2.1-1e-7);
 }
});
test('enemies and scenery still block transit, and defenders cannot pass through residents',()=>{
 for(const type of ['enemy','house','prop','reverse']){
  const s=setup(),blocker=core.findTarget(s,'blocker');
  if(type==='enemy')Object.assign(blocker,{kind:'minion',team:'wizard'});
  if(type==='house'){s.entities=s.entities.filter(e=>e!==blocker);s.houses=[{...blocker,kind:'house'}];}
  if(type==='prop'){s.entities=s.entities.filter(e=>e!==blocker);s.props=[{...blocker,kind:'haystack',team:undefined,blocking:true}];}
  if(type==='reverse'){Object.assign(core.findTarget(s,'villager'),{kind:'archer',team:'knight'});Object.assign(blocker,{kind:'villager',team:'civilian'});}
  assert.equal(core.check(s,{type:'move',actorId:'villager',x:44,y:50}).error,'path-blocked',type);
 }
});
test('automatic civilian retreat passes through an allied defender without detouring',()=>{
 const s=setup('spearman');s.role='wizard';
 const result=core.endTurn(s),move=result.events.find(e=>e.type==='move'&&e.actorId==='villager');
 assert(move);assert(move.to.x<47);assert.equal(move.to.y,50);
});
function riderSetup(kind='spearman'){
 const s=setup(kind);s.entities=s.entities.filter(e=>e.id!=='knight');
 Object.assign(core.findTarget(s,'villager'),{id:'knight',kind:'knight',team:'knight',mount:{status:'active',hp:2,maxHp:2},movesLeft:2});return s;
}
for(const kind of ['villager','archer','spearman','knight'])test(`mounted knight passes through allied ${kind} with one normal movement spent`,()=>{
 const s=riderSetup(kind),route=core.planMove(s,'knight',{x:44,y:50});
 assert.equal(route.path.length,2);assert.equal(core.resolveMove(s,'knight',{x:44,y:50}).x,44);
 const result=core.act(s,{type:'move',actorId:'knight',...route});assert.equal(result.error,null);
 assert.equal(core.findTarget(result.state,'knight').movesLeft,1);
 assert.equal(core.check(s,{type:'move',actorId:'knight',x:47,y:50}).error,'occupied');
});
test('horse loss invalidates the transit preview and mounted range limits still require a free landing',()=>{
 const s=riderSetup(),request={x:44,y:50},rider=core.findTarget(s,'knight');
 const mountedRoute=core.planMove(s,'knight',request);rider.mount.hp=0;rider.mount.status='fallen';
 assert.equal(core.check(s,{type:'move',actorId:'knight',...mountedRoute}).error,'path-blocked');
 const walkingRoute=core.planMove(s,'knight',request,mountedRoute);assert.notEqual(walkingRoute.routeKey,mountedRoute.routeKey);assert(walkingRoute.path.length>2);
 assert.equal(core.act(s,{type:'move',actorId:'knight',...walkingRoute}).error,null);
 rider.mount={status:'active',hp:2};core.findTarget(s,'blocker').x=35;
 for(const planner of [core.planMove,core.resolveMove]){
  const route=planner(s,'knight',{x:15,y:50});assert(route);assert(route.x>35);
  assert.equal(core.act(s,{type:'move',actorId:'knight',...route}).error,null);
 }
 core.findTarget(s,'blocker').x=47;core.findTarget(s,'blocker').team='wizard';
 assert.equal(core.check(s,{type:'move',actorId:'knight',x:44,y:50}).error,'path-blocked');
});
