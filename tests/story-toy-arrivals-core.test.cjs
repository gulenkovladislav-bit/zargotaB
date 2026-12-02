const test=require('node:test'),assert=require('node:assert/strict');
require('../story-toy-battle-core.js');require('../story-toy-layouts.js');
const core=globalThis.ZargotaToyBattleCore;
const spirits=state=>state.entities.filter(e=>e.kind==='minion');
const create=(stageId,options={},aspect=1.6,practice=false)=>core.create('knight',19,practice,aspect,'interception',{stageId,...options});
const carry=count=>{
  const result=core.campaignCarry(create('meadow'));
  result.spirits=Array.from({length:count},(_,i)=>({id:'carried-'+i,hp:i%2+1,maxHp:2}));
  return result;
};
const radius=entity=>entity.bodyRadius??3;
const bodies=(state,actor)=>[...state.entities.filter(e=>e.id!==actor.id&&e.status==='active'&&!e.houseId),...state.houses.filter(e=>e.status==='active'),...state.props.filter(e=>e.blocking!==false)];
function segmentDistance(point,a,b,aspect){
  const dx=(b.x-a.x)*aspect,dy=b.y-a.y;
  const t=Math.max(0,Math.min(1,((point.x-a.x)*aspect*dx+(point.y-a.y)*dy)/(dx*dx+dy*dy)||0));
  return core.distance(point,{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t},aspect);
}
function assertSafe(state){
  const area=core.fieldBounds(state);
  for(const arrival of state.arrivals){
    const actor=core.findTarget(state,arrival.actorId);
    assert.deepEqual({x:actor.x,y:actor.y},arrival.to);
    assert(actor.x>=area.left&&actor.x<=area.right&&actor.y>=area.top&&actor.y<=area.bottom);
    for(const other of bodies(state,actor)){
      const clearance=radius(actor)+radius(other)+(state.contactGap||0);
      assert(core.distance(actor,other,state.fieldAspect)>=clearance-1e-7,actor.id+' overlaps '+other.id);
      // Later arrivals are not present while an earlier figure walks in.
      const otherArrival=state.arrivals.findIndex(a=>a.actorId===other.id),current=state.arrivals.indexOf(arrival);
      if(!arrival.static&&(otherArrival<0||otherArrival<current)){
        assert(segmentDistance(other,arrival.from,arrival.to,state.fieldAspect)>=clearance-1e-7,actor.id+' walks through '+other.id);
      }
    }
    if(!arrival.static){
      assert.deepEqual(arrival.path,[arrival.from,arrival.to]);
      if(arrival.side==='bottom')assert(arrival.from.y>100&&arrival.from.y>arrival.to.y);
      if(arrival.side==='top')assert(arrival.from.y<0&&arrival.from.y<arrival.to.y);
      if(arrival.side==='left')assert(arrival.from.x<0&&arrival.from.x<arrival.to.x);
      if(arrival.side==='right')assert(arrival.from.x>100&&arrival.from.x>arrival.to.x);
    }
  }
}

test('arrival previews allocate the exact count in the agreed stage directions',()=>{
  assert.deepEqual(core.arrivalDirections('approach'),['bottom','right']);
  assert.deepEqual(core.arrivalDirections('village'),['bottom','right','top']);
  assert.deepEqual(core.arrivalDirections('outskirts'),['bottom','right','top','left']);
  assert.deepEqual(core.arrivalSides('approach',4),['bottom','right','bottom','right']);
  assert.deepEqual(core.arrivalSides('village',4),['bottom','right','top','bottom']);
  assert.deepEqual(core.arrivalSides('outskirts',5),['bottom','right','top','left','bottom']);
  for(const count of [0,-1,NaN,Infinity])assert.deepEqual(core.arrivalSides('village',count),[]);
  assert.deepEqual(core.arrivalSides('meadow',3),[]);
});

test('explicit arrival quotas consume only actual carried units and balance any remainder',()=>{
  assert.deepEqual(core.arrivalSides('approach',4,{bottom:4}),['bottom','bottom','bottom','bottom']);
  assert.deepEqual(core.arrivalSides('village',5,{bottom:1,right:1,top:3}),['bottom','right','top','top','top']);
  assert.deepEqual(core.arrivalSides('village',5,{bottom:3}),['bottom','right','top','bottom','bottom']);
  assert.deepEqual(core.arrivalSides('approach',3,{bottom:2,right:9}),['bottom','right','bottom'],'over-budget quotas never create another figure');
  assert.deepEqual(core.arrivalSides('outskirts',0,{left:99}),[]);
  const invalid={bottom:-2,right:Infinity,top:NaN,left:8,diagonal:7},before={...invalid};
  assert.deepEqual(core.arrivalSides('approach',3,invalid),['bottom','right','bottom'],'invalid counts and unavailable directions are ignored');
  assert.deepEqual(invalid,before,'allocation never mutates a caller-owned draft');
});

test('chosen quotas persist through measured-body replanning without changing inherited health or count',()=>{
  const plan={bottom:1,right:2,top:1},input=JSON.stringify(plan),state=create('village',{carry:carry(4),flankArrivals:true,arrivalPlan:plan});
  assert.deepEqual(state.arrivalPlan,plan);assert.equal(JSON.stringify(plan),input);
  const health=spirits(state).map(e=>[e.id,e.hp,e.maxHp]),sides=state.arrivals.map(a=>a.side);
  for(const entity of state.entities)entity.bodyRadius=5;
  core.prepareArrivals(state);
  assert.deepEqual(state.arrivals.map(a=>a.side),sides);assert.deepEqual(state.arrivalPlan,plan);
  assert.deepEqual(spirits(state).map(e=>[e.id,e.hp,e.maxHp]),health);assertSafe(state);
  const empty=create('village',{carry:carry(0),flankArrivals:true,arrivalPlan:{top:20}});
  assert.deepEqual(empty.arrivalPlan,{bottom:0,right:0,top:0});assert.deepEqual(empty.arrivals,[]);
});

test('zero, one, three and four carried spirits keep identities, wounds and counts',()=>{
  for(const stageId of ['approach','village','outskirts'])for(const count of [0,1,3,4]){
    const inherited=carry(count),old=JSON.stringify(inherited),baseline=create(stageId,{carry:inherited});
    const state=create(stageId,{carry:inherited,flankArrivals:true});
    assert.equal(state.arrivals.length,count);assert.equal(spirits(state).length,count);
    const health=unit=>({id:unit.id,hp:unit.hp,maxHp:unit.maxHp,status:unit.status});
    assert.deepEqual(spirits(state).map(health),spirits(baseline).map(health));
    assert.deepEqual(state.arrivals.map(a=>a.side),core.arrivalSides(stageId,count));
    assert.equal(JSON.stringify(inherited),old,'input carry is not rewritten');
    assert(state.arrivals.every(a=>!a.static),'default maps have clear arrival corridors');
    assertSafe(state);
    for(const arrival of state.arrivals)for(const resident of state.entities.filter(e=>e.team==='civilian'&&e.status==='active')){
      assert(core.distance(arrival.to,resident,state.fieldAspect)>core.rules.interceptRadius,'do not appear inside a resident reaction circle when space exists');
    }
  }
});

test('dead spirits are not replaced and authored non-inheriting counts remain authoritative',()=>{
  const source=create('meadow');spirits(source)[0].status='fallen';spirits(source)[0].hp=0;
  assert.equal(create('approach',{carry:core.campaignCarry(source),flankArrivals:true}).arrivals.length,0);
  const layout=globalThis.ZargotaToyLayouts.defaults('village');layout.inheritSpirits=false;
  layout.objects=layout.objects.filter(e=>e.kind!=='minion');
  for(let i=0;i<3;i++)layout.objects.push({id:'authored-spirit-'+i,kind:'minion',x:75,y:30+i*15,hp:i+1});
  const state=create('village',{layout,carry:carry(1),flankArrivals:true});
  assert.deepEqual(spirits(state).map(e=>[e.id,e.hp]),[['authored-spirit-0',1],['authored-spirit-1',2],['authored-spirit-2',3]]);
  assert.equal(state.arrivals.length,3);assertSafe(state);
});

test('authored cameras, bounds, houses, scenery, heroes and residents are unchanged',()=>{
  const layout=globalThis.ZargotaToyLayouts.defaults('approach');
  layout.camera={x:62,y:34,zoom:1.7};layout.bounds={left:20,right:90,top:12,bottom:88};
  const before=JSON.stringify(layout),baseline=create('approach',{layout,carry:carry(3)}),state=create('approach',{layout,carry:carry(3),flankArrivals:true});
  assert.equal(JSON.stringify(layout),before);
  assert.deepEqual(state.entities.filter(e=>e.kind!=='minion'),baseline.entities.filter(e=>e.kind!=='minion'));
  assert.deepEqual(state.houses,baseline.houses);assert.deepEqual(state.props,baseline.props);assert.deepEqual(state.bounds,baseline.bounds);
  assert.equal(state.combatHope,baseline.combatHope);assert.equal(state.initialResidents,baseline.initialResidents);
  assertSafe(state);
});

test('narrow authored bounds and tall or wide boards keep landings and swept corridors clear',()=>{
  const layout={version:1,bounds:{left:45,right:65,top:24,bottom:76},inheritResidents:false,inheritSpirits:true,opening:true,objects:[
    {id:'knight',kind:'knight',x:45,y:24,hp:5},{id:'wizard',kind:'wizard',x:65,y:24,hp:5},
    {id:'resident',kind:'villager',x:45,y:45,hp:1},{id:'house',kind:'house',x:54,y:53,hp:3,radius:4},
    {id:'hay',kind:'haystack',x:63,y:70,radius:2},{id:'decor',kind:'haystack',x:55,y:72,radius:15,blocking:false},
    {id:'spirit-slot',kind:'minion',x:60,y:38,hp:2}
  ]};
  for(const aspect of [.65,1.6,3.2]){
    const state=create('village',{layout,carry:carry(4),flankArrivals:true},aspect);
    assert.equal(state.arrivals.length,4);assertSafe(state);
  }
});

test('a blocked arrival edge uses a safe static entry rather than crossing solid scenery',()=>{
  const layout={version:1,bounds:{left:20,right:80,top:20,bottom:80},inheritResidents:false,inheritSpirits:false,objects:[
    {id:'knight',kind:'knight',x:25,y:25,hp:5},{id:'wizard',kind:'wizard',x:75,y:25,hp:5},
    {id:'resident',kind:'villager',x:25,y:45,hp:1},{id:'spirit',kind:'minion',x:65,y:45,hp:1},
    ...[20,35,50,65,80].map((x,i)=>({id:'wall-'+i,kind:'haystack',x,y:85,radius:15,blocking:true}))
  ]};
  const state=create('approach',{layout,flankArrivals:true});
  assert.equal(state.arrivals.length,1);const arrival=state.arrivals[0];
  assert.equal(arrival.static,true);assert.equal(arrival.reason,'blocked-edge');
  assert.deepEqual(arrival.from,arrival.to);assert.deepEqual(arrival.to,{x:65,y:45});
  assert.equal(core.findTarget(state,'spirit').hp,1);assertSafe(state);
});

test('disabled arrivals, first meadow and practice preserve the exact legacy state',()=>{
  for(const [stageId,practice]of[['approach',false],['meadow',false],['village',true]]){
    const baseline=create(stageId,{},1.6,practice);
    const option=stageId==='approach'?false:true;
    assert.deepEqual(create(stageId,{flankArrivals:option},1.6,practice),baseline);
  }
  const wizard=core.create('wizard',19,false,1.6,'interception',{stageId:'approach',flankArrivals:true});
  assert.equal(wizard.meadow.openingPending,true,'placement must not change the existing first-response initiative');
});

test('arrival preparation replans against actual measured portrait and scenery bodies',()=>{
  for(const aspect of [1.1,2.8]){
    const state=create('village',{carry:carry(4),flankArrivals:true},aspect);
    for(const entity of state.entities)entity.bodyRadius=5.5;
    for(const house of state.houses)house.bodyRadius=8;
    for(const prop of state.props)prop.bodyRadius=7;
    state.contactGap=1.1;
    const unrelated=JSON.stringify({entities:state.entities.filter(e=>e.kind!=='minion'),houses:state.houses,props:state.props,hope:state.combatHope});
    const health=spirits(state).map(e=>[e.id,e.hp,e.maxHp,e.bodyRadius]);
    assert.equal(core.prepareArrivals(state),state);assertSafe(state);
    assert.deepEqual(spirits(state).map(e=>[e.id,e.hp,e.maxHp,e.bodyRadius]),health);
    assert.equal(JSON.stringify({entities:state.entities.filter(e=>e.kind!=='minion'),houses:state.houses,props:state.props,hope:state.combatHope}),unrelated);
  }
  const legacy=create('approach'),before=JSON.stringify(legacy);
  core.prepareArrivals(legacy);assert.equal(JSON.stringify(legacy),before,'measuring ordinary gameplay does not enable arrivals');
});
