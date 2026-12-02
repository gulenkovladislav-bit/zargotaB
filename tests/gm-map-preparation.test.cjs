'use strict';
const assert=require('node:assert/strict'),model=require('../gm-map-preparation.js');
const copy=x=>JSON.parse(JSON.stringify(x));
const state={owner:'test-master',templates:[{key:'person:existing',_special:'person',ability:{name:'Друг',nameUk:'Друг',description:'Keep this',privateField:'preserved'}},{key:'document:existing',_special:'document',ability:{name:'Карта',nameUk:'Мапа'},document:{kind:'place',title:'Карта',titleUk:'Мапа',image:'images/map.png',map:{version:1,pins:[{id:'old',name:'Дом',nameUk:'Дім',x:.2,y:.3,people:['person:existing'],items:[],documents:[],custom:'preserve'}]}}}]};
const items=[{key:'item:spear'}];
const patch={format:'zargota-gm-map-patch',version:1,mapKey:'document:existing',people:[{key:'person:new',name:'Кузнец',nameUk:'Коваль',relation:'Кузнец',relationUk:'Коваль',image:'images/npcs/smith.webp'}],documents:[{key:'document:note',kind:'note',title:'Записка',titleUk:'Записка',text:'Текст',textUk:'Текст'}],places:[{id:'old',items:[{key:'item:spear',qty:3,price:{zl:8}}]},{id:'smithy',name:'Кузня',nameUk:'Кузня',x:.6,y:.4,people:[{key:'person:new'}],documents:[{key:'document:note'}]}]};
const before=copy(state),plan=model.build(state,patch,items);assert.deepEqual(state,before,'preview never mutates its input');
const map=plan.templates.find(d=>d.key===patch.mapKey),old=map.document.map.pins[0];
assert.equal(old.custom,'preserve');assert.equal(old.x,.2);assert.deepEqual(old.people,['person:existing']);assert.equal(old.items[0].options.qty,3);
assert.deepEqual(plan.templates[0],state.templates[0]);assert.equal(map.document.map.pins[1].people[0].key,'person:new');
assert.equal(plan.report.newPlaces[0],'smithy');assert.deepEqual(plan.assets,['images/npcs/smith.webp']);
const again=model.build({...state,templates:plan.templates},patch,items);assert.equal(again.report.changed,false,'retry of desired content is idempotent');
const movedPatch={format:patch.format,version:1,mapKey:patch.mapKey,moveReferences:[
 {from:'old',to:'smithy',group:'items',keys:['item:spear']}
]};
const preparedState={...state,templates:plan.templates};
const ground={id:'ground',name:'Первый этаж',nameUk:'Перший поверх',image:'images/maps/ground.webp'};
const upper={id:'upper',name:'Второй этаж',nameUk:'Другий поверх',image:'images/maps/upper.webp'};
const floorPatch=plans=>({format:patch.format,version:1,mapKey:patch.mapKey,places:[{id:'old',plans}]});
const floors=model.build(preparedState,floorPatch([ground,upper]),items);
const floorState={...state,templates:floors.templates};
assert.equal(model.build(floorState,floorPatch([ground]),items).report.changed,false);
const revised={...ground,image:'images/maps/revised-ground.webp'};
const changedFloors=model.build(floorState,floorPatch([revised]),items);
assert.deepEqual(changedFloors.templates.find(d=>d.key===patch.mapKey).document.map.pins[0].plans,[revised,upper]);
assert.deepEqual(changedFloors.assets,[revised.image]);
for(const invalid of [[ground,ground],[{...ground,nameUk:''}],[{...ground,image:'images/../ground.png'}]]){
 assert.throws(()=>model.build(floorState,floorPatch(invalid),items));
}
const spot={id:'coffer',name:'Сундук',nameUk:'Скриня',x:.4,y:.7,items:[{key:'item:spear',qty:2}],documents:[{key:'document:note'}]};
const spotPatch=spots=>floorPatch([{id:'ground',spots}]);
{
 const stair={id:'steps',name:'Лестница',nameUk:'Сходи',x:.3,y:.4,action:'passage',
  destinationFloorId:'upper',destinationSpotId:'landing'};
 const landing={...stair,id:'landing',destinationFloorId:'ground',destinationSpotId:'steps'};
 const forward=spotPatch([stair]);
 assert.throws(()=>model.build(floorState,forward,items),/missing passage destination/);
 assert.throws(()=>model.build(floorState,spotPatch([{...stair,destinationSpotId:undefined}]),items),/invalid text/);
 assert.throws(()=>model.build(floorState,spotPatch([{...stair,destinationFloorId:'ground'}]),items),/another floor/);
 assert.throws(()=>model.build(floorState,spotPatch([{...stair,action:'read'}]),items),/requires a passage/);
 const links=floorPatch([{...ground,spots:[stair]},{...upper,spots:[landing]}]);
 const connected={...state,templates:model.build(floorState,links,items).templates};
 assert.equal(model.build(connected,links,items).report.changed,false);
 const cleared=model.build(connected,spotPatch([{id:'steps',destinationFloorId:null,destinationSpotId:null}]),items);
 const [from,to]=cleared.templates.find(d=>d.key===patch.mapKey).document.map.pins[0].plans;
 assert.equal(from.spots[0].destinationFloorId,undefined);
 assert.equal(to.spots[0].destinationSpotId,'steps');
}
const marked=model.build(floorState,spotPatch([spot]),items);
const markedState={...state,templates:marked.templates};
const questStep={id:'search',pinId:'old',floorId:'ground',spotId:'coffer',name:'Тайник',nameUk:'Схованка',description:'Осмотреть крышку.',descriptionUk:'Оглянути віко.'};
const villageStep={...questStep,id:'return',pinId:'smithy'};
delete villageStep.floorId;
delete villageStep.spotId;
const quest={id:'watch',name:'Часы',nameUk:'Годинник',creatureId:'1778219958329',encounterPinId:'old',steps:[questStep,villageStep]};
const questPatch=quests=>({format:patch.format,version:1,mapKey:patch.mapKey,map:{quests}});
const questPlan=model.build(floorState,{...spotPatch([spot]),map:{quests:[quest]}},items);
const questState={...state,templates:questPlan.templates};
const readQuest=result=>result.templates.find(d=>d.key===patch.mapKey).document.map.quests[0];
assert.deepEqual(readQuest(questPlan),quest,'A single packet can link a newly prepared room');
assert.equal(model.build(questState,questPatch([quest]),items).report.changed,false);
const relinked=model.build(questState,questPatch([{id:'watch',steps:[{...villageStep,id:'search'}]}]),items);
assert.deepEqual(readQuest(relinked).steps,[{...villageStep,id:'search'},villageStep],'Updating a reference keeps the rest of the route');
for(const entry of [{...quest,steps:[]},{...quest,steps:[questStep,questStep]},{...quest,encounterPinId:'absent'},
 {...quest,steps:[{...questStep,nameUk:''}]},{...quest,steps:[{...questStep,floorId:'missing'}]},{...quest,steps:[{...villageStep,spotId:'coffer'}]},
 {...quest,steps:[{...questStep,spotId:'missing'}]},{...quest,steps:[{...villageStep,pinId:'missing'}]}]){
 assert.throws(()=>model.build(markedState,questPatch([entry]),items));
}
assert.throws(()=>model.build(markedState,questPatch([quest,quest]),items),/duplicate quest/);
const readFloor=result=>result.templates.find(d=>d.key===patch.mapKey).document.map.pins[0].plans[0];
{
 const positioned={
  id:spot.id,people:[{key:'person:new',x:0,y:1}],
  items:[{key:'item:spear',x:.73,y:.65}],documents:[{key:'document:note',x:1,y:0}]
 };
 const saved=model.build(markedState,spotPatch([positioned]),items);
 const after={...markedState,templates:copy(saved.templates)},owner=readFloor(saved).spots[0];
 for(const kind of ['people','items','documents']){
  const ref=positioned[kind][0];
  assert.equal(owner[kind][0].x,ref.x);assert.equal(owner[kind][0].y,ref.y);
  const location={...patch,places:[{id:'old',[kind]:[ref]}]};
  assert.throws(()=>model.build(markedState,location,items),/unsupported field/);
 }
 const adjusted=model.build(after,spotPatch([{id:spot.id,
  items:[{key:'item:spear',qty:4}],people:[{key:'person:new',x:.27,y:.41}]}]),items);
 const result=readFloor(adjusted).spots[0];
 assert.deepEqual(result.items,[{key:'item:spear',options:{qty:4},x:.73,y:.65}]);
 assert.deepEqual(result.people,[{key:'person:new',x:.27,y:.41}]);
 assert.deepEqual(result.documents,owner.documents);
 assert.equal(result.x,spot.x);assert.equal(result.y,spot.y);
 assert.equal(model.build(after,spotPatch([positioned]),items).report.changed,false);
 for(const pos of [{x:.3},{y:.6},{x:-.1,y:0},{x:0,y:1.1},{x:NaN,y:.5},{x:.5,y:'0.2'}]){
  assert.throws(()=>model.build(after,spotPatch([{id:spot.id,people:[{key:'person:new',...pos}]}]),items),/normalized coordinate/);
 }
}
// Add a character to a saved spot without moving their village-level contact or
// replacing the master's other people, items and notes on that spot.
{
 const before=copy(markedState),stored=readFloor(before).spots[0];
 stored.people=['person:existing',{key:'person:new',options:{detail:'master note'}}];
 const placePeople=copy(before.templates.find(d=>d.key===patch.mapKey).document.map.pins[0].people);
 const guard={key:'person:guard',name:'Караульный',nameUk:'Вартовий',image:'images/npcs/guard.webp'};
 const refs=[{key:'person:new'},{key:guard.key}];
 const update={...spotPatch([{id:stored.id,people:refs}]),people:[guard]};
 const linked=model.build(before,update,items),after=readFloor(linked).spots[0];
 assert.deepEqual(after.people,[{key:'person:existing'},{key:'person:new',options:{detail:'master note'}},{key:guard.key}]);
 assert.deepEqual(after.items,stored.items);
 assert.deepEqual(after.documents,stored.documents);
 assert.deepEqual(linked.templates.find(d=>d.key===patch.mapKey).document.map.pins[0].people,placePeople);
 assert.deepEqual(linked.assets.sort(),['images/npcs/guard.webp','images/npcs/smith.webp']);
 const saved=copy({...before,templates:linked.templates});
 const repeated=model.build(saved,spotPatch([{id:stored.id,people:refs}]),items);
 assert.equal(repeated.report.changed,false);
 assert.deepEqual(repeated.assets.sort(),['images/npcs/guard.webp','images/npcs/smith.webp']);
 const sparse=model.build(saved,spotPatch([{id:stored.id,x:.34}]),items);
 assert.deepEqual(readFloor(sparse).spots[0].people,after.people);
 for(const invalid of [[{key:'person:missing'}],[{key:'document:note'}],[refs[0],refs[0]],[{key:guard.key,qty:1}],[{key:guard.key,price:{sr:1}}]]){
  assert.throws(()=>model.build(saved,spotPatch([{id:stored.id,people:invalid}]),items));
 }
}
const actionOnly=model.build(markedState,spotPatch([{id:'coffer',action:'unlock'}]),items);
assert.deepEqual(readFloor(actionOnly).spots[0],{...readFloor(marked).spots[0],action:'unlock'});
assert.throws(()=>model.build(markedState,spotPatch([{id:'coffer',action:'other'}]),items),/unknown floor action/);
assert.deepEqual(readFloor(marked).spots[0].items,[{key:'item:spear',options:{qty:2}}]);
assert.deepEqual(readFloor(marked).spots[0].documents,[{key:'document:note'}]);
assert.equal(readFloor(marked).image,ground.image);
assert.equal(model.build(markedState,spotPatch([spot]),items).report.changed,false);
const extraSpot={id:'shelf',name:'Полка',nameUk:'Полиця',x:.2,y:.3};
const edited=model.build(markedState,spotPatch([{id:'coffer',description:'На крышке вмятина.',descriptionUk:'На кришці вм’ятина.'},extraSpot]),items);
assert.equal(readFloor(edited).spots.length,2);
assert.deepEqual(readFloor(edited).spots[0].items,readFloor(marked).spots[0].items);
assert.deepEqual(readFloor(model.build(markedState,floorPatch([revised]),items)).spots,readFloor(marked).spots);
for(const invalid of [[spot,spot],[{...extraSpot,y:2}],[{id:'new'}],[{...extraSpot,nameUk:''}],[{id:'coffer',name:'x'}],[{id:'coffer',documents:[{key:'foo'}]}],[{id:'coffer',items:[{key:'item:spear',qty:0}]}]]){
 assert.throws(()=>model.build(markedState,spotPatch(invalid),items));
}
const moved=model.build(preparedState,movedPatch,items);
const detach={format:patch.format,version:1,mapKey:patch.mapKey,removeReferences:[{from:'smithy',group:'documents',keys:['document:note']}]};
const detached=model.build(markedState,detach,items);
assert.equal(detached.templates.find(d=>d.key===patch.mapKey).document.map.pins[1].documents.length,0);
assert.ok(detached.templates.some(d=>d.key==='document:note'));
assert.deepEqual(readFloor(detached).spots[0].documents,readFloor(marked).spots[0].documents);
assert.equal(model.build({...state,templates:detached.templates},detach,items).report.changed,false);
assert.throws(()=>model.build(markedState,{...detach,removeReferences:[{from:'unknown',group:'documents',keys:['document:note']}]},items),/unknown place/);
const [source,destination]=moved.templates.find(d=>d.key===patch.mapKey).document.map.pins;
assert.equal(source.items.length,0);
assert.deepEqual(destination.items,old.items);
assert.equal(model.build({...state,templates:moved.templates},movedPatch,items).report.changed,false);
const conflict=copy(preparedState);
conflict.templates.find(d=>d.key===patch.mapKey).document.map.pins[1].items=[{key:'item:spear',options:{qty:9}}];
assert.throws(()=>model.build(conflict,movedPatch,items),/conflicting row options/);
const create={format:patch.format,version:1,mapKey:'document:new-map',map:{title:'Село',titleUk:'Село',image:'images/maps/village.webp'},places:[]};
assert.equal(model.build(state,create,items).report.newMap,true);
const partial=copy(patch);partial.people=[{key:'person:existing',name:'Новое имя',nameUk:'Нове ім’я'}];partial.places=[];partial.documents=[];
assert.equal(model.build(state,partial,items).templates[0].ability.description,'Keep this');
for(const [message,alter] of [
 ['missing locale',p=>delete p.people[0].nameUk],
 ['bad coordinate',p=>p.places[1].x=1.01],
 ['duplicate place',p=>p.places.push(copy(p.places[1]))],
 ['unknown item',p=>p.places[0].items[0].key='unknown'],
 ['invalid amount',p=>p.places[0].items[0].qty=-1],
 ['invalid price',p=>p.places[0].items[0].price.zl=1.5],
 ['path traversal',p=>p.people[0].image='images/../private.png'],
 ['embedded image',p=>p.people[0].image='data:image/png;base64,AA'],
 ['unsupported deletion',p=>p.deletePlaces=['old']],
 ['duplicate reference',p=>p.places[0].items.push(copy(p.places[0].items[0]))],
 ['replace map with note',p=>p.documents[0].key=patch.mapKey]
]){const bad=copy(patch);alter(bad);assert.throws(()=>model.build(state,bad,items),undefined,message);}

// Upgrade the already-installed city-only route without restoring stages or art the GM edited.
{
 const window={};
 for(const script of ['gm-morelesye-side-quests.js','gm-morelesye-tomas-house.js']){
  const filename=require('node:path').resolve(__dirname,'..',script);
  require('node:vm').runInNewContext(require('node:fs').readFileSync(filename,'utf8'),{window},{filename});
 }
 const {buildTomasRooms, mapKey, quests, roomsQuestId}=window.ZargotaMorelesyeSideQuests;
 const legacy=copy(quests.find(q=>q.id===roomsQuestId));
 const pins=[...new Set(legacy.steps.map(s=>s.pinId))].map(id=>({id}));
 const map={pins,quests:[legacy]},snapshot={mapKey,state:{templates:[]},map:{document:{map}}};
 const byId=id=>legacy.steps.find(s=>s.id===id);
 byId('daughters-room').descriptionUk='Нотатка ведучого.';
 byId('night-guest').pinId='docks';
 legacy.steps=legacy.steps.filter(s=>s.id!=='shore-choice');
 const upgraded=buildTomasRooms(snapshot);
 assert.deepEqual(copy(upgraded.map.quests[0].steps.map(s=>[s.id,s.floorId,s.spotId])),
  [['cellar-book','guest-floor','cellar-stairs']]);
 const house=pins.find(pin=>pin.id==='tomas-house');
 house.plans=copy(upgraded.places[0].plans);
 Object.assign(byId('cellar-book'),{floorId:'guest-floor',spotId:'cellar-stairs'});
 assert.equal(buildTomasRooms(snapshot),null,'Retry preserves edited descriptions, retargeted stages and deletions');
 delete byId('cellar-book').floorId;
 delete byId('cellar-book').spotId;
 house.plans[0].spots=house.plans[0].spots.filter(s=>s.id!=='cellar-stairs');
 assert.equal(buildTomasRooms(snapshot),null,'A deleted marker stays deleted');
 house.plans=copy(upgraded.places[0].plans);
 house.plans[0].image='images/maps/custom-cutaway.webp';
 assert.equal(buildTomasRooms(snapshot),null,'A different illustration keeps its own marker placement');
}
// The hall is shared by three investigations. Existing rooms, leads and document
// templates are editable independently; the migration must leave them so.
{
 const window={};
 for(const script of ['gm-morelesye-side-quests.js','gm-morelesye-cursed-house.js']){
  const filename=require('node:path').resolve(__dirname,'..',script);
  require('node:vm').runInNewContext(require('node:fs').readFileSync(filename,'utf8'),{window},{filename});
 }
 const side=window.ZargotaMorelesyeSideQuests;
 const fish=side.quests.find(q=>q.id==='pluviy-fish-deliveries'),grub=window.ZargotaMorelesyeQuests.quests[0];
 const audience=fish.steps.find(s=>s.id==='keepers-account'),journal=grub.steps.find(s=>s.id==='archive');
 const mark=(id,documents=[])=>({id,name:'Метка',nameUk:'Позначка',x:.42,y:.6,documents});
 const room=(id,spots)=>({id,name:id,nameUk:id,image:'images/maps/'+id+'.webp',spots});
 const note={key:'document:hall-test-note',kind:'note',title:'Акт',titleUk:'Акт',text:'Запись',textUk:'Запис'};
 const office=room('hall-office',[mark('keepers-desk',[{key:note.key}])]);
 const archive=room('hall-archive',[mark('journal-case',[{key:'document:deleted-library-note'}])]);
 const lead={...copy(audience),id:'arrival',floorId:office.id,spotId:'keepers-desk'};
 const local={id:'hall-inquiry',name:'Расспросы',nameUk:'Розпитування',steps:[lead]};
 const packet={format:patch.format,version:1,mapKey:side.mapKey,documents:[note],
   places:[{id:'elder',plans:[office,archive]}],map:{quests:[local]}};
 const snapshot={state:{owner:'test-master',templates:[]},mapKey:side.mapKey,map:{
   key:side.mapKey,_special:'document',ability:{name:'Морелесье',nameUk:'Морелісся'},
   document:{kind:'place',title:'Морелесье',titleUk:'Морелісся',
    map:{pins:[{id:'elder'}],quests:[{...copy(fish),steps:[copy(audience)]},{...copy(grub),steps:[copy(journal)]}]}}
 }};
 snapshot.state.templates=[snapshot.map];
 const prepare=s=>side.buildTownHall(s,packet);
 const initialPatch=prepare(snapshot);
 const result=model.build(snapshot.state,initialPatch,[]);
 const saved=result.templates.find(row=>row.key===side.mapKey),map=saved.document.map;
 const after={...snapshot,map:saved,state:{...snapshot.state,templates:result.templates}};
 const town=map.pins[0],getStep=id=>map.quests.find(q=>q.id===id).steps[0];
 assert.deepEqual(town.plans.map(p=>p.id),['hall-office','hall-archive']);
 assert.equal(town.plans[1].spots[0].documents.length,0,'A missing older handout does not block the hall');
 assert.equal(result.templates.find(row=>row.key===note.key).document.text,'Запись');
 assert.equal(getStep(fish.id).spotId,'keepers-desk');
 assert.equal(getStep(grub.id).spotId,'journal-case');
 assert.equal(getStep(local.id).floorId,'hall-office');
 assert.equal(prepare(after),null,'Readback and retries are idempotent');

 // An imported preparation already uses the office, with its own art and edited
 // main chapter. The missing archive can be added independently.
 town.plans=town.plans.filter(p=>p.id===office.id);
 town.plans[0].image='images/maps/custom-office.webp';
 town.plans[0].spots=[];
 Object.assign(archive.spots[0],{destinationFloorId:office.id,destinationSpotId:'keepers-desk'});
 map.quests.find(q=>q.id===local.id).steps[0].description='Решение мастера';
 Object.assign(getStep(fish.id),{floorId:undefined,spotId:undefined,descriptionUk:'Нотатка майстра'});
 map.quests.find(q=>q.id===grub.id).steps=[];
 const manual=prepare(after);
 assert.deepEqual(copy(manual.places[0].plans).map(p=>p.id),['hall-archive']);
 assert.equal(manual.places[0].plans[0].spots[0].destinationFloorId,undefined,
  'The new staircase remains inspectable when its destination has custom art');
 assert.equal(manual.documents,undefined);
 assert.equal(manual.map,undefined,'Retargeted, edited or deleted stages stay under GM control');
 map.quests=map.quests.filter(q=>q.id!==local.id);
 const fallback=prepare(after).map.quests[0].steps[0];
 assert.equal(fallback.pinId,'elder');
 assert.equal(fallback.floorId,undefined,'A custom drawing keeps its own marker placement');
 map.pins=[];
 assert.equal(prepare(after),null,'Do not recreate a deleted town hall');
}
// An older Morelesye adventure keeps the GM's routes, loot and individual translations.
{
 const window={};
 for (const script of ['gm-morelesye-side-quests.js','gm-morelesye-cursed-house.js','gm-morelesye-town-hall.js']) {
  const filename=require('node:path').resolve(__dirname,'..',script);
  require('node:vm').runInNewContext(require('node:fs').readFileSync(filename,'utf8'),{window},{filename});
 }
 const {mapKey, buildQuestReview}=window.ZargotaMorelesyeSideQuests;
 const incident=window.ZargotaMorelesyeQuests.quests[0];
 const lead=incident.steps.find(step=>step.id==='commission');
 const formerLead={...copy(lead),
  description:'Дайте прочесть объявление о работе от 15 золотых. Из-за доски видны заколоченные окна дома. За разрешением и ключом стражник Салмир Толкач пошлёт к Хранителю.',
  descriptionUk:'Дайте прочитати оголошення про роботу від 15 золотих. За дошкою видно забиті вікна будинку. По дозвіл на ключ вартовий Салмір Штовхач пошле до Хранителя.'};
 const art=window.ZargotaGrubFloorPlans.places[0].plans[0];
 const door=art.spots.find(spot=>spot.id==='front-door');
 const formerDoor={...copy(door), x:.23, action:'inspect',
  description:'Снаружи на ставнях брус, цепь и замок (Сл 14). Ключ у Салмира Толкача. Он отдаст его с разрешения Берегозора.',
  descriptionUk:'Знадвору на віконницях брус, ланцюг і замок (Ск 14). Ключ у Салміра Штовхача. Він віддасть його з дозволу Берегозора.'};
 const pins=[{id:'notice-board'}, {id:'cursed-house',plans:[{...copy(art),spots:[formerDoor]}]}];
 const map={key:mapKey,_special:'document',ability:{name:'Морелесье',nameUk:'Морелісся'},document:{
  kind:'place',title:'Морелесье',titleUk:'Морелісся',map:{pins,quests:[{...copy(incident),steps:[formerLead]}]}}};
 const snapshot={mapKey,map,state:{owner:'test-master',templates:[map]}};
 const update=buildQuestReview(snapshot);
 const saved=model.build(snapshot.state,update,[]).templates[0];
 const data=saved.document.map;
 assert.deepEqual(data.quests[0].steps,[copy(lead)],'Only the surviving, unedited stage is refreshed');
 assert.deepEqual(data.pins[1].plans[0].spots,[{...formerDoor,description:door.description,descriptionUk:door.descriptionUk}]);
 assert.equal(buildQuestReview({...snapshot,map:saved}),null,'Rereading the updated map produces no further changes');
 formerLead.nameUk='Назва майстра';
 formerDoor.descriptionUk='Нотатка майстра';
 assert.equal(buildQuestReview(snapshot),null,'A single custom language protects the record');
 assert.equal(buildQuestReview({...snapshot,mapKey:'document:other-map'}),null);
}
// Some saved casts predate independent token coordinates. A sparse upgrade must
// keep a moved character, a removed contact and a GM-supplied portrait intact.
{
 const window={};
 for(const script of ['gm-morelesye-side-quests.js','gm-morelesye-town-hall.js','gm-morelesye-tomas-house.js']){
  const filename=require('node:path').resolve(__dirname,'..',script);
  require('node:vm').runInNewContext(require('node:fs').readFileSync(filename,'utf8'),{window},{filename});
 }
 const {mapKey,buildFloorPeople}=window.ZargotaMorelesyeSideQuests;
 const pins=copy([...window.ZargotaTownHall.places,...window.ZargotaTomasRooms.places]);
 const allSpots=pins.flatMap(pin=>pin.plans.flatMap(f=>f.spots));
 const cast=allSpots.flatMap(s=>s.people||[]).map(({key})=>({key,_special:'person',ability:{}}));
 const salmir=window.ZargotaTownHall.people[0];
 Object.assign(cast.find(p=>p.key===salmir.key).ability,{name:salmir.name,nameUk:salmir.nameUk});
 const byId=id=>allSpots.find(s=>s.id===id);
 byId('keepers-desk').people[0].x=.12;
 byId('kazemir-hearth').people=[];
 byId('barracks').people=[{key:salmir.key}];
 const snapshot={mapKey,map:{document:{map:{pins}}},state:{templates:cast}};
 const update=buildFloorPeople(snapshot,true);
 const spots=update.places.flatMap(p=>p.plans.flatMap(f=>f.spots));
 assert.deepEqual(copy(spots.map(s=>s.id)),['barracks']);
 assert.ok(Number.isFinite(spots[0].people[0].x));
 assert.ok(Number.isFinite(spots[0].people[0].y));
 assert.ok(salmir.image,'Salmir has a portrait in the public catalog');
 assert.deepEqual(copy(update.people),[{key:salmir.key,image:salmir.image}]);
 byId('barracks').people=copy(spots[0].people);
 cast.find(p=>p.key===salmir.key).iconPath='images/npcs/own-portrait.webp';
 assert.equal(buildFloorPeople(snapshot,true),null);
}
// The source review only refreshes the unchanged bilingual place descriptions.
{
 const window={},fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
 for(const file of ['gm-morelesye-seeds.js','gm-morelesye-reconciliation.js']){
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'..',file),'utf8'),{window});
 }
 const mapKey='document:morelesye-lighthouse-v1',map=copy(window.ZargotaMorelesyeSeeds.find(row=>row.key===mapKey));
 const snapshot={mapKey,map,state:{owner:'test-master',templates:[map]}},pins=map.document.map.pins;
 const build=window.ZargotaMorelesyeReconciliation.buildPlaces;
 assert.deepEqual(copy(build(snapshot).places.map(p=>p.id)),['docks','tavern','cursed-house','seer','lighthouse']);
 const seer=pins.find(p=>p.id==='seer');
 seer.descriptionUk='Нотатка майстра';
 pins.splice(pins.findIndex(p=>p.id==='tavern'),1);
 const patch=copy(build(snapshot));
 assert.deepEqual(patch.places.map(p=>p.id),['docks','cursed-house','lighthouse']);
 const after=model.build(snapshot.state,patch,[]).templates[0];
 assert.equal(build({...snapshot,map:after}),null);
 assert.equal(after.document.map.pins.find(p=>p.id==='seer').descriptionUk,seer.descriptionUk);
}
// Opening the authored harbour separates the village entrance, northern gate,
// fog, hill and tower without replacing an edited map, pin or route.
{
 const window={},fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
 for(const file of ['gm-morelesye-seeds.js','gm-morelesye-town-hall.js','gm-morelesye-reconciliation.js']){
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'..',file),'utf8'),{window});
 }
 const review=window.ZargotaMorelesyeReconciliation, mapKey=window.ZargotaTownHall.mapKey;
 const original=window.ZargotaMorelesyeSeeds.find(row=>row.key===mapKey);
 const snapshot=map=>({mapKey,map,state:{owner:'test-master',templates:[map]}});
 const base=copy(original), south=base.document.map.pins.find(pin=>pin.id==='south-road');
 south.image='images/maps/morelesye-south-road-scene.webp';
 base.document.map.quests=copy(window.ZargotaTownHall.map.quests);
 const firstUpdate=review.buildPlaces(snapshot(base));
 const previous=model.build(snapshot(base).state,firstUpdate,[]).templates[0];
 const build=map=>review.buildLighthouseApproach(snapshot(map));
 for(const old of [base,previous]){
  const packet=build(old);
  const applied=model.build(snapshot(old).state,packet,[]);
  const result=applied.templates[0], map=result.document.map;
  assert.equal(map.pins.length,old.document.map.pins.length+3);
  assert.ok(map.pins.find(p=>p.id==='south-road').image.endsWith('southern-gate-panorama.webp'));
  assert.match(map.pins.find(p=>p.id==='south-road').descriptionUk,/дві дерев’яні вежі/);
  assert.ok(map.pins.find(p=>p.id==='lighthouse-gate').cues.social.includes('23:30'));
  assert.ok(map.pins.find(p=>p.id==='fog-beyond-wall').description.includes('три метра'));
  assert.ok(!map.pins.find(p=>p.id==='lighthouse').description.includes('патруль'));
  const steps=map.quests[0].steps;
  assert.equal(steps.length,10);
  assert.deepEqual(steps.slice(-4).map(s=>s.pinId),['lighthouse-gate','fog-beyond-wall','fir-rise','lighthouse']);
  for(const step of steps.slice(-4))assert.ok(model.hasQuestTarget(map,step));
  assert.equal(new Set(applied.assets).size,4,'All four panorama images are validated in preview');
  assert.equal(build(result),null,'A second read of the prepared map produces no packet');
 }
 const custom=copy(previous), pins=custom.document.map.pins;
 pins.find(p=>p.id==='south-road').image='images/custom.jpg';
 pins.find(p=>p.id==='south-road').description='Мой въезд в деревню';
 pins.find(p=>p.id==='lighthouse').descriptionUk='Власний опис';
 pins.push({id:'fir-rise',name:'Другое место',nameUk:'Інше місце',x:.4,y:.8});
 const customPatch=build(custom);
 assert.deepEqual(customPatch.places.map(p=>p.id).join(','),'lighthouse-gate,fog-beyond-wall');
 assert.equal(customPatch.map,undefined,'A master’s colliding place ID cannot become a stock quest target');
 for(const edit of [
  q=>q.steps.pop(), q=>q.steps.reverse(), q=>{q.steps[0].descriptionUk='Моя сцена';}
 ]){
  const changed=copy(previous);edit(changed.document.map.quests[0]);
  assert.equal(build(changed).map,undefined);
 }
 const changedArt=copy(previous);changedArt.document.map.image='images/other-map.webp';
 assert.equal(build(changedArt),null);
 const deleted=copy(previous);deleted.document.map.pins=deleted.document.map.pins.filter(p=>p.id!=='lighthouse');
 assert.equal(build(deleted),null);
}
// The false name exists only in the GM dossier. Retire precisely the legacy
// generated NPC, retaining the definition for keys the master has already used.
{
 const window={},fs=require('node:fs'),path=require('node:path');
 const file=path.resolve(__dirname,'../gm-morelesye-gang.js');
 require('node:vm').runInNewContext(fs.readFileSync(file,'utf8'),{window},{filename:file});
 const gang=window.ZargotaMorelesyeGang, key='person:morelesye-uller';
 const templates=[{key:gang.mapKey,_special:'document',ability:{},document:{kind:'place',map:{pins:[
  {id:'lighthouse',x:.3,y:.1,people:['person:existing']},{id:'tavern',x:.4,y:.4,people:[]}
 ]}}},state.templates[0]];
 const snap=list=>({mapKey:gang.mapKey,map:list[0],state:{owner:'test-master',templates:list}});
 const before=snap(templates);
 assert.equal(gang.build(before),null,'A fresh map must never create this alias as a person');
 const legacy={
   key,name:'Уллер, сын Маты',nameUk:'Уллер, син Мати',
   relation:'Помощник торговца пряностями',relationUk:'Помічник торговця прянощами',
   description:'Носит свёртки и бумаги. Когда к нему обращаются, останавливается и отвечает кивком.',
   descriptionUk:'Носить згортки й папери. Коли до нього звертаються, зупиняється й відповідає кивком.',
   lastKnownPlace:'У складов на пути к маяку',lastKnownPlaceUk:'Біля складів дорогою до маяка',
   image:'images/npcs/morelesye-uller.webp'
 };
 const base={format:'zargota-gm-map-patch',version:1,mapKey:gang.mapKey};
 const old=model.build(before.state,{...base,people:[legacy],places:[{id:'lighthouse',people:[{key}]}]},[]).templates;
 const migration=copy(gang.build(snap(old)));
 const after=model.build(snap(old).state,migration,[]).templates;
 assert.ok(after.find(person=>person.key===key).archived);
 assert.deepEqual(after[0].document.map.pins[0].people,[{key:'person:existing'}]);
 assert.equal(gang.build(snap(after)),null,'The update must be idempotent');
 assert.throws(()=>model.build(snap(old).state,{...base,people:[{key,archived:'yes'}]},[]),/boolean required/);
 const customized=copy(old);
 customized.find(person=>person.key===key).ability.note='Моя заметка';
 assert.equal(gang.build(snap(customized)),null);
 const moved=copy(old),pins=moved[0].document.map.pins;
 pins[1].people.push(pins[0].people.pop());
 assert.equal(gang.build(snap(moved)),null,'A contact relocated by the master stays there');
 const floor=copy(old);
 floor[0].document.map.pins[1].plans=[{id:'own',spots:[{id:'table',people:[{key}]}]}];
 const floorPatch=copy(gang.build(snap(floor)));
 assert.deepEqual(floorPatch.removeReferences,migration.removeReferences);
 assert.equal(floorPatch.people,undefined,'A custom floor keeps its listed template');
 assert.ok(!gang.links('lighthouse','','').some(link=>link.id==='morelesye-uller'));
 const pack=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../story-content/irl/morelesye-session.json')));
 const records=[...pack.npc,...pack.encounters,...pack.briefing];
 const spots=['barracks','keepers-stairs','guards-table','audience-door','keepers-desk','wine'];
 const links=[...gang.members,...['','tavern','elder','shop','lighthouse','cursed-house','obelisk','south-road']
  .flatMap(pin=>gang.links(pin,'','')),...spots.flatMap(id=>gang.links('elder','hall-common',id))];
 for(const entry of links){
  assert.ok(entry.label && entry.labelUk);
  assert.equal(records.filter(r=>r.id===entry.id).length,1,entry.id+' must open exactly one master dossier');
 }
}
console.log('PASS map packets: creation, sparse merging, same-packet references, locale pairs, assets, quantities, idempotence and invalid inputs');
