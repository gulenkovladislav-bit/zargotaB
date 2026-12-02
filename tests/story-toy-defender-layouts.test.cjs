const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');

function harness(){
 const saved=new Map(),w={localStorage:{getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)}},ctx=vm.createContext({window:w});
 for(const name of ['story-toy-battle-core.js','story-toy-layout-presets.js','story-toy-layouts.js'])vm.runInContext(fs.readFileSync(name,'utf8'),ctx);
 return {model:w.ZargotaToyLayouts,core:w.ZargotaToyBattleCore};
}

test('archers and spearmen round-trip as distinct editable defenders without changing the authored frame',()=>{
 const {model}=harness(),approach=model.defaults('approach'),village=model.defaults('village');
 const archer=approach.objects.find(o=>o.kind==='archer'),spearman=village.objects.find(o=>o.kind==='spearman');
 assert(archer);assert(spearman);assert.equal(model.isResident(archer),false);assert.equal(model.isResident(spearman),false);
 assert.equal(archer.hp,2);assert.equal(spearman.hp,3);
 archer.x=41.2;archer.y=22.4;archer.hp=4;spearman.x=61.7;spearman.hp=5;
 const camera=JSON.stringify(approach.camera),bounds=JSON.stringify(approach.bounds);
 model.save({approach,village});const restored=model.parse(model.serialize(model.load()));
 assert.equal(JSON.stringify(restored.approach.camera),camera);assert.equal(JSON.stringify(restored.approach.bounds),bounds);
 assert.equal(restored.approach.objects.find(o=>o.id===archer.id).x,41.2);assert.equal(restored.approach.objects.find(o=>o.id===archer.id).hp,4);
 assert.equal(restored.village.objects.find(o=>o.id===spearman.id).x,61.7);assert.equal(restored.village.objects.find(o=>o.id===spearman.id).hp,5);
 assert.match(model.picture(archer),/toy-defenders-v1\/archer\.png$/);assert.match(model.picture(spearman),/toy-defenders-v1\/spearman\.png$/);
});

test('stage defenders join the knight without becoming civilians, hope sources or inherited undead',()=>{
 const {model,core}=harness();
 for(const [stageId,kind,count,hp,damage,residents] of [['approach','archer',3,2,1,5],['village','spearman',3,3,2,8]]){
  const layout=model.defaults(stageId),state=core.create('knight',1,false,1.6,'interception',{stageId,layout}),troops=state.entities.filter(e=>e.kind===kind);
  assert.equal(troops.length,count);assert.equal(state.initialResidents,residents);assert.equal(core.hopeRegen(state),residents);
  for(const unit of troops){assert.equal(unit.team,'knight');assert.equal(unit.hp,hp);assert.equal(unit.damage,damage);assert(core.controlled(state,unit));assert(!core.controlled({...state,role:'wizard'},unit));}
  const carry=core.campaignCarry(state);
  for(const unit of troops){assert(!carry.survivorIds.includes(unit.id));assert(!carry.spirits.some(e=>e.id===unit.id));assert(!carry.residents.some(e=>e.id===unit.id));}
 }
});

test('authored compositions may remove or add defenders without defaults silently replacing their choices',()=>{
 const {model,core}=harness(),layout=model.defaults('approach');
 layout.objects=layout.objects.filter(o=>!model.isDefender(o));
 assert.equal(core.create('knight',1,false,1.6,'interception',{stageId:'approach',layout}).entities.filter(model.isDefender).length,0);
 layout.objects.push({id:'my-bow',kind:'archer',x:42,y:22},{id:'my-spear',kind:'spearman',x:65,y:22});
 const normalized=model.normalize(layout),state=core.create('knight',1,false,2.9,'interception',{stageId:'approach',layout:normalized});
 assert.equal(state.entities.find(e=>e.id==='my-bow').hp,2);assert.equal(state.entities.find(e=>e.id==='my-spear').hp,3);
 assert.equal(state.entities.find(e=>e.id==='my-bow').x,42);assert.equal(state.entities.find(e=>e.id==='my-spear').x,65);
});

test('default reinforcements spawn inside bounds with clearance from every existing object',()=>{
 const {model,core}=harness();
 for(const stageId of ['approach','village']){
  const layout=model.defaults(stageId),troops=layout.objects.filter(model.isDefender);
  for(const troop of troops){
   assert(troop.x>=layout.bounds.left&&troop.x<=layout.bounds.right);assert(troop.y>=layout.bounds.top&&troop.y<=layout.bounds.bottom);
   for(const other of layout.objects.filter(o=>o.id!==troop.id&&(!model.isProp(o)||o.blocking)))assert(core.distance(troop,other,1.6)>troop.radius+other.radius,`${troop.id} intersects ${other.id}`);
  }
 }
});

test('legacy saved compositions receive reinforcements once without moving anything or changing their camera',()=>{
 const {model,core}=harness();
 for(const [stageId,kind] of [['approach','archer'],['village','spearman']]){
  const legacy=model.defaults(stageId);delete legacy.defendersVersion;
  legacy.objects=legacy.objects.filter(o=>!model.isDefender(o));legacy.camera={x:63,y:39,zoom:1.4};
  legacy.bounds={left:30,right:81,top:22,bottom:87};
  const normalized=model.normalize(legacy),before=JSON.stringify(normalized);
  const upgraded=model.stageLayout(stageId,{[stageId]:normalized}),troops=upgraded.objects.filter(o=>o.kind===kind);
  assert.equal(troops.length,stageId==='village'?3:2);assert.equal(upgraded.defendersVersion,stageId==='village'?2:1);assert.equal(JSON.stringify(normalized),before,'source remains untouched');
  assert.equal(JSON.stringify(upgraded.objects.filter(o=>o.kind!==kind)),JSON.stringify(normalized.objects));
  assert.equal(JSON.stringify(upgraded.camera),JSON.stringify(normalized.camera));assert.equal(JSON.stringify(upgraded.bounds),JSON.stringify(normalized.bounds));
  for(const troop of troops){
   assert(troop.x>=upgraded.bounds.left&&troop.x<=upgraded.bounds.right);assert(troop.y>=upgraded.bounds.top&&troop.y<=upgraded.bounds.bottom);
   for(const other of upgraded.objects.filter(o=>o.id!==troop.id&&(!model.isProp(o)||o.blocking)))assert(core.distance(troop,other,1.6)>=troop.radius+other.radius+2);
  }
  assert.equal(JSON.stringify(model.stageLayout(stageId,{[stageId]:normalized})),JSON.stringify(upgraded),'legacy placement is reproducible');
 }
});

test('saved removal and custom existing troops are respected by the one-time upgrade',()=>{
 const {model}=harness(),removed=model.defaults('approach');removed.objects=removed.objects.filter(o=>!model.isDefender(o));
 model.save({approach:removed});const roundtrip=model.parse(model.serialize(model.load()));
 assert.equal(roundtrip.approach.defendersVersion,1);
 assert.equal(model.stageLayout('approach',roundtrip).objects.filter(model.isDefender).length,0);
 const custom=model.defaults('village');
 custom.objects=custom.objects.filter(o=>o.id!=='spearman-south');custom.objects.find(o=>o.kind==='spearman').hp=6;
 const upgraded=model.stageLayout('village',{village:custom});
 assert.equal(upgraded.objects.filter(o=>o.kind==='spearman').length,2);assert.equal(upgraded.objects.find(o=>o.kind==='spearman').hp,6);
 assert.equal(upgraded.defendersVersion,2);
});

test('migration never overfills a capped layout or creates overlapping fallback troops',()=>{
 const {model}=harness(),packed=model.defaults('approach');delete packed.defendersVersion;
 packed.objects=packed.objects.filter(o=>!model.isDefender(o));
 while(packed.objects.length<80)packed.objects.push({id:'packed-'+packed.objects.length,kind:'decoration',x:50,y:50,hp:1,radius:15,size:20,blocking:true});
 const upgraded=model.stageLayout('approach',{approach:packed});assert.equal(upgraded.objects.length,80);assert.equal(upgraded.objects.filter(model.isDefender).length,0);
 assert.equal(upgraded.defendersVersion,1);assert.doesNotThrow(()=>model.serialize({approach:upgraded}));
});

 test('third and fourth stage additions preserve authored placement and persist exactly once',()=>{
 const {model,core}=harness();
 for(const [stageId,spears,bows] of [['village',3,4],['outskirts',6,4]]){
  const layout=model.stageLayout(stageId),added=layout.objects.filter(o=>o.id.startsWith(stageId+'-reinforcement-'));
  assert.equal(layout.objects.filter(o=>o.kind==='spearman').length,spears);
  assert.equal(layout.objects.filter(o=>o.kind==='archer').length,bows);
  assert.equal(added.length,stageId==='village'?1:3);
  for(const troop of added)for(const other of layout.objects.filter(o=>o.id!==troop.id&&(!model.isProp(o)||o.blocking)))assert(core.distance(troop,other,1.6)>=troop.radius+other.radius+2);
  if(stageId==='village')assert(added[0].x<layout.objects.find(o=>o.kind==='knight').x);
  const state=core.create('wizard',1,false,1.6,'interception',{stageId,layout});
  assert.equal(state.entities.filter(o=>o.kind==='spearman').length,spears);
  model.save({[stageId]:layout});assert.equal(JSON.stringify(model.stageLayout(stageId,model.load())),JSON.stringify(layout));
  layout.objects=layout.objects.filter(o=>!added.some(a=>a.id===o.id));model.save({[stageId]:layout});
  assert.equal(model.stageLayout(stageId,model.load()).objects.length,layout.objects.length);
 }
 });
