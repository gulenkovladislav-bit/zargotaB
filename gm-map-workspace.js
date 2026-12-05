/* GM-only map preparation. Contents are catalog references, never player state. */
(function(w){
 'use strict';
 var win,key,doc,selected='',editing=false,zoom=1,motion=null,suppress=0,observer,frame;
 var expanded='',page=0,capacity=6,formOpen=false;
 var panX=0,panY=0,storageLayout,atlasHost=null;
 var floorId='',floorSpotId='',floorCamera=null,gridOn=false,markersOn=true;
 var questId='',questStepId='',requestedQuestId=null;
 var groups=['people','items','documents'];
 var icons={watch:'<path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6Z"/>',elder:'<path d="m3 11 9-8 9 8v10h-6v-7H9v7H3Z"/>',grain:'<path d="M4 8h16v13H4ZM3 8l9-5 9 5M8 12h8M8 16h8"/>',shop:'<path d="M3 10l2-6h14l2 6M3 10q2 4 5 0 2 4 4 0 2 4 4 0 3 4 5 0M5 12v8h14v-8M5 16h14M9 4l-1 6m7-6 1 6"/>',tavern:'<path d="M5 7h12v14H5ZM17 9h4v8h-4M8 10v8m6-8v8M5 7V4h3V2h4v2h5v3"/>',temple:'<path d="M4 8h16v13H4ZM9 21v-7h6v7M12 3v7M9 6h6"/>',hunt:'<path d="m4 20 16-16M5 4q15 0 15 15M5 4l15 15M15 4h5v5"/>',farms:'<path d="M12 22V3m0 7C3 10 4 4 4 4s7 0 8 6Zm0 6c9 0 8-6 8-6s-7 0-8 6Z"/>',place:'<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>'};
 // Symbols for the named sites on the authored harbour map.
 var harbourIcons={
  'notice-board':'M3 4h18v12H3z M6 16v5m12-5v5 M6 7h5v6H6z M14 8h4m-4 3h3',
  lighthouse:'M8 20h8l-2-12h-4z M8 8h8V5l-4-3-4 3z M2 6l4 1m12 0 4-1',
  'lighthouse-gate':'M3 21V6l2-3 2 3v15 M17 21V6l2-3 2 3v15 M7 8h10 M7 17h10 M11 8v9 M14 8v9',
  'fog-beyond-wall':'M3 8h10m3 0h4 M5 12h15 M3 16h7m3 0h6',
  'fir-rise':'M3 20l5-5 3 2 5-5 5 6 M5 14l4-8 4 8z M9 14v3 M12 10l4-8 4 8z M16 10v3',
  docks:'M12 3v15 M9 7h6 M3 13q0 5 9 8 9-3 9-8 M3 13l3 2m15-2-3 2',
  shipyard:'M3 15l3 5h12l3-5z M12 3v12 M10 5l-5 8h5z M14 6l5 7h-5z',
  forge:'M2 9h20l-5 5h-5l-1 3 4 3H6l3-3v-4L2 11z',
  'cursed-house':'M3 12l9-9 9 9 M6 10v11h12V10 M13 9l-3 5 3 1-3 5',
  graveyard:'M5 21v-9a7 7 0 0 1 14 0v9z M12 9v8m-3-5h6',
  seer:'M2 12q10-13 20 0-10 13-20 0z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  inn:'M3 4v16m18-9v9M3 16h18M5 9h4v4H5z M10 9h7q4 0 4 4H10z',
  stable:'M6 4l3 1-2 6a5 5 0 1 0 10 0l-2-6 3-1 2 6a8 8 0 1 1-16 0z',
  logging:'M6 21L16 4m-4 4 4-6 5 5-2 5z',
  'fish-market':'M3 12q7-10 14-2l5-4v12l-5-4q-7 8-14-2z M7 11v1',
  obelisk:'M7 19l3-15 2-2 2 2 3 15z M5 21h14',
  'feana-shore':'M2 12l7-7 7 7 M4 11v9h10v-9 M14 7l3-3 5 6m-5 9h3v-9',
  'tomas-house':'M2 12l10-9 10 9 M5 11v10h14V11 M10 21v-8h5v8',
  'pellosh-yard':'M4 20l9-10m-3-4 4-4 7 7-4 4z M4 6l3-3 3 3-3 3z M7 9l12 12',
  'south-road':'M7 22l3-20m7 20L14 2m-2 16v-3m0-4V9'
 };
 for(var id of Object.keys(harbourIcons))icons[id]='<path d="'+harbourIcons[id]+'"/>';
 function t(ru,uk){return w.ZargotaI18n?.getLocale()==='uk'?uk:ru;}
 function text(o,k){return w.ZargotaI18n?.getLocale()==='uk'?o[k+'Uk']||o[k]||'':o[k]||o[k+'Uk']||'';}
 function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
 function safeImage(src){return /^(https?:\/\/|images\/|assets\/|data:image\/)/i.test(src||'');}
 function image(src,cls){return safeImage(src)?'<img class="'+(cls||'')+'" src="'+esc(src)+'" draggable="false" alt="">':'';}
 // Saved maps retain their artwork paths. Request the revised village paintings in both views.
 function sceneImage(src,cls){
  if(/^images\/maps\/ebg-(elder|farms|grain|hunt|shop|temple|watch)-scene\.webp$/.test(src))src+='?v=2';
  return image(src,cls);
 }
 function scenePreview(p){
  var thumbnail=sceneImage(p.image,'gmap-showcase');
  if(!thumbnail)return '';
  var label=t('Увеличить изображение','Збільшити зображення')+' — '+text(p,'name');
  return '<button type="button" class="gmap-preview" data-map-art aria-haspopup="dialog" aria-label="'+esc(label)+'">'+thumbnail+'</button>';
 }
 function showSceneArt(){
  var p=place();
  if(!p||!safeImage(p.image)||win.querySelector('.gmap-art-dialog'))return;
  var dialog=document.createElement('dialog');
  dialog.className='gmap-art-dialog';
  dialog.setAttribute('aria-label',text(p,'name'));
  dialog.innerHTML=sceneImage(p.image)+'<button type="button" autofocus aria-label="'+t('Закрыть изображение','Закрити зображення')+'">×</button>';
  dialog.querySelector('img').alt=text(p,'name');
  dialog.addEventListener('click',e=>{
   if(e.target===dialog||e.target.closest('button'))dialog.close();
  });
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  win.append(dialog);dialog.showModal();
 }
 function api(){return w.ZargotaGmStatusLibrary;}
 function clone(v){return JSON.parse(JSON.stringify(v));}
 function pins(){return doc.map.pins;}
 function place(){return pins().find(p=>p.id===selected);}
 function activeFloor(){return expanded==='plans'&&place()?.plans?.find(plan=>plan.id===floorId);}
 function floorSpots(){
  return w.ZargotaPersistentCharacters?.tableIdentity()?.role==='admin' ? activeFloor()?.spots||[] : [];
 }
 function currentSpot(){return floorSpots().find(spot=>spot.id===floorSpotId);}
 function passageDestination(spot){
  if(!spot?.destinationFloorId||spot.action!=='passage')return null;
  const floor=place()?.plans?.find(plan=>plan.id===spot.destinationFloorId);
  return floor?.spots?.some(s=>s.id===spot.destinationSpotId)?floor:null;
 }
 const floorActions={
  search:['Обыскать','Обшукати','M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6'],
  inspect:['Осмотреть','Оглянути','M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z'],
  unlock:['Отпереть','Відімкнути','M14 10a5 5 0 1 0-2 4l2 2h3v3h4v-3l-7-6ZM9 8h.01'],
  read:['Прочитать','Прочитати','M12 6c-3-2-6-3-10-2v14c3-1 7 0 10 2 3-2 7-3 10-2V4c-4-1-7 0-10 2Zm0 0v14'],
  listen:['Прислушаться','Прислухатися','M5 11a7 7 0 0 1 14 0c0 5-5 5-6 9-1 3-5 2-6 0m1-10a4 4 0 0 1 8 1c0 3-3 3-4 6'],
  passage:['Перейти между этажами','Перейти між поверхами','M2 19h6v-5h5V9h5V4h4'],
  hazard:['Преодолеть препятствие','Подолати перешкоду','M11 4a1.2 1.2 0 0 1 2 0l9 15a1.2 1.2 0 0 1-1 2H3a1.2 1.2 0 0 1-1-2Zm1 4v5m0 4h.01']
 };
 function floorAction(spot){return Object.hasOwn(floorActions,spot.action)?spot.action:'search';}
 function actionLabel(id){const [ru,uk]=floorActions[id];return t(ru,uk);}
 function actionIcon(id){
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="'+floorActions[id][2]+'"/></svg>';
 }
 function resourceOwner(){return expanded==='plans'?currentSpot():place();}
 function dossierGroup(pin,plan,spot){
  const gang=w.ZargotaMorelesyeGang,open=w.zgIrlPrepOpen;
  if(!gang||key!==gang.mapKey||!open?.available?.())return '';
  const seen=new Set(),buttons=[];
  for(const link of gang.links(pin?.id||'',plan?.id||'',spot?.id||'')){
   if(!link||seen.has(link.id)||!link.id||!open.available(link.id))continue;
   const label=text(link,'label');
   if(!label)continue;
   seen.add(link.id);
   buttons.push('<button type="button" data-map-dossier="'+esc(link.id)+'" aria-haspopup="dialog">'+esc(label)+'</button>');
  }
  buttons.push('<button type="button" data-map-dossier="" aria-haspopup="dialog">'+t('Все досье','Усі досьє')+'</button>');
  return '<details class="gmap-dossiers"><summary>'+t('Досье мастера','Досьє майстра')+'</summary><div>'+buttons.join('')+'</div></details>';
 }
 function openDossier(button){
  const opener=w.zgIrlPrepOpen,gang=w.ZargotaMorelesyeGang,id=button.dataset.mapDossier;
  if(gang?.mapKey!==key||!opener?.available?.(id))return;
  const source=win,pin=selected,floor=activeFloor()?.id||'',spot=floorSpotId;
  opener(id,{opener:button,roster:!id,restoreFocus:()=>{
   if(win!==source||key!==gang.mapKey||selected!==pin||(activeFloor()?.id||'')!==floor||floorSpotId!==spot)return;
   const target=button.isConnected?button:win.querySelector('[data-map-dossier="'+CSS.escape(id)+'"]');
   if(target){target.closest('details').open=true;target.focus({preventScroll:true});}
  }});
 }
 function mapQuests(){
  return w.ZargotaPersistentCharacters?.tableIdentity()?.role==='admin' ? doc?.map?.quests||[] : [];
 }
 function activeQuest(){return mapQuests().find(q=>q.id===questId);}
 function stepPlace(step){
  const pin=pins().find(p=>p.id===step.pinId);
  const floor=pin?.plans?.find(f=>f.id===step.floorId);
  const spot=floor?.spots?.find(s=>s.id===step.spotId);
  return {pin,floor,spot,available:!!pin&&(!step.floorId||!!floor)&&(!step.spotId||!!spot)};
 }
 function markQuestTarget(button,steps){
  if(!steps.length)return;
  button.dataset.mapQuestLinked='';
  button.setAttribute('aria-description',steps.map(s=>text(s,'name')).join(' · '));
 }
 function questCreatureButton(q){
  if(!q?.creatureId||!w.ZargotaEnemyDock?.inspectCreature)return '';
  return '<button type="button" class="gmap-quest-creature" data-map-quest-creature="'+esc(q.id)+'">'+t('Карточка противника','Картка супротивника')+'</button>';
 }
 function questAtPlace(pin,plan,spot){
  const quest=activeQuest();
  const local=quest?.steps.filter(s=>s.pinId===pin.id)||[];
  const matches=local.filter(s=>(s.floorId||'')===(plan?.id||'')&&(s.spotId||'')===(spot?.id||''));
  const actions=!plan?mapQuests().filter(q=>q.encounterPinId===pin.id).map(questCreatureButton).join(''):'';
  const step=matches.find(s=>s.id===questStepId)||matches[0];
  let selector='';
  if(!plan&&local.length>1){
   const label=t('Задание в этом месте','Завдання в цьому місці');
   selector='<select class="gmap-local-steps" data-map-quest-local aria-label="'+label+'">'+
    (!step?'<option value="" selected disabled>'+label+'</option>':'')+
    local.map(s=>'<option value="'+esc(s.id)+'"'+(s===step?' selected':'')+(!stepPlace(s).available?' disabled':'')+'>'+esc(text(s,'name'))+'</option>').join('')+'</select>';
  }
  return selector+(step?'<section class="gmap-quest-note" data-map-quest-note="'+esc(step.id)+'">'+(selector?'':'<h4>'+esc(text(step,'name'))+'</h4>')+'<p>'+esc(text(step,'description'))+'</p></section>':'')+actions;
 }
 function renderQuestControl(){
  const control=win.querySelector('.gmap-quests'),trigger=control.querySelector('[data-map-quests]'),menu=control.querySelector('[data-map-quest-menu]');
  const quests=mapQuests(),quest=activeQuest();
  control.hidden=atlasVisible()||!quests.length;
  if(control.hidden)menu.hidden=true;
  trigger.setAttribute('aria-expanded',String(!menu.hidden));
  trigger.classList.toggle('is-tracking',!!quest);
  trigger.querySelector('span').textContent=quest?text(quest,'name'):t('Возможные задания','Можливі завдання');
  trigger.title=quest?t('Задание','Завдання')+' · '+text(quest,'name'):trigger.textContent;
  if(menu.hidden){menu.replaceChildren();return;}
  const header=control.parentElement.getBoundingClientRect();
  menu.style.setProperty('--quest-inset',Math.max(8,header.right-trigger.getBoundingClientRect().right)+'px');
  const choices=quests.map(q=>'<button type="button" data-map-quest="'+esc(q.id)+'" aria-pressed="'+(q.id===questId)+'">'+esc(text(q,'name'))+'</button>').join('');
  const steps=(quest?.steps||[]).map((step,i)=>{
   const {available,pin,floor}=stepPlace(step);
   const location=[pin,floor].filter(Boolean).map(p=>text(p,'name')).join(' · ');
   const current=step.pinId===selected&&(step.floorId||'')===(activeFloor()?.id||'')&&(step.spotId||'')===(currentSpot()?.id||'')&&step.id===questStepId;
   return '<li><button type="button" data-map-quest-step="'+i+'"'+(current?' aria-current="step"':'')+(available?'':' disabled')+'>'+
    '<strong>'+esc(text(step,'name'))+'</strong><small>'+esc(location||t('Место недоступно','Місце недоступне'))+'</small></button></li>';
  }).join('');
  menu.innerHTML='<div class="gmap-quest-list">'+choices+'</div>'+(quest?'<ol class="gmap-quest-steps">'+steps+'</ol><div class="gmap-quest-actions">'+questCreatureButton(quest)+
   '<button type="button" data-map-quest-clear>'+t('Снять подсветку','Зняти підсвічування')+'</button></div>':'');
 }
 function closeQuestMenu(restoreFocus){
  const menu=win?.querySelector('[data-map-quest-menu]');
  if(!menu||menu.hidden)return;
  menu.hidden=true;
  menu.replaceChildren();
  const trigger=win.querySelector('[data-map-quests]');
  trigger.setAttribute('aria-expanded','false');
  if(restoreFocus)trigger.focus({preventScroll:true});
 }
 function goToQuestStep(step){
  if(!step)return;
  const target=stepPlace(step);
  if(!target.available)return;
  questStepId=step.id;
  closeQuestMenu(false);
  if(!target.floor){followPlace(target.pin);return;}
  if(selected!==target.pin.id)followPlace(target.pin);
  selected=target.pin.id;expanded='plans';floorId=target.floor.id;floorSpotId=target.spot?.id||'';page=0;
  drawSide();fit();
  if(target.spot&&zoom>1){
   const stage=win.querySelector('.gmap-stage');
   panX=(.5-target.spot.x)*stage.offsetWidth;panY=(.5-target.spot.y)*stage.offsetHeight;
   positionCamera();
  }
  const side=win.querySelector('.gmap-side');
  side.scrollTop=0;
  (side.querySelector('.gmap-floor-detail h3')||side.querySelector('[data-floor-id][aria-pressed=true]'))?.focus({preventScroll:true});
 }
 function selectQuest(id){
  if((id&&!mapQuests().some(q=>q.id===id))||id===questId)return;
  questId=id;questStepId='';
  const steps=activeQuest()?.steps||[],first=steps.find(s=>stepPlace(s).available);
  if(first&&!steps.some(s=>s.pinId===selected)){questStepId=first.id;choose(first.pinId);}
  else{drawPins();drawSide();}
  renderQuestControl();
 }
 function resumeRequestedQuest(){
  if(requestedQuestId===null||!win||atlasVisible()||(requestedQuestId&&!mapQuests().some(q=>q.id===requestedQuestId)))return;
  const id=requestedQuestId;
  requestedQuestId=null;
  selectQuest(id);
 }
 function requestQuest(id){
  if(typeof id!=='string')return;
  requestedQuestId=id;
  resumeRequestedQuest();
 }
 function clearAtlasQuest(id){
  if(requestedQuestId===id)requestedQuestId=null;
  if(win&&questId===id)selectQuest('');
 }
 function handleQuestClick(e){
  const b=e.target.closest('button');
  if(!b)return;
  if(b.matches('[data-pin],[data-floor-index],[data-floor-spot],[data-floor-token],[data-floor-id],[data-map-section],[data-place-close]'))requestedQuestId=null;
  if(b.hasAttribute('data-map-quest-creature')){
   const q=mapQuests().find(q=>q.id===b.dataset.mapQuestCreature);
   if(q?.creatureId){
    closeQuestMenu(true);
    if(!w.ZargotaEnemyDock?.inspectCreature(q.creatureId))status(t('Не удалось открыть карточку противника.','Не вдалося відкрити картку супротивника.'));
   }
   return;
  }
  if(!b.closest('.gmap-quests'))return;
  if(formOpen||editing){status(t('Завершите редактирование карты.','Завершіть редагування мапи.'));return;}
  const menu=win.querySelector('[data-map-quest-menu]');
  if(b.hasAttribute('data-map-quests')){
   menu.hidden=!menu.hidden;renderQuestControl();
   if(!menu.hidden)(menu.querySelector('[data-map-quest][aria-pressed=true]')||menu.querySelector('[data-map-quest]'))?.focus({preventScroll:true});
  }else if(b.hasAttribute('data-map-quest-step')){
   goToQuestStep(activeQuest()?.steps[Number(b.dataset.mapQuestStep)]);
  }else if(b.hasAttribute('data-map-quest')||b.hasAttribute('data-map-quest-clear')){
   const id=b.dataset.mapQuest||'';
   requestedQuestId=null;
   closeQuestMenu(true);
   selectQuest(id);
   w.ZargotaGmIslandAtlas?.trackQuest?.(key,id);
  }
 }
 const categorySymbols={
  plans:['Планы','Плани','M2 5.5 8.5 3l7 2.5L22 3v15.5L15.5 21l-7-2.5L2 21ZM8.5 3v15.5m7-13V21'],
  items:['Предметы','Предмети','M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM8.5 6V4.5A1.5 1.5 0 0 1 10 3h4a1.5 1.5 0 0 1 1.5 1.5V6M3 10l7 3m4 0 7-3m-11 2h4v4h-4z'],
  people:['Люди','Люди','M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2.5 20v-1a7.5 6 0 0 1 15 0v1ZM16.5 4.5a3.5 3.5 0 0 1 0 7m2 2c2 .8 3 2.6 3 5V20'],
  documents:['Документы','Документи','M5 2.5h9l5 5V21H5ZM14 2.5V8h5M8.5 12h7m-7 4h5']
 };
 function groupName(kind){const [ru,uk]=categorySymbols[kind];return t(ru,uk);}
 function categoryHeading(kind){
  return '<svg data-category-icon="'+kind+'" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+categorySymbols[kind][2]+'"/></svg>'+groupName(kind);
 }
 function status(value){if(win)win.querySelector('[role=status]').textContent=value;}
 function save(){try{api().saveMap(key,doc.map);return true;}catch(_){status(t('Не удалось сохранить изменения.','Не вдалося зберегти зміни.'));return false;}}
 function change(fn){var old=clone(doc.map);fn();if(!save()){doc.map=old;return false;}return true;}
 function close(){
  requestedQuestId=null;
  observer?.disconnect();cancelAnimationFrame(frame);win?.remove();win=null;motion=null;
  if(atlasHost)w.ZargotaGmIslandAtlas.dispose();
  atlasHost=null;
 }
 function rows(p,kind){return (p?.[kind]||[]).map(r=>typeof r==='string'?{key:r}:r).filter(r=>r&&typeof r.key==='string');}
 function definition(kind,r){return api().lookup(kind,r.key);}
 function resourceRow(button){
  const cluster=button.closest('[data-token-spot]');
  const owner=cluster?floorSpots().find(spot=>spot.id===cluster.dataset.tokenSpot):resourceOwner();
  return rows(owner,button.dataset.kind).find(row=>row.key===button.dataset.mapResource);
 }
 function options(kind,r){return Object.assign({unit:'manual',duration:0},kind==='items'?{qty:r.qty||1}:{},r.options||{});}
 function priceLabel(r,def){var price=r.price||def?.price;if(!price||typeof price!=='object')return '';return [['pl','пл'],['zl','зл'],['sr','ср'],['md','мд']].filter(a=>Number(price[a[0]])>0).map(a=>price[a[0]]+' '+a[1]).join(' ');}
 function resource(kind,r){var def=definition(kind,r),name=def?api().label(def):t('Недоступно','Недоступно'),meta=kind==='people'&&def?text(def.ability||{},'relation'):kind==='items'?priceLabel(r,def):'';
  return '<button type="button" class="gmap-resource" data-map-resource="'+esc(r.key)+'" data-kind="'+kind+'" '+(kind==='people'?'data-map-person="'+esc(r.key)+'" ':'')+'aria-label="'+esc(name)+'" title="'+esc(name)+'"'+(!def?' disabled':'')+'>'+(def?api().glyph(def):'<span>◇</span>')+'<span><strong>'+esc(name)+'</strong>'+(meta?'<small>'+esc(meta)+'</small>':'')+(kind==='items'&&options(kind,r).qty>1?'<small>× '+esc(options(kind,r).qty)+'</small>':'')+'</span></button>';
 }
 function section(p,kind,focus){var list=rows(p,kind),shown=focus?list.slice(page*capacity,(page+1)*capacity):list.slice(0,kind==='documents'?1:2);
  return '<section class="gmap-section" data-group="'+kind+'"><button type="button" class="gmap-section-heading" data-map-section="'+kind+'" aria-expanded="'+focus+'" aria-controls="gmap-content-'+kind+'"><strong>'+categoryHeading(kind)+'</strong><span>'+list.length+'</span><b aria-hidden="true">'+(focus?'−':'+')+'</b></button><div id="gmap-content-'+kind+'" class="gmap-resource-area"><div class="gmap-resources gmap-resources-'+kind+'">'+shown.map(r=>resource(kind,r)).join('')+'</div>'+(!shown.length?'<p class="gmap-empty">'+t('Перетащите сюда из хранилища','Перетягніть сюди зі сховища')+'</p>':'')+'</div></section>';
 }
 var senses={
  sound:['Звук','Звук','M8 9a6 6 0 1 1 11 3c-1 2-4 3-5 6-1 4-6 4-7 0 M11 10a3 3 0 1 1 5 2l-2 2'],
  scent:['Запах','Запах','M5 20q-4-4 0-8t0-8 M12 20q-4-4 0-8t0-8 M19 20q-4-4 0-8t0-8'],
  sight:['Вид','Вигляд','M2 12q10-14 20 0-10 14-20 0Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0'],
  temperature:['Температура','Температура','M10 14V5a2 2 0 0 1 4 0v9a5 5 0 1 1-4 0 M12 10v8'],
  touch:['Ощущение','Відчуття','M8 13V6a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v6-4a1.5 1.5 0 0 1 3 0v7q0 6-6 6h-3q-2 0-4-3l-4-6q-1-3 2-2z'],
  social:['Встреча','Зустріч','M3 4h13v9H9l-4 3v-3H3z M10 16h5l4 3v-3h2V8h-2']
 };
 function sceneCues(p){
  var lines=Object.entries(senses).map(([key,[ru,uk,path]])=>{
   var phrase=p.cues?.[key+t('','Uk')];
   if(!phrase)return '';
   return '<li data-sense="'+key+'"><svg role="img" aria-label="'+esc(t(ru,uk))+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg><span>'+esc(phrase)+'</span></li>';
  }).join('');
  return lines?'<ul class="gmap-cue-strip">'+lines+'</ul>':'';
 }
 function plansSection(p,open){
  if(!p.plans?.length)return '';
  const floors=open?p.plans.map(plan=>'<button type="button" class="gmap-floor-choice" data-floor-id="'+esc(plan.id)+'" aria-pressed="'+(floorId===plan.id)+'">'+image(plan.image)+'<strong>'+esc(text(plan,'name'))+'</strong></button>').join(''):'';
  return '<section class="gmap-section gmap-plans"><button type="button" class="gmap-section-heading" data-map-section="plans" aria-expanded="'+open+'"><strong>'+categoryHeading('plans')+'</strong><span>'+p.plans.length+'</span><b aria-hidden="true">'+(open?'−':'+')+'</b></button>'+(open?'<div class="gmap-floor-list">'+floors+'</div>':'')+'</section>';
 }
 function floorFindings(){
  const spots=floorSpots();
  if(!spots.length)return '';
  const spot=currentSpot(),name=t('Метки этажа','Позначки поверху');
  if(!spot){
   return '<nav class="gmap-floor-index" aria-label="'+name+'"><h3>'+name+'</h3>'+spots.map(s=>{
    const action=floorAction(s),label=actionLabel(action);
    return '<button type="button" data-floor-index="'+esc(s.id)+'" data-floor-action="'+action+'" aria-description="'+esc(label)+'" title="'+esc(label)+'">'+actionIcon(action)+'<span>'+esc(text(s,'name'))+'</span></button>';
   }).join('')+'</nav>';
  }
  const sections=groups.map(kind=>{
   const refs=rows(spot,kind);
   if(!refs.length)return '';
   return '<section><h4>'+categoryHeading(kind)+'</h4><div class="gmap-resources gmap-resources-'+kind+'">'+
    refs.map(row=>resource(kind,row)).join('')+'</div></section>';
  }).join('');
  const action=floorAction(spot);
  const other=passageDestination(spot);
  const passage=other?'<button type="button" data-floor-destination>'+esc(text(other,'name'))+' →</button>':'';
  return '<article class="gmap-floor-detail" data-floor-detail="'+esc(spot.id)+'"><button type="button" data-floor-index-back>← '+name+'</button>'+
   '<h3 tabindex="-1">'+esc(text(spot,'name'))+'</h3><span data-floor-action-label="'+action+'">'+actionIcon(action)+esc(actionLabel(action))+'</span>'+
   questAtPlace(place(),activeFloor(),spot)+'<p class="gmap-description">'+esc(text(spot,'description'))+'</p>'+passage+sections+'</article>';
 }
 function chooseSpot(id){
  const previous=floorSpotId;
  floorSpotId=id;
  drawSide();
  const side=win.querySelector('.gmap-side');
  const focus=id?side.querySelector('.gmap-floor-detail h3'):side.querySelector('[data-floor-index="'+CSS.escape(previous)+'"]');
  if(id)side.scrollTop=0;
  focus?.focus();
 }
 function tokenCluster(spot,x,y,fixed){
  const cluster=document.createElement('div');
  cluster.className='gmap-floor-tokens';cluster.dataset.tokenSpot=spot.id;
  cluster.style.left=(x*100)+'%';cluster.style.top=(y*100)+'%';
  if(fixed)cluster.dataset.fixed='';
  return cluster;
 }
 function floorToken(spot,kind,entries){
  const {row,def}=entries[0],single=entries.length===1;
  const token=document.createElement('button');
  token.type='button';token.className='gmap-floor-token';token.dataset.kind=kind;
  token.dataset.floorToken=row.key;
  if(single)token.dataset.mapResource=row.key;
  const qty=single&&kind==='items'?options(kind,row).qty:1;
  const label=single?api().label(def)+(qty>1?' × '+qty:''):groupName(kind)+' ('+entries.length+')';
  token.title=label+' · '+text(spot,'name');token.setAttribute('aria-label',token.title);
  token.innerHTML=api().glyph(def);
  if(!single||qty>1){
   const count=document.createElement('small');count.textContent=single?'×'+qty:entries.length;count.setAttribute('aria-hidden','true');token.append(count);
  }
  return token;
 }
 function floorTokens(spot){
  const clusters=[],byMarker=tokenCluster(spot,spot.x,spot.y,isPlacedSpot(spot));
  for(const kind of groups){
   const together=[];
   for(const row of rows(spot,kind)){
    const def=definition(kind,row);
    if(!def)continue;
    if(Number.isFinite(row.x)&&Number.isFinite(row.y)){
     const cluster=tokenCluster(spot,row.x,row.y,true);
     cluster.append(floorToken(spot,kind,[{row,def}]));
     clusters.push(cluster);
    }else together.push({row,def});
   }
   if(together.length)byMarker.append(floorToken(spot,kind,together));
  }
  if(byMarker.childElementCount)clusters.push(byMarker);
  return clusters;
 }
 function arrangeFloorTokens(stage){
  const width=stage.clientWidth,height=stage.clientHeight;
  if(!width||!height)return;
  const occupied=Array.from(stage.querySelectorAll('[data-floor-spot]'),marker=>({
   x:marker.offsetLeft-marker.offsetWidth/2,y:marker.offsetTop-marker.offsetHeight/2,w:marker.offsetWidth,h:marker.offsetHeight
  }));
  const clusters=stage.querySelectorAll('[data-token-spot]');
  for(const cluster of [...clusters].sort((a,b)=>Number(b.hasAttribute('data-fixed'))-Number(a.hasAttribute('data-fixed')))){
   const x=cluster.offsetLeft,y=cluster.offsetTop,w=cluster.offsetWidth,h=cluster.offsetHeight;
   const offsets=cluster.hasAttribute('data-fixed')?[[-w/2,-h/2]]:[
    [12,-h/2],[-12-w,-h/2],[-w/2,-12-h],[-w/2,12],[12,-h-2],[-12-w,-h-2],[12,2],[-12-w,2]
   ];
   let best,lowest=Infinity;
   for(const [dx,dy] of offsets){
    const left=x+dx,top=y+dy;
    let penalty=w*h-Math.max(0,Math.min(width,left+w)-Math.max(0,left))*Math.max(0,Math.min(height,top+h)-Math.max(0,top));
    for(const r of occupied)penalty+=Math.max(0,Math.min(left+w+2,r.x+r.w)-Math.max(left-2,r.x))*Math.max(0,Math.min(top+h+2,r.y+r.h)-Math.max(top-2,r.y));
    if(penalty<lowest){best={x:left,y:top,w,h};lowest=penalty;}
    if(!penalty)break;
   }
   cluster.style.transform='translate('+(best.x-x)+'px,'+(best.y-y)+'px)';
   occupied.push(best);
  }
 }
 function drawSpotMarkers(stage){
  stage.querySelectorAll('[data-floor-spot],[data-token-spot]').forEach(marker=>marker.remove());
  if(!markersOn)return;
  for(const spot of floorSpots()){
   const marker=document.createElement('button'),action=floorAction(spot),label=actionLabel(action);
   marker.type='button';marker.className='gmap-floor-spot';
   marker.dataset.floorSpot=spot.id;marker.style.left=(spot.x*100)+'%';marker.style.top=(spot.y*100)+'%';
   marker.dataset.floorAction=action;marker.title=label+' · '+text(spot,'name');marker.setAttribute('aria-label',text(spot,'name'));
   markQuestTarget(marker,(activeQuest()?.steps||[]).filter(s=>s.pinId===selected&&s.floorId===floorId&&s.spotId===spot.id));
   marker.setAttribute('aria-description',[label,marker.getAttribute('aria-description')].filter(Boolean).join(' · '));
   marker.setAttribute('aria-pressed',String(spot.id===floorSpotId));
   marker.innerHTML=actionIcon(action);
   const clusters=floorTokens(spot);
   for(const cluster of clusters){
    if(marker.hasAttribute('data-map-quest-linked'))cluster.dataset.mapQuestLinked='';
    stage.append(cluster);
   }
   if(clusters.length)marker.classList.add('has-tokens');
   if(!clusters.length||!isPlacedSpot(spot))stage.append(marker);
  }
  arrangeFloorTokens(stage);
 }
 function syncFloor(p){
  const floor=expanded==='plans'&&p?.plans?.find(f=>f.id===floorId);
  const stage=win.querySelector('.gmap-stage'),img=stage.querySelector('img');
  if(!img)return;
  const previous=stage.dataset.floor||'';
  if(floor){
   if(!previous)floorCamera={zoom,panX,panY};
   if(previous!==floor.id){
    zoom=1;panX=panY=0;stage.dataset.floor=floor.id;
    stage.querySelectorAll('[data-pin]').forEach(pin=>pin.remove());
    img.onload=queueLayout;img.src=floor.image;
   }
   img.alt=text(p,'name')+' — '+text(floor,'name');
  }else if(previous){
   delete stage.dataset.floor;
   if(floorCamera)({zoom,panX,panY}=floorCamera);
   floorCamera=null;img.alt='';img.onload=queueLayout;img.src=doc.map.image||doc.image;
   drawPins();
  }
  const grid=win.querySelector('[data-floor-grid]');
  grid.hidden=!floor;grid.textContent=t('Сетка','Сітка');grid.setAttribute('aria-pressed',String(gridOn));
  const markers=win.querySelector('[data-floor-markers]');
  markers.hidden=!floorSpots().length;markers.textContent=t('Метки','Позначки');markers.setAttribute('aria-pressed',String(markersOn));
  markers.title=t('Метки, люди и находки на плане','Позначки, люди та знахідки на плані');markers.setAttribute('aria-label',markers.title);
  drawSpotMarkers(stage);
  stage.classList.toggle('with-floor-grid',!!floor&&gridOn);
  win.querySelector('[data-map-edit]').hidden=!!floor||atlasVisible();
  win.querySelector('[data-map-settings]').hidden=!!floor||atlasVisible();
  win.querySelector('[data-map-add]').hidden=!!floor||!editing;
  if(floor||previous){
   win.querySelector('[data-zoom-value]').textContent=Math.round(zoom*100)+'%';
   win.querySelector('[data-map-overview]').textContent=floor?t('← К месту','← До місця'):t('Вся карта','Уся мапа');
   queueLayout();
  }
 }
 function drawSide(){if(!win)return;formOpen=false;var p=place(),side=win.querySelector('.gmap-side');syncFloor(p);win.classList.toggle('has-place',!!p);side.hidden=!p;win.querySelector('[data-map-overview]').hidden=!p;side.classList.toggle('is-expanded',!!expanded);side.classList.remove('has-form');
  const toolbar=win.querySelector('.gmap-toolbar');
  toolbar.querySelector('.gmap-dossiers')?.remove();
  if(!p){side.innerHTML='';toolbar.insertAdjacentHTML('afterbegin',dossierGroup());fit();return;}
  var list=expanded?rows(p,expanded):[],pages=Math.max(1,Math.ceil(list.length/capacity));page=Math.min(page,pages-1);
  side.classList.toggle('has-floor-spots',!!floorSpots().length);
  if(expanded==='plans'){
   side.innerHTML='<div class="gmap-place-caption">'+esc(text(p,'name'))+'</div>'+plansSection(p,true)+(!currentSpot()?questAtPlace(p,activeFloor()):'')+floorFindings();
   const detail=side.querySelector('.gmap-floor-detail');
   if(detail)detail.querySelector('.gmap-description').insertAdjacentHTML('afterend',dossierGroup(p,activeFloor(),currentSpot()));
   else side.querySelector('.gmap-plans')?.insertAdjacentHTML('afterend',dossierGroup(p,activeFloor()));
   return;
  }
  side.innerHTML=expanded?'<div class="gmap-place-caption">'+esc(text(p,'name'))+'</div>'+section(p,expanded,true)+'<nav class="gmap-pages" aria-label="'+t('Страницы раздела','Сторінки розділу')+'"><button data-map-prev '+(!page?'disabled':'')+' aria-label="'+t('Назад','Назад')+'">‹</button><span>'+ (page+1)+' / '+pages+'</span><button data-map-next '+(page>=pages-1?'disabled':'')+' aria-label="'+t('Далее','Далі')+'">›</button></nav>':'<div class="gmap-place-content"><div class="gmap-place-header"><h3>'+esc(text(p,'name'))+'</h3><button data-place-close aria-label="'+t('Вся карта','Уся мапа')+'">×</button></div>'+scenePreview(p)+(text(p,'description')?'<p class="gmap-description">'+esc(text(p,'description'))+'</p>':'')+plansSection(p,false)+(p.id==='notice-board'&&key==='document:morelesye-lighthouse-v1'?['documents','items','people']:key==='document:morelesye-lighthouse-v1'?['items','people','documents']:groups).map(kind=>section(p,kind,false)).join('')+'</div>'+sceneCues(p);
  var morelesye=key==='document:morelesye-lighthouse-v1';
  if(!expanded)side.querySelector('.gmap-place-header').insertAdjacentHTML('afterend',questAtPlace(p));
  if(!expanded)side.querySelector('.gmap-place-content .gmap-section').insertAdjacentHTML('beforebegin',dossierGroup(p));
  var preparedSites=morelesye&&w.ZargotaMorelesyeItems;
  var hasCatalog=preparedSites?.additions?.some(site=>site.id===p.id)
    ? preparedSites.tradeSites.includes(p.id) : (morelesye&&p.id==='notice-board'?false:p.id==='shop'||p.items?.length);
  if((!expanded||expanded==='items')&&hasCatalog){
   var catalog=document.createElement('button');catalog.dataset.mapCatalog='';catalog.textContent=t('Открыть каталог','Відкрити каталог');
   side.querySelector('[data-group="items"]').after(catalog);
   var invite=document.createElement('button');invite.dataset.shopInvite='';invite.textContent=t('Открыть игроку лавку','Відкрити гравцеві крамницю');catalog.after(invite);
   var stock=document.createElement('button');stock.dataset.shopStock='';stock.textContent=t('Добавить товары','Додати товари');invite.after(stock);
  }
  if(editing){var edit=document.createElement('button');edit.dataset.editPlace='';edit.className='gmap-place-edit';edit.textContent=t('Редактировать место','Редагувати місце');(side.querySelector('.gmap-place-content')||side).append(edit);}
  queueLayout();
 }
 function toggleSection(kind){var side=win.querySelector('.gmap-side'),before=side.querySelector('[data-map-section="'+kind+'"]')?.getBoundingClientRect();expanded=expanded===kind?'':kind;floorSpotId='';if(expanded==='plans'){if(atlasVisible())showLocal();floorId=place().plans[0].id;}page=0;drawSide();fit();var heading=side.querySelector('[data-map-section="'+kind+'"]');heading?.focus({preventScroll:true});if(!matchMedia('(prefers-reduced-motion: reduce)').matches){if(before&&heading)heading.animate([{transform:'translateY('+(before.top-heading.getBoundingClientRect().top)+'px)'},{transform:'none'}],{duration:240,easing:'cubic-bezier(.2,.8,.2,1)'});side.querySelector('.gmap-resource-area')?.animate([{opacity:.25,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:230});}}
 var displayKey='zg.gm.map.display.v1',display={highlight:true,labels:false};
 function readDisplay(){
  try{var saved=JSON.parse(localStorage.getItem(displayKey));for(var k of Object.keys(display))if(typeof saved?.[k]==='boolean')display[k]=saved[k];}catch(_){}
 }
 function syncDisplay(){
  var titles={highlight:t('Подсветка точек','Підсвічування точок'),labels:t('Всегда показывать названия','Завжди показувати назви')};
  win.querySelector('[data-map-settings] summary').setAttribute('aria-label',t('Настройки карты','Налаштування мапи'));
  for(var k of Object.keys(display)){
   var field=win.querySelector('[data-map-pref="'+k+'"]');field.checked=display[k];field.nextElementSibling.textContent=titles[k];
   win.classList.toggle('gmap-'+k,display[k]);
  }
 }
 function drawPins(){if(!win)return;var stage=win.querySelector('.gmap-stage');stage.querySelectorAll('[data-pin]').forEach(n=>n.remove());if(expanded==='plans')return;pins().forEach(p=>{var b=document.createElement('button');b.type='button';b.dataset.pin=p.id;b.className='gmap-pin'+(p.id===selected?' is-selected':'');b.style.left=(p.x*100)+'%';b.style.top=(p.y*100)+'%';b.title=text(p,'name');b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(p.id===selected));markQuestTarget(b,(activeQuest()?.steps||[]).filter(step=>step.pinId===p.id));b.innerHTML='<span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(icons[p.id]||icons.place)+'</svg></span><small>'+esc(text(p,'shortName')||text(p,'name'))+'</small>';stage.appendChild(b);});arrangeLabels();}
 function fit(){if(!win)return;var area=win.querySelector('.gmap-scroll'),stage=win.querySelector('.gmap-stage'),img=stage.querySelector('img');if(img?.naturalWidth&&area.clientWidth&&area.clientHeight){var width=Math.min(area.clientWidth,area.clientHeight*img.naturalWidth/img.naturalHeight)*zoom;stage.style.width=width+'px';stage.style.height=(width*img.naturalHeight/img.naturalWidth)+'px';positionCamera();}
  if(expanded==='plans')arrangeFloorTokens(stage);
  if(expanded&&!formOpen){var region=win.querySelector('.gmap-resource-area');if(region){var cols=expanded==='people'?1:2,card=expanded==='people'?82:136,next=Math.max(cols,Math.floor((region.clientHeight+8)/(card+8))*cols);if(next!==capacity){capacity=next;drawSide();}}}}
 function positionCamera(){
  var stage=win.querySelector('.gmap-stage'),area=stage.parentElement;
  stage.style.transform='translate('+panX+'px,'+panY+'px)';queueLabels();
 }
 function zoomAt(value,x,y){
  var stage=win.querySelector('.gmap-stage'),before=stage.getBoundingClientRect();
  if(!before.width||!before.height)return;
  var u=(x-before.left)/before.width,v=(y-before.top)/before.height;
  if(!Number.isFinite(value)||value<=0||Math.max(before.width,before.height)*value/zoom>3e7||Math.min(before.width,before.height)*value/zoom<.1)return;
  zoom=value;fit();
  var after=stage.getBoundingClientRect();panX+=x-after.left-u*after.width;panY+=y-after.top-v*after.height;
  positionCamera();win.querySelector('[data-zoom-value]').textContent=Math.round(zoom*100)+'%';
 }
 var labelFrame=0;
 function queueLabels(){
  if(labelFrame)return;
  labelFrame=requestAnimationFrame(()=>{labelFrame=0;if(win)arrangeLabels();});
 }
 function arrangeLabels(){
  var stage=win.querySelector('.gmap-stage'),area=stage.parentElement.getBoundingClientRect(),map=stage.getBoundingClientRect();
  if(!map.width||!map.height)return;
  var bounds={left:Math.max(map.left,area.left),right:Math.min(map.right,area.right),top:Math.max(map.top,area.top),bottom:Math.min(map.bottom,area.bottom)};
  var pins=Array.from(stage.querySelectorAll('[data-pin]'));
  var spots=pins.map(b=>({x:b.offsetLeft,y:b.offsetTop}));
  pins.forEach((b,i)=>{
   var nearest=spots.reduce((d,p,j)=>i===j?d:Math.min(d,Math.max(Math.abs(p.x-spots[i].x),Math.abs(p.y-spots[i].y))),Infinity);
   b.style.setProperty('--pin-size',Math.max(16,Math.min(32,Math.floor(nearest)-3))+'px');
  });
  var occupied=pins.map(b=>b.getBoundingClientRect());
  var priority=win.querySelector('.gmap-pin:hover')||win.querySelector('.gmap-pin:focus-visible')||win.querySelector('.gmap-pin.is-selected');
  var order=pins.map((b,i)=>i).sort((i,j)=>Number(pins[j]===priority)-Number(pins[i]===priority)||Number(pins[j].dataset.pin===selected)-Number(pins[i].dataset.pin===selected)||Number(pins[j].hasAttribute('data-map-quest-linked'))-Number(pins[i].hasAttribute('data-map-quest-linked')));
  for(var i of order){
   var pin=pins[i],label=pin.querySelector('small'),r=occupied[i],w=label.offsetWidth,h=label.offsetHeight;
   label.style.visibility='hidden';
   if((!display.labels&&pin!==priority&&pin.dataset.pin!==selected&&!pin.hasAttribute('data-map-quest-linked'))||r.right<bounds.left||r.left>bounds.right||r.bottom<bounds.top||r.top>bounds.bottom)continue;
   var x=(r.width-w)/2,y=(r.height-h)/2;
   var offsets=[[x,r.height+4],[x,-h-4],[r.width+4,y],[-w-4,y],[r.width+3,-h-2],[-w-3,-h-2],[r.width+3,r.height+2],[-w-3,r.height+2]];
   for(var [dx,dy] of offsets){
    var left=r.left+dx,top=r.top+dy,right=left+w,bottom=top+h;
    if(left<bounds.left+1||right>bounds.right-1||top<bounds.top+1||bottom>bounds.bottom-1)continue;
    if(occupied.some(a=>left<a.right+1&&right>a.left-1&&top<a.bottom+1&&bottom>a.top-1))continue;
    label.style.left=dx+'px';label.style.top=dy+'px';label.style.visibility='visible';
    occupied.push({left,top,right,bottom});break;
   }
  }
 }
 function addPlace(x,y){
  if(expanded==='plans')return;
  var p={id:crypto.randomUUID(),name:'Новое место',nameUk:'Нове місце',x,y,people:[],items:[],documents:[]};
  if(change(()=>pins().push(p))){choose(p.id);editPlace();}
 }
 function queueLayout(){cancelAnimationFrame(frame);frame=requestAnimationFrame(fit);}
 function paint(){if(!win)return;syncDisplay();paintHeading();win.querySelector('[data-map-edit]').textContent=editing?t('Готово','Готово'):t('Править точки','Змінити точки');win.querySelector('[data-map-edit]').setAttribute('aria-pressed',String(editing));win.querySelector('[data-map-add]').hidden=!editing;win.querySelector('[data-map-add]').textContent=t('+ Место','+ Місце');win.querySelector('[data-map-overview]').textContent=t('Вся карта','Уся мапа');win.querySelector('[data-map-storage]').textContent=t('Хранилище','Сховище');win.querySelector('[data-map-close]').setAttribute('aria-label',t('Закрыть','Закрити'));win.querySelector('[data-zoom-value]').textContent=Math.round(zoom*100)+'%';win.classList.toggle('is-editing',editing);drawPins();drawSide();}
 function choose(id){
  const changed=selected!==id;
  selected=id;expanded='';page=0;drawPins();drawSide();
  if(changed && win)win.querySelector('.gmap-side').scrollTop=0;
 }
 function followPlace(destination){
  if(atlasVisible())showLocal();
  choose(destination.id);
  var side=win.querySelector('.gmap-side');
  side.querySelector('[data-place-close]')?.focus({preventScroll:true});
  side.scrollTop=0;
  var stage=win.querySelector('.gmap-stage');
  panX=(.5-destination.x)*stage.offsetWidth;
  panY=(.5-destination.y)*stage.offsetHeight;
  positionCamera();
 }
 function editPlace(){var p=place();if(!p)return;formOpen=true;var suffix=t('','Uk'),side=win.querySelector('.gmap-side');side.classList.add('has-form');side.innerHTML='<form class="gmap-form"><h3>'+t('Место на карте','Місце на мапі')+'</h3><label>'+t('Название','Назва')+'<input name=name maxlength=100 required value="'+esc(text(p,'name'))+'"></label><label>'+t('Описание','Опис')+'<textarea name=description rows=3>'+esc(text(p,'description'))+'</textarea></label><details class="gmap-cue-editor"><summary>'+t('Подсказки ведущему','Підказки ведучому')+'</summary>'+Object.entries(senses).map(([k,[ru,uk]])=>'<label>'+t(ru,uk)+'<input name="cue-'+k+'" maxlength="160" value="'+esc(p.cues?.[k+suffix]||'')+'"></label>').join('')+'</details><label>'+t('Изображение: ссылка или путь','Зображення: посилання або шлях')+'<input name=image value="'+esc(p.image||'')+'"></label><div class="gmap-form-actions"><button type=submit>'+t('Сохранить','Зберегти')+'</button><button type=button data-cancel-place>'+t('Отмена','Скасувати')+'</button></div><button type=button data-delete-place>'+t('Удалить точку','Видалити точку')+'</button><p role=alert></p></form>';
  side.querySelector('form').onsubmit=e=>{e.preventDefault();p=place();var f=new FormData(e.target),src=f.get('image').trim(),name=f.get('name').trim();if(!name)return;if(src&&!safeImage(src)){side.querySelector('[role=alert]').textContent=t('Укажите ссылку https или путь images/.','Укажіть посилання https або шлях images/.');return;}if(change(()=>{p['name'+suffix]=name;p['shortName'+suffix]=name;p['description'+suffix]=f.get('description').trim();p.image=src;p.cues=Object.assign({},p.cues);for(var k of Object.keys(senses)){var line=f.get('cue-'+k).trim();if(line)p.cues[k+suffix]=line;else delete p.cues[k+suffix];}})){drawPins();drawSide();}};
 }
 function editResource(kind,r){var p=resourceOwner(),side=win.querySelector('.gmap-side'),def=definition(kind,r);formOpen=true;side.classList.add('has-form');var price=r.price||def?.price||{},currency=['pl','zl','sr','md'].find(k=>Number(price[k])>0)||'zl';
  side.innerHTML='<form class="gmap-form"><h3>'+esc(def?api().label(def):t('Недоступно','Недоступно'))+'</h3>'+(kind==='items'?'<label>'+t('Количество при выдаче','Кількість під час надання')+'<input name=qty type=number min=1 max=999 step=1 required value="'+options(kind,r).qty+'"></label><label>'+t('Цена (необязательно)','Ціна (необов’язково)')+'<input name=price type=number min=0 step=1 value="'+esc(price[currency]??'')+'"></label><label>'+t('Монеты','Монети')+'<select name=currency>'+[['pl','Платина','Платина'],['zl','Золото','Золото'],['sr','Серебро','Срібло'],['md','Медь','Мідь']].map(a=>'<option value="'+a[0]+'" '+(currency===a[0]?'selected':'')+'>'+t(a[1],a[2])+'</option>').join('')+'</select></label><button type=submit>'+t('Сохранить','Зберегти')+'</button>':'')+'<button type=button data-remove-resource>'+t('Убрать из места','Прибрати з місця')+'</button><button type=button data-cancel-place>'+t('Назад','Назад')+'</button></form>';
  side.querySelector('[data-remove-resource]').onclick=()=>{
   p=resourceOwner();if(!p)return;
   if(change(()=>{
    p[kind]=rows(p,kind).filter(x=>x.key!==r.key);
    if(activeFloor())removeEmptyPlacedSpot(activeFloor(),p);
   })){if(expanded==='plans'&&!currentSpot())floorSpotId='';drawSide();}
  };
  side.querySelector('form').onsubmit=e=>{e.preventDefault();p=resourceOwner();if(!p)return;var f=new FormData(e.target);if(change(()=>{p[kind]=rows(p,kind).map(x=>x.key===r.key?Object.assign({},x,{options:Object.assign({},options(kind,x),{qty:Number(f.get('qty'))}),price:f.get('price')===String(price[currency]??'')&&f.get('currency')===currency?price:f.get('price')===''?{}:{[f.get('currency')]:Number(f.get('price'))}}):x);}))drawSide();};
 }
 function kindFor(def){return def._item?'items':def._special==='person'?'people':def._special==='document'?'documents':'';}
 function isPlacedSpot(spot){return /^placed-[0-9a-f-]{36}$/.test(spot.id);}
 function removeEmptyPlacedSpot(plan,spot){
  if(!isPlacedSpot(spot)||groups.some(kind=>rows(spot,kind).length))return;
  const linked=mapQuests().some(q=>q.steps.some(step=>step.pinId===selected&&step.floorId===plan.id&&step.spotId===spot.id))||
   (place()?.plans||[]).some(other=>other.spots?.some(s=>s.destinationFloorId===plan.id&&s.destinationSpotId===spot.id));
  if(!linked)plan.spots=plan.spots.filter(s=>s.id!==spot.id);
 }
 function dropTarget(x,y,defs,source){
  if(!win||formOpen||!defs.length||defs.some(d=>!kindFor(d)||d.key===key))return null;
  const node=document.elementFromPoint(x,y);
  if(!node||!win.contains(node))return null;
  if(expanded==='plans'){
   const floor=activeFloor();
   if(!floor||w.ZargotaPersistentCharacters?.tableIdentity()?.role!=='admin')return null;
   const marker=node.closest('[data-floor-spot],[data-floor-index],[data-token-spot],[data-floor-detail]');
   const spotId=marker?.dataset.floorSpot||marker?.dataset.floorIndex||marker?.dataset.tokenSpot||marker?.dataset.floorDetail;
   const oldId=source&&win.contains(source)?source.closest('[data-token-spot]')?.dataset.tokenSpot:null;
   if(spotId&&floorSpots().some(s=>s.id===spotId))return {node:marker,pinId:selected,floorId,spotId,oldId};
   const stage=node.closest('.gmap-stage');
   if(!stage)return null;
   const box=stage.getBoundingClientRect();
   if(!box.width||!box.height)return null;
   return {node:stage,pinId:selected,floorId,oldId,x:Math.max(0,Math.min(1,(x-box.left)/box.width)),y:Math.max(0,Math.min(1,(y-box.top)/box.height))};
  }
  const pin=node.closest('[data-pin]'),side=node.closest('.gmap-side');
  const p=pin?pins().find(p=>p.id===pin.dataset.pin):side?place():null;
  return p?{node:pin||side,pinId:p.id}:null;
 }
 function acceptDrop(target,entries){
  const p=pins().find(p=>p.id===target.pinId);
  const plan=p?.plans?.find(f=>f.id===target.floorId);
  let owner=target.spotId?plan?.spots?.find(s=>s.id===target.spotId):p;
  if(!owner||!entries.length)return false;
  if(target.floorId&&(!plan||activeFloor()!==plan||w.ZargotaPersistentCharacters?.tableIdentity()?.role!=='admin'))return false;
  if(plan&&!target.spotId&&![target.x,target.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1))return false;
  const from=plan?.spots?.find(s=>s.id===target.oldId);
  const sourceKind=entries.length===1?kindFor(entries[0].def):null;
  const sourceRows=sourceKind?rows(from,sourceKind):[];
  const original=sourceRows.find(row=>row.key===entries[0].def.key);
  const ok=change(()=>{
   if(plan&&!target.spotId){
    if(original){
     const standalone=isPlacedSpot(from)&&groups.reduce((n,k)=>n+rows(from,k).length,0)===1;
     if(standalone){
      from.x=target.x;from.y=target.y;delete original.x;delete original.y;
     }else{original.x=target.x;original.y=target.y;}
     from[sourceKind]=sourceRows;
     owner=from;
     return;
    }
    const def=entries[0].def;
    const multiple=entries.length>1;
    owner={id:'placed-'+crypto.randomUUID(),action:'inspect',x:target.x,y:target.y,
     name:multiple?'На плане':def.label||def.name||'На плане',nameUk:multiple?'На плані':def.labelUk||def.nameUk||def.label||def.name||'На плані'};
    (plan.spots||=[]).push(owner);
   }
   entries.forEach(entry=>{
    const kind=kindFor(entry.def),list=rows(owner,kind);
    if(!list.some(r=>r.key===entry.def.key)){
     // A ref moved onto another marker adopts the destination's position.
     const attached=original?{...original}:{key:entry.def.key,options:clone(entry.options||{})};
     delete attached.x;delete attached.y;
     list.push(attached);
     owner[kind]=list;
     if(original&&from!==owner){from[kind]=sourceRows.filter(row=>row.key!==original.key);removeEmptyPlacedSpot(plan,from);}
    }
   });
  });
  if(ok){if(plan){markersOn=true;chooseSpot(owner.id);}else if(selected!==p.id)choose(p.id);else drawSide();status(t('Сохранено на карте','Збережено на мапі'));}
  return ok;
 }
 // Install this published preparation once per master, using the same checked packet as manual authoring.
 let preparationQueue=Promise.resolve(),preparationEpoch=0;
 function missingSpots(plan,current,addFinds,addActions){
  const spots=[];
  for(const spot of plan.spots||[]){
   const old=current.spots?.find(s=>s.id===spot.id);
   if(!old){if(addFinds)spots.push(spot);continue;}
   const addition={id:spot.id};
   if(addActions&&spot.action&&!old.action)addition.action=spot.action;
   if(addFinds)for(const kind of ['items','documents']){
    const keys=new Set(rows(old,kind).map(row=>row.key));
    const missing=(spot[kind]||[]).filter(row=>!keys.has(row.key));
    if(missing.length)addition[kind]=missing;
   }
   if(addition.items||addition.documents||addition.action)spots.push(addition);
  }
  return spots;
 }
 async function prepareMorelesye(prep,snapshot){
   const board=w.ZargotaMorelesyeBoardPatch,floors=w.ZargotaGrubFloorPlans;
   if(!board||!floors)return snapshot;
   const pins=snapshot.map.document.map.pins,house=pins.find(p=>p.id==='cursed-house');
   const boardFlag=snapshot.state.owner+':morelesye-notice-board-v1',floorFlag=snapshot.state.owner+':grub-floor-plans-v1';
   const spotsFlag=snapshot.state.owner+':grub-floor-search-v1';
   const actionsFlag=snapshot.state.owner+':grub-floor-actions-v1';
   const addBoard=!localStorage.getItem(boardFlag)&&!pins.some(p=>p.id==='notice-board');
   const floorPlans=floors.places[0].plans;
   const addFloors=house&&!localStorage.getItem(floorFlag);
   const addSpots=house&&floorPlans.some(plan=>plan.spots?.length)&&!localStorage.getItem(spotsFlag);
   const addActions=house&&!localStorage.getItem(actionsFlag);
   const plans=[];
   if(addFloors||addSpots||addActions)for(const plan of floorPlans){
    const old=house.plans?.find(f=>f.id===plan.id);
    if(!old){if(addFloors)plans.push(plan);continue;}
    const spots=missingSpots(plan,old,addSpots,addActions);
    if(spots.length)plans.push({id:plan.id,spots});
   }
   const known=new Set(snapshot.state.templates.map(d=>d.key));
   const documents=[...(addBoard?board.documents:[]),...(addSpots?floors.documents||[]:[])].filter(d=>!known.has(d.key));
   if(!addBoard&&!plans.length&&!documents.length){
    if(addFloors)localStorage.setItem(floorFlag,'1');
    if(addSpots)localStorage.setItem(spotsFlag,'1');
    if(addActions)localStorage.setItem(actionsFlag,'1');
    return snapshot;
   }
   const patch={...board,places:addBoard?[...board.places]:[],documents,moveReferences:addBoard?board.moveReferences:[]};
   if(plans.length)patch.places.push({id:house.id,plans});
   const saved=await prep.apply(snapshot.snapshotId,patch),after=saved.snapshot.map.document.map.pins;
   if(addBoard&&after.some(p=>p.id==='notice-board'))localStorage.setItem(boardFlag,'1');
   const installed=after.find(p=>p.id==='cursed-house')?.plans||[];
   if(addFloors&&floorPlans.every(f=>installed.some(old=>old.id===f.id)))localStorage.setItem(floorFlag,'1');
   const spotsReady=plans.every(f=>{
    const old=installed.find(plan=>plan.id===f.id);
    return old&&!missingSpots(f,old,addSpots,addActions).length;
   });
   if(addSpots&&spotsReady&&documents.every(d=>saved.snapshot.state.templates.some(old=>old.key===d.key)))localStorage.setItem(spotsFlag,'1');
   if(addActions&&spotsReady)localStorage.setItem(actionsFlag,'1');
   return saved.snapshot;
 }
 async function applyMapUpdate(prep,snapshot,flagName,build){
  const flag=snapshot.state.owner+':'+flagName;
  if(localStorage.getItem(flag))return snapshot;
  const patch=build(snapshot);
  if(patch){
   snapshot=(await prep.apply(snapshot.snapshotId,patch)).snapshot;
   if(build(snapshot))throw Error(flagName+'-readback');
  }
  localStorage.setItem(flag,'1');
  return snapshot;
 }
 function queueVillagePreparation(mapKey){
  const isHarbour=mapKey==='document:morelesye-lighthouse-v1';
  if(!isHarbour&&mapKey!=='document:ebg-map-v1')return;
  const epoch=preparationEpoch;
  // Snapshot IDs cover the master's entire catalogue, so two villages must not apply in parallel.
  preparationQueue=preparationQueue.then(async()=>{
   const prep=w.ZargotaMapPreparation;
   if(!prep||epoch!==preparationEpoch||!win||key!==mapKey||w.ZargotaPersistentCharacters?.tableIdentity()?.role!=='admin')return;
   let snapshot=prep.read(mapKey);
   if(!snapshot.map)return;
   let roomsQuestId;
   if(isHarbour){
    snapshot=await prepareMorelesye(prep,snapshot);
    if(epoch!==preparationEpoch)return;
    const revision=w.ZargotaMorelesyeReconciliation;
    if(revision)snapshot=await applyMapUpdate(prep,snapshot,'morelesye-source-review-v1',revision.build);
    if(revision?.buildPlaces)snapshot=await applyMapUpdate(prep,snapshot,'morelesye-places-source-v2',revision.buildPlaces);
    const sideQuests=w.ZargotaMorelesyeSideQuests;
    if(epoch!==preparationEpoch)return;
    if(w.ZargotaTomasRooms && sideQuests?.buildTomasRooms){
     roomsQuestId=sideQuests.roomsQuestId;
     snapshot=await applyMapUpdate(prep,snapshot,'morelesye-tomas-rooms-v1',sideQuests.buildTomasRooms);
    }
   }
   if(epoch!==preparationEpoch)return;
   const definitions=isHarbour?[w.ZargotaMorelesyeQuests,w.ZargotaMorelesyeSideQuests]:[w.ZargotaEbgSideQuests];
   const quests=definitions.filter(d=>d?.mapKey===mapKey).flatMap(d=>d.quests).filter(q=>q.id!==roomsQuestId);
   if(quests.length){
    const saved=await prep.installQuests({mapKey,quests},snapshot);
    if(saved)snapshot=saved.snapshot;
   }
   if(epoch!==preparationEpoch)return;
   if(isHarbour && w.ZargotaTownHall && w.ZargotaMorelesyeSideQuests?.buildTownHall){
    snapshot=await applyMapUpdate(prep,snapshot,'morelesye-town-hall-v1',w.ZargotaMorelesyeSideQuests.buildTownHall);
    if(epoch===preparationEpoch && w.ZargotaTomasRooms && w.ZargotaMorelesyeSideQuests.buildFloorPeople){
     const upgradeLegacy=!!localStorage.getItem(snapshot.state.owner+':morelesye-floor-people-v1');
     snapshot=await applyMapUpdate(prep,snapshot,'morelesye-floor-people-v2',state=>w.ZargotaMorelesyeSideQuests.buildFloorPeople(state,upgradeLegacy));
    }
   }
   if(isHarbour && epoch===preparationEpoch && w.ZargotaMorelesyeGang){
    snapshot=await applyMapUpdate(prep,snapshot,'morelesye-gang-covers-v2',w.ZargotaMorelesyeGang.build);
   }
   if(isHarbour && epoch===preparationEpoch && w.ZargotaMorelesyeReconciliation?.buildDocuments){
    snapshot=await applyMapUpdate(prep,snapshot,'morelesye-document-review-v1',w.ZargotaMorelesyeReconciliation.buildDocuments);
   }
   if(isHarbour && epoch===preparationEpoch && w.ZargotaMorelesyeSideQuests?.buildQuestReview){
    snapshot=await applyMapUpdate(prep,snapshot,'morelesye-quest-review-v1',w.ZargotaMorelesyeSideQuests.buildQuestReview);
   }
   if(isHarbour && epoch===preparationEpoch && w.ZargotaMorelesyeReconciliation?.buildLighthouseApproach){
    snapshot=await applyMapUpdate(prep,snapshot,'morelesye-lighthouse-approach-v1',w.ZargotaMorelesyeReconciliation.buildLighthouseApproach);
   }
   if(epoch===preparationEpoch&&key===mapKey)resumeRequestedQuest();
  }).catch(error=>{
   console.warn('Village preparation:',error.message);
   if(epoch===preparationEpoch&&win&&key===mapKey)status(t('Не удалось обновить карту. Откройте её ещё раз.','Не вдалося оновити мапу. Відкрийте її ще раз.'));
  });
 }
 function readMap(def){
  questId='';questStepId='';requestedQuestId=null;
  floorId='';floorSpotId='';floorCamera=null;markersOn=true;key=def?.key||null;
  doc=def?clone(def.document):{};
  doc.map=doc.map||{version:1,pins:[]};
  if(!Array.isArray(doc.map.pins))doc.map.pins=[];
  queueVillagePreparation(key);
  selected=pins().find(p=>p.id==='tavern')?.id||pins()[0]?.id||'';
  editing=false;expanded='';page=0;zoom=1;panX=0;panY=0;formOpen=false;
 }
 function atlasVisible(){return !!atlasHost&&!atlasHost.hidden;}
 function paintHeading(){
  var showingAtlas=atlasVisible(),back=win.querySelector('[data-map-back-atlas]');
  var title=showingAtlas?t('Атлас Зарготы','Атлас Зарготи'):text(doc,'title');
  win.querySelector('h2').textContent=title;win.setAttribute('aria-label',title);
  back.textContent=showingAtlas?(key?t('← К месту','← До місця'):t('← К картам','← До мап')):t('← К атласу','← До атласу');
  win.querySelector('[data-map-edit]').hidden=showingAtlas;
  win.querySelector('[data-map-settings]').hidden=showingAtlas;
  renderQuestControl();
 }
 function showAtlas(host){
  if(!win)open(null);
  requestedQuestId=null;
  if(expanded==='plans')toggleSection('plans');
  if(storageLayout){Object.assign(win.style,storageLayout);storageLayout=null;}
  atlasHost=host;
  if(!host.parentNode)win.querySelector('.gmap-canvas').append(host);
  host.hidden=false;
  win.classList.add('showing-atlas');paintHeading();
 }
 function showLocal(def,trackedQuestId){
  if(!win||!atlasHost||(!def&&!key))return false;
  atlasHost.hidden=true;win.classList.remove('showing-atlas');
  if(def&&def.key!==key){
   readMap(def);
   var stage=win.querySelector('.gmap-stage');
   stage.replaceChildren();stage.insertAdjacentHTML('afterbegin',image(doc.map.image||doc.image));
   stage.querySelector('img')?.addEventListener('load',fit);
   paint();
   win.querySelector('.gmap-side').scrollTop=0;
  }else paintHeading();
  requestQuest(trackedQuestId);
  fit();win.querySelector('[data-map-back-atlas]').focus({preventScroll:true});
  return true;
 }
 function open(def){
  if(win&&def&&key===def.key){close();return;}
  close();api().close();readMap(def);storageLayout=null;readDisplay();
  win=document.createElement('section');win.className='gmap-window is-opening';win.setAttribute('data-zg-i18n-skip','');win.setAttribute('role','dialog');win.setAttribute('aria-modal','false');win.innerHTML='<header class="gmap-header"><span aria-hidden=true>⠿</span><button type="button" data-map-back-atlas></button><h2></h2><div class="gmap-quests" hidden><button type="button" data-map-quests aria-controls="gmap-quest-menu" aria-expanded="false"><i aria-hidden="true">◇</i><span></span></button><div id="gmap-quest-menu" data-map-quest-menu hidden></div></div><button data-map-storage></button><button data-map-edit></button><details data-map-settings><summary>⚙</summary><div class="gmap-preferences"><label><input type="checkbox" data-map-pref="highlight"><span></span></label><label><input type="checkbox" data-map-pref="labels"><span></span></label></div></details><button data-map-close>×</button></header><div class="gmap-body"><aside class="gmap-side"></aside><div class="gmap-canvas"><div class="gmap-scroll"><div class="gmap-stage">'+image(doc.map.image||doc.image)+'</div></div><div class="gmap-toolbar"><button data-map-overview></button><button data-map-add></button><button type="button" data-floor-grid hidden></button><button type="button" data-floor-markers hidden></button><span></span><button data-zoom-out aria-label="'+t('Уменьшить','Зменшити')+'">−</button><button data-zoom-value></button><button data-zoom-in aria-label="'+t('Увеличить','Збільшити')+'">+</button></div><p class="gmap-status" role=status></p></div></div>';
  document.body.appendChild(win);
  var dock=document.getElementById('zg-irl-character-dock')?.getBoundingClientRect(),bottom=dock?.height&&dock.top>200?dock.top-12:innerHeight-24;win.style.height=Math.max(300,Math.min(780,bottom-70))+'px';win.style.width=Math.min(1280,innerWidth-40)+'px';win.style.left=Math.max(12,(innerWidth-win.offsetWidth)/2)+'px';paint();win.querySelector('[data-map-back-atlas]')?.focus({preventScroll:true});win.querySelector('.gmap-stage>img')?.addEventListener('load',fit);observer=new ResizeObserver(queueLayout);observer.observe(win.querySelector('.gmap-scroll'));observer.observe(win.querySelector('.gmap-side'));observer.observe(win);fit();var opened=win;setTimeout(()=>opened.classList.remove('is-opening'),420);w.ZargotaSound?.playerDeliveryReceived?.();
  for(var eventName of ['pointerover','pointerout','focusin','focusout'])win.querySelector('.gmap-stage').addEventListener(eventName,queueLabels);
  win.addEventListener('click',handleQuestClick);
  win.addEventListener('change',e=>{
   if(e.target.hasAttribute('data-map-quest-local')){
    goToQuestStep(activeQuest()?.steps.find(s=>s.id===e.target.value));
    return;
   }
   var k=e.target.dataset.mapPref;if(!Object.hasOwn(display,k))return;
   display[k]=e.target.checked;syncDisplay();queueLabels();try{localStorage.setItem(displayKey,JSON.stringify(display));}catch(_){}
  });
  win.addEventListener('click',e=>{if(!e.target.closest('[data-map-settings]'))win.querySelector('[data-map-settings]').open=false;});
  win.addEventListener('click',e=>{var b=e.target.closest('button');if(!b||(b.dataset.pin||b.dataset.floorSpot||b.dataset.floorToken)&&Date.now()<suppress)return;
   if(b.hasAttribute('data-map-dossier')){openDossier(b);return;}
   if(b.hasAttribute('data-floor-token')&&!b.hasAttribute('data-map-resource')){
    chooseSpot(b.closest('[data-token-spot]').dataset.tokenSpot);
    win.querySelector('.gmap-floor-detail .gmap-resources-'+b.dataset.kind+' button:not(:disabled)')?.focus();
    return;
   }
   if(b.hasAttribute('data-shop-invite')){
    const p=place();
    w.ZargotaLiveShop.invite(p,rows(p,'items'),r=>definition('items',r));return;
   }
   if(b.hasAttribute('data-shop-stock')){
    const p=place(),mapKey=key;
    w.ZargotaLiveShop.pickStock(rows(p,'items'),keys=>{
      if(!win||mapKey!==key||place()!==p)return false;
      const existing=new Set(rows(p,'items').map(r=>r.key));
      if(!change(()=>{(p.items??=[]).push(...keys.filter(k=>!existing.has(k)).map(key=>({key})));}))return false;
      drawSide();return true;
    });return;
   }
   if(b.hasAttribute('data-map-catalog')){w.zgOpenMapCatalog();return;}if(b.hasAttribute('data-map-close'))return close();if(b.hasAttribute('data-map-back-atlas'))return atlasVisible()?w.ZargotaGmIslandAtlas.back():w.ZargotaGmIslandAtlas.open();if(b.dataset.pin)return choose(selected===b.dataset.pin&&!editing?'':b.dataset.pin);if(b.dataset.mapArt!==undefined)return showSceneArt();if(b.dataset.floorSpot||b.dataset.floorIndex)return chooseSpot(b.dataset.floorSpot||b.dataset.floorIndex);if(b.hasAttribute('data-floor-index-back'))return chooseSpot('');if(b.hasAttribute('data-floor-markers')){markersOn=!markersOn;syncFloor(place());return;}if(b.dataset.floorId){floorId=b.dataset.floorId;floorSpotId='';drawSide();win.querySelector('[data-floor-id="'+CSS.escape(floorId)+'"]').focus({preventScroll:true});return;}if(b.hasAttribute('data-floor-grid')){gridOn=!gridOn;syncFloor(place());return;}if(b.hasAttribute('data-map-overview')&&expanded==='plans')return toggleSection('plans');if(b.dataset.mapSection)return toggleSection(b.dataset.mapSection);if(b.hasAttribute('data-place-close')||b.hasAttribute('data-map-overview'))return choose('');if(b.hasAttribute('data-map-storage')){if(document.querySelector('.gms-library:not([hidden])')){api().close();if(storageLayout){Object.assign(win.style,storageLayout);storageLayout=null;}return;}if(!storageLayout)storageLayout={width:win.style.width,left:win.style.left};api().open();var panel=document.querySelector('.gms-library');if(panel){var r=panel.getBoundingClientRect();win.style.left=Math.min(innerWidth-400,r.right+12)+'px';win.style.width=Math.max(380,innerWidth-parseFloat(win.style.left)-16)+'px';}return;}
   if(b.hasAttribute('data-floor-destination')){
    const spot=currentSpot(),other=passageDestination(spot);
    if(other){requestedQuestId=null;floorId=other.id;chooseSpot(spot.destinationSpotId);}
    return;
   }
   if(b.dataset.mapResource){var r=resourceRow(b);if(!r)return;w.ZargotaTableObjects?.preview?.(b.dataset.kind,r.key,options(b.dataset.kind,r),b);return;}
   if(b.hasAttribute('data-map-prev')||b.hasAttribute('data-map-next')){page+=b.hasAttribute('data-map-next')?1:-1;drawSide();}
   else if(b.hasAttribute('data-map-edit')){editing=!editing;paint();}
   else if(b.hasAttribute('data-map-add'))addPlace(.5,.5);
   else if(b.hasAttribute('data-edit-place'))editPlace();else if(b.hasAttribute('data-cancel-place'))drawSide();else if(b.hasAttribute('data-delete-place')){if(change(()=>{doc.map.pins=pins().filter(p=>p.id!==selected);})){selected='';paint();}}
   else if(b.hasAttribute('data-zoom-in')||b.hasAttribute('data-zoom-out')||b.hasAttribute('data-zoom-value')){var box=win.querySelector('.gmap-scroll').getBoundingClientRect();zoomAt(b.hasAttribute('data-zoom-value')?1:zoom*(b.hasAttribute('data-zoom-in')?1.25:.8),box.left+box.width/2,box.top+box.height/2);if(b.hasAttribute('data-zoom-value')){panX=0;panY=0;positionCamera();}}
  });
  win.querySelector('.gmap-scroll').addEventListener('wheel',e=>{
   e.preventDefault();var delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?400:1);zoomAt(zoom*Math.exp(-delta*.0015),e.clientX,e.clientY);
  },{passive:false});
  win.addEventListener('contextmenu',e=>{var b=e.target.closest('[data-map-resource]');if(!b){var stage=e.target.closest('.gmap-stage');if(!stage)return;e.preventDefault();e.stopPropagation();var rect=stage.getBoundingClientRect();addPlace(Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width)),Math.min(1,Math.max(0,(e.clientY-rect.top)/rect.height)));return;}e.preventDefault();e.stopPropagation();var r=resourceRow(b);if(!r)return;var targetSpot=b.closest('[data-token-spot]')?.dataset.tokenSpot;if(targetSpot)floorSpotId=targetSpot;editResource(b.dataset.kind,r);});
  win.addEventListener('pointerdown',e=>{suppress=0;if(e.button!==0||e.target.closest('input,textarea,select'))return;var resource=e.target.closest('[data-map-resource]');if(resource){var r=resourceRow(resource);if(!r)return;api().beginPrepared(e,resource.dataset.kind,r.key,options(resource.dataset.kind,r));return;}if(e.target.closest('[data-floor-spot],[data-floor-token]'))return;var pin=e.target.closest('[data-pin]');if(pin&&editing){var p=pins().find(p=>p.id===pin.dataset.pin);motion={id:e.pointerId,p,old:{x:p.x,y:p.y},x:e.clientX,y:e.clientY};}else if(!pin&&e.target.closest('.gmap-scroll')){motion={id:e.pointerId,pan:true,left:panX,top:panY,x:e.clientX,y:e.clientY};}else if(e.target.closest('.gmap-header')&&!e.target.closest('button,[data-map-settings],.gmap-quests')){var box=win.getBoundingClientRect();motion={id:e.pointerId,left:box.left,top:box.top,x:e.clientX,y:e.clientY};}else return;e.preventDefault();win.setPointerCapture(e.pointerId);});
  win.addEventListener('pointermove',e=>{if(!motion||motion.id!==e.pointerId)return;var dx=e.clientX-motion.x,dy=e.clientY-motion.y;if(Math.hypot(dx,dy)<3&&!motion.moved)return;motion.moved=true;suppress=Date.now()+250;if(motion.p){var r=win.querySelector('.gmap-stage').getBoundingClientRect();motion.p.x=Math.max(.015,Math.min(.985,motion.old.x+dx/r.width));motion.p.y=Math.max(.015,Math.min(.985,motion.old.y+dy/r.height));drawPins();}else if(motion.pan){panX=motion.left+dx;panY=motion.top+dy;positionCamera();}else{win.style.left=Math.max(0,Math.min(innerWidth-100,motion.left+dx))+'px';win.style.top=Math.max(0,Math.min(innerHeight-100,motion.top+dy))+'px';}});
  function end(e){if(!motion||e.pointerId!==motion.id)return;if(motion.p&&motion.moved){if(e.type==='pointercancel'||!save())Object.assign(motion.p,motion.old);drawPins();}if(win.hasPointerCapture(motion.id))win.releasePointerCapture(motion.id);motion=null;}win.addEventListener('pointerup',end);win.addEventListener('pointercancel',end);win.addEventListener('lostpointercapture',()=>{motion=null;});
 }
 w.addEventListener('resize',()=>{if(!win)return;var r=win.getBoundingClientRect(),width=Math.min(r.width,innerWidth-20),left=Math.max(10,Math.min(r.left,innerWidth-width-10)),dock=document.getElementById('zg-irl-character-dock')?.getBoundingClientRect(),bottom=dock?.height&&dock.top>350?dock.top-12:innerHeight-20,top=Math.max(10,Math.min(r.top,bottom-320));win.style.width=width+'px';win.style.left=left+'px';win.style.top=top+'px';win.style.height=Math.max(320,Math.min(r.height,bottom-top))+'px';queueLayout();});
 document.addEventListener('pointerdown',e=>{if(!e.target.closest?.('.gmap-quests'))closeQuestMenu(false);},true);
 document.addEventListener('zargota:localechange',()=>{if(win)paint();});function escapeMap(e){e.preventDefault();if(!win.querySelector('[data-map-quest-menu]').hidden)closeQuestMenu(true);else if(win.querySelector('[data-map-settings]').open){win.querySelector('[data-map-settings]').open=false;win.querySelector('[data-map-settings] summary').focus();}else if(formOpen)drawSide();else if(currentSpot())chooseSpot('');else if(expanded)toggleSection(expanded);else if(atlasHost)w.ZargotaGmIslandAtlas.open();else close();}
 w.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!win||e.defaultPrevented||e.target.closest?.('.enemy-desk')||document.querySelector('dialog[open],.gms-library:not([hidden]),.ed-reference'))return;
  if(atlasVisible()&&!(e.target.closest?.('.gmap-side')&&(formOpen||expanded)))w.ZargotaGmIslandAtlas.escape(e);
  else escapeMap(e);
  e.stopImmediatePropagation();
 },true);
 w.addEventListener('zargota:persistent-auth-change',()=>{preparationEpoch++;close('leave');});
 if(w.ZG_APP_CHANGELOG?.[0]){w.ZG_APP_CHANGELOG[0].notes+=' В корзине можно оплатить всю покупку монетами героя с разменом. Из лавки можно открыть каталог и выдать покупки герою через корзину. В лавке Лукавого подготовлены товары и подсказки для встречи с Фурием. Подсказки атмосферы раскрываются облачком. У возможных встреч своя иконка. Настройки карты запоминают подсветку бумажных меток и видимость названий. Карта мастера получила живописное оформление и левую панель локации. Люди, предметы и документы разворачиваются на всю панель; большие наборы разбиты на страницы. Содержимое можно добавлять из хранилища и выдавать героям перетаскиванием.';w.ZG_APP_CHANGELOG[0].notesUk+=' У кошику можна оплатити всю покупку монетами героя з розміном. Із крамниці можна відкрити каталог і передати покупки герою через кошик. У крамниці Лукавого підготовлено товари й підказки для зустрічі з Фурієм. Підказки атмосфери розкриваються хмаринкою. Можливі зустрічі мають власну позначку. Налаштування мапи запам’ятовують підсвічування паперових позначок і видимість назв. Мапа майстра отримала мальовниче оформлення й ліву панель локації. Люди, предмети та документи розгортаються на всю панель; великі набори поділено на сторінки. Вміст можна додавати зі сховища й надавати героям перетягуванням.';}
 new MutationObserver(()=>{if(win&&!document.body.classList.contains('zg-irl-table-view'))close('leave');}).observe(document.body,{attributes:true,attributeFilter:['class']});
 w.ZargotaMapWorkspace={open,close,showAtlas,showLocal,clearAtlasQuest,currentMapKey:()=>win?key:null,dropTarget,acceptDrop,isEditing:()=>!!win&&(formOpen||!!motion),refresh:function(changedKey){if(!win||key!==changedKey)return;var def=api().preparedMap(key)||api().lookup('maps',key);if(def){doc=clone(def.document);if(!place())selected=pins()[0]?.id||'';paint();resumeRequestedQuest();}}};
})(window);
