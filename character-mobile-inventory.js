/* Mobile bag/equipment presentation; keeps the existing sheet storage and item editors. */
(function(w){
 'use strict';
 var current=null,views={},detail=null,returnFocus=null,frame=0,coinDraft=null,quantityDraft=null,itemDraft=null,gesture=null,suppressClickUntil=0,pageDirection=0,catalogView=null,imageView=null,artReturnFocus=null,usePending=false,useError='';
 var currencies=[['platinum','pl','ПЛ','Платина','Платина'],['gold','zl','ЗЛ','Золото','Золото'],['silver','sr','СР','Серебро','Срібло'],['copper','md','МД','Медь','Мідь']];
 function t(ru,uk){return w.ZargotaI18n&&w.ZargotaI18n.getLocale()==='uk'?uk:ru;}
 function e(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
 function character(){return (w.characters||[]).find(function(c){return String(c.id)===String(current);});}
 function state(){return views[current]||(views[current]={group:'bag',sort:'manual',page:0});}
 // Measure the real list area and actual wrapping of every row, not browser-height bands.
 var gridObserver=null,observedGrid=null;
 function pageSlices(c,list){
  if(!list.length)return [[]];
  var grid=document.querySelector('#char-sheet .zgmi-v2 .zgmi-grid'),heights=[],available=0,gap=0;
  if(grid&&grid.clientWidth&&grid.clientHeight){
   available=grid.clientHeight;gap=parseFloat(getComputedStyle(grid).rowGap)||0;
   // The live-table panel is shorter than a phone. Fit three ordinary rows
   // without reducing text or changing the character portrait.
   if(grid.closest('.zg-gm-sheet-host')){state().fitArt=Math.max(56,Math.min(72,Math.floor(available/3)-9));grid.closest('.zgmi-v2').style.setProperty('--zgmi-fit-art',state().fitArt+'px');}
   var probe=document.createElement('div');probe.className='zgmi-grid';probe.setAttribute('aria-hidden','true');probe.inert=true;
   probe.style.cssText='position:absolute!important;left:0;top:0;visibility:hidden!important;pointer-events:none;width:'+grid.clientWidth+'px;height:auto!important;max-height:none!important;overflow:visible!important;flex:none!important';
   // Artwork has a fixed slot; do not request off-page images just to measure text.
   probe.innerHTML=list.map(function(row){return card(c,row);}).join('').replace(/<img\b[^>]*>/gi,'');
   grid.parentElement.appendChild(probe);
   // clientHeight and offsetHeight both use layout pixels, independent of sheet zoom.
   heights=Array.from(probe.children,function(row){return row.offsetHeight;});probe.remove();
  }
  // Initial markup is measured again before paint once the inventory has been mounted.
  if(!available||heights.some(function(h){return !h;})){available=4;heights=list.map(function(){return 1;});gap=0;}
  var pages=[],page=[],used=0;
  list.forEach(function(row,i){var height=heights[i]+(page.length?gap:0);if(page.length&&used+height>available+.5){pages.push(page);page=[];used=0;height=heights[i];}page.push(row);used+=height;});
  if(page.length)pages.push(page);
  return pages;
 }
 function observeGrid(){var grid=document.querySelector('#char-sheet .zgmi-v2 .zgmi-grid');if(!w.ResizeObserver||grid===observedGrid)return;if(gridObserver)gridObserver.disconnect();observedGrid=grid;if(grid){gridObserver=new ResizeObserver(function(){refresh();});gridObserver.observe(grid);}}

 function primaryProperty(c,row){var stats=itemStats(c,row);if(stats.length)return kind(row)==='Броня'?stats[0].replace(/^Броня\s*/,''):stats[0];return label(c,row,row.item.effectText||'').replace(/^(?:Короткое действие|Коротка дія|Коротку дію)\s*[·:]\s*/iu,'');}
 function displayRow(row){var model=w.ZargotaItemDetailContent;if(!model)return row;return Object.assign({},row,{item:model.resolve(row.item,typeof w.loadShopItems==='function'?w.loadShopItems():[],row.catalog?null:character())});}
 function kind(row){return w.ZargotaItemDetailContent?w.ZargotaItemDetailContent.kind(row.item,t('ru','uk')):categoryName(categoryOf(row.item));}
 function itemStats(c,row){return w.ZargotaItemDetailContent?w.ZargotaItemDetailContent.stats(row.item,t('ru','uk')).map(function(value){return label(c,row,value);}):[];}
 function rich(value){var formatter=w.ZargotaSpellDetailContent,html=formatter?formatter.highlightPersonal(value):e(value);return html.replace(/(раз за сцену|раз на сцену|реакцией|реакцією|короткое действие|коротка дія)/giu,'<span class="zgmi-key">$1</span>');}
 function ruleText(value){return String(value||'').replace(/\\n/g,'\n').split(/\n+/).filter(function(line){return line.trim();}).map(function(line){return '<p>'+rich(line.trim())+'</p>';}).join('');}
 function label(c,row,value){
  if(typeof value!=='string'&&typeof value!=='number')return '';
  var item=row.item,source=item.definitionSnapshot||item,text=String(value);
  if(t('ru','uk')==='uk'){
   var fields=[['name','nameUk'],['description','descriptionUk'],['desc','descUk'],['effectText','effectTextUk'],['effect','effectUk'],['damageType','damageTypeUk'],['range','rangeUk']];
   for(var i=0;i<fields.length;i++)if(value===item[fields[i][0]]&&typeof item[fields[i][1]]==='string'&&item[fields[i][1]].trim())return item[fields[i][1]];
   if(row.catalog||item.definitionId||item.catalogItemId){var payload=w.ZargotaI18nShopUk;if(payload&&payload.reviewedEntryIds&&payload.reviewedEntryIds.indexOf(String(source.id||item.definitionId||item.catalogItemId))>=0)return w.ZargotaI18n.translate(text);}
  }
  return row.armory?w.armoryItemText(item,text):typeof w.characterEntryText==='function'?w.characterEntryText(c,text):text;
 }
 function name(c,row){return label(c,row,row.item.name||row.item.text)||t('Без названия','Без назви');}
 function button(action,title,body,attrs){return '<button type="button" data-zgmi="'+action+'" aria-label="'+e(title)+'" '+(attrs||'')+'>'+body+'</button>';}
 function mark(plus){return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14'+(plus?'M12 5v14':'')+'"/></svg>';}
 function rows(c){
  var out=[];
  ['inventoryItems','equipItems'].forEach(function(field){(c[field]||[]).forEach(function(item,index){if(!item||typeof item!=='object')return;out.push({key:field+'-'+index,field:field,index:index,item:item,equipped:!!item.equipped});});});
  var armory=typeof w.loadArmoryItems==='function'?w.loadArmoryItems(c):[];
  Object.keys(c.arenaEquipSlots||{}).forEach(function(slot){var item=armory.find(function(x){return String(x.id)===String(c.arenaEquipSlots[slot]);});if(item)out.push({key:'armory-'+slot,slot:slot,item:item,armory:true,equipped:true});});
  return out;
 }
 function selected(c){var v=state(),list=rows(c).filter(function(row){return row.equipped===(v.group==='equipment');});if(v.sort==='name')list.sort(function(a,b){return name(c,a).localeCompare(name(c,b),t('ru','uk'));});if(v.sort==='qty')list.sort(function(a,b){return (Number(b.item.qty)||1)-(Number(a.item.qty)||1);});return list;}
 function artSources(row,shopItems){
  var item=row.item,source=String(item.image||item.imageThumb||''),thumb=String(item.imageThumb||item.image||''),icon=String(item.icon||item.iconKey||''),catalog=w.ZargotaItemIcons;
  if(!source&&catalog&&catalog.byKey[icon.replace(/^art:/,'')])source=catalog.pathFor(icon);
  if(!source&&typeof w.loadShopItems==='function'){var shop=(shopItems||w.loadShopItems()).find(function(x){return String(x.id||'')===String(item.definitionId||item.catalogItemId||'')||String(x.name||'').trim().toLowerCase()===String(item.name||'').trim().toLowerCase();});if(shop){source=String(shop.image||shop.imageThumb||'');thumb=String(shop.imageThumb||shop.image||'');}}
  // Infer only an unambiguous noun in legacy names, never descriptions or generic bags.
  if(!source&&catalog){var title=String(item.name||item.text||'').toLowerCase(),rules=[[/посох|staff/,'staff'],[/бурдюк|waterskin/,'waterskin'],[/топор|сокир/,'axe'],[/флакон/,'vial'],[/кинжал|кинджал/,'dagger'],[/свиток|сувій/,'scroll'],[/гр[иі]муар/,'spellbook'],[/картошк|картопл/,'hero-esteros-large-potatoes']];for(var i=0;i<rules.length;i++)if(rules[i][0].test(title)){source=catalog.pathFor(rules[i][1]);break;}}
  var art=catalog?.imageSources?.(source,thumb,item)||{full:source,thumb:thumb||source};
  return {full:art.full,thumb:art.thumb,icon:icon&&!/^art:/.test(icon)?icon:'◇'};
 }
 function art(c,row,full){var sources=artSources(row);if(sources.full){if(full)return '<span class="zgmi-image-stage">'+(sources.thumb!==sources.full?'<img class="zgmi-image-preview" src="'+e(sources.thumb)+'" alt="" aria-hidden="true">':'')+'<img data-zgmi-full src="'+e(sources.full)+'" alt="'+e(name(c,row))+'" decoding="async"></span>';return '<img src="'+e(sources.thumb)+'" alt="'+e(name(c,row))+'" decoding="async">';}return '<span class="zgmi-art-symbol" aria-label="'+e(name(c,row))+'">'+e(sources.icon)+'</span>';}
 function readyArt(){document.querySelectorAll('#zgmi-dialog img[data-zgmi-full]').forEach(function(img){if(img.dataset.readyBound){if(img.complete&&img.naturalWidth){img.classList.add('is-loaded');img.parentElement.classList.add('is-loaded');}return;}img.dataset.readyBound='true';function loaded(){if(!img.isConnected)return;img.classList.add('is-loaded');img.parentElement.classList.add('is-loaded');}function failed(){if(!img.isConnected)return;img.hidden=true;img.parentElement.classList.add('is-failed');if(!img.parentElement.querySelector('.zgmi-image-preview')){var text=document.createElement('span');text.className='zgmi-image-error';text.textContent=t('Изображение недоступно','Зображення недоступне');img.parentElement.appendChild(text);}}img.addEventListener('load',loaded,{once:true});img.addEventListener('error',failed,{once:true});if(img.complete){if(img.naturalWidth)loaded();else failed();}});}
 function detailArt(c,row){return artSources(row).full?button('art',t('Рассмотреть изображение','Роздивитися зображення'),art(c,row,true)+'<span class="zgmi-art-hint">'+t('Рассмотреть','Роздивитися')+' ⤢</span>','class="zgmi-detail-art"'):'<div class="zgmi-detail-art">'+art(c,row)+'</div>';}
 function closeArt(restoreFocus){
  var viewer=document.getElementById('zgmi-art-viewer');if(viewer){viewer.close();viewer.remove();}
  imageView=null;if(restoreFocus&&artReturnFocus&&artReturnFocus.isConnected)artReturnFocus.focus({preventScroll:true});artReturnFocus=null;
 }
 function showArt(){
  var c=character(),row=catalogView&&catalogView.selected?{item:catalogView.selected,catalog:true}:c&&resolveDetail(c);if(!row)return;
  row=displayRow(row);var src=artSources(row).full;if(!src)return;
  closeArt(false);imageView=row;artReturnFocus=document.querySelector('#zgmi-dialog [data-zgmi=art]');
  var viewer=document.createElement('dialog');viewer.id='zgmi-art-viewer';viewer.setAttribute('data-zg-i18n-skip','');viewer.setAttribute('aria-labelledby','zgmi-art-title');
  var caption=w.ZargotaItemDetailContent.artCaption(row.item,t('ru','uk'));
  viewer.innerHTML=button('art-close',t('Закрыть изображение','Закрити зображення'),'<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M6 6L18 18M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>','autofocus')+'<figure><img src="'+e(src)+'" alt="'+e(name(c,row))+'" draggable="false"><figcaption><h2 id="zgmi-art-title">'+e(name(c,row))+'</h2>'+(caption?'<blockquote>«'+e(caption)+'»</blockquote>':'')+'</figcaption></figure>';
  viewer.addEventListener('cancel',function(ev){ev.preventDefault();closeArt(true);});
  viewer.addEventListener('keydown',function(ev){ev.stopPropagation();if(ev.key==='Escape'){ev.preventDefault();closeArt(true);}else if(ev.key==='Tab'){ev.preventDefault();viewer.querySelector('[data-zgmi=art-close]').focus({preventScroll:true});}});
  (w.ZargotaGmTable?.portal()||document.body).appendChild(viewer);if(w.ZargotaGmTable)w.ZargotaGmTable.presentDialog(viewer);else viewer.showModal();
 }
 function card(c,row){var view=displayRow(row),qty=Math.max(1,parseInt(row.item.qty,10)||1),primary=primaryProperty(c,view);return button('item',name(c,view),'<span class="zgmi-art">'+art(c,view)+'</span><span class="zgmi-card-copy"><strong>'+e(name(c,view).replace(/^(?:\p{Extended_Pictographic}|\uFE0F|\s)+/u,''))+'</strong><span class="zgmi-card-meta"><span>'+e(kind(view))+'</span>'+(primary?'<span class="zgmi-card-property">'+rich(primary)+'</span>':'')+'</span>'+(row.equipped?'<span class="zgmi-card-equipped"><i aria-hidden="true">✓</i>'+t('Экипировано','Споряджено')+'</span>':'')+'</span>'+(qty>1?'<span class="zgmi-qty">×'+qty+'</span>':''),'class="zgmi-card" '+(w.ZargotaGmTable?.isOpen()&&!row.armory?'draggable="true" ':'')+'data-key="'+e(row.key)+'"');}
 function markup(c){
  const shopLabel=t('Лавка','Крамниця');
  var v=state(),list=selected(c),pages=pageSlices(c,list),count=pages.length;v.page=Math.min(v.page,count-1);
  var cards=pages[v.page].map(function(row){return card(c,row);});
  if(!cards.length)cards.push(button('add',t('Добавить предмет','Додати предмет'),mark(true)+'<span>'+t('Добавить предмет','Додати предмет')+'</span>','class="zgmi-card zgmi-add"'));
  return '<section class="zgmi-sheet zgmi-v2" style="--zgmi-fit-art:'+ (v.fitArt||72) +'px" data-zg-i18n-skip><header class="zgmi-toolbar">'+button('back',t('Назад к персонажам','Назад до персонажів'),'‹')+'<h1>'+t('Инвентарь','Інвентар')+'</h1>'+button('add',t('Добавить предмет','Додати предмет'),mark(true))+button('menu',t('Действия инвентаря','Дії інвентарю'),'⋯','aria-expanded="false"')+'</header>'+
   '<div class="zgmi-wallet">'+currencies.map(function(x){var value=Math.max(0,parseInt((c.coins||{})[x[0]],10)||0);return button('coin',t(x[3],x[4])+': '+value,w.zgCoinIconHtml(x[1],24)+'<span>'+x[2]+'</span><b>'+value+'</b>','data-coin="'+x[0]+'"');}).join('')+'</div>'+
   '<nav class="zgmi-groups" aria-label="'+t('Разделы инвентаря','Розділи інвентарю')+'">'+[['bag',t('Сумка','Сумка')],['equipment',t('Снаряжение','Спорядження')]].map(function(x){return button('group',x[1],x[1],'data-group="'+x[0]+'" aria-pressed="'+(v.group===x[0])+'"');}).join('')+'</nav>'+
   '<div class="zgmi-tools"><span>'+(v.group==='bag'?(c.inventoryItems||[]).length+' / 20 '+t('мест','місць'):t('Предметов: ','Предметів: ')+list.length)+'</span><label><span class="zgmi-sr">'+t('Сортировка','Сортування')+'</span><select data-zgmi-sort aria-label="'+t('Сортировка','Сортування')+'">'+[['manual',t('По добавлению','За додаванням')],['name',t('По названию','За назвою')],['qty',t('По количеству','За кількістю')]].map(function(x){return '<option value="'+x[0]+'"'+(v.sort===x[0]?' selected':'')+'>'+x[1]+'</option>';}).join('')+'</select></label></div>'+
   '<div class="zgmi-grid" aria-label="'+t('Предметы','Предмети')+'">'+cards.join('')+'</div>'+
   '<footer class="zgmi-footer">'+button('prev',t('Предыдущие предметы','Попередні предмети'),'‹',v.page?'':'disabled style="visibility:hidden"')+'<div>'+button('storefront',shopLabel,shopLabel+' ›')+(count>1?'<small aria-live="polite">'+(v.page+1)+' / '+count+'</small>':'')+'</div>'+button('next',t('Следующие предметы','Наступні предмети'),'›',v.page<count-1?'':'disabled style="visibility:hidden"')+'</footer></section>';
 }
 function render(c){if(String(current)!==String(c.id))close(true);current=c.id;refresh(c.id);return markup(c);}
 function refresh(id){if(id!=null&&String(id)!==String(current))return;cancelAnimationFrame(frame);frame=requestAnimationFrame(function(){if(!document.body.classList.contains('zg-inventory-view'))return;var c=character(),root=document.querySelector('.zgmi-v2');if(!c||!root)return;w.ZargotaMobileSheet.updateMarkup(root.parentElement,markup(c));observeGrid();if(pageDirection){var grid=document.querySelector('.zgmi-grid');if(!w.matchMedia('(prefers-reduced-motion: reduce)').matches&&grid&&grid.animate)grid.animate([{opacity:.35,transform:'translateX('+(pageDirection*22)+'px)'},{opacity:1,transform:'translateX(0)'}],{duration:210,easing:'cubic-bezier(.2,.7,.2,1)'});pageDirection=0;}if(detail&&!itemDraft&&!catalogView&&!imageView)updateDetail();});}
 function close(force){if((catalogView&&catalogView.saving||usePending)&&!force)return;closeArt(false);document.getElementById('zgmi-dialog')?.remove();detail=null;coinDraft=null;quantityDraft=null;itemDraft=null;catalogView=null;imageView=null;gesture=null;useError='';document.querySelector('.zgmi-menu')?.remove();if(returnFocus&&returnFocus.isConnected)returnFocus.focus({preventScroll:true});returnFocus=null;}
 function active(on){if(!on){closeItemContext();cancelAnimationFrame(frame);if(gridObserver)gridObserver.disconnect();observedGrid=null;close(true);document.querySelector('.zgmi-menu')?.remove();}}
 function sameItem(a,b){return a===b||a&&b&&(a.itemId&&b.itemId?String(a.itemId)===String(b.itemId):!a.itemId&&!b.itemId&&a.id!=null&&b.id!=null&&String(a.id)===String(b.id));}
 function resolveDetail(c){if(!detail)return null;var found=rows(c).find(function(row){return detail.armory?row.armory&&row.slot===detail.slot&&String(row.item.id)===String(detail.item.id):row.field===detail.field&&sameItem(row.item,detail.item);});if(found)detail=found;return found;}
 function present(title,content){var el=document.getElementById('zgmi-dialog');if(!el){el=document.createElement('div');el.id='zgmi-dialog';el.setAttribute('data-zg-i18n-skip','');el.innerHTML='<section role="dialog" aria-modal="true"></section>';el.addEventListener('click',function(ev){if(ev.target===el&&!itemDraft)close();});(w.ZargotaGmTable?.portal()||document.body).appendChild(el);}el.firstElementChild.setAttribute('aria-label',title);w.ZargotaMobileSheet.updateMarkup(el.firstElementChild,content);readyArt();}
 function equipmentAction(row){return row.equipped||row.armory||row.field==='equipItems'||!!(w.ZargotaItemDetailContent&&w.ZargotaItemDetailContent.canEquip(displayRow(row).item));}
 function useAction(row){return row.field==='inventoryItems'&&w.ZargotaItemDetailContent&&w.ZargotaItemDetailContent.useMode(displayRow(row).item)==='unit';}
 function quantityButton(row){return button('quantity',t('Изменить количество','Змінити кількість'),'<span>'+(row.equipped?t('Количество','Кількість'):t('В сумке','У сумці'))+'</span><b>× '+Math.max(1,parseInt(row.item.qty,10)||1)+'</b>','class="zgmi-quantity-link"');}
 function rarityInfo(item){
  var key=String(item.rarity||'common').toLowerCase();key=({legendary:'legend','very-rare':'epic',very_rare:'epic'})[key]||key;
  var definitions={common:['Простое','Просте','#8a7a5e'],uncommon:['Добротное','Добротне','#6fcb83'],rare:['Редкое','Рідкісне','#7a9ae0'],epic:['Реликтовое','Реліктове','#a07fd4'],legend:['Легендарное','Легендарне','#e8c060']};
  if(!definitions[key])key='common';var entry=definitions[key],shop=w.SHOP_RARITY?.find(function(r){return r.key===key;}),color=shop?.color||entry[2];
  if(!/^#[0-9a-f]{6}$/i.test(color))color=entry[2];
  return {key:key,label:t(entry[0],entry[1]),rgb:[1,3,5].map(function(i){return parseInt(color.slice(i,i+2),16);}).join(',')};
 }
 function itemPage(c,row,inlineQuantity){
  var view=displayRow(row),item=view.item,description=label(c,view,item.description||''),effect=label(c,view,item.effectText||''),stats=itemStats(c,view),type=kind(view),rarity=rarityInfo(item);
  if(item.handsRequired>0)type+=' · '+(item.handsRequired===1?t('1 рука','1 рука'):t('2 руки','2 руки'));
  return '<div class="zgmi-detail-scroll zgmi-detail-page" data-rarity="'+e(rarity.key)+'" style="--zgmi-rarity:'+rarity.rgb+'">'+detailArt(c,view)+'<div class="zgmi-detail-heading"><span class="zgmi-rarity">'+e(rarity.label)+'</span><h2>'+e(name(c,view))+'</h2><div class="zgmi-detail-meta"><div class="zgmi-detail-kind">'+e(type)+(row.equipped?' <span class="zgmi-equipped">· '+t('Экипировано','Споряджено')+'</span>':'')+'</div>'+(inlineQuantity?quantityButton(row):'')+'</div></div>'+(stats.length?'<div class="zgmi-item-stats">'+stats.map(function(text){return '<span>'+rich(text)+'</span>';}).join('')+'</div>':'')+(effect?'<section class="zgmi-item-section"><h3>'+t('Свойства','Властивості')+'</h3><div class="zgmi-item-effect">'+ruleText(effect)+'</div></section>':'')+(description&&description!==effect?'<section class="zgmi-item-section zgmi-description-section"><h3>'+t('Описание','Опис')+'</h3><div class="zgmi-description">'+ruleText(description)+'</div></section>':'')+(!description&&!effect?'<p class="zgmi-description zgmi-empty-description">'+t('Описание пока не добавлено.','Опис ще не додано.')+'</p>':'')+'</div>';
 }
 function detailHTML(c,row){
  var equipLabel=row.equipped?t('Снять','Зняти'):t('Экипировать','Спорядити');
  var action=equipmentAction(row)?button('equip',equipLabel,equipLabel,'class="zgmi-primary-action"'):useAction(row)?button('use',t('Использовать','Використати'),t('Использовать','Використати'),'class="zgmi-primary-action"'):'';
  return '<header class="zgmi-detail-toolbar">'+button('detail-menu',t('Действия предмета','Дії предмета'),w.ZargotaMobileSheet.settingsIcon(),'aria-expanded="false"')+button('close',t('Закрыть','Закрити'),'×')+'</header>' +itemPage(c,row,!action&&row.field==='inventoryItems')+chargeControls(c,row)+'<p class="zgmi-use-error" role="alert">'+e(useError)+'</p>'+(action?'<footer class="zgmi-item-actions">'+action+(row.field==='inventoryItems'?quantityButton(row):'')+'</footer>':'');
 }
 // Legacy armory definitions are shared; their spent uses belong to the sheet.
 var legacyChargeLimits={imo64qkapzvd:3,imrxomcjft6f:1,imrxqcnk19m7:1};
 function chargeState(c,row){
  var item=row.item;
  if(row.armory){
   var max=legacyChargeLimits[item.id],key='armory-'+item.id;
   if(!Number.isInteger(max))return null;
   return {key:key,max:max,left:Math.max(0,max-Math.max(0,Number(c.abilityUsage?.[key]?.used)||0))};
  }
  if(row.field!=='inventoryItems'||!Number.isInteger(item.maxCharges)||item.maxCharges<1||
     !Number.isInteger(item.charges)||item.charges<0||item.charges>item.maxCharges||useAction(row))return null;
  return {max:item.maxCharges,left:item.charges};
 }
 function chargeControls(c,row){
  var state=chargeState(c,row);
  if(!state)return '';
  return '<div class="zgmi-quantity" role="group" aria-label="'+t('Заряды','Заряди')+'">'+
    button('charge-minus',t('Потратить заряд','Витратити заряд'),mark(false),usePending||!state.left?'disabled':'')+
    '<span aria-live="polite">'+t('Заряды','Заряди')+' <b>'+state.left+' / '+state.max+'</b></span>'+
    button('charge-plus',t('Восстановить заряд','Відновити заряд'),mark(true),usePending||state.left===state.max?'disabled':'')+'</div>';
 }
 async function changeCharge(delta){
  var c=character(),row=c&&resolveDetail(c),state=row&&chargeState(c,row);
  if(usePending||!state)return;
  var item=row.item,next=state.left+delta,oldUsage;
  if(next<0||next>state.max)return;
  usePending=true;useError='';
  if(state.key){
   c.abilityUsage=c.abilityUsage||{};
   oldUsage=c.abilityUsage[state.key];
   c.abilityUsage[state.key]=Object.assign({},oldUsage,{max:state.max,used:state.max-next});
  }else item.charges=next;
  updateDetail();
  try{
   var saved=await w.saveChars({reason:'inventory-charge'});
   if(!saved||saved.ok===false)throw Error();
  }catch(_){
   var owner=(w.characters||[]).find(x=>String(x.id)===String(c.id))||c;
   if(state.key){
    if(owner.abilityUsage?.[state.key]?.used===state.max-next){
     if(oldUsage)owner.abilityUsage[state.key]=oldUsage;
     else delete owner.abilityUsage[state.key];
    }
   }else{
    var live=owner.inventoryItems.find(x=>sameItem(x,item));
    if(live&&live.charges===next)live.charges=state.left;
   }
   if(detail&&sameItem(detail.item,item))useError=t('Не удалось сохранить заряд.','Не вдалося зберегти заряд.');
  }finally{
   usePending=false;if(detail&&sameItem(detail.item,item))updateDetail();refresh(c.id);
  }
 }
 function quantityHTML(c,row){return '<header><h2>'+t('Количество','Кількість')+'</h2>'+button('quantity-cancel',t('Вернуться к предмету','Повернутися до предмета'),'×')+'</header><p class="zgmi-quantity-name">'+e(name(c,row))+'</p><div class="zgmi-quantity zgmi-quantity-editor">'+button('minus',t('Уменьшить количество','Зменшити кількість'),mark(false),quantityDraft>1?'':'disabled')+'<strong aria-live="polite">'+quantityDraft+'</strong>'+button('plus',t('Увеличить количество','Збільшити кількість'),mark(true))+'</div><div class="zgmi-dialog-actions">'+button('quantity-cancel',t('Отмена','Скасувати'),t('Отмена','Скасувати'))+button('quantity-save',t('Сохранить','Зберегти'),t('Сохранить','Зберегти'))+'</div>';}
 function updateDetail(){var c=character(),row=c&&resolveDetail(c);if(!row){close();return;}present(name(c,row),quantityDraft===null?detailHTML(c,row):quantityHTML(c,row));var panel=document.querySelector('#zgmi-dialog>section'),mode=quantityDraft===null?'item':'quantity';panel.dataset.view=mode;}
 function open(row,source){close();detail=row;returnFocus=source;updateDetail();document.querySelector('#zgmi-dialog [data-zgmi=close]')?.focus({preventScroll:true});}
 async function useItem(){
  var c=character(),row=c&&resolveDetail(c);if(usePending||!row||!useAction(row))return;
  var item=row.item,qty=Math.max(1,parseInt(item.qty,10)||1),index=row.index;usePending=true;useError='';
  if(qty>1)item.qty=qty-1;else c.inventoryItems.splice(index,1);
  var panel=document.querySelector('#zgmi-dialog>section');if(panel){panel.setAttribute('aria-busy','true');panel.querySelectorAll('button').forEach(function(el){el.disabled=true;});}
  var result;try{result=await w.saveChars({reason:'inventory-use'});}catch(error){result={ok:false};}usePending=false;
  var liveCharacter=(w.characters||[]).find(function(x){return String(x.id)===String(c.id);})||c;
  var stored=(liveCharacter.inventoryItems||[]).find(function(x){return sameItem(x,item);});
  var ownsDetail=detail&&String(current)===String(c.id)&&sameItem(detail.item,item);
  if(!result||result.ok===false){
   if(qty>1&&stored&&stored.qty===qty-1)stored.qty=qty;
   else if(qty===1&&!stored)liveCharacter.inventoryItems.splice(Math.min(index,liveCharacter.inventoryItems.length),0,item);
   if(ownsDetail){useError=t('Не удалось сохранить использование. Предмет остался в сумке.','Не вдалося зберегти використання. Предмет залишився в сумці.');updateDetail();}
  }else if(ownsDetail){if(qty===1)close(true);else updateDetail();}
  var live=document.querySelector('#zgmi-dialog>section');if(live)live.removeAttribute('aria-busy');refresh(c.id);
 }
 function coinHTML(){var x=currencies.find(function(x){return x[0]===coinDraft.key;});return '<header><h2>'+t(x[3],x[4])+'</h2>'+button('close',t('Закрыть','Закрити'),'×')+'</header><div class="zgmi-coin-art">'+w.zgCoinIconHtml(x[1],64)+'</div><div class="zgmi-quantity">'+button('coin-minus',t('Уменьшить','Зменшити'),mark(false),coinDraft.value?'':'disabled')+'<strong aria-live="polite">'+coinDraft.value+'</strong>'+button('coin-plus',t('Увеличить','Збільшити'),mark(true))+'</div><div class="zgmi-coin-steps">'+[1,10,100].map(function(n){return button('coin-step',t('Шаг ','Крок ')+n,'±'+n,'data-step="'+n+'" aria-pressed="'+(coinDraft.step===n)+'"');}).join('')+'</div><div class="zgmi-dialog-actions">'+button('close',t('Отмена','Скасувати'),t('Отмена','Скасувати'))+button('coin-save',t('Сохранить','Зберегти'),t('Сохранить','Зберегти'))+'</div>';}
 function showCoin(){var x=currencies.find(function(x){return x[0]===coinDraft.key;});present(t(x[3],x[4]),coinHTML());}
 function menu(source,isDetail){
  var old=document.querySelector('.zgmi-menu');if(old){old.remove();source.setAttribute('aria-expanded','false');return;}
  var row=isDetail&&resolveDetail(character()),el=document.createElement('div');el.className='zgmi-menu';el.setAttribute('data-zg-i18n-skip','');
  el.innerHTML=row?(row.armory?button('shop',t('Выбрать из товаров','Вибрати з товарів'),t('Выбрать из товаров','Вибрати з товарів')):button('edit',t('Редактировать','Редагувати'),t('Редактировать','Редагувати')))+(!equipmentAction(row)&&!useAction(row)&&!row.item.category&&!row.item.cat?button('equip',t('Экипировать','Спорядити'),t('Экипировать','Спорядити')):'')+(!row.armory?button('remove',t('Удалить','Видалити'),t('Удалить','Видалити')):''):button('add',t('Добавить предмет','Додати предмет'),t('Добавить предмет','Додати предмет'))+button('shop',t('Выбрать из товаров','Вибрати з товарів'),t('Из товаров','З товарів'));
  source.parentElement.appendChild(el);source.setAttribute('aria-expanded','true');
 }
 function changePage(delta){var c=character();if(!c||document.getElementById('zgmi-dialog'))return;var v=state(),next=Math.max(0,Math.min(pageSlices(c,selected(c)).length-1,v.page+delta));if(next===v.page||next<0)return;v.page=next;pageDirection=delta;refresh();}
 function add(source){if(w.ZargotaLiveShop?.openPlayer(current))return;close();returnFocus=source;present(t('Добавить предмет','Додати предмет'),'<header><h2>'+t('Добавить предмет','Додати предмет')+'</h2>'+button('close',t('Закрыть','Закрити'),'×')+'</header><div class="zgmi-add-choices">'+button('shop',t('Из товаров','З товарів'),'<b>'+t('Из товаров','З товарів')+'</b><span>'+t('Выбрать предмет из каталога','Вибрати предмет із каталогу')+'</span><i aria-hidden="true">›</i>')+button('create',t('Создать предмет','Створити предмет'),'<b>'+t('Создать предмет','Створити предмет')+'</b><span>'+t('Название, описание и изображение','Назва, опис та зображення')+'</span><i aria-hidden="true">+</i>')+'</div>');}
 function categoryOf(item){var key=String(item.cat||item.category||'other');return ['weapon','armor','potion','food','magic','tool','mount','property','service','material','contraband'].indexOf(key)>=0?key:({shield:'armor',accessory:'armor',artifact:'magic',consumable:'potion',equipment:'tool'}[key]||'other');}
 function categoryName(key){var names={weapon:['Оружие','Зброя'],armor:['Броня и одежда','Броня й одяг'],potion:['Зелья','Зілля'],food:['Еда и быт','Їжа й побут'],magic:['Магическое','Магічне'],tool:['Инструменты','Інструменти'],mount:['Транспорт','Транспорт'],property:['Жильё','Житло'],service:['Услуги','Послуги'],material:['Материалы','Матеріали'],contraband:['Подпольное','Підпільне'],other:['Разное','Різне']};var pair=names[key]||names.other;return t(pair[0],pair[1]);}
 function catalogItems(){return (typeof w.loadShopItems==='function'?w.loadShopItems():[]).filter(function(item){return item&&item.id&&!(item.tags||[]).includes('non-inventory');});}
 function openCatalog(source){if(w.ZargotaLiveShop?.openPlayer(current))return;close();returnFocus=source;catalogView={items:catalogItems(),query:'',category:'',page:0,selected:null,qty:1,saving:false};showCatalog();}
 function showCatalog(){if(!catalogView)return;var categories=[];catalogView.items.forEach(function(item){var key=categoryOf(item);if(categories.indexOf(key)<0)categories.push(key);});present(t('Из товаров','З товарів'),'<header>'+button('close',t('Назад к инвентарю','Назад до інвентарю'),'‹')+'<h2>'+t('Из товаров','З товарів')+'</h2>'+button('close',t('Закрыть','Закрити'),'×')+'</header><div class="zgmi-catalog-tools"><label class="zgmi-catalog-search"><span aria-hidden="true">⌕</span><input type="search" data-zgmi-search autocomplete="off" value="'+e(catalogView.query)+'" placeholder="'+t('Название предмета…','Назва предмета…')+'" aria-label="'+t('Поиск товаров','Пошук товарів')+'"></label><select data-zgmi-category aria-label="'+t('Категория','Категорія')+'"><option value="">'+t('Все категории','Усі категорії')+'</option>'+categories.map(function(key){return '<option value="'+key+'"'+(catalogView.category===key?' selected':'')+'>'+categoryName(key)+'</option>';}).join('')+'</select></div><div class="zgmi-catalog-scroll"><div class="zgmi-catalog-results"></div></div><footer class="zgmi-catalog-footer"></footer>');document.querySelector('#zgmi-dialog>section').dataset.view='catalog';updateCatalogResults();}
 function updateCatalogResults(){if(!catalogView||catalogView.selected)return;var c=character(),v=catalogView,query=v.query.trim().toLocaleLowerCase(),list=v.items.filter(function(item){var row={item:item,catalog:true};return (!v.category||categoryOf(item)===v.category)&&(!query||[item.name,item.nameUk,name(c,row),label(c,row,item.desc||item.description||'')].join(' ').toLocaleLowerCase().includes(query));}),pages=Math.max(1,Math.ceil(list.length/6));v.page=Math.max(0,Math.min(pages-1,v.page));var host=document.querySelector('.zgmi-catalog-results');if(!host)return;host.innerHTML=list.length?'<div class="zgmi-catalog-grid">'+list.slice(v.page*6,v.page*6+6).map(function(item){var row={item:item,catalog:true};return button('catalog-item',name(c,row),'<span class="zgmi-art">'+art(c,row)+'</span><strong>'+e(name(c,row))+'</strong><small>'+categoryName(categoryOf(item))+'</small>','data-id="'+e(item.id)+'" class="zgmi-card"');}).join('')+'</div>':'<p class="zgmi-catalog-empty">'+t('Ничего не найдено. Попробуйте другое название или категорию.','Нічого не знайдено. Спробуйте іншу назву або категорію.')+'</p>';document.querySelector('.zgmi-catalog-footer').innerHTML=button('catalog-prev',t('Предыдущие товары','Попередні товари'),'‹',v.page?'':'disabled')+'<div><b>'+t('Найдено: ','Знайдено: ')+list.length+'</b><span>'+(v.page+1)+' / '+pages+'</span></div>'+button('catalog-next',t('Следующие товары','Наступні товари'),'›',v.page<pages-1?'':'disabled');document.querySelector('.zgmi-catalog-scroll').scrollTop=0;}
 function showCatalogItem(){var v=catalogView,c=character();if(!v||!v.selected||!c)return;var row={item:v.selected,catalog:true};present(name(c,row),'<header class="zgmi-detail-toolbar">'+button('catalog-back',t('К товарам','До товарів'),'‹')+button('close',t('Закрыть','Закрити'),'×')+'</header>'+itemPage(c,row)+'<div class="zgmi-catalog-quantity"><span>'+t('Количество','Кількість')+'</span>'+button('catalog-minus',t('Уменьшить количество','Зменшити кількість'),mark(false))+'<output aria-live="polite">'+v.qty+'</output>'+button('catalog-plus',t('Увеличить количество','Збільшити кількість'),mark(true))+'</div><p class="zgmi-catalog-error" role="alert"></p><footer class="zgmi-item-actions">'+button('catalog-save',t('Добавить в сумку','Додати в сумку'),t('Добавить в сумку','Додати в сумку'),'class="zgmi-primary-action"')+'</footer>');document.querySelector('#zgmi-dialog>section').dataset.view='catalog-item';}
 async function saveCatalogItem(){var v=catalogView,c=character();if(!v||!v.selected||!c||v.saving)return;var source=JSON.parse(JSON.stringify(v.selected)),economy=w.ZargotaItemEconomy,id='zg-item-'+Date.now()+'-'+Math.random().toString(36).slice(2,9),snapshot=economy&&economy.definitionToInventorySnapshot?economy.definitionToInventorySnapshot(source,id,v.qty):{},item=Object.assign({},source,snapshot,{itemId:id,catalogItemId:String(source.id),qty:v.qty,equipped:false});item.description=source.description||source.desc||'';item.image=source.image||'';item.imageThumb=source.imageThumb||'';item.preferredSlot=source.preferredSlot||source.slot||'';delete item.slot;if(!Array.isArray(c.inventoryItems))c.inventoryItems=[];c.inventoryItems.push(item);v.saving=true;var panel=document.querySelector('#zgmi-dialog>section');panel.setAttribute('aria-busy','true');panel.querySelectorAll('button').forEach(function(el){el.disabled=true;});document.querySelector('.zgmi-catalog-error').textContent='';var result;try{result=await w.saveChars({reason:'inventory-add'});}catch(error){result={ok:false};}v.saving=false;if(!result||result.ok===false){var index=(c.inventoryItems||[]).findIndex(function(x){return x===item||x.itemId===id;});if(index>=0)c.inventoryItems.splice(index,1);if(catalogView===v){panel.removeAttribute('aria-busy');panel.querySelectorAll('button').forEach(function(el){el.disabled=false;});document.querySelector('.zgmi-catalog-error').textContent=t('Не удалось сохранить. Предмет не добавлен — попробуйте ещё раз.','Не вдалося зберегти. Предмет не додано — спробуйте ще раз.');}refresh(c.id);return;}if(catalogView===v&&String(current)===String(c.id)){state().group='bag';state().sort='manual';state().page=Math.max(0,pageSlices(c,selected(c)).length-1);close();}refresh(c.id);if(w.zgVttRefreshDrawer)w.zgVttRefreshDrawer();}
 function formError(message){var el=document.querySelector('.zgmi-form-error');if(el)el.textContent=message;}
 function formHTML(){var d=itemDraft,row={item:d};return '<header><h2>'+t(d.original?'Редактировать предмет':'Новый предмет',d.original?'Редагувати предмет':'Новий предмет')+'</h2>'+button('form-cancel',t('Закрыть','Закрити'),'×')+'</header><div class="zgmi-form-scroll"><div class="zgmi-form-visual"><div class="zgmi-form-preview">'+art(character(),row)+'</div><div><label class="zgmi-file-button">'+t('Выбрать изображение','Вибрати зображення')+'<input type="file" data-zgmi-image accept="image/png,image/jpeg,image/webp"></label>'+button('form-icons',t('Выбрать значок','Вибрати значок'),t('Или значок','Або значок'),'aria-expanded="false"')+'</div></div><div class="zgmi-icon-options" hidden>'+[['potion','Зелье','Зілля'],['sword','Меч','Меч'],['shield','Щит','Щит'],['cloak','Плащ','Плащ'],['spellbook','Книга','Книга'],['scroll','Свиток','Сувій'],['herbs','Травы','Трави'],['toolkit','Инструменты','Інструменти'],['backpack','Рюкзак','Рюкзак']].map(function(x){return button('form-icon',t(x[1],x[2]),'<img src="images/ui/item-icons/'+x[0]+'.png" alt="">','data-icon="'+x[0]+'"');}).join('')+'</div><label class="zgmi-field">'+t('Название','Назва')+'<input data-zgmi-field="name" value="'+e(d.name)+'" maxlength="180" autocomplete="off" enterkeyhint="next"></label><label class="zgmi-field">'+t('Описание','Опис')+'<textarea data-zgmi-field="description" rows="3" maxlength="12000">'+e(d.description)+'</textarea></label><div class="zgmi-form-quantity"><span>'+t('Количество','Кількість')+'</span>'+button('form-minus',t('Уменьшить количество','Зменшити кількість'),mark(false))+'<output aria-live="polite">'+d.qty+'</output>'+button('form-plus',t('Увеличить количество','Збільшити кількість'),mark(true))+'</div><label class="zgmi-form-equip"><input type="checkbox" data-zgmi-field="equipped"'+(d.equipped?' checked':'')+'>'+t('Экипировано','Споряджено')+'</label><p class="zgmi-form-error" role="alert"></p></div><div class="zgmi-dialog-actions">'+button('form-cancel',t('Отмена','Скасувати'),t('Отмена','Скасувати'))+button('form-save',t('Сохранить','Зберегти'),t('Сохранить','Зберегти'))+'</div>';}
 function editForm(row){var item=row?row.item:{};itemDraft={original:row||null,name:String(item.name||item.text||''),description:String(item.description||item.desc||''),qty:Math.max(1,parseInt(item.qty,10)||1),equipped:row?row.equipped:state().group==='equipment',icon:String(item.icon||item.iconKey||'◇'),image:item.image||'',imageThumb:item.imageThumb||'',artChanged:false,loading:false};present(t('Предмет','Предмет'),formHTML());document.querySelector('#zgmi-dialog>section').dataset.view='form';}
 function previewDraft(){var el=document.querySelector('.zgmi-form-preview');if(el&&itemDraft)el.innerHTML=art(character(),{item:itemDraft});}
 function cancelForm(){if(itemDraft&&itemDraft.saving)return;itemDraft=null;if(detail)updateDetail();else close();}
 async function saveForm(){
  var d=itemDraft,c=character();if(!d||!c||d.saving)return;
  if(d.loading){formError(t('Изображение ещё загружается.','Зображення ще завантажується.'));return;}
  if(!d.name.trim()){formError(t('Добавьте название предмета.','Додайте назву предмета.'));document.querySelector('[data-zgmi-field=name]').focus();return;}
  var item=d.original&&resolveDetail(c);if(d.original&&!item){formError(t('Предмет изменился. Откройте его снова.','Предмет змінився. Відкрийте його знову.'));return;}
  var hpBefore=c.hpCur,target=item?item.item:{},field=item?item.field:'inventoryItems',changed=['name','description','qty','equipped'],before={},written={};
  if(item&&item.field==='equipItems')changed.push('text');if(d.artChanged||!item)changed=changed.concat(['icon','image','imageThumb']);
  changed.forEach(function(key){before[key]={exists:Object.prototype.hasOwnProperty.call(target,key),value:target[key]};});
  target.name=d.name.trim();target.description=d.description;target.qty=d.qty;target.equipped=d.equipped;if(item&&item.field==='equipItems')target.text=target.name;
  if(d.artChanged||!item){target.icon=d.icon;if(d.image)target.image=d.image;else delete target.image;if(d.imageThumb)target.imageThumb=d.imageThumb;else delete target.imageThumb;}
  changed.forEach(function(key){written[key]=target[key];});if(!item){if(!Array.isArray(c.inventoryItems))c.inventoryItems=[];c.inventoryItems.push(target);}
  d.saving=true;var panel=document.querySelector('#zgmi-dialog>section');if(panel){panel.setAttribute('aria-busy','true');panel.querySelectorAll('button,input,textarea').forEach(function(el){el.disabled=true;});}formError('');
  var saved,hpDuring=c.hpCur;try{var operation=w.saveChars({reason:item?'inventory-update':'inventory-add'});hpDuring=c.hpCur;saved=await operation;}catch(error){saved={ok:false};}d.saving=false;
  if(!saved||saved.ok===false){
   var stored=(c[field]||[]).find(function(x){return x===target||target.itemId&&x.itemId===target.itemId;});
   if(!item){var idx=(c[field]||[]).indexOf(stored);if(idx>=0)c[field].splice(idx,1);}else if(stored)changed.forEach(function(key){if(stored[key]!==written[key])return;if(before[key].exists)stored[key]=before[key].value;else delete stored[key];});
   var liveHp=c.hpCur,restoreHp=liveHp===hpDuring?hpBefore:liveHp;if(w.applyCharacterEquipmentBonuses)w.applyCharacterEquipmentBonuses(c);c.hpCur=Math.max(0,Math.min(c.hpMax,parseInt(restoreHp,10)||0));
   if(itemDraft===d){panel.removeAttribute('aria-busy');panel.querySelectorAll('button,input,textarea').forEach(function(el){el.disabled=false;});formError(t('Не удалось сохранить. Ваши изменения остались здесь — попробуйте ещё раз.','Не вдалося зберегти. Ваші зміни залишилися тут — спробуйте ще раз.'));}refresh();return;
  }
  if(!item&&String(current)===String(c.id)){state().sort='manual';state().group=d.equipped?'equipment':'bag';state().page=Math.max(0,pageSlices(c,selected(c)).length-1);}
  if(itemDraft===d)close();refresh(c.id);if(w.zgVttRefreshDrawer)w.zgVttRefreshDrawer();
 }
 function loadImage(file){var d=itemDraft;if(!d||!file)return;var request=(d.imageRequest||0)+1;d.imageRequest=request;d.loading=false;if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>8*1024*1024){formError(t('Выберите PNG, JPG или WebP до 8 МБ.','Виберіть PNG, JPG або WebP до 8 МБ.'));return;}d.loading=true;formError(t('Загружаем изображение…','Завантажуємо зображення…'));var reader=new FileReader();function failed(){if(itemDraft===d&&d.imageRequest===request){d.loading=false;formError(t('Не удалось открыть изображение.','Не вдалося відкрити зображення.'));}}reader.onerror=failed;reader.onload=function(){if(itemDraft!==d||d.imageRequest!==request)return;var img=new Image();img.onerror=failed;img.onload=function(){if(itemDraft!==d||d.imageRequest!==request)return;try{var scale=Math.min(1,768/Math.max(img.width,img.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);d.image=canvas.toDataURL(file.type==='image/jpeg'?'image/jpeg':'image/png',.88);d.imageThumb=d.image;d.artChanged=true;d.loading=false;previewDraft();formError('');}catch(err){failed();}};img.src=reader.result;};reader.readAsDataURL(file);}
 function mutate(action){var c=character(),row=c&&resolveDetail(c);if(!row)return;
  if(action==='edit'){editForm(row);return;}
  if(action==='remove'){
   present(t('Удаление предмета','Видалення предмета'),'<header><h2>'+e(name(c,row))+'</h2>'+button('close',t('Закрыть','Закрити'),'×')+'</header><p class="zgmi-confirm">'+t('Удалить этот предмет из листа?','Видалити цей предмет з аркуша?')+'</p><div class="zgmi-dialog-actions">'+button('detail-return',t('Отмена','Скасувати'),t('Отмена','Скасувати'))+button('confirm-remove',t('Удалить','Видалити'),t('Удалить','Видалити'))+'</div>');return;
  }
  if(action==='confirm-remove'){c[row.field].splice(row.index,1);w.saveChars({reason:'inventory-remove'});close();refresh();return;}
  if(action==='equip'){
   if(row.armory){w.releaseCharacterArmorySlot(c,row.slot);w.saveChars({reason:'inventory-equip',sound:'equipmentChange'});w.renderCharSheet();}
   else if(row.field==='equipItems')w.toggleEquip(c.id,row.index);else w.toggleInventoryEquip(c.id,row.index);
   close();refresh();return;
  }
  if(action==='quantity'&&row.field==='inventoryItems'){quantityDraft=Math.max(1,parseInt(row.item.qty,10)||1);updateDetail();document.querySelector('#zgmi-dialog [data-zgmi=plus]')?.focus({preventScroll:true});return;}
  if(action==='quantity-cancel'){quantityDraft=null;updateDetail();document.querySelector('#zgmi-dialog [data-zgmi=quantity]')?.focus({preventScroll:true});return;}
  if(action==='quantity-save'&&quantityDraft!==null&&row.field==='inventoryItems'){var delta=quantityDraft-Math.max(1,parseInt(row.item.qty,10)||1);quantityDraft=null;if(delta)w.charInventoryChangeQty(c.id,row.index,delta);updateDetail();document.querySelector('#zgmi-dialog [data-zgmi=quantity]')?.focus({preventScroll:true});return;}
  if((action==='plus'||action==='minus')&&quantityDraft!==null&&row.field==='inventoryItems'){quantityDraft=Math.max(1,quantityDraft+(action==='plus'?1:-1));updateDetail();}
 }
 document.addEventListener('dragstart',function(ev){
  var card=ev.target.closest('.zg-gm-sheet-host .zgmi-card[draggable="true"]'),c=character();
  if(!card||!c)return;
  var row=rows(c).find(function(r){return r.key===card.dataset.key;});
  if(!row||row.armory||usePending){ev.preventDefault();return;}
  var view=displayRow(row),item=Object.assign({},view.item);
  item.name=item.name||item.text||name(c,view);
  item.id=String(item.definitionId||item.catalogItemId||item.id||row.item.itemId||crypto.randomUUID());
  item.image=artSources(view).full||item.image||'';
  delete item.definitionSnapshot;
  w.ZargotaTableObjects.beginSheetDrag(ev,c.id,{field:row.field,index:row.index,item:structuredClone(row.item)},
   Object.assign(item,{_item:true,label:item.name,labelUk:item.nameUk}),{qty:Math.max(1,Number(row.item.qty)||1)});
 });
 var itemContext=null;
 function closeItemContext(){if(itemContext)itemContext.remove();itemContext=null;}
 document.addEventListener('contextmenu',function(ev){
  var source=ev.target.closest('.zgmi-grid [data-zgmi="item"]'),c=character();if(!source||!c||usePending)return;
  var row=rows(c).find(function(r){return r.key===source.dataset.key;});if(!row||row.armory)return;
  ev.preventDefault();ev.stopPropagation();closeItemContext();
  var snapshot=JSON.stringify(row.item),qty=Math.max(1,parseInt(row.item.qty,10)||1),currency=w.ZargotaItemGrants?.currency(row.item);
  var menu=document.createElement('div');itemContext=menu;menu.id='zgmi-item-context';menu.setAttribute('data-zg-i18n-skip','');menu.setAttribute('role','dialog');menu.setAttribute('aria-label',t('Действия с предметом','Дії з предметом'));
  menu.innerHTML='<strong>'+e(name(c,displayRow(row)))+'</strong>'+(qty>1?'<label>'+t('Количество','Кількість')+'<input type="number" min="1" max="'+qty+'" step="1" value="1" aria-label="'+t('Количество предметов','Кількість предметів')+'"></label>':'')+(currency?'<button type="button" data-wallet>'+t('В кошелёк','До гаманця')+'</button>':'')+'<button type="button" data-remove>'+t('Удалить','Видалити')+'</button><p role="alert"></p>';
  document.body.appendChild(menu);
  menu.style.left=Math.max(8,Math.min(ev.clientX,innerWidth-menu.offsetWidth-8))+'px';menu.style.top=Math.max(8,Math.min(ev.clientY,innerHeight-menu.offsetHeight-8))+'px';
  menu.querySelector('input,button').focus({preventScroll:true});
  menu.addEventListener('click',async function(event){
   var action=event.target.closest('button');if(!action||usePending)return;
   var input=menu.querySelector('input'),amount=input?Number(input.value):1;if(input&&!input.reportValidity())return;
   if(!Number.isInteger(amount)||amount<1||amount>qty)return;
   var live=character(),found=live&&String(live.id)===String(c.id)&&rows(live).find(function(r){return r.field===row.field&&sameItem(r.item,row.item);});
   if(!found||JSON.stringify(found.item)!==snapshot){menu.querySelector('[role=alert]').textContent=t('Предмет изменился. Откройте меню снова.','Предмет змінився. Відкрийте меню знову.');return;}
   var toWallet=action.hasAttribute('data-wallet'),oldCoins=live.coins?JSON.parse(JSON.stringify(live.coins)):undefined,oldItems=live[row.field].slice(),original=found.item;
   if(toWallet&&(!currency||!Number.isSafeInteger((Number(live.coins?.[currency])||0)+amount)))return;
   if(amount===qty)live[row.field].splice(found.index,1);else live[row.field][found.index]=Object.assign({},original,{qty:qty-amount});
   if(toWallet){live.coins=Object.assign({},live.coins);live.coins[currency]=(Number(live.coins[currency])||0)+amount;}
   var afterItems=JSON.stringify(live[row.field]),afterCoins=JSON.stringify(live.coins);usePending=true;menu.querySelectorAll('button,input').forEach(function(el){el.disabled=true;});
   var result;try{result=await w.saveChars({reason:toWallet?'inventory-coins-to-wallet':'inventory-remove',sound:toWallet?'coinChange':''});}catch(_){result={ok:false};}usePending=false;
   if(!result||result.ok===false){
    var latest=(w.characters||[]).find(function(x){return String(x.id)===String(c.id);});
    if(latest&&JSON.stringify(latest[row.field])===afterItems)latest[row.field]=oldItems;
    if(toWallet&&latest&&JSON.stringify(latest.coins)===afterCoins){if(oldCoins)latest.coins=oldCoins;else delete latest.coins;}
    menu.querySelectorAll('button,input').forEach(function(el){el.disabled=false;});menu.querySelector('[role=alert]').textContent=t('Не удалось сохранить. Попробуйте снова.','Не вдалося зберегти. Спробуйте знову.');
   }else closeItemContext();
   refresh(c.id);
  });
 });
 document.addEventListener('pointerdown',function(ev){if(itemContext&&!itemContext.contains(ev.target)&&!usePending)closeItemContext();},true);
 document.addEventListener('keydown',function(ev){if(itemContext&&ev.key==='Escape'&&!usePending){ev.preventDefault();ev.stopImmediatePropagation();closeItemContext();}},true);
 document.addEventListener('scroll',function(ev){if(itemContext&&!itemContext.contains(ev.target)&&!usePending)closeItemContext();},true);
 w.addEventListener('resize',closeItemContext);w.addEventListener('blur',closeItemContext);
 w.addEventListener('zargota:persistent-auth-change',closeItemContext);
 document.addEventListener('zargota:localechange',closeItemContext);
 document.addEventListener('click',function(ev){var b=ev.target.closest('[data-zgmi]');if(!b){if(!ev.target.closest('.zgmi-menu'))document.querySelector('.zgmi-menu')?.remove();return;}var a=b.dataset.zgmi,c=character();if(!c||usePending||catalogView&&catalogView.saving)return;
  if(a!=='menu'&&a!=='detail-menu'){document.querySelector('.zgmi-menu')?.remove();document.querySelectorAll('[data-zgmi][aria-expanded=true]').forEach(function(el){el.setAttribute('aria-expanded','false');});}
  if(a==='back')w.zgCharBack();else if(a==='close')close();else if(a==='group'){state().group=b.dataset.group;state().page=0;refresh();}
  else if(a==='menu'||a==='detail-menu')menu(b,a==='detail-menu');else if(a==='add')add(b);
  else if(a==='create')editForm(null);
  else if(a==='form-cancel')cancelForm();else if(a==='form-save')saveForm();
  else if(a==='form-icons'){var options=document.querySelector('.zgmi-icon-options');options.hidden=!options.hidden;b.setAttribute('aria-expanded',String(!options.hidden));}
  else if(a==='form-icon'){itemDraft.imageRequest=(itemDraft.imageRequest||0)+1;itemDraft.loading=false;formError('');itemDraft.icon='art:'+b.dataset.icon;itemDraft.image='images/ui/item-icons/'+b.dataset.icon+'.png';itemDraft.imageThumb=itemDraft.image;itemDraft.artChanged=true;previewDraft();document.querySelector('.zgmi-icon-options').hidden=true;document.querySelector('[data-zgmi=form-icons]').setAttribute('aria-expanded','false');}
  else if(a==='form-plus'||a==='form-minus'){itemDraft.qty=Math.max(1,itemDraft.qty+(a==='form-plus'?1:-1));document.querySelector('.zgmi-form-quantity output').textContent=itemDraft.qty;}
  else if(a==='storefront')w.ZargotaLiveShop.openStorefront(current);
  else if(a==='shop')openCatalog(b);
  else if(a==='catalog-item'){catalogView.selected=catalogView.items.find(function(x){return String(x.id)===b.dataset.id;});catalogView.qty=1;showCatalogItem();}
  else if(a==='catalog-back'){catalogView.selected=null;showCatalog();}
  else if(a==='catalog-prev'||a==='catalog-next'){catalogView.page+=a==='catalog-next'?1:-1;updateCatalogResults();}
  else if(a==='catalog-plus'||a==='catalog-minus'){catalogView.qty=Math.max(1,Math.min(99,catalogView.qty+(a==='catalog-plus'?1:-1)));document.querySelector('.zgmi-catalog-quantity output').textContent=catalogView.qty;}
  else if(a==='catalog-save')saveCatalogItem();
  else if(a==='art')showArt();else if(a==='art-close')closeArt(true);
  else if(a==='item'){var row=rows(c).find(function(row){return row.key===b.dataset.key;});if(row)open(row,b);}
  else if(a==='prev'||a==='next')changePage(a==='next'?1:-1);
  else if(a==='coin'){close();returnFocus=b;coinDraft={key:b.dataset.coin,value:Math.max(0,parseInt((c.coins||{})[b.dataset.coin],10)||0),step:1};showCoin();document.querySelector('#zgmi-dialog [data-zgmi=close]')?.focus({preventScroll:true});}
  else if(a==='coin-plus'||a==='coin-minus'){coinDraft.value=Math.max(0,coinDraft.value+(a==='coin-plus'?coinDraft.step:-coinDraft.step));showCoin();}
  else if(a==='coin-step'){coinDraft.step=Number(b.dataset.step);showCoin();}
  else if(a==='coin-save'){w.setCoin(c.id,coinDraft.key,coinDraft.value);close();refresh();}
  else if(a==='charge-minus'||a==='charge-plus')changeCharge(a==='charge-plus'?1:-1);else if(a==='use')useItem();else if(a==='detail-return')updateDetail();else mutate(a);
 });
 document.addEventListener('input',function(ev){if(catalogView&&ev.target.matches('[data-zgmi-search]')){catalogView.query=ev.target.value;catalogView.page=0;updateCatalogResults();}if(itemDraft&&ev.target.matches('[data-zgmi-field]')){var field=ev.target.dataset.zgmiField;itemDraft[field]=field==='equipped'?ev.target.checked:ev.target.value;}});
 document.addEventListener('change',function(ev){if(catalogView&&ev.target.matches('[data-zgmi-category]')){catalogView.category=ev.target.value;catalogView.page=0;updateCatalogResults();}if(ev.target.matches('[data-zgmi-image]'))loadImage(ev.target.files[0]);if(ev.target.matches('[data-zgmi-sort]')){state().sort=ev.target.value;state().page=0;refresh();}});
 document.addEventListener('keydown',function(ev){var dialog=document.getElementById('zgmi-dialog');if(!dialog)return;if(ev.key==='Escape'){if(imageView){closeArt(true);ev.preventDefault();return;}if(itemDraft)cancelForm();else close();ev.preventDefault();}else if(ev.key==='Tab'){var els=Array.from(dialog.querySelectorAll('button,input,textarea,select,[tabindex]')).filter(function(el){return !el.disabled&&el.getClientRects().length;}),first=els[0],last=els[els.length-1];if(ev.shiftKey&&document.activeElement===first){last.focus();ev.preventDefault();}else if(!ev.shiftKey&&document.activeElement===last){first.focus();ev.preventDefault();}}});
 // Touch scrolling remains vertical; a deliberate horizontal drag turns only the item grid.
 document.addEventListener('touchstart',function(ev){var grid=ev.target.closest('.zgmi-grid');if(!grid||document.getElementById('zgmi-dialog')||ev.touches.length!==1||ev.target.closest('[data-zgmi=add]')){gesture=null;return;}var touch=ev.touches[0];gesture={x:touch.clientX,y:touch.clientY,dx:0,dy:0,grid:grid};},{passive:true});
 document.addEventListener('touchmove',function(ev){if(!gesture)return;if(ev.touches.length!==1){gesture=null;return;}gesture.dx=ev.touches[0].clientX-gesture.x;gesture.dy=ev.touches[0].clientY-gesture.y;if(Math.abs(gesture.dy)>18&&Math.abs(gesture.dy)>Math.abs(gesture.dx)){gesture=null;return;}if(Math.abs(gesture.dx)>18&&Math.abs(gesture.dx)>Math.abs(gesture.dy)*1.5&&ev.cancelable)ev.preventDefault();},{passive:false});
 document.addEventListener('touchend',function(){if(!gesture)return;var g=gesture;gesture=null;if(Math.abs(g.dx)>=44&&Math.abs(g.dx)>Math.abs(g.dy)*1.5){suppressClickUntil=Date.now()+400;changePage(g.dx<0?1:-1);}},{passive:true});
 document.addEventListener('touchcancel',function(){gesture=null;},{passive:true});
 document.addEventListener('click',function(ev){if(Date.now()<suppressClickUntil&&ev.target.closest('.zgmi-grid')){ev.preventDefault();ev.stopImmediatePropagation();}},true);
 function resizeInventory(){refresh();}
 w.addEventListener('resize',resizeInventory);
 if(w.visualViewport)w.visualViewport.addEventListener('resize',resizeInventory);
 document.addEventListener('DOMContentLoaded',function(){if(w.ZG_APP_CHANGELOG?.[0]){w.ZG_APP_CHANGELOG[0].notes+=' В просмотре предметов инвентаря показана редкость, добавлены мягкие неровные края изображения и подсветка по редкости.';w.ZG_APP_CHANGELOG[0].notesUk+=' У перегляді предметів інвентарю показано рідкість, додано м’які нерівні краї зображення та підсвічування за рідкістю.';}});
 function preloadImages(c){
  var catalog=typeof w.loadShopItems==='function'?w.loadShopItems():[];
  var model=w.ZargotaItemDetailContent;
  return rows(c).map(function(row){
   var item=model?model.resolve(row.item,catalog,c):row.item;
   return artSources({item:item},catalog).thumb;
  });
 }
 w.ZargotaMobileInventory={preloadImages:preloadImages,previewMarkup:function(item){return itemPage({}, {item:item,catalog:true},false);},render:render,refresh:refresh,setActive:active,rows:rows};
})(window);
