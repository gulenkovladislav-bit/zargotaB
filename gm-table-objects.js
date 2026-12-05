/* Local GM preparation references, not copies of player inventory. */
(function(w){
 'use strict';
 var layer,table,entries=[],owner='',gesture=null,popup=null,suppress=0,selection=new Set(),marquee=null,moving=false;
 function t(ru,uk){return w.ZargotaI18n?.getLocale()==='uk'?uk:ru;}
 function api(){return w.ZargotaGmStatusLibrary;}
 function esc(v){return String(v??'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
 function key(){return 'zg-gm-table-objects-v1:'+String(w.ZargotaPersistentCharacters?.tableIdentity().uid||'local');}
 function save(){try{localStorage.setItem(owner,JSON.stringify(entries));return true;}catch(_){w.showToast?.(t('Не удалось сохранить расположение на устройстве.','Не вдалося зберегти розташування на пристрої.'));}}
 function load(){var next=key();if(next===owner)return;cancel();dismiss();selection.clear();owner=next;try{entries=JSON.parse(localStorage.getItem(owner)||'[]');}catch(_){entries=[];}if(!Array.isArray(entries))entries=[];
  entries=entries.filter(function(r){return r&&typeof r.id==='string'&&typeof r.key==='string'&&['items','statuses','special','spells','documents','people','folder'].includes(r.kind)&&Number.isFinite(r.x)&&Number.isFinite(r.y)&&Number.isFinite(r.size)&&r.options&&typeof r.options==='object';}).slice(0,200);entries.forEach(function(r){if(r.parent&&!entries.some(function(f){return f.kind==='folder'&&f.id===r.parent;}))delete r.parent;});closeFolder();recoverEnemyLoot();recoverExports();render();
 }
 // Install this campaign's played encounter once per GM browser, when its table opens.
 var preparedCampOwner;
 function prepareCedarCamp(){
  if(preparedCampOwner===owner)return;
  var pack=w.ZargotaCedarCamp, identity=w.ZargotaPersistentCharacters?.tableIdentity();
  if(!pack||identity?.role!=='admin'||!identity.uid||identity.loading||owner!==key()||
     !document.body.classList.contains('zg-irl-table-view')||!layer?.clientWidth)return;
  var heroes=new Set((w.characters||[]).map(c=>c.campaignKey));
  if(!['vrotik','evan','lin-yin','melissa','esteros'].every(k=>heroes.has(k)))return;
  var marker=owner+':cedar-camp-v1', id='cedar-camp-v1';
  try{
   if(localStorage.getItem(marker)){preparedCampOwner=owner;return;}
   if(entries.some(r=>r.id===id)){localStorage.setItem(marker,'1');preparedCampOwner=owner;return;}
   var total=pack.templates.length+pack.items.length+1;
   if(entries.length+total>200)return;
   var state=api().preparationState(), known=new Set(state.templates.map(d=>d.key));
   api().savePreparation(state,state.templates.concat(pack.templates.filter(d=>!known.has(d.key))));
   var folder={id,kind:'folder',key:'folder',name:'Рваная Сеть · Переправа',nameUk:'Рвана Сітка · Переправа',x:30,y:110,size:130,options:{}};
   var contents=pack.templates.map(def=>({kind:def._special==='person'?'people':'documents',key:def.key,options:{unit:'manual',duration:0}}));
   pack.items.forEach(item=>{
    var key='sheet:'+id+':'+item.id;
    contents.push({kind:'items',key,definition:{...item,key},options:{qty:1}});
   });
   var start=entries.length;
   entries.push(folder,...contents.map((row,index)=>({...row,id:id+'-'+index,parent:id,x:folder.x,y:folder.y,size:100})));
   if(!save()){entries.splice(start);return;}
   localStorage.setItem(marker,'1');preparedCampOwner=owner;
   render();
  }catch(error){console.warn('GM encounter preparation:',error.message);}
 }
 function folderName(f){return t(f.name,f.nameUk||f.name);}
 function geometry(r){var size=Math.max(r.kind==='folder'?65:30,Math.min(240,r.size,(layer.clientWidth||576)/2.4,(layer.clientHeight||173)/.72));return {size:size,x:Math.max(0,Math.min(r.x,Math.max(0,layer.clientWidth-size*2.4))),y:Math.max(0,Math.min(r.y,Math.max(0,layer.clientHeight-Math.max(72,size*.72))))};}
 function position(node,r){var g=geometry(r);if(r.kind==='folder'){var preview=node.querySelector('.gmt-folder-preview'),count=folderPreviewCount(r);if(preview&&preview.dataset.count!==String(count)){preview.innerHTML=folderPreview(r,count);preview.dataset.count=String(count);}}node.style.left=g.x+'px';node.style.top=g.y+'px';node.style.width=(g.size*2.4)+'px';node.style.height=Math.max(72,g.size*.72)+'px';node.classList.toggle('is-icon-only',g.size<40);node.classList.toggle('is-compact',g.size<95);node.style.setProperty('--gmt-label-size',Math.max(12,Math.min(20,g.size*.13))+'px');}
 function render(){if(!layer)return;selection=new Set(Array.from(selection).filter(function(id){return entries.some(function(r){return r.id===id;});}));layer.innerHTML=entries.filter(function(r){return !r.pendingEnemyLoot&&!r.pendingExport&&!r.parent&&r.id!==folderWindow?.dataset.folderId;}).map(function(r){if(r.kind==='folder')return folderTile(r);var def=api()?.lookup(r.kind,r.key),name=def?api().label(def):t('Недоступно','Недоступно');return '<div class="gmt-object" data-table-object="'+esc(r.id)+'"><button type="button" class="gmt-face" aria-label="'+esc(name)+'">'+(def?api().glyph(def):'<span>◇</span>')+'<span class="gmt-copy"><strong>'+esc(name)+'</strong>'+(def?._special==='minigame'?'<small>'+t(...w.ZargotaPlayerMessages.lockLevels[w.ZargotaPlayerMessages.lockLevel(r.options.difficulty)])+'</small>':r.kind==='items'?'<small>× '+esc(r.options.qty)+'</small>':'')+'</span></button><button type="button" class="gmt-resize" aria-label="'+t('Изменить размер','Змінити розмір')+'" title="'+t('Потяните за угол','Потягніть за кут')+'">◢</button></div>';}).join('');layer.querySelectorAll('[data-table-object]').forEach(function(node){position(node,entries.find(function(r){return r.id===node.dataset.tableObject;}));});paintSelection();paintFolder();}
 function paintSelection(){layer?.querySelectorAll('[data-table-object]').forEach(function(node){var on=selection.has(node.dataset.tableObject);node.classList.toggle('is-selected',on);node.querySelector('.gmt-face').setAttribute('aria-pressed',String(on));});}
 function clearMarquee(restore){if(!marquee)return;if(restore)selection=new Set(marquee.before);marquee.box.remove();marquee=null;paintSelection();}
 function selectMove(e){if(!marquee||marquee.id!==e.pointerId)return;var m=marquee,b=layer.getBoundingClientRect(),x=Math.max(b.left,Math.min(b.right,e.clientX)),y=Math.max(b.top,Math.min(b.bottom,e.clientY));if(!m.moved&&Math.hypot(x-m.x,y-m.y)<5)return;m.moved=true;e.preventDefault();
  var left=Math.min(x,m.x),top=Math.min(y,m.y),right=Math.max(x,m.x),bottom=Math.max(y,m.y);m.box.hidden=false;m.box.style.cssText='left:'+(left-b.left)+'px;top:'+(top-b.top)+'px;width:'+(right-left)+'px;height:'+(bottom-top)+'px';
  selection=new Set(m.add?m.before:[]);layer.querySelectorAll('[data-table-object]').forEach(function(node){var r=node.getBoundingClientRect();if(r.left<right&&r.right>left&&r.top<bottom&&r.bottom>top)selection.add(node.dataset.tableObject);});paintSelection();
 }
 function startGroup(e,r){
  if(!selection.has(r.id)){selection=new Set([r.id]);paintSelection();}
  var group=entries.filter(function(row){return selection.has(row.id)&&!row.parent&&row.kind!=='folder';}).map(function(row){return {row:row,node:Array.from(layer.querySelectorAll('[data-table-object]')).find(function(n){return n.dataset.tableObject===row.id;}),before:{x:row.x,y:row.y,size:row.size},base:geometry(row)};});
  var startX=e.clientX,startY=e.clientY,finished=false;
  api()?.beginPrepared(e,r.kind,r.key,r.options,{
   move:function(x,y){moving=true;layer.classList.add('is-dragging');group.forEach(function(g){g.node.style.pointerEvents='none';g.node.classList.add('is-dragging');g.row.x=g.base.x+x-startX;g.row.y=g.base.y+y-startY;g.node.style.left=g.row.x+'px';g.node.style.top=g.row.y+'px';});},
   drop:function(x,y,granted){suppress=Date.now()+500;var dest=folderAt(x,y);if(!granted&&dest){group.forEach(function(g){g.row.parent=dest.id;Object.assign(g.row,g.before);});save();finished=true;setTimeout(render,0);return;}if(!granted&&background(x,y)){
    // Shift the entire group back inside the board without collapsing its spacing.
    var left=Math.min(...group.map(function(g){return g.row.x;})),top=Math.min(...group.map(function(g){return g.row.y;})),right=Math.max(...group.map(function(g){return g.row.x+g.base.size*2.4;})),bottom=Math.max(...group.map(function(g){return g.row.y+Math.max(72,g.base.size*.72);}));
    var dx=Math.max(-left,Math.min(0,layer.clientWidth-right)),dy=Math.max(-top,Math.min(0,layer.clientHeight-bottom));group.forEach(function(g){g.row.x+=dx;g.row.y+=dy;g.row.size=g.base.size;});save();finished=true;
   }},
   cancel:function(){moving=false;layer.classList.remove('is-dragging');group.forEach(function(g){if(!finished)Object.assign(g.row,g.before);g.node.classList.remove('is-dragging');g.node.style.pointerEvents='';position(g.node,g.row);});}
  },group.map(function(g){return {kind:g.row.kind,key:g.row.key,options:g.row.options};}));
 }
 function background(x,y){if(!layer||!document.body.classList.contains('zg-irl-table-view'))return false;var b=layer.getBoundingClientRect(),el=document.elementFromPoint(x,y);return x>=b.left&&x<=b.right&&y>=b.top&&y<=b.bottom&&el===table;}
 function place(def,options,x,y){var dest=folderAt(x,y);if(!dest&&!background(x,y))return false;load();if(entries.length>=200){w.showToast?.(t('На столе уже 200 заготовок.','На столі вже 200 заготовок.'));return true;}var b=layer.getBoundingClientRect();entries.push({parent:dest?.id,id:crypto.randomUUID(),kind:def._special==='person'?'people':def._special==='document'?'documents':['spell','trait','mastery'].includes(def._special)?'spells':def._item?'items':def._special||def.key==='exhausted'?'special':'statuses',key:def.key,options:JSON.parse(JSON.stringify(options)),x:x-b.left-132,y:y-b.top-40,size:110});save();render();return true;}
 // A staged item is invisible until the matching combat row records the claim.
 function recoverEnemyLoot(){
  if(!entries.some(e=>e.pendingEnemyLoot))return;
  const next=entries.filter(entry=>{
   const claim=entry.pendingEnemyLoot;
   if(!claim)return true;
   if(!w.ZargotaEnemyDock?.hasLootClaim(claim.enemy,claim.item))return false;
   delete entry.pendingEnemyLoot;
   return true;
  });
  entries=next;save();
 }
 function placeEnemyLoot(enemy,gear,commit){
  // Re-read the shared desktop while the caller holds the encounter lock.
  const stored=localStorage.getItem(key());
  if(stored && stored!==JSON.stringify(entries))owner='';
  load();
  if(!layer||!gear.length||w.ZargotaPersistentCharacters?.tableIdentity()?.role!=='admin')return false;
  if(entries.length+gear.length>200){
   w.showToast?.(t('На столе недостаточно места для выбранных вещей.','На столі бракує місця для вибраних речей.'));return false;
  }
  const start=entries.length;
  const baseX=Math.max(0,Math.round(layer.clientWidth*.40)),baseY=Math.round(layer.clientHeight*.22);
  const columns=Math.max(1,Math.floor((layer.clientWidth-baseX)/228));
  gear.forEach((g,i)=>{
   const id=crypto.randomUUID(),key='sheet:'+id;
   entries.push({id,key,kind:'items',options:{qty:g.qty},size:90,
    definition:{...g.item,key},pendingEnemyLoot:{enemy,item:g.id},
    x:baseX+(i%columns)*228,y:baseY+Math.floor(i/columns)*78});
  });
  if(!save()){entries.splice(start);return false;}
  if(!commit()){entries.splice(start);save();return false;}
  for(const entry of entries.slice(start))delete entry.pendingEnemyLoot;
  save();render();return true;
 }
 // Keep the destination on disk before debiting a live sheet. The sheet receipt
 // also releases a staged card if the acknowledgement or the browser is lost.
 var sheetDrag=null,exporting=new Set();
 function beginSheetDrag(event,characterId,source,definition,options){
  if(!w.ZargotaGmTable.isOpen()||!document.body.classList.contains('zg-irl-table-view')){event.preventDefault();return;}
  var id=crypto.randomUUID();definition.key='sheet:'+id;
  sheetDrag={id:id,owner:key(),characterId:characterId,source:source,definition:definition,options:options};
  event.dataTransfer.effectAllowed=source?'move':'copy';
  event.dataTransfer.setData('application/x-zargota-sheet',id);
 }
 function snapshotDefinition(kind,key){
  if(!key?.startsWith('sheet:'))return;
  return entries.find(r=>!r.pendingExport&&r.kind===kind&&r.key===key)?.definition;
 }
 function recoverExports(){
  if(!layer||owner!==key())return;
  var changed=false;
  for(var r of entries){
   if(!r.pendingExport||exporting.has(r.id))continue;
   var hero=(w.characters||[]).find(c=>String(c.id)===String(r.pendingExport.characterId));
   if(hero?.gmTableExports?.includes(r.id)){delete r.pendingExport;changed=true;}
  }
  if(changed){save();render();}
 }
 async function takeStack(move){
  var shared=w.ZargotaPersistentCharacters;
  if(shared?.usesCharacter(move.characterId))return shared.tableExtract(move.characterId,move.source,move.id);
  var c=(w.characters||[]).find(c=>String(c.id)===String(move.characterId));
  if(!c)return {ok:false};
  var source=move.source,removed=c[source.field]?.[source.index],legacyText=c.inventory;
  var result=w.ZargotaItemGrants.extract(c,move.source,move.id);
  if(!result.changed)return {ok:false};
  var saved;try{saved=await w.saveChars({reason:'inventory-to-gm-table'});}catch(_){}
  if(!saved?.ok){
   if(!c[source.field].includes(removed))c[source.field].splice(Math.min(source.index,c[source.field].length),0,removed);
   if(legacyText&&c.inventory==='')c.inventory=legacyText;
   c.gmTableExports=c.gmTableExports.filter(id=>id!==move.id);
   w.applyCharacterEquipmentBonuses?.(c);return {ok:false};
  }
  return {ok:true};
 }
 async function dropSheetCard(move,x,y,folder){
  load();if(owner!==move.owner)return;
  if(entries.length>=200){w.showToast?.(t('На столе уже 200 карточек.','На столі вже 200 карток.'));return;}
  var box=layer.getBoundingClientRect(),row={id:move.id,key:move.definition.key,kind:move.source?'items':'documents',definition:move.definition,
   options:move.options,parent:folder?.id,x:x-box.left-100,y:y-box.top-35,size:110};
  if(move.source)row.pendingExport={characterId:move.characterId};
  entries.push(row);
  if(!save()){entries.pop();return;}
  if(!move.source){render();return;}
  exporting.add(row.id);
  var result;
  try{result=await takeStack(move);}catch(_){result={ok:false,reason:'unconfirmed'};}
  finally{exporting.delete(row.id);}
  if(owner!==move.owner)return;
  if(result.ok)delete row.pendingExport;
  else{
   if(result.reason!=='unconfirmed')entries=entries.filter(r=>r!==row);
   w.showToast?.(result.reason==='unconfirmed'?t('Ожидается подтверждение переноса.','Очікується підтвердження перенесення.'):t('Не удалось перенести стопку. Проверьте инвентарь.','Не вдалося перенести стос. Перевірте інвентар.'));
  }
  save();recoverExports();render();w.ZargotaMobileInventory?.refresh(move.characterId);
 }
 var folderWindow=null;
 function children(f){return entries.filter(function(r){return !r.pendingExport&&r.parent===f.id;});}
 function folderPreviewCount(f){return Math.max(1,Math.min(8,Math.floor((geometry(f).size*2.4-76)/60)));}
 function creatureIcon(b){return b.image&&/^(images\/|assets\/|https?:\/\/)/i.test(b.image)?'<img class="gms-icon" src="'+esc(b.image)+'" alt="" draggable="false">':'<span>◇</span>';}
 function creatureName(b){return t(b.name,b.nameUk||w.ZargotaI18n?.translate(b.name)||b.name);}
 function folderPreview(f,count){
  var list=children(f),creatures=f.creatures||[],total=list.length+creatures.length;
  var icons=creatures.slice(0,count).map(creatureIcon).concat(list.slice(0,Math.max(0,count-creatures.length)).map(function(r){var d=api()?.lookup(r.kind,r.key);return d?api().glyph(d):'<span>◇</span>';}));
  return icons.join('')+(total>count?'<small>+'+(total-count)+'</small>':!total?'<small>'+t('Пусто','Порожньо')+'</small>':'');
 }
 function folderTile(f){return '<div class="gmt-object gmt-folder" data-table-object="'+esc(f.id)+'"><button class="gmt-face" type="button" aria-label="'+esc(folderName(f))+'"><strong class="gmt-folder-name">'+esc(folderName(f))+'</strong><span class="gmt-folder-preview"></span></button><button class="gmt-resize" aria-label="'+t('Размер','Розмір')+'">◢</button></div>';}

 function folderAt(x,y){var el=document.elementFromPoint(x,y),win=el?.closest('[data-folder-id]'),node=el?.closest('.gmt-folder');return entries.find(function(r){return r.kind==='folder'&&r.id===(win?.dataset.folderId||node?.dataset.tableObject);});}
 function closeFolder(){var win=folderWindow;folderWindow=null;if(!win)return;var f=entries.find(function(r){return r.id===win.dataset.folderId;}),rect=win.getBoundingClientRect(),g=f&&geometry(f);win.removeAttribute('data-folder-id');win.style.pointerEvents='none';function done(){win.remove();render();}if(win.animate&&g&&!matchMedia('(prefers-reduced-motion: reduce)').matches){win.animate([{opacity:1,transform:'scale(1)'},{opacity:.3,transform:'scale('+g.size*2.4/rect.width+','+Math.max(104,g.size*.72)/rect.height+')'}],{duration:110,easing:'ease-in',fill:'forwards'}).finished.then(done,done);}else done();}

 function paintFolder(){if(!folderWindow)return;var f=entries.find(function(r){return r.id===folderWindow.dataset.folderId;});if(!f){closeFolder();return;}folderWindow.querySelector('strong').textContent=folderName(f);folderWindow.querySelector('.gmt-folder-grid').innerHTML=((f.creatures||[]).map((b,i)=>'<button type="button" data-creature-index="'+i+'">'+creatureIcon(b)+'<span>'+esc(creatureName(b))+'</span></button>').join('')+children(f).map(function(r){var d=api()?.lookup(r.kind,r.key);return '<button type="button" data-folder-entry="'+esc(r.id)+'">'+(d?api().glyph(d):'◇')+'<span>'+esc(d?api().label(d):t('Недоступно','Недоступно'))+'</span></button>';}).join(''))||'<p>'+t('Перетащите сюда карточки','Перетягніть сюди картки')+'</p>';}
 function openFolder(f){if(folderWindow?.dataset.folderId===f.id){closeFolder();return;}closeFolder();var win=document.createElement('section');folderWindow=win;win.className='gmt-folder-window';win.dataset.folderId=f.id;win.setAttribute('data-zg-i18n-skip','');win.innerHTML='<header data-reader-drag><span>⠿</span><strong></strong><button data-folder-close aria-label="'+t('Свернуть','Згорнути')+'">×</button></header><div class="gmt-folder-grid"></div>';document.body.appendChild(win);var box=layer.getBoundingClientRect();win.style.setProperty('--reader-left',Math.max(8,Math.min(innerWidth-360,box.left+geometry(f).x))+'px');win.style.setProperty('--reader-top',Math.max(8,Math.min(innerHeight-240,box.top+geometry(f).y))+'px');bindWindow(win);win.addEventListener('pointerup',function(){var b=layer.getBoundingClientRect();f.x=parseFloat(win.style.getPropertyValue('--reader-left'))-b.left;f.y=parseFloat(win.style.getPropertyValue('--reader-top'))-b.top;delete f.windowX;delete f.windowY;save();});win.querySelector('[data-folder-close]').onclick=closeFolder;render();var compact=geometry(f),expanded=win.getBoundingClientRect();if(win.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)win.animate([{opacity:.4,transform:'scale('+compact.size*2.4/expanded.width+','+Math.max(104,compact.size*.72)/expanded.height+')'},{opacity:1,transform:'scale(1)'}],{duration:140,easing:'cubic-bezier(.2,.8,.2,1)'});
  var picked=new Set(),lasso=null,grid=win.querySelector('.gmt-folder-grid');
  function mark(){win.querySelectorAll('[data-folder-entry]').forEach(function(n){var on=picked.has(n.dataset.folderEntry);n.classList.toggle('is-selected',on);n.setAttribute('aria-pressed',String(on));});}
  grid.addEventListener('pointerdown',function(e){if(e.button!==0||e.target.closest('[data-folder-entry]'))return;e.preventDefault();if(!e.shiftKey)picked.clear();var box=document.createElement('div');box.className='gmt-folder-lasso';win.appendChild(box);lasso={id:e.pointerId,x:e.clientX,y:e.clientY,box:box,before:new Set(picked)};grid.setPointerCapture(e.pointerId);mark();});
  grid.addEventListener('pointermove',function(e){if(!lasso||lasso.id!==e.pointerId)return;var l=lasso,b=win.getBoundingClientRect(),left=Math.min(l.x,e.clientX),top=Math.min(l.y,e.clientY),right=Math.max(l.x,e.clientX),bottom=Math.max(l.y,e.clientY);l.box.style.cssText='left:'+(left-b.left)+'px;top:'+(top-b.top)+'px;width:'+(right-left)+'px;height:'+(bottom-top)+'px';picked=new Set(l.before);grid.querySelectorAll('[data-folder-entry]').forEach(function(n){var r=n.getBoundingClientRect();if(r.left<right&&r.right>left&&r.top<bottom&&r.bottom>top)picked.add(n.dataset.folderEntry);});mark();suppress=Date.now()+400;});
  function finishLasso(){if(!lasso)return;var id=lasso.id;lasso.box.remove();lasso=null;if(grid.hasPointerCapture(id))grid.releasePointerCapture(id);}
  grid.addEventListener('pointerup',finishLasso);grid.addEventListener('pointercancel',finishLasso);
  win.addEventListener('pointerdown',function(e){var node=e.target.closest('[data-folder-entry]'),r=node&&entries.find(function(r){return r.id===node.dataset.folderEntry;});if(!r||e.button!==0)return;
    if(e.shiftKey||e.ctrlKey||e.metaKey){e.preventDefault();if(picked.has(r.id))picked.delete(r.id);else picked.add(r.id);mark();suppress=Date.now()+500;return;}
    if(!picked.has(r.id))picked=new Set([r.id]);mark();var group=children(f).filter(function(r){return picked.has(r.id);}),dropped=false,ghost=null;
    api().beginPrepared(e,r.kind,r.key,r.options,{move:function(x,y){suppress=Date.now()+500;if(!ghost){ghost=document.createElement('div');ghost.className='gms-ghost';ghost.innerHTML=node.innerHTML+(group.length>1?'<b> ×'+group.length+'</b>':'');document.body.appendChild(ghost);}ghost.style.left=(x+16)+'px';ghost.style.top=(y-30)+'px';},drop:function(x,y,granted){suppress=Date.now()+500;if(granted)return;var dest=folderAt(x,y);if(dest){group.forEach(function(r){r.parent=dest.id;});dropped=true;}else if(background(x,y)){var b=layer.getBoundingClientRect();group.forEach(function(r,i){delete r.parent;r.x=x-b.left-100+(i%3)*32;r.y=y-b.top-30+Math.floor(i/3)*80;});dropped=true;}if(dropped){picked.clear();save();setTimeout(render,0);}},cancel:function(){ghost?.remove();}},group.map(function(r){return {kind:r.kind,key:r.key,options:r.options};}));});
  win.addEventListener('click',function(e){var node=e.target.closest('[data-folder-entry]'),r=node&&entries.find(function(r){return r.id===node.dataset.folderEntry;});if(r&&Date.now()>=suppress&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey)readCard(r,node);});
  win.addEventListener('contextmenu',function(e){var beast=e.target.closest('[data-creature-index]');
  if(beast){e.preventDefault();dismiss();popup=document.createElement('section');popup.className='gmt-popup gmt-context';popup.style.cssText='position:fixed;z-index:200030;left:'+Math.min(e.clientX,innerWidth-230)+'px;top:'+Math.min(e.clientY,innerHeight-60)+'px';popup.innerHTML='<button>'+t('Убрать из папки','Прибрати з теки')+'</button>';document.body.appendChild(popup);popup.firstChild.onclick=()=>{f.creatures.splice(Number(beast.dataset.creatureIndex),1);save();dismiss();render();};return;}
  if(e.target.closest('[data-folder-entry]'))return;e.preventDefault();e.stopPropagation();folderActions(f,e.clientX,e.clientY);});

 }
 function folderActions(f,x,y){dismiss();popup=document.createElement('section');popup.className='gmt-popup gmt-context';popup.setAttribute('data-zg-i18n-skip','');popup.style.position='fixed';popup.style.zIndex='200030';popup.innerHTML='<button data-folder-beast>'+t('Добавить существо','Додати істоту')+'</button><button data-folder-rename>'+t('Переименовать','Перейменувати')+'</button><button data-folder-copy>'+t('Дублировать','Дублювати')+'</button><button data-folder-delete>'+t('Удалить папку','Видалити папку')+'</button>';document.body.appendChild(popup);popup.style.left=Math.max(8,Math.min(x,innerWidth-290))+'px';popup.style.top=Math.max(8,Math.min(y,innerHeight-popup.offsetHeight-8))+'px';
  popup.querySelector('[data-folder-beast]').onclick=()=>{dismiss();w.ZargotaEnemyDock.chooseForFolder(b=>{(f.creatures??=[]).push({ref:String(b.id),name:b.name,nameUk:b.nameUk,image:b.portrait});save();render();});};
  popup.querySelector('[data-folder-copy]').onclick=function(){var contents=children(f);if(entries.length+contents.length+1>200){w.showToast?.(t('Недостаточно места: максимум 200 карточек.','Недостатньо місця: максимум 200 карток.'));return;}var copy=JSON.parse(JSON.stringify(f));copy.id=crypto.randomUUID();delete copy.nameUk;copy.name=folderName(f)+t(' — копия',' — копія');copy.x+=40;copy.y+=40;delete copy.windowX;delete copy.windowY;entries.push(copy);contents.forEach(function(r){var c=JSON.parse(JSON.stringify(r));c.id=crypto.randomUUID();c.parent=copy.id;entries.push(c);});save();dismiss();render();};
  popup.querySelector('[data-folder-delete]').onclick=function(){children(f).forEach(function(r,i){delete r.parent;r.x=f.x+(i%3)*35;r.y=f.y+110+Math.floor(i/3)*80;});entries=entries.filter(function(r){return r.id!==f.id;});if(folderWindow?.dataset.folderId===f.id)closeFolder();save();dismiss();render();};
  popup.querySelector('[data-folder-rename]').onclick=function(){dismiss();var form=document.createElement('form');form.className='gmt-folder-create';form.setAttribute('data-zg-i18n-skip','');form.innerHTML='<label>'+t('Название папки','Назва папки')+'<input name="name" maxlength="60" required></label><button type="submit">'+t('Сохранить','Зберегти')+'</button><button type="button">'+t('Отмена','Скасувати')+'</button>';document.body.appendChild(form);form.elements.name.value=folderName(f);form.querySelector('[type=button]').onclick=function(){form.remove();};form.onkeydown=function(e){if(e.key==='Escape'){e.stopPropagation();form.remove();}};form.onsubmit=function(e){e.preventDefault();var name=form.elements.name.value.trim();if(!name)return;f.name=name;delete f.nameUk;save();render();form.remove();};form.elements.name.focus();form.elements.name.select();};
 }
 function folderMenu(x,y){dismiss();popup=document.createElement('section');popup.className='gmt-popup gmt-context';popup.innerHTML='<button data-new-folder>'+t('Создать папку','Створити папку')+'</button>';table.appendChild(popup);var b=table.getBoundingClientRect();popup.style.left=Math.max(8,Math.min(x-b.left,table.clientWidth-290))+'px';popup.style.top=Math.max(8,y-b.top)+'px';popup.querySelector('button').onclick=function(){dismiss();var form=document.createElement('form');form.className='gmt-folder-create';form.setAttribute('data-zg-i18n-skip','');form.innerHTML='<label>'+t('Название папки','Назва папки')+'<input name="name" maxlength="60" required autocomplete="off"></label><button type="submit">'+t('Создать','Створити')+'</button><button type="button">'+t('Отмена','Скасувати')+'</button>';document.body.appendChild(form);form.querySelector('[type=button]').onclick=function(){form.remove();};form.onkeydown=function(e){if(e.key==='Escape'){e.stopPropagation();form.remove();}};form.onsubmit=function(e){e.preventDefault();var name=form.elements.name.value.trim();if(!name||entries.length>=200)return;var b=layer.getBoundingClientRect();entries.push({id:crypto.randomUUID(),kind:'folder',key:'folder',name:name,x:x-b.left,y:y-b.top,size:120,options:{}});save();render();form.remove();};form.elements.name.focus();};}
 var hold=null,tip=null,tipTimer=null;
 function clearTip(){if(hold)clearTimeout(hold.timer);hold=null;clearTimeout(tipTimer);tip?.remove();tip=null;}
 function startTip(e,r,node,hover){clearTip();var x=e.clientX,y=e.clientY;hold={id:e.pointerId,x:x,y:y,hover:!!hover,timer:setTimeout(function(){var def=api()?.lookup(r.kind,r.key);if(!def||!node.isConnected)return;tip=document.createElement('div');tip.className='gmt-tooltip';tip.setAttribute('role','tooltip');tip.setAttribute('data-zg-i18n-skip','');var type=def._special==='person'?t('Контакт','Контакт'):def._special==='document'?({letter:t('Письмо','Лист'),note:t('Записка','Записка'),announcement:t('Объявление','Оголошення'),place:t('Карта','Мапа'),map:t('Карта','Мапа')}[def.document?.kind]||t('Документ','Документ')):def._special==='spell'?t('Заклинание','Заклинання'):def._special==='trait'?t('Черта','Риса'):def._special==='mastery'?t('Мастерство','Майстерність'):def._item?t('Предмет','Предмет'):r.kind==='special'?t('Особое','Особливе'):t('Статус','Стан');tip.textContent=api().label(def)+' · '+type;document.body.appendChild(tip);var b=node.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(b.left,innerWidth-tip.offsetWidth-8))+'px';tip.style.top=Math.max(8,b.top-tip.offsetHeight-8)+'px';if(!hover)suppress=Date.now()+2500;},hover?1000:2000)};}
 function dismiss(){clearTip();popup?.remove();popup=null;}

 function readerStyles(){if(document.getElementById('gmt-reader-styles'))return;var sheet=new CSSStyleSheet();sheet.replaceSync(w.ZargotaGmSheetStyles||'');function walk(rules){return Array.from(rules).map(function(rule){if(rule.type===CSSRule.STYLE_RULE){var selector=rule.selectorText.replace(/body(?:\.[\w-]+)+\s*/g,'').replace(/:is\(#(?:zgmi-dialog|zgms-dialog|zgml-dialog|status-info-popup),\s*(\.gmt-reader-[\w-]+)\)/g,function(_,cls){return '#gmt-reader'+cls;});if(!selector.includes('#gmt-reader'))selector='#gmt-reader '+selector.replace(/,/g,',#gmt-reader ');return selector+'{'+rule.style.cssText+'}';}if(rule.type===CSSRule.MEDIA_RULE){var condition=rule.conditionText.replace(/\((min|max)-width:\s*(\d+)px\)/g,function(_,op,n){return (op==='max'?440<=+n:440>=+n)?'(min-width:0px)':'(min-width:100000px)';});return matchMedia(condition).matches?walk(rule.cssRules):'';}if(rule.type===CSSRule.KEYFRAMES_RULE)return rule.cssText;return '';}).join('\n');}var style=document.createElement('style');style.id='gmt-reader-styles';style.textContent=walk(sheet.cssRules);document.head.appendChild(style);}
 var reader=null;
 document.addEventListener('keydown',function(e){if(reader&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();var art=reader.querySelector('.gmt-reader-art');if(art)art.remove();else closeReader();}},true);
 function closeReader(){if(!reader)return;var source=reader._source;reader.close();reader.remove();reader=null;if(source?.isConnected)source.focus({preventScroll:true});}
 function windowControls(win){
  win.classList.add('is-window');win.querySelectorAll('[data-reader-close]').forEach(function(b){b.remove();});
  var content=document.createElement('div');content.className='gmt-window-content';while(win.firstChild)content.appendChild(win.firstChild);win.appendChild(content);var bar=document.createElement('header');bar.className='gmt-window-bar';bar.dataset.readerDrag='';bar.setAttribute('aria-label',t('Переместить окно','Пересунути вікно'));bar.innerHTML='<span aria-hidden="true" class="gmt-drag-dots">⠿</span>'+'<button data-reader-close aria-label="'+t('Закрыть','Закрити')+'">×</button>';win.prepend(bar);
  var grip=document.createElement('button');grip.className='gmt-window-grip';grip.dataset.readerResize='';grip.setAttribute('aria-label',t('Изменить размер окна','Змінити розмір вікна'));grip.textContent='◢';win.appendChild(grip);
 }
 function bindWindow(win){
  var motion=null;
  win.addEventListener('pointerdown',function(e){
   var resize=e.target.closest('[data-reader-resize]'),drag=e.target.closest('[data-reader-drag]');
   if(e.button!==0||!resize&&(!drag||e.target.closest('button')))return;
   e.preventDefault();e.stopPropagation();
   var box=win.getBoundingClientRect();
   motion={id:e.pointerId,x:e.clientX,y:e.clientY,left:box.left,top:box.top,width:box.width,height:box.height,resize:!!resize};
   win.setPointerCapture(e.pointerId);
  });
  win.addEventListener('pointermove',function(e){
   if(!motion||motion.id!==e.pointerId)return;
   e.preventDefault();win._ignoreClick=Date.now()+350;
   var dx=e.clientX-motion.x,dy=e.clientY-motion.y;
   if(!motion.resize){
    win.style.setProperty('--reader-left',Math.max(8,Math.min(innerWidth-motion.width-8,motion.left+dx))+'px');
    win.style.setProperty('--reader-top',Math.max(8,Math.min(innerHeight-60,motion.top+dy))+'px');
    return;
   }
   var width=Math.max(200,Math.min(innerWidth-motion.left-8,motion.width+dx));
   win.style.setProperty('--reader-width',width+'px');
   if(win.classList.contains('gmt-reader-people')){
    var height=Math.max(180,Math.min(innerHeight-motion.top-8,motion.height+dy));
    win.style.setProperty('--reader-height',height+'px');
   }else{
    win.style.setProperty('--reader-height',Math.max(120,motion.height*width/motion.width)+'px');
    win.style.setProperty('--reader-scale',width/(win.matches('.gmt-reader-status,.gmt-reader-lock')?320:400));
   }
  });
  function end(){
   if(motion&&win.hasPointerCapture(motion.id))win.releasePointerCapture(motion.id);
   motion=null;
  }
  win.addEventListener('lostpointercapture',function(){motion=null;});
  win.addEventListener('pointerup',end);
  win.addEventListener('pointercancel',end);
 }
 function personPreview(def,section){
  var a=def.ability||{},stats=def.gmProfile?.stats||{},traits=def.gmProfile?.traits||[];
  var localized=(row,k)=>t(row[k]||row[k+'Uk']||'',row[k+'Uk']||row[k]||'');
  var labels={hp:['Здоровье','Здоров’я'],armor:['Броня','Броня'],initiative:['Инициатива','Ініціатива'],str:['Сила','Сила'],dex:['Ловкость','Спритність'],int:['Интеллект','Інтелект'],cha:['Харизма','Харизма'],per:['Восприятие','Сприйняття'],con:['Выносливость','Витривалість']};
  var values=Object.entries(labels).filter(([k])=>stats[k]!=null);
  var tabs=[['about',t('О человеке','Про людину')]];
  if(values.length)tabs.push(['stats',t('Характеристики','Характеристики')]);
  if(traits.length)tabs.push(['traits',t('Черты','Риси')]);
  if(!tabs.some(([k])=>k===section))section='about';
  var nav=tabs.length>1?'<nav class="gmt-person-tabs">'+tabs.map(([k,title])=>'<button type="button" data-person-tab="'+k+'" aria-pressed="'+(k===section)+'">'+title+'</button>').join('')+'</nav>':'';
  var body='';
  if(section==='stats')body='<dl class="gmt-person-stats">'+values.map(([k,names])=>'<div><dt>'+t(...names)+'</dt><dd>'+esc(stats[k])+'</dd></div>').join('')+'</dl>';
  else if(section==='traits')body=traits.map((tr,i)=>'<details class="gmt-person-trait"'+(i===0?' open':'')+'><summary>'+esc(localized(tr,'name'))+'</summary><p>'+esc(localized(tr,'text'))+'</p></details>').join('');
  else{
    var place=localized(a,'lastKnownPlace');
    if(place)body+='<small>'+t('Последнее известное место','Останнє відоме місце')+'</small><p class="gmt-person-place">'+esc(place)+'</p>';
    if(stats.age)body+='<p>'+t('Возраст','Вік')+' · '+esc(stats.age)+'</p>';
    var note=localized(def.gmProfile||{},'note');
    if(api().description(def))body+='<p>'+esc(api().description(def))+'</p>';
    if(note)body+='<small>'+t('Из эпизода','З епізоду')+'</small><p>'+esc(note)+'</p>';
  }
  return '<article class="gmt-person-profile"><div class="gmt-person-identity">'+api().glyph(def)+'<div><h2>'+esc(api().label(def))+'</h2><p>'+esc(localized(a,'relation'))+'</p></div></div>'+nav+'<div class="gmt-person-body">'+body+'</div></article>';
 }
 function readCard(r,node,section){if(!section&&reader?._entryId===r.id){closeReader();return true;}readerStyles();var def=api()?.lookup(r.kind,r.key);if(!def)return false;if(def.document?.kind==='place'){closeReader();dismiss();w.ZargotaMapWorkspace.open(def);return true;}closeReader();dismiss();
  reader=document.createElement('dialog');reader.id='gmt-reader';reader._entryId=r.id;reader.setAttribute('data-zg-i18n-skip','');reader.setAttribute('aria-label',api().label(def));reader._source=node.querySelector('button');var tab=section||'use';
  function draw(){var html='',family=def._special==='minigame'?'lock':r.kind==='items'?'items':r.kind==='spells'?'skills':r.kind==='people'?'people':r.kind==='documents'?'documents':'status';reader.className='gmt-reader-'+family+(family==='items'&&['weapon','weapons'].includes(def.cat||def.category)?' is-weapon':'');
   if(family==='lock'){
    html='<section class="gmt-lock-settings"><h2>'+esc(api().label(def))+'</h2>'+
      api().lockDifficultyControl(r.options.difficulty,w.ZargotaPlayerMessages.lockAttempts(r.options.attempts))+
      '<p>'+t('Перетащите замок на героя, чтобы отправить игроку приглашение.','Перетягніть замок на героя, щоб надіслати гравцю запрошення.')+'</p>'+
      '<button type="button" data-lock-test>'+t('Попробовать на столе','Спробувати на столі')+'</button></section>';
   }else if(family==='items')html=w.ZargotaMobileInventory.previewMarkup(def);
   else if(family==='skills'){reader.classList.add('zgms-spell-dialog');html='<section class="zgms-spell-panel">'+w.ZargotaMobileSkills.previewMarkup(def,tab)+'</section>';}
   else if(family==='documents'){var doc=def.document||{},kind=doc.kind;reader.classList.add('zgml-opening',kind==='letter'?'zgml-opening-letter':['place','map'].includes(kind)?'zgml-opening-map':'zgml-opening-note');html='<header><h2>'+esc(api().label(def))+'</h2><button data-reader-close aria-label="'+t('Закрыть','Закрити')+'">×</button></header><div class="zgml-dialog-body">'+w.ZargotaMobileLore.previewMarkup(doc)+'</div>';}
   else if(family==='people')html=personPreview(def,tab);
   else html=w.ZargotaMobileSheet.statusPreviewMarkup(def,r.options);
   reader.innerHTML=html;
   if(family==='lock'){
    reader.querySelector('.gmt-lock-settings').onchange=function(event){
      const attempts=event.target.hasAttribute('data-lock-attempts');
      const field=attempts?'attempts':'difficulty';
      const previous=r.options[field];
      const normalize=attempts?w.ZargotaPlayerMessages.lockAttempts:w.ZargotaPlayerMessages.lockLevel;
      r.options[field]=normalize(event.target.value);
      if(entries.includes(r)){
        if(!save()){r.options[field]=previous;event.target.value=normalize(previous);return;}
        render();
      }else if(r.id==='map:'+r.kind+':'+r.key)(attempts?api().setLockAttempts:api().setLockDifficulty)(r.options[field]);
      else closeReader();
    };
   }
   if(family==='items'){reader.querySelectorAll('.zgmi-art-hint').forEach(function(n){n.remove();});reader.querySelectorAll('.zgmi-detail-art').forEach(function(n){var art=document.createElement('div');art.className=n.className;art.innerHTML=n.innerHTML;n.replaceWith(art);});}
   if(family==='status'){reader.querySelector('.zgmo-status-hero>div').innerHTML=api().glyph(def);var duration=reader.querySelector('.zgmo-status-hero>p');if(def._special)duration.remove();else if(r.options.unit!=='manual')duration.textContent=String(r.options.duration)+' '+({rounds:t('раунд.','раунд.'),minutes:t('мин.','хв.'),hours:t('ч.','год.'),days:t('дн.','дн.')}[r.options.unit]||'');}
   reader.querySelectorAll('[data-zgms=detail-menu],.zgms-compact-actions,.zgms-learning-actions,.zgms-learning-summary,.zgms-study-actions,.zgms-apply,.zgms-charges button,.zgmo-status-extra,.zgmo-status-toolbar').forEach(function(n){n.remove();});
   reader.querySelectorAll('[data-zgms]').forEach(function(b){if(!['close','detail-tab','preview-art'].includes(b.dataset.zgms))b.remove();});
   reader.querySelectorAll('[data-zgms=close],.zgmo-status-dismiss').forEach(function(b){b.dataset.readerClose='';});
   reader.querySelectorAll('img[data-zgmi-full]').forEach(function(img){function done(){img.classList.add('is-loaded');img.parentElement.classList.add('is-loaded');}img.onload=done;if(img.complete)done();});

   windowControls(reader);
  }
  if(r.kind==='people'||def._special==='minigame')reader._refreshLocale=draw;
  draw();bindWindow(reader);reader.addEventListener('click',function(e){e.stopPropagation();if(e.target.closest('.gmt-reader-art')){reader.querySelector('.gmt-reader-art')?.remove();return;}if(Date.now()<(reader._ignoreClick||0))return;var b=e.target.closest('button');if(e.target===reader){var rect=reader.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)closeReader();return;}if(!b)return;if(b.hasAttribute('data-lock-test')){closeReader();w.ZargotaPlayerMessages.openLock(r.options.difficulty,r.options.attempts);return;}if(b.hasAttribute('data-reader-close')){closeReader();return;}if(b.dataset.personTab){tab=b.dataset.personTab;draw();reader.querySelector('[data-person-tab="'+tab+'"]')?.focus({preventScroll:true});}else if(b.dataset.zgms==='detail-tab'){tab=b.dataset.tab;draw();reader.querySelector('[data-tab="'+tab+'"]')?.focus();}else if(['preview-art','zoom'].includes(b.dataset.zgms||b.dataset.zgml)||b.dataset.zgmi&&b.querySelector('img')){var img=b.querySelector('img');if(img){var view=document.createElement('button');view.className='gmt-reader-art';view.setAttribute('aria-label',t('Закрыть изображение','Закрити зображення'));view.innerHTML='<img src="'+esc(img.src)+'" alt="">';view.onclick=function(ev){ev.stopPropagation();view.remove();};reader.appendChild(view);}}},true);
  reader.addEventListener('cancel',function(e){e.preventDefault();e.stopPropagation();closeReader();});document.body.appendChild(reader);reader.show();
  {
   const person=r.kind==='people',width=person?Math.min(480,innerWidth-16):r.kind==='statuses'||r.kind==='special'?320:400;
   if(person)reader.style.setProperty('--reader-width',width+'px');
   const height=Math.min(reader.getBoundingClientRect().height,innerHeight-80);
   if(!person){
    reader.style.setProperty('--reader-width',width+'px');
    reader.style.setProperty('--reader-height',height+'px');
   }
   reader.style.setProperty('--reader-left',Math.max(8,(innerWidth-width)/2)+'px');
   reader.style.setProperty('--reader-top',Math.max(20,(innerHeight-height)/2)+'px');
  }
  reader.querySelector('[data-reader-close]')?.focus();if(r.kind==='documents')w.ZargotaSound?.[def.document?.kind==='letter'?'letterOpened':'playerDeliveryReceived']?.();return true;
 }
 function pop(r,node,x,y,context){
  if(context&&r.kind==='folder'){folderActions(r,x,y);return;}
  if(!context&&readCard(r,node))return;
  dismiss();var def=api()?.lookup(r.kind,r.key);popup=document.createElement('section');popup.className='gmt-popup'+(context?' gmt-context':'');popup.setAttribute('data-zg-i18n-skip','');popup.setAttribute('role','dialog');popup.setAttribute('aria-label',t('Заготовка на столе','Заготовка на столі'));
  if(context){
   if(def?._special==='minigame'){
    const configure=document.createElement('button');
    configure.textContent=t('Настроить замок','Налаштувати замок');
    configure.onclick=()=>readCard(r,node,'settings');
    popup.appendChild(configure);
   }
   var targets=new Set(selection.has(r.id)?selection:[r.id]);var remove=document.createElement('button');remove.type='button';remove.textContent=targets.size>1?t('Убрать выделенные со стола','Прибрати виділені зі столу')+' ('+targets.size+')':t('Убрать со стола','Прибрати зі столу');remove.dataset.tableRemove='';remove.onclick=function(){entries.forEach(function(item){if(targets.has(item.parent)){delete item.parent;item.x=r.x+20;item.y=r.y+100;}});entries=entries.filter(function(item){return !targets.has(item.id);});if(folderWindow&&targets.has(folderWindow.dataset.folderId))closeFolder();save();dismiss();render();};popup.appendChild(remove);}
  else{
   var title=document.createElement('strong');title.textContent=def?api().label(def):t('Недоступно','Недоступно');popup.appendChild(title);
   var close=document.createElement('button');close.type='button';close.className='gmt-dismiss';close.textContent='×';close.setAttribute('aria-label',t('Закрыть','Закрити'));close.onclick=dismiss;popup.appendChild(close);
   if(def&&r.kind==='items'&&w.ZargotaItemDetailContent){
    var model=w.ZargotaItemDetailContent,locale=w.ZargotaI18n?.getLocale()||'ru',item=model.resolve(def,[],null);
    function localized(field){return String(locale==='uk'&&item[field+'Uk']?item[field+'Uk']:item[field]||'');}
    function section(heading,value){if(!value)return;var block=document.createElement('section'),h=document.createElement('h3'),p=document.createElement('p');h.textContent=heading;p.innerHTML=w.ZargotaSpellDetailContent?.highlightPersonal(value)||esc(value);block.append(h,p);popup.appendChild(block);}
    var art=document.createElement('div');art.className='gmt-detail-art';art.innerHTML=api().glyph(Object.assign({},def,{imageThumb:def.image||def.imageThumb}));popup.insertBefore(art,title);
    var meta=document.createElement('p');meta.className='gmt-detail-kind';meta.textContent=model.kind(item,locale);popup.appendChild(meta);
    var stats=model.stats(item,locale);if(stats.length){var chips=document.createElement('div');chips.className='gmt-detail-stats';chips.innerHTML=stats.map(function(value){return '<span>'+(w.ZargotaSpellDetailContent?.highlightPersonal(value)||esc(value))+'</span>';}).join('');popup.appendChild(chips);}
    section(t('Свойства','Властивості'),localized('effectText'));
    section(t('Описание','Опис'),localized('description'));
   }else{var p=document.createElement('p');p.textContent=def?api().description(def):t('Запись удалена из каталога.','Запис видалено з каталогу.');popup.appendChild(p);}
   if(r.kind==='items'){var label=document.createElement('label');label.textContent=t('Количество каждому','Кількість кожному');var input=document.createElement('input');input.type='number';input.min=1;input.max=999;input.value=r.options.qty;input.setAttribute('aria-label',label.textContent);input.onchange=function(){var qty=Number(input.value);if(Number.isInteger(qty)&&qty>0&&qty<=999){r.options.qty=qty;save();render();}else input.reportValidity();};label.appendChild(input);popup.appendChild(label);}
   else if(!['spells','documents'].includes(r.kind)){var duration=document.createElement('small'),unit=r.options.unit,names={rounds:['раунд.','раунд.'],minutes:['мин.','хв.'],hours:['ч.','год.'],days:['дн.','дн.']};duration.textContent=unit==='manual'?t('До снятия','До зняття'):r.options.duration+' '+t(...(names[unit]||['','']));popup.appendChild(duration);}
  }
  table.appendChild(popup);var b=table.getBoundingClientRect(),rect=node.getBoundingClientRect();popup.style.left=Math.max(8,Math.min((x||rect.right)-b.left,table.clientWidth-popup.offsetWidth-8))+'px';popup.style.top=Math.max(65,Math.min((y||rect.top)-b.top,layer.offsetTop+layer.clientHeight-popup.offsetHeight))+'px';popup.querySelector('button')?.focus({preventScroll:true});
 }
 function cancel(){clearTip();clearMarquee(true);if(moving)api()?.cancelDrag();if(gesture){suppress=Date.now()+500;Object.assign(gesture.row,gesture.before);gesture=null;render();}}
 function init(){
  table=document.querySelector('#page-gm-table .zg-irl-table');if(!table)return;
  layer=document.createElement('div');layer.className='gmt-objects';layer.setAttribute('data-zg-i18n-skip','');table.appendChild(layer);load();if(w.ResizeObserver)new ResizeObserver(function(){prepareCedarCamp();if(!gesture&&!moving&&!marquee)render();}).observe(layer);
  table.addEventListener('dragover',function(event){
   if(!sheetDrag||sheetDrag.owner!==key())return;
   event.preventDefault();event.dataTransfer.dropEffect=folderAt(event.clientX,event.clientY)||background(event.clientX,event.clientY)?(sheetDrag.source?'move':'copy'):'none';
  },true);
  table.addEventListener('drop',function(event){
   var move=sheetDrag;sheetDrag=null;
   if(!move||move.owner!==key()||event.dataTransfer.getData('application/x-zargota-sheet')!==move.id)return;
   event.preventDefault();event.stopImmediatePropagation();
   var folder=folderAt(event.clientX,event.clientY);
   if(folder||background(event.clientX,event.clientY))dropSheetCard(move,event.clientX,event.clientY,folder);
  },true);
  document.addEventListener('dragend',function(){sheetDrag=null;});
  layer.addEventListener('pointerover',function(e){if(e.pointerType==='touch'||e.buttons||gesture||moving||marquee)return;var node=e.target.closest('[data-table-object]');if(!node||node.contains(e.relatedTarget))return;var r=entries.find(function(item){return item.id===node.dataset.tableObject;});if(r)startTip(e,r,node,true);});
  layer.addEventListener('pointerout',function(e){var node=e.target.closest('[data-table-object]');if(node&&!node.contains(e.relatedTarget))clearTip();});
  layer.addEventListener('pointerdown',function(e){var node=e.target.closest('[data-table-object]'),r=node&&entries.find(function(item){return item.id===node.dataset.tableObject;});if(!r)return;dismiss();
   if(e.button===0&&e.target.closest('.gmt-resize')){e.preventDefault();var g=geometry(r);gesture={id:e.pointerId,row:r,node:node,x:e.clientX,y:e.clientY,mode:'resize',before:{x:r.x,y:r.y,size:r.size},base:g,moved:false};node.setPointerCapture(e.pointerId);}
   else if(e.button===0){
    if(r.kind==='folder'){e.preventDefault();var fg=geometry(r);gesture={id:e.pointerId,row:r,node:node,x:e.clientX,y:e.clientY,mode:'move',before:{x:r.x,y:r.y,size:r.size},base:fg,moved:false};node.setPointerCapture(e.pointerId);return;}
    if(e.shiftKey||e.ctrlKey||e.metaKey){e.preventDefault();if(selection.has(r.id))selection.delete(r.id);else selection.add(r.id);paintSelection();suppress=Date.now()+500;return;}
    startTip(e,r,node);startGroup(e,r);
   }
  });
  table.addEventListener('pointerdown',function(e){if(e.button!==0||e.target!==table||!background(e.clientX,e.clientY))return;e.preventDefault();dismiss();var box=document.createElement('div');box.className='gmt-marquee';box.hidden=true;layer.appendChild(box);marquee={id:e.pointerId,x:e.clientX,y:e.clientY,box:box,before:Array.from(selection),add:e.shiftKey||e.ctrlKey||e.metaKey,moved:false};if(!marquee.add){selection.clear();paintSelection();}table.setPointerCapture(e.pointerId);});
  document.addEventListener('pointermove',function(e){if(hold&&!hold.hover&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>7)clearTip();});
  document.addEventListener('pointerup',function(){if(hold){clearTimeout(hold.timer);hold=null;}if(tip){suppress=Date.now()+500;tipTimer=setTimeout(clearTip,1800);}});
  document.addEventListener('pointermove',selectMove,{passive:false});
  document.addEventListener('pointerup',function(e){if(marquee&&marquee.id===e.pointerId){if(marquee.moved)suppress=Date.now()+500;clearMarquee(false);}});
  document.addEventListener('pointermove',function(e){if(!gesture||gesture.id!==e.pointerId)return;var g=gesture,dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.hypot(dx,dy)<(g.row.kind==='folder'?1:5)&&!g.moved)return;g.moved=true;e.preventDefault();if(g.mode==='move'){g.row.x=g.base.x+dx;g.row.y=g.base.y+dy;}else g.row.size=Math.max(30,Math.min(240,g.base.size+dx/2.4));Object.assign(g.row,geometry(g.row));position(g.node,g.row);},{passive:false});
  document.addEventListener('pointerup',function(e){if(!gesture||gesture.id!==e.pointerId)return;var g=gesture;gesture=null;if(g.moved){if(g.mode==='move'&&g.row.kind==='folder'&&w.ZargotaEnemyDock?.acceptFolder(e.clientX,e.clientY,g.row.creatures?.map(b=>b.ref))){Object.assign(g.row,g.before);position(g.node,g.row);}save();suppress=Date.now()+500;}else if(g.mode==='move'&&g.row.kind!=='folder')pop(g.row,g.node,e.clientX,e.clientY,true);});
  layer.addEventListener('contextmenu',function(e){e.preventDefault();e.stopPropagation();if(gesture||moving||marquee)return;var node=e.target.closest('[data-table-object]'),r=node&&entries.find(function(item){return item.id===node.dataset.tableObject;});if(r)pop(r,node,e.clientX,e.clientY,true);});
  table.addEventListener('contextmenu',function(e){if(gesture||moving||marquee||!selection.size||!background(e.clientX,e.clientY))return;e.preventDefault();e.stopPropagation();var r=entries.find(function(row){return selection.has(row.id);});if(r)pop(r,table,e.clientX,e.clientY,true);});
  layer.addEventListener('dblclick',function(e){var node=e.target.closest('[data-table-object]'),r=node&&entries.find(function(r){return r.id===node.dataset.tableObject;});if(r?.kind==='folder'&&Date.now()>=suppress)openFolder(r);});
  table.addEventListener('contextmenu',function(e){if(!background(e.clientX,e.clientY)||selection.size)return;e.preventDefault();e.stopImmediatePropagation();folderMenu(e.clientX,e.clientY);},true);
  layer.addEventListener('click',function(e){if(Date.now()<suppress||e.shiftKey||e.ctrlKey||e.metaKey||e.target.closest('.gmt-resize'))return;var node=e.target.closest('[data-table-object]'),r=node&&entries.find(function(item){return item.id===node.dataset.tableObject;});if(r&&r.kind!=='folder')pop(r,node,0,0,false);});
  document.addEventListener('pointerdown',function(e){if(popup&&!popup.contains(e.target))dismiss();},true);
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&(gesture||popup||marquee||selection.size)){e.preventDefault();e.stopImmediatePropagation();cancel();dismiss();selection.clear();paintSelection();}},{capture:true});
  document.addEventListener('pointercancel',cancel);w.addEventListener('blur',function(){cancel();dismiss();});
  w.addEventListener('resize',function(){cancel();dismiss();render();});
  document.addEventListener('zargota:localechange',function(){cancel();dismiss();render();reader?._refreshLocale?.();});
  w.addEventListener('zargota:persistent-auth-change',function(){owner='';load();prepareCedarCamp();});
  new MutationObserver(function(){load();prepareCedarCamp();if(!document.body.classList.contains('zg-irl-table-view')){cancel();dismiss();closeFolder();selection.clear();paintSelection();}}).observe(document.body,{attributes:true,attributeFilter:['class']});
  if(w.ZG_APP_CHANGELOG?.[0]){w.ZG_APP_CHANGELOG[0].notes+=' Папки на столе: создание через ПКМ, название, три превью и счётчик, раскрытие двойным кликом, перенос карточек внутрь и выдача из папки. Содержимое сохраняется между сессиями. Внутри папки доступно выделение рамкой и перенос группы; ПКМ позволяет переименовать, дублировать или удалить папку с возвратом содержимого на стол.';w.ZG_APP_CHANGELOG[0].notesUk+=' Папки на столі: створення через ПКМ, назва, три прев’ю й лічильник, розкриття подвійним натисканням, перенесення карток усередину та надання з папки. Вміст зберігається між сесіями. Усередині папки доступне виділення рамкою та перенесення групи; ПКМ дозволяє перейменувати, дублювати або видалити папку з поверненням вмісту на стіл.';w.ZG_APP_CHANGELOG[0].notes+=' Карточки сужаются до иконок; удержание ЛКМ две секунды показывает название и тип. Заклинания выдаются неизученными.';w.ZG_APP_CHANGELOG[0].notesUk+=' Картки звужуються до іконок; утримання ЛКМ дві секунди показує назву й тип. Заклинання надаються невивченими.';w.ZG_APP_CHANGELOG[0].notes+=' Предметы и статусы лежат на столе горизонтальными карточками с иконкой слева и названием справа. Их можно подготовить на столе: перетащить из хранилища, перемещать левой кнопкой, менять размер за угол и выдавать героям. Один клик открывает изображение, описание и цветовое выделение характеристик, правая кнопка — удаление со стола. Рамка на пустом месте выделяет несколько карточек: их можно переместить или выдать вместе. Shift-клик меняет состав выделения. ПКМ по выделенной карточке или пустому столу позволяет убрать всю выделенную группу. Раскладка сохраняется на устройстве для аккаунта мастера.';w.ZG_APP_CHANGELOG[0].notesUk+=' Предмети й стани лежать на столі горизонтальними картками з іконкою ліворуч і назвою праворуч. Їх можна підготувати на столі: перетягнути зі сховища, переміщувати лівою кнопкою, змінювати розмір за кут і надавати героям. Один клік відкриває зображення, опис і кольорове виділення характеристик, права кнопка — видалення зі столу. Рамка на порожньому місці виділяє кілька карток: їх можна перемістити або надати разом. Shift-клік змінює склад виділення. ПКМ на виділеній картці або порожньому столі дозволяє прибрати всю виділену групу. Розкладка зберігається на пристрої для акаунта майстра.';}
 }
 w.ZargotaTableObjects={placeEnemyLoot,prepareCampaignFolder:prepareCedarCamp,beginSheetDrag:beginSheetDrag,snapshotDefinition:snapshotDefinition,recoverExports:recoverExports,place:place,preview:function(kind,key,options,node,section){return readCard({id:'map:'+kind+':'+key,kind:kind,key:key,options:options},node,section);}};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(window);
