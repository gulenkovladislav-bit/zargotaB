(function(w){
 'use strict';
 const stageIds=['meadow','approach','village','outskirts','finale'],key='zg-toy-layouts-v1';
 const kinds=['knight','wizard','villager','mother','other','minion','archer','spearman','house','barricade','haystack','ruin','decoration'];
 const copy=v=>JSON.parse(JSON.stringify(v));
 const art={knight:'toy-stage-v2/knight.png',wizard:'toy-stage-v2/wizard.png',villager:'toy-stage-v4/villager.png',mother:'toy-stage-v4/mother.png',other:'toy-stage-v4/villager.png',minion:'toy-stage-v4/spirit.png',archer:'toy-defenders-v1/archer.png',spearman:'toy-defenders-v1/spearman.png',house:'toy-houses-v1/house.png',barricade:'toy-upgrades-v1/barricade.png',ruin:'toy-houses-v1/house-ruined.png',haystack:'toy-field-props-v1/haystack.png'};
 const isResident=o=>['villager','mother','other'].includes(o.kind);
 const isDefender=o=>['archer','spearman'].includes(o.kind);
 const isStructure=o=>['house','barricade'].includes(o.kind);
 const isProp=o=>['haystack','ruin','decoration'].includes(o.kind);
 function picture(o){return o.image||'assets/stories/esteros/'+(art[o.kind]||art.haystack);}
 function number(value,min,max,fallback){return Math.max(min,Math.min(max,value!=null&&Number.isFinite(Number(value))?Number(value):fallback));}
 function imageSafe(image){return typeof image==='string'&&image.length<1800000&&(/^(assets\/[a-zA-Z0-9_./ -]+\.(png|webp|jpe?g))$/i.test(image)&&!image.includes('..')||/^data:image\/(png|webp|jpeg);base64,[a-zA-Z0-9+/=]+$/.test(image));}
 function bounds(raw={}){
  const left=number(raw.left,2,76,12),top=number(raw.top,2,76,16);
  return {left,right:number(raw.right,left+20,98,Math.max(88,left+20)),top,bottom:number(raw.bottom,top+20,98,Math.max(84,top+20))};
 }
 // All four approved backdrops are 1536 × 1024. Camera coordinates refer to the full image.
 const imageAspect=1.5;
 function normalizeCamera(raw){return {x:number(raw.x,0,100,50),y:number(raw.y,0,100,50),zoom:number(raw.zoom,.1,4,1)};}
 function cameraRect(stage,camera,aspect=1.6){
  aspect=number(aspect,.5,5,1.6);const fitZoom=Math.min(aspect/imageAspect,imageAspect/aspect);
  const zoom=number(camera?.zoom,fitZoom,4,1),width=Math.min(100,100*aspect/imageAspect)/zoom,height=Math.min(100,100*imageAspect/aspect)/zoom;
  const cx=width>=100?50:number(camera?.x,width/2,100-width/2,50),cy=height>=100?50:number(camera?.y,height/2,100-height/2,stage.id==='meadow'?50:height/2);
  return {x:cx-width/2,y:cy-height/2,width,height,zoom,cx,cy,fitZoom};
 }
 function background(stage,camera,aspect=1.6){
  if(!camera)return {backgroundImage:'url("'+stage.background+'")',backgroundSize:'cover',backgroundPosition:stage.id==='meadow'?'center center':'center top',backgroundRepeat:'no-repeat'};
  const r=cameraRect(stage,camera,aspect),pos=(start,size)=>Math.abs(100-size)<1e-8?50:start/(100-size)*100;
  return {backgroundImage:'url("'+stage.background+'")',backgroundSize:(10000/r.width)+'% '+(10000/r.height)+'%',backgroundPosition:pos(r.x,r.width)+'% '+pos(r.y,r.height)+'%',backgroundRepeat:'no-repeat'};
 }
 function normalize(raw){
  if(!raw||raw.version!==1||!Array.isArray(raw.objects)||raw.objects.length>80)throw Error('invalid-layout');
  const area=bounds(raw.bounds),ids=new Set();
  const objects=raw.objects.map(o=>{
   if(!o||!kinds.includes(o.kind)||typeof o.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(o.id)||ids.has(o.id))throw Error('invalid-object');
   ids.add(o.id);if(o.image&&!imageSafe(o.image))throw Error('invalid-image');
   const prop=isProp(o),hero=['knight','wizard'].includes(o.kind);
   if(hero&&o.id!==o.kind)throw Error('invalid-hero');
   return {id:o.id,kind:o.kind,x:number(o.x,prop?0:area.left,prop?100:area.right,50),y:number(o.y,prop?0:area.top,prop?100:area.bottom,50),
    hp:Math.round(number(o.hp,1,12,isStructure(o)||o.kind==='spearman'?3:hero?5:o.kind==='minion'||o.kind==='archer'?2:1)),
    delay:Math.round(number(o.delay,0,8,0)),radius:number(o.radius,.5,15,o.kind==='house'?5:o.kind==='barricade'?4:prop?4:3),
    size:number(o.size,2,40,o.kind==='barricade'?16:prop?10:12),rotation:number(o.rotation,-180,180,0),blocking:prop?o.blocking!==false:true,
    ...(o.entry?{entry:{x:number(o.entry.x,-15,115,o.x),y:number(o.entry.y,-15,115,o.y)}}:{}),...(o.image?{image:o.image}:{})};
  });
  for(const kind of ['knight','wizard'])if(objects.filter(o=>o.kind===kind).length!==1)throw Error('missing-hero');
  return {version:1,bounds:area,...(raw.finaleBlockingVersion===5?{finaleBlockingVersion:5}:{}),...(raw.camera?{camera:normalizeCamera(raw.camera)}:{}),...(Number.isInteger(raw.structuresVersion)&&raw.structuresVersion>=1?{structuresVersion:raw.structuresVersion}:{}),...(Number.isInteger(raw.defendersVersion)&&raw.defendersVersion>=1?{defendersVersion:raw.defendersVersion}:{}),inheritResidents:raw.inheritResidents!==false,inheritSpirits:raw.inheritSpirits!==false,opening:raw.opening!==false,objects};
 }
 function normalizeMap(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('invalid-layouts');
  const result={};for(const id of stageIds)if(raw[id])result[id]=normalize(raw[id]);return result;
 }
 function upgradeDefendersV1(stageId,raw){
  const layout=normalize(raw),kind=stageId==='approach'?'archer':stageId==='village'?'spearman':null;
  if(!kind||layout.defendersVersion>=1)return layout;
  layout.defendersVersion=1;
  // Existing custom troops already express the author's intent. Once upgraded,
  // removing them in the editor must stay removed on the next launch.
  if(layout.objects.some(o=>o.kind===kind))return normalize(layout);
  const area=layout.bounds,radius=3,margin=radius+1,width=area.right-area.left,height=area.bottom-area.top;
  for(let index=0;index<2&&layout.objects.length<80;index++){
   const preferred={x:area.left+width*.61,y:area.top+height*(index?.66:.22)},candidates=[];
   for(let y=area.top+margin;y<=area.bottom-margin;y+=2)for(let x=area.left+margin;x<=area.right-margin;x+=2)candidates.push({x,y});
   candidates.sort((a,b)=>Math.hypot((a.x-preferred.x)*1.6,a.y-preferred.y)-Math.hypot((b.x-preferred.x)*1.6,b.y-preferred.y));
   const spot=candidates.find(p=>layout.objects.every(o=>isProp(o)&&!o.blocking||Math.hypot((p.x-o.x)*1.6,p.y-o.y)>=radius+Math.max(o.radius,isStructure(o)?o.size*.38:0)+2));
   if(!spot)break;
   const base=kind+(index?'-south':'-north');let id=base,suffix=1;while(layout.objects.some(o=>o.id===id))id=base+'-'+(++suffix);
   layout.objects.push({id,kind,...spot,hp:kind==='archer'?2:3,delay:0,radius,size:12,rotation:0,blocking:true});
  }
  return normalize(layout);
 }
 function upgradeDefenders(stageId,raw){
  const layout=upgradeDefendersV1(stageId,raw);
  if(!['village','outskirts'].includes(stageId)||layout.defendersVersion>=2)return layout;
  const wanted=stageId==='village'?[['spearman',.2,.14]]:[['spearman',.48,.67],['spearman',.58,.42],['archer',.14,.45]];
  const b=layout.bounds,radius=4;
  for(const [index,[kind,rx,ry]] of wanted.entries()){
   const id=stageId+'-reinforcement-'+index;
   if(layout.objects.some(o=>o.id===id)||layout.objects.length>=80)continue;
   const preferred={x:b.left+(b.right-b.left)*rx,y:b.top+(b.bottom-b.top)*ry},candidates=[];
   for(let y=b.top+5;y<=b.bottom-5;y+=2)for(let x=b.left+5;x<=b.right-5;x+=2)candidates.push({x,y});
   candidates.sort((a,c)=>Math.hypot((a.x-preferred.x)*1.6,a.y-preferred.y)-Math.hypot((c.x-preferred.x)*1.6,c.y-preferred.y));
   const point=candidates.find(p=>layout.objects.every(o=>isProp(o)&&!o.blocking||Math.hypot((p.x-o.x)*1.6,p.y-o.y)>=radius+Math.max(o.radius,isStructure(o)?o.size*.38:0)+2));
   if(point)layout.objects.push({id,kind,...point,hp:kind==='archer'?2:3,delay:0,radius,size:10,rotation:0,blocking:true});
  }
  // Preserve subsequent manual removals and prevent duplicate reinforcements.
  layout.defendersVersion=2;
  return normalize(layout);
 }
 // A one-time migration adds sparse barricades without relocating authored pieces.
 // Saving structuresVersion makes deliberate editor removal persistent.
 function upgradeStructures(stageId,raw){
  const layout=normalize(raw);
  if(stageId==='meadow'||stageId==='finale'||layout.structuresVersion>=1)return layout;
  layout.structuresVersion=1;
  if(layout.objects.some(o=>o.kind==='barricade'))return layout;
  const b=layout.bounds,width=b.right-b.left,height=b.bottom-b.top;
  const wanted=stageId==='approach'?[[.43,.3]]:[[.43,.28],[.57,.76]];
  for(const [index,ratio] of wanted.entries()){
   if(layout.objects.length>=80)break;
   const preferred={x:b.left+width*ratio[0],y:b.top+height*ratio[1]},candidates=[];
   for(let y=b.top+6;y<=b.bottom-6;y+=2)for(let x=b.left+15;x<=b.right-12;x+=2)candidates.push({x,y});
   candidates.sort((a,c)=>Math.hypot((a.x-preferred.x)*1.6,a.y-preferred.y)-Math.hypot((c.x-preferred.x)*1.6,c.y-preferred.y));
   const point=candidates.find(p=>layout.objects.every(o=>isProp(o)&&!o.blocking||Math.hypot((p.x-o.x)*1.6,p.y-o.y)>=8+Math.max(o.radius,o.kind==='house'?o.size*.65:o.kind==='haystack'?o.size*.5:o.radius)+3));
   if(!point)continue;
   let id='barricade-'+index;while(layout.objects.some(o=>o.id===id))id+='-new';
   layout.objects.push({id,kind:'barricade',...point,hp:3,delay:0,radius:4,size:16,rotation:index?-12:12,blocking:true});
  }
  return normalize(layout);
 }
 function upgradeLayout(stageId,raw){
  if(stageId==='finale'){
   const layout=normalize(raw);if(layout.finaleBlockingVersion===5)return layout;
   const next=defaults('finale');
   // Replace only the superseded actor blocking; preserve scenery, camera and residents.
   layout.objects=[...layout.objects.filter(o=>!['knight','wizard','minion'].includes(o.kind)),...next.objects.filter(o=>['knight','wizard','minion'].includes(o.kind))];
   layout.bounds=next.bounds;layout.finaleBlockingVersion=5;return normalize(layout);
  }
  return upgradeStructures(stageId,upgradeDefenders(stageId,raw));
 }
 function defaults(stageId,aspect=1.6){
  if(!stageIds.includes(stageId))throw Error('invalid-stage');
  if(stageId==='finale')return normalize({version:1,finaleBlockingVersion:5,bounds:{left:2,right:98,top:8,bottom:92},structuresVersion:1,objects:[
   {id:'knight',kind:'knight',x:50,y:52,entry:{x:75,y:50}}, {id:'wizard',kind:'wizard',x:74,y:52,entry:{x:106,y:52}},
   {id:'finale-resident-1',kind:'villager',x:19,y:40},{id:'finale-resident-2',kind:'mother',x:23,y:47},
   ...w.ZargotaToyBattleCore.finaleFormation.map((position,i)=>({id:'finale-spirit-'+(i+1),kind:'minion',...position}))
  ]});
  if(w.ZargotaToyLayoutPresets?.[stageId])return upgradeLayout(stageId,w.ZargotaToyLayoutPresets[stageId]);
  const state=w.ZargotaToyBattleCore.create('knight',1,true,aspect,'interception',{stageId});
  return upgradeLayout(stageId,{version:1,inheritResidents:true,inheritSpirits:true,opening:true,objects:[...state.entities,...state.houses,...state.props].map(o=>({id:o.id,kind:o.kind,x:o.x,y:o.y,hp:o.maxHp,delay:o.hesitatesUntil||0,radius:o.bodyRadius||3,blocking:true,size:o.kind==='haystack'?(o.bodyRadius||4)*2.5:o.kind==='house'?18:12}))});
 }
 function stageLayout(stageId,authored={}){const layout=authored[stageId]||w.ZargotaToyLayoutPresets?.[stageId];return layout?upgradeLayout(stageId,layout):undefined;}
 function load(strict=false){try{const raw=w.localStorage?.getItem(key);return raw?normalizeMap(JSON.parse(raw).stages):{};}catch(error){if(strict)throw error;return {};}}
 function save(patches){const all=load(true);for(const [id,value] of Object.entries(patches)){if(!stageIds.includes(id))throw Error('invalid-stage');if(value==null)delete all[id];else all[id]=normalize(value);}const raw=JSON.stringify({version:1,stages:all});w.localStorage.setItem(key,raw);if(w.localStorage.getItem(key)!==raw)throw Error('save-failed');return all;}
 function parse(text){if(text.length>64000000)throw Error('file-too-large');const raw=JSON.parse(text);if(raw.version!==1)throw Error('invalid-version');return normalizeMap(raw.stages);}
 function serialize(stages){return JSON.stringify({version:1,stages:normalizeMap(stages)},null,2);}
 function apply(state,raw,carry,entity){
  if(!raw)return;
  const layout=normalize(raw),old=state.entities;state.bounds={...layout.bounds};
  const pos=o=>({x:Math.max(isProp(o)?0:state.bounds.left,Math.min(isProp(o)?100:state.bounds.right,o.x)),y:Math.max(isProp(o)?0:state.bounds.top,Math.min(isProp(o)?100:state.bounds.bottom,o.y))});
  const objectEntity=(o,id=o.id)=>{
   const team=isResident(o)?'civilian':o.kind==='knight'||isDefender(o)?'knight':'wizard',e=entity(id,o.kind,team,o.x,o.y,o.hp);
   Object.assign(e,pos(o));if(o.spawnOverflow)e.spawnOverflow=true;if(o.delay)e.hesitatesUntil=o.delay;
   if(o.kind==='minion'&&state.upgrades?.wizard?.includes('sturdy'))e.hp=e.maxHp=o.hp+1;
   return e;
  };
  const heroes=layout.objects.filter(o=>['knight','wizard'].includes(o.kind)).map(o=>{
   const hero=objectEntity(o),prior=old.find(e=>e.id===o.id),bonus=state.upgrades?.[o.kind]?.includes('reinforce')?2:0;
   // Campaign health is already resolved before the authored positions apply.
   // Re-reading carry here used to erase the new stage/upgrade health bonus.
   hero.maxHp=carry?prior.maxHp:o.hp+bonus+(o.kind==='knight'?(state.knightStageGrowth||0):0);
   hero.hp=carry?prior.hp:hero.maxHp;if(hero.hp===0)hero.status='fallen';return hero;
  });
  const residentSlots=layout.objects.filter(isResident),spiritSlots=layout.objects.filter(o=>o.kind==='minion');
  // Continued residents retain identity and casualties. Slots only describe arrival positions.
  const spread=(slots,index,kind)=>slots[index]||{id:kind+'-'+index,kind,spawnOverflow:true,x:kind==='minion'?72+(index%3)*7:24+(index%4)*10,y:20+Math.floor(index/(kind==='minion'?3:4))*12,hp:kind==='minion'?2:1,delay:0};
  let residents;
  if(carry&&layout.inheritResidents){
   residents=(carry.survivorIds||[]).map((id,i)=>{const slot=spread(residentSlots,i,'villager'),prior=carry.residents?.find(e=>e.id===id),e=objectEntity({...slot,kind:prior?.kind||slot.kind},id);e.team='civilian';if(prior){e.maxHp=prior.maxHp;e.hp=prior.hp;}return e;});
  }else{
   residents=residentSlots.map(o=>objectEntity(o,carry?state.stageId+'-'+o.id:o.id));
   if(carry){state.originalTotal=(carry.originalTotal||5)+residents.length;state.previousEscaped=(Number(carry.previousEscaped)||0)+(Number(carry.escaped)||0);state.previousStranded=(Number(carry.previousStranded)||0)+(Number(carry.remaining)||0);}
  }
  let spirits;
  if(carry&&layout.inheritSpirits){
   spirits=(carry.spirits||[]).map((previous,i)=>{const e=objectEntity(spread(spiritSlots,i,'minion'),previous.id);e.hp=Math.min(e.maxHp,previous.hp+Math.max(0,e.maxHp-previous.maxHp));return e;});
  }else spirits=spiritSlots.map(o=>objectEntity(o));
  const defenders=layout.objects.filter(isDefender).map(o=>objectEntity(o));
  state.entities=[...heroes,...residents,...spirits,...defenders];
  state.houses=layout.objects.filter(isStructure).map(o=>({id:o.id,kind:o.kind,team:'neutral',...pos(o),hp:o.hp,maxHp:o.hp,bodyRadius:o.radius,visualSize:o.size,rotation:o.rotation,status:'active'}));
  state.props=layout.objects.filter(isProp).map(o=>({id:o.id,kind:o.kind,...pos(o),bodyRadius:o.radius,visualSize:o.size,rotation:o.rotation,image:picture(o),blocking:o.blocking,status:'active'}));
  state.initialResidents=residents.length;if(!carry)state.originalTotal=residents.length;
  state.customLayout=true;state.skipOpening=!layout.opening;delete state.deployment;
  if(state.meadow){state.meadow.cinematic=state.stageId==='meadow'&&layout.opening;state.meadow.openingPending=state.role==='wizard'&&!state.practice;}
 }
 w.ZargotaToyLayouts={stageIds,kinds,key,bounds,imageAspect,normalizeCamera,cameraRect,background,picture,imageSafe,isResident,isDefender,isStructure,isProp,normalize,normalizeMap,upgradeDefenders,upgradeStructures,upgradeLayout,defaults,stageLayout,load,save,parse,serialize,apply,copy};
})(typeof window!=='undefined'?window:globalThis);
