/* Programmatic GM preparation contract: docs/GM_MAP_AUTHORING.md.
   No player grants, no Firebase writes, no automatic seed replacement. */
(function(root,factory){
 var model=factory();
 if(typeof module==='object'&&module.exports)module.exports=model;
 if(root?.document){
  var snapshots=new Map();
  function library(){var id=root.ZargotaPersistentCharacters?.tableIdentity();if(!id||id.role!=='admin'||id.loading)throw Error('master-session-required');return root.ZargotaGmStatusLibrary;}
  function state(){return library().preparationState();}
  function snapshot(id,patch){var s=snapshots.get(id);if(!s||s.mapKey!==patch.mapKey)throw Error('read-map-first');var now=state();if(JSON.stringify(now)!==JSON.stringify(s.state))throw Error('preparation-changed: read again');return s;}
  function catalog(kind,query){return library().preparationCatalog(kind,query||'');}
  function read(mapKey){model.id(mapKey,'mapKey');var current=state(),snapshotId=root.crypto.randomUUID();snapshots.set(snapshotId,{mapKey:mapKey,state:current});if(snapshots.size>8)snapshots.delete(snapshots.keys().next().value);return {format:'zargota-gm-map-snapshot',version:1,snapshotId:snapshotId,mapKey:mapKey,state:JSON.parse(JSON.stringify(current)),items:catalog('items'),map:current.templates.find(d=>d.key===mapKey)||null};}
  async function preview(snapshotId,patch){var s=snapshot(snapshotId,patch),plan=model.build(s.state,patch,catalog('items'));
   await Promise.all(plan.assets.map(src=>new Promise((resolve,reject)=>{var img=new Image(),timer=setTimeout(()=>{img.onload=img.onerror=null;reject(Error('image-timeout: '+src));},10000);img.onload=()=>{clearTimeout(timer);resolve();};img.onerror=()=>{clearTimeout(timer);reject(Error('image-unavailable: '+src));};img.src=src;})));
   snapshot(snapshotId,patch);return plan.report;
  }
  async function apply(snapshotId,patch){await preview(snapshotId,patch);var s=snapshot(snapshotId,patch),plan=model.build(s.state,patch,catalog('items'));if(root.ZargotaMapWorkspace?.isEditing()||document.querySelector('.gms-template'))throw Error('finish-open-editor-first');
   library().savePreparation(s.state,plan.templates);snapshots.delete(snapshotId);root.ZargotaMapWorkspace?.refresh(patch.mapKey);
   var result=read(patch.mapKey);return {ok:true,report:plan.report,snapshot:result};
  }
  async function installQuests(definition,current){
   if(!definition?.quests?.length)return;
   const snapshot=current?.mapKey===definition.mapKey?current:read(definition.mapKey),map=snapshot.map?.document.map;
   if(!map)return;
   const quests=[];
   for(const quest of definition.quests){
    if(map.quests?.some(saved=>saved.id===quest.id))continue;
    const steps=quest.steps.filter(step=>model.hasQuestTarget(map,step));
    if(!steps.length)continue;
    const entry={...quest,steps};
    if(entry.encounterPinId&&!map.pins.some(pin=>pin.id===entry.encounterPinId))delete entry.encounterPinId;
    quests.push(entry);
   }
   if(!quests.length)return;
   const saved=await apply(snapshot.snapshotId,{format:'zargota-gm-map-patch',version:1,mapKey:definition.mapKey,map:{quests}});
   const installed=saved.snapshot.map.document.map.quests;
   if(!quests.every(quest=>installed.find(q=>q.id===quest.id)?.steps.length===quest.steps.length))throw Error('quest-readback-failed');
   return saved;
  }
  root.ZargotaMapPreparation={read:read,catalog:catalog,preview:preview,apply:apply,installQuests};
  root.addEventListener('zargota:persistent-auth-change',()=>snapshots.clear());
 }
})(typeof window==='object'?window:null,function(){
 'use strict';
 var own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 function fail(path,reason){throw Error(path+': '+reason);}
 function object(v,path){if(!v||typeof v!=='object'||Array.isArray(v))fail(path,'object required');}
 function allowed(v,keys,path){object(v,path);for(var k of Object.keys(v))if(!keys.includes(k))fail(path+'.'+k,'unsupported field');}
 function string(v,path,limit){if(typeof v!=='string'||v.length>(limit||20000)||v.includes('\uFFFD'))fail(path,'invalid text');}
 function id(v,path){string(v,path,160);if(!/^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/.test(v))fail(path,'stable id required');}
 function pair(v,key,path,required){if(required||own(v,key)||own(v,key+'Uk')){string(v[key],path+'.'+key);string(v[key+'Uk'],path+'.'+key+'Uk');if(required&&(!v[key].trim()||!v[key+'Uk'].trim()))fail(path,'both locales required');}}
 function asset(v,path,assets){string(v,path,2048);if(!v)return;if(!/^(?:images|assets)\/[a-zA-Z0-9_./% -]+\.(?:png|jpe?g|webp|avif)$/i.test(v)||v.split('/').includes('..')||/%2e|%2f/i.test(v))fail(path,'relative raster asset path required');assets.add(v);}
 function array(v,path){if(!Array.isArray(v)||v.length>500)fail(path,'array of at most 500 entries required');}
 function clone(v){return JSON.parse(JSON.stringify(v));}
 function mergeRefs(before,add,kind,known,path,onFloor=false){
  array(add,path);
  const result=(before||[]).map(r=>typeof r==='string'?{key:r}:clone(r)),seen=new Set();
  const fields=onFloor?['key','qty','price','x','y']:['key','qty','price'];
  for(const ref of add){
   allowed(ref,fields,path);
   id(ref.key,path+'.key');
   if(seen.has(ref.key))fail(path,'duplicate reference: '+ref.key);
   seen.add(ref.key);
   if(!known[kind].has(ref.key))fail(path,'unknown '+kind+' reference: '+ref.key);
   if(kind!=='items'&&(own(ref,'qty')||own(ref,'price')))fail(path,'quantity and price are item-only');
   let row=result.find(r=>r.key===ref.key);
   if(!row){row={key:ref.key};result.push(row);}
   if(own(ref,'x')||own(ref,'y')){
    coordinates(ref,path+'.'+ref.key,true);
    row.x=ref.x;
    row.y=ref.y;
   }
   if(own(ref,'qty')){
    if(!Number.isInteger(ref.qty)||ref.qty<1||ref.qty>999)fail(path,'qty must be 1..999');
    row.options=Object.assign({},row.options,{qty:ref.qty});
   }
   if(own(ref,'price')){
    allowed(ref.price,['pl','zl','sr','md'],path+'.price');
    for(const value of Object.values(ref.price))if(!Number.isInteger(value)||value<0||value>1000000)fail(path,'invalid coin amount');
    row.price=clone(ref.price);
   }
  }
  return result;
 }
 function coordinates(value,path,required){
  for(const field of ['x','y'])if(required||own(value,field)){
   if(!Number.isFinite(value[field])||value[field]<0||value[field]>1)fail(path+'.'+field,'normalized coordinate 0..1 required');
  }
 }
 function hasQuestTarget(map,step){
  const pin=map.pins.find(p=>p.id===step.pinId);
  if(!pin)return false;
  if(!step.floorId)return !step.spotId;
  const floor=pin.plans?.find(f=>f.id===step.floorId);
  return !!floor&&(!step.spotId||!!floor.spots?.some(s=>s.id===step.spotId));
 }
 function mergeQuests(map,updates){
  array(updates,'map.quests');
  const quests=map.quests||[],seen=new Set();
  for(const update of updates){
   const field='map.quests.'+update?.id;
   allowed(update,['id','name','nameUk','creatureId','encounterPinId','steps'],field);
   id(update.id,field);
   if(seen.has(update.id))fail(field,'duplicate quest id');
   seen.add(update.id);
   let quest=quests.find(q=>q.id===update.id);
   pair(update,'name',field,!quest||own(update,'name')||own(update,'nameUk'));
   if(own(update,'creatureId'))id(update.creatureId,field+'.creatureId');
   if(own(update,'encounterPinId')){
    id(update.encounterPinId,field+'.encounterPinId');
    if(!hasQuestTarget(map,{pinId:update.encounterPinId}))fail(field,'unknown encounter place');
   }
   if(!quest){quest={id:update.id,steps:[]};quests.push(quest);}
   for(const key of ['name','nameUk','creatureId','encounterPinId'])if(own(update,key))quest[key]=update[key];
   if(own(update,'steps')){
    array(update.steps,field+'.steps');
    const stepIds=new Set();
    for(const step of update.steps){
     const target=field+'.steps.'+step?.id;
     allowed(step,['id','name','nameUk','description','descriptionUk','pinId','floorId','spotId'],target);
     for(const key of ['id','pinId'])id(step[key],target+'.'+key);
     for(const key of ['floorId','spotId'])if(own(step,key))id(step[key],target+'.'+key);
     pair(step,'name',target,true);pair(step,'description',target,true);
     if(stepIds.has(step.id))fail(target,'duplicate step id');
     stepIds.add(step.id);
     if(!hasQuestTarget(map,step))fail(target,'unknown quest target');
     const index=quest.steps.findIndex(s=>s.id===step.id);
     if(index<0)quest.steps.push(clone(step));else quest.steps[index]=clone(step);
    }
   }
   if(!quest.steps.length||quest.steps.length>500)fail(field,'quest requires 1..500 steps');
  }
  if(quests.length>500)fail('map.quests','too many quests');
  map.quests=quests;
 }
 function mergeSpots(floor,updates,path,known,artwork,assets){
  array(updates,path);
  const spots=floor.spots||[],seen=new Set();
  for(const update of updates){
   const field=path+'.'+update?.id;
   allowed(update,['id','name','nameUk','description','descriptionUk','x','y','action','people','items','documents','destinationFloorId','destinationSpotId'],field);
   id(update.id,field);
   if(seen.has(update.id))fail(field,'duplicate spot id');
   seen.add(update.id);
   let spot=spots.find(s=>s.id===update.id);
   pair(update,'name',field,!spot);
   if(own(update,'name')&&(!update.name.trim()||!update.nameUk.trim()))fail(field,'both locales required');
   pair(update,'description',field,false);
   coordinates(update,field,!spot);
   if(own(update,'action')&&!['search','inspect','unlock','read','listen','passage','hazard'].includes(update.action))fail(field+'.action','unknown floor action');
   if(!spot){spot={id:update.id};spots.push(spot);}
   for(const prop of ['name','nameUk','description','descriptionUk','x','y','action'])if(own(update,prop))spot[prop]=update[prop];
   if(own(update,'destinationFloorId')||own(update,'destinationSpotId')){
    if(update.destinationFloorId===null&&update.destinationSpotId===null){
     delete spot.destinationFloorId;delete spot.destinationSpotId;
    }else{
     id(update.destinationFloorId,field+'.destinationFloorId');
     id(update.destinationSpotId,field+'.destinationSpotId');
     if(update.destinationFloorId===floor.id)fail(field,'passage must lead to another floor');
     spot.destinationFloorId=update.destinationFloorId;
     spot.destinationSpotId=update.destinationSpotId;
    }
   }
   if(spot.destinationFloorId&&spot.action!=='passage')fail(field,'destination requires a passage');
   for(const kind of ['people','items','documents'])if(own(update,kind)){
    spot[kind]=mergeRefs(spot[kind],update[kind],kind,known,field+'.'+kind,true);
    for(const row of update[kind]){
     const src=artwork[kind].get(row.key);
     if(src&&/^(?:images|assets)\/.+\.(?:png|jpe?g|webp|avif)$/i.test(src))asset(src,field+'.'+kind+'.image',assets);
    }
   }
  }
  if(spots.length>500)fail(path,'too many spots');
  floor.spots=spots;
 }
 function build(state,patch,items){
  object(state,'state');array(state.templates,'state.templates');allowed(patch,['format','version','mapKey','map','places','people','documents','moveReferences','removeReferences'],'patch');if(patch.format!=='zargota-gm-map-patch'||patch.version!==1)fail('patch','unsupported format/version');id(patch.mapKey,'mapKey');
  var templates=clone(state.templates),assets=new Set(),report={mapKey:patch.mapKey,newMap:false,newPlaces:[],updatedPlaces:[],people:[],documents:[]};
  // Only specified fields change. No delete operation or whole-library replacement.
  for(var kind of ['people','documents']){var input=patch[kind]||[];array(input,kind);var seen=new Set();for(var a of input){
   var path=kind+'.'+a?.key;allowed(a,kind==='people'?['key','name','nameUk','relation','relationUk','description','descriptionUk','lastKnownPlace','lastKnownPlaceUk','image','archived']:['key','kind','title','titleUk','text','textUk','sender','senderUk','paper','image'],path);id(a.key,path);if(a.key===patch.mapKey||seen.has(a.key))fail(path,'duplicate/conflicting key');seen.add(a.key);
   var d=templates.find(d=>d.key===a.key),fresh=!d;if(d&&d._special!==(kind==='people'?'person':'document'))fail(path,'existing entry has another type');if(kind==='documents'&&d?.document?.kind==='place')fail(path,'cannot replace a map with a document');
   if(!d){d={key:a.key,_special:kind==='people'?'person':'document',ability:{}};templates.push(d);}if(own(a,'image'))asset(a.image,path+'.image',assets);
   if(kind==='people'){
    if(own(a,'archived')){
     if(typeof a.archived!=='boolean')fail(path+'.archived','boolean required');
     if(a.archived)d.archived=true;else delete d.archived;
    }
    for(var field of ['name','relation','description','lastKnownPlace']){pair(a,field,path,fresh&&field==='name');if(own(a,field)){d.ability[field]=a[field];d.ability[field+'Uk']=a[field+'Uk'];}}
    d.label=d.ability.name;d.labelUk=d.ability.nameUk;d.description=d.ability.description||'';d.descriptionUk=d.ability.descriptionUk||'';
    if(own(a,'image')){d.iconPath=a.image;d.ability.iconAsset=a.image;}
   }else{
    for(var field of ['title','text','sender'])pair(a,field,path,fresh&&['title','text'].includes(field));
    if(own(a,'kind')&&!['letter','note','announcement'].includes(a.kind))fail(path,'unknown document kind');if(fresh&&!a.kind)fail(path,'kind required');if(own(a,'paper')&&!['parchment','dark','gray'].includes(a.paper))fail(path,'unknown paper');
    d.document=d.document||{paper:'parchment'};for(var field of ['kind','title','titleUk','text','textUk','sender','senderUk','paper','image'])if(own(a,field))d.document[field]=a[field];
    d.label=d.ability.name=d.document.title;d.labelUk=d.ability.nameUk=d.document.titleUk;d.description=d.ability.description=d.document.text;d.descriptionUk=d.ability.descriptionUk=d.document.textUk;d.ability.kind=d.document.kind;d.ability.paper=d.document.paper;d.ability.sender=d.document.sender||'';d.ability.senderUk=d.document.senderUk||'';if(d.document.image)d.ability.iconAsset=d.document.image;d.iconPath='images/ui/character-lore/'+(d.document.kind==='letter'?'letter':'notes')+'.webp';
   }report[kind].push(a.key);
  }}
  var def=templates.find(d=>d.key===patch.mapKey);if(def&&(def._special!=='document'||def.document?.kind!=='place'))fail('mapKey','not a map');if(!def){def={key:patch.mapKey,_special:'document',ability:{kind:'place',paper:'parchment'},document:{kind:'place',paper:'parchment',map:{version:2,pins:[]}}};templates.push(def);report.newMap=true;}
  var m=patch.map||{};allowed(m,['title','titleUk','text','textUk','image','quests'],'map');pair(m,'title','map',report.newMap);pair(m,'text','map',false);if(report.newMap&&!m.image)fail('map.image','image required');if(own(m,'image'))asset(m.image,'map.image',assets);
  def.document.map=def.document.map||{version:2,pins:[]};for(var field of ['title','titleUk','text','textUk'])if(own(m,field))def.document[field]=m[field];if(own(m,'image')){def.document.image=m.image;def.document.map.image=m.image;def.iconPath=m.image;def.ability.iconAsset=m.image;}
  def.label=def.ability.name=def.document.title;def.labelUk=def.ability.nameUk=def.document.titleUk;def.description=def.ability.description=def.document.text||'';def.descriptionUk=def.ability.descriptionUk=def.document.textUk||'';
  var known={people:new Set(templates.filter(d=>d._special==='person').map(d=>d.key)),documents:new Set(templates.filter(d=>d._special==='document'&&d.key!==patch.mapKey).map(d=>d.key)),items:new Set((items||[]).map(d=>String(d.key||d.id)))};
  const artwork={
   people:new Map(templates.filter(d=>d._special==='person').map(d=>[d.key,d.iconPath||d.ability?.iconAsset])),
   items:new Map((items||[]).map(d=>[String(d.key||d.id),d.image||d.iconPath])),
   documents:new Map(templates.filter(d=>d._special==='document').map(d=>[d.key,d.document?.image||d.iconPath]))
  };
  var places=patch.places||[],seenPins=new Set();array(places,'places');for(var p of places){var path='places.'+p?.id;allowed(p,['id','name','nameUk','shortName','shortNameUk','description','descriptionUk','x','y','image','people','items','documents','cues','plans'],path);id(p.id,path);if(seenPins.has(p.id))fail(path,'duplicate place');seenPins.add(p.id);var target=def.document.map.pins.find(x=>x.id===p.id),fresh=!target;
   for(var field of ['name','shortName','description'])pair(p,field,path,fresh&&field==='name');coordinates(p,path,fresh);if(own(p,'image'))asset(p.image,path+'.image',assets);
   if(!target){target={id:p.id,people:[],items:[],documents:[]};def.document.map.pins.push(target);}for(var field of ['name','nameUk','shortName','shortNameUk','description','descriptionUk','x','y','image'])if(own(p,field))target[field]=p[field];
   if(own(p,'plans')){
    array(p.plans,path+'.plans');
    const list=target.plans||[], seenPlans=new Set();
    for(const plan of p.plans){
     const field=path+'.plans.'+plan?.id;
     allowed(plan,['id','name','nameUk','image','spots'],field);id(plan.id,field+'.id');
     if(seenPlans.has(plan.id))fail(field,'duplicate floor id');seenPlans.add(plan.id);
     let saved=list.find(entry=>entry.id===plan.id);
     pair(plan,'name',field,!saved);
     if(own(plan,'name')&&(!plan.name.trim()||!plan.nameUk.trim()))fail(field,'both locales required');
     if(!saved||own(plan,'image')){
      if(!plan.image)fail(field,'image required');asset(plan.image,field+'.image',assets);
     }
     if(!saved){saved={id:plan.id};list.push(saved);}
     for(const prop of ['name','nameUk','image'])if(own(plan,prop))saved[prop]=plan[prop];
     if(own(plan,'spots'))mergeSpots(saved,plan.spots,field+'.spots',known,artwork,assets);
    }
    // Resolve after all floors in the packet exist; two stairs can point at each other.
    for(const plan of p.plans)for(const spot of plan.spots||[]){
     if(!spot.destinationFloorId)continue;
     const other=list.find(f=>f.id===spot.destinationFloorId);
     if(!other?.spots?.some(s=>s.id===spot.destinationSpotId))fail(path+'.plans.'+plan.id+'.spots.'+spot.id,'missing passage destination');
    }
    target.plans=list;
   }
   if(own(p,'cues')){
    var kinds=['sight','sound','scent','temperature','touch','social'];
    allowed(p.cues,kinds.flatMap(k=>[k,k+'Uk']),path+'.cues');
    var cues=Object.assign({},target.cues);
    for(var k of kinds)if(own(p.cues,k)||own(p.cues,k+'Uk')){
     pair(p.cues,k,path+'.cues',false);
     for(var localeKey of [k,k+'Uk']){string(p.cues[localeKey],path+'.cues.'+localeKey,160);var line=p.cues[localeKey].trim();if(line)cues[localeKey]=line;else delete cues[localeKey];}
    }
    target.cues=cues;
   }
   for(var kind of ['people','items','documents'])if(own(p,kind))target[kind]=mergeRefs(target[kind],p[kind],kind,known,path+'.'+kind);
   report[fresh?'newPlaces':'updatedPlaces'].push(p.id);
  }
  const moves=patch.moveReferences||[];
  array(moves,'moveReferences');
  for(const move of moves){
   allowed(move,['from','to','group','keys'],'moveReferences');
   id(move.from,'from');id(move.to,'to');array(move.keys,'keys');
   const group=move.group, pins=def.document.map.pins;
   const source=pins.find(p=>p.id===move.from), destination=pins.find(p=>p.id===move.to);
   if(!['items','people','documents'].includes(group)||!destination||move.from===move.to)fail('moveReferences','invalid destination or group');
   for(const key of move.keys){
    id(key,'key');
    if(!known[group].has(key))fail('moveReferences','unknown reference: '+key);
    const row=source?.[group]?.find(r=>(r.key||r)===key);
    if(!row)continue;
    const rows=destination[group]||=[];
    const index=rows.findIndex(r=>(r.key||r)===key);
    if(index<0)rows.push(row);
    else if(typeof rows[index]==='string'||Object.keys(rows[index]).length===1)rows[index]=row;
    else if(typeof row==='object'&&Object.keys(row).length>1&&JSON.stringify(rows[index])!==JSON.stringify(row))fail('moveReferences','conflicting row options: '+key);
    source[group]=source[group].filter(r=>(r.key||r)!==key);
    for(const pin of [source,destination])if(!report.newPlaces.includes(pin.id)&&!report.updatedPlaces.includes(pin.id))report.updatedPlaces.push(pin.id);
   }
  }
  const removals=patch.removeReferences||[];
  array(removals,'removeReferences');
  for(const removal of removals){
   allowed(removal,['from','group','keys'],'removeReferences');
   id(removal.from,'removeReferences.from');
   if(!['items','people','documents'].includes(removal.group))fail('removeReferences','invalid group');
   array(removal.keys,'removeReferences.keys');
   const keys=new Set();
   for(const key of removal.keys){
    id(key,'removeReferences.key');
    if(keys.has(key))fail('removeReferences','duplicate key');
    keys.add(key);
   }
   const pin=def.document.map.pins.find(p=>p.id===removal.from);
   if(!pin)fail('removeReferences','unknown place');
   const rows=pin[removal.group]||[];
   const remaining=rows.filter(row=>!keys.has(row.key||row));
   if(remaining.length!==rows.length){
    pin[removal.group]=remaining;
    if(!report.newPlaces.includes(pin.id)&&!report.updatedPlaces.includes(pin.id))report.updatedPlaces.push(pin.id);
   }
  }
  if(own(m,'quests'))mergeQuests(def.document.map,m.quests);
  if(templates.length>500||def.document.map.pins.length>500)fail('patch','preparation limit exceeded');report.changed=JSON.stringify(templates)!==JSON.stringify(state.templates);return {templates:templates,assets:Array.from(assets),report:report};
 }
 return {build:build,id:id,hasQuestTarget};
});
