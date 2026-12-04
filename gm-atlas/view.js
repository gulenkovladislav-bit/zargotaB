/* Scoped view mounted by the GM desk. */
window.ZargotaAtlasView = function mountAtlas(host, actions) {
'use strict';
const root=host.attachShadow({mode:'open'});
root.innerHTML=`<link rel="stylesheet" href="gm-atlas/atlas.css?v=2026-12-01.12">
<link rel="stylesheet" href="gm-map-workspace.css?v=2026-12-01.12"><div class="shell">
<div class="layout"><aside id="side"><div class="side-head"><input id="search" type="search"></div><div id="list"></div></aside>
<main class="stage"><svg id="map" viewBox="0 0 2100 2340" xmlns="http://www.w3.org/2000/svg" role="group" tabindex="0">
<image id="art" width="2100" height="2340" preserveAspectRatio="none" /><g id="zones"></g><g id="roads"></g><g id="selected-geometry"></g><g id="pins"></g><g id="map-labels"></g><g id="measure-path"></g>
</svg><select id="quest-filter" hidden></select><section id="ruler-box" class="ruler-box" hidden>
<strong id="ruler-result" aria-live="polite"></strong><details id="transport"><summary></summary><div id="ruler-options"></div></details>
<div class="ruler-actions"><button id="undo-point"></button><button id="finish-path"></button></div></section><div id="map-note" hidden></div></main>
</div><nav class="gmap-toolbar map-controls"><button id="mobile-list" aria-expanded="false" aria-controls="side"></button><div class="base-switch"><button id="world-mode"></button><button id="painted"></button><button id="ruler-button" aria-pressed="false"></button></div><span></span><button id="fit"></button><button id="minus">−</button><button id="zoom-value"></button><button id="plus">+</button></nav></div>`;

const rows=window.ZargotaAtlasPlaces.slice();
const text={
 back:['К картам','До мап'],openSettlement:['Открыть карту поселения','Відкрити мапу поселення'],
 title:['Атлас Зарготы','Атлас Зарготи'], mobile:['Места','Місця'], painted:['Материк','Материк'], original:['Исходник материка','Оригінал материка'], search:['Найти место…','Знайти місце…'],sites:['Места','Місця'],terrain:['Местность','Місцевість'],routes:['Маршруты','Маршрути'],borders:['Границы','Межі'],captions:['Названия','Назви'],empty:['Совпадений нет','Збігів немає'],close:['Закрыть карточку','Закрити картку'],plus:['Приблизить','Наблизити'],minus:['Отдалить','Віддалити'],fit:['Весь остров','Увесь острів'],map:['Карта острова Заргота','Мапа острова Заргота'],error:['Файл карты недоступен','Файл мапи недоступний']
};
const $=id=>root.getElementById(id);
const W=2100,H=2340;

const ns='http://www.w3.org/2000/svg';

let lang=0,source=false;
let zoom=1,cx=W/2,cy=H/2;
let preparedPlaces=new Set();
let quests=[],trackedId='';
let lastOpened=null;
function questFor(placeId){
 return quests.find(q=>q.id===trackedId)?.places.includes(placeId)?trackedId:undefined;
}
function openPlace(r){
 if(!r || !preparedPlaces.has(r.id))return false;
 lastOpened=r.id;
 return actions.openPlace(r.id,questFor(r.id));
}
function focusAfterVisit(){
 const marker=[...$('pins').children].find(pin=>pin.dataset.id===lastOpened);
 const target=marker||$('map');
 target.focus({preventScroll:true});
}
function setContext(locale,locations,available=[],selected=''){
 lang=locale==='uk'?1:0;
 preparedPlaces=new Set(locations);
 worldPlaces=rows.filter(r=>preparedPlaces.has(r.id)||placeIds.includes(r.id));
 quests=available;trackedId=selected;
 renderQuestFilter();
 refresh();
}
function renderQuestFilter(){
 const select=$('quest-filter');
 const title=lang?'Завдання між поселеннями':'Задания между поселениями';
 select.hidden=!quests.length;
 select.setAttribute('aria-label',title);
 select.replaceChildren(new Option(trackedId?(lang?'Зняти підсвічування':'Снять подсветку'):title,''));
 for(const q of quests)select.add(new Option(lang?q.nameUk:q.name,q.id));
 select.value=trackedId;
 select.classList.toggle('tracking',!!trackedId);
}
$('quest-filter').onchange=e=>{
 trackedId=e.currentTarget.value;
 actions.selectQuest(trackedId);
 renderQuestFilter();renderList();renderMap();
};
function el(tag,attrs={}){const n=document.createElementNS(ns,tag);for(const [key,v] of Object.entries(attrs)) n.setAttribute(key,v);return n}
function val(k){return text[k][lang]}
function down(id,pressed){$(id).setAttribute('aria-pressed',String(pressed))}
const placeIds=['wo_mnnjp8ua_ooigte','wo_mnp96z25_n7fgv2'];
let worldPlaces=placeIds.map(id=>rows.find(r=>r.id===id));
function anchor(r){return !source&&r.id===placeIds[0]?[338,821]:r.anchor}
function name(r){return r.name[lang]}
let measuring=false;
const waypoints=[];
let transportIndex=0;
function scaleFactor(){return 1/(Math.min($('map').clientWidth/W,$('map').clientHeight/H)*zoom||1)}
const textMeasure=document.createElement('canvas').getContext('2d');textMeasure.font='13px Georgia, serif';
function renderLabels(){
 const map=$('map'),matrix=map.getScreenCTM(),frame=map.getBoundingClientRect();
 if(!matrix||!frame.width)return;
 const labels=document.createDocumentFragment(),busy=[];
 const pad=4;
 function overlap(a,b){return a.x<b.x+b.w+pad&&a.x+a.w+pad>b.x&&a.y<b.y+b.h+pad&&a.y+a.h+pad>b.y}
 for(const selector of ['.map-controls','#quest-filter']){
  const node=root.querySelector(selector);
  if(!node.hidden){const b=node.getBoundingClientRect();busy.push({x:b.left-frame.left,y:b.top-frame.top,w:b.width,h:b.height})}
 }
 const toScreen=([x,y])=>({x:matrix.a*x+matrix.e-frame.left,y:matrix.d*y+matrix.f-frame.top});
 textMeasure.font='bold 16px Georgia, serif';
 const pins=worldPlaces.map(r=>{const p=toScreen(anchor(r));return {x:p.x-3,y:p.y-3,w:6,h:6}});
 for(const r of worldPlaces){
  const spot=toScreen(anchor(r)),edge=5,height=27;
  if(spot.x<0||spot.y<0||spot.x>frame.width||spot.y>frame.height)continue;
  const label=name(r).replace(/^(Деревня |Село )/,'').replace(/ \([^)]*\)\s*$/,'');
  const width=Math.ceil(textMeasure.measureText(label).width)+18;
  const shifts=[[10,-height/2],[-width-10,-height/2],[-width/2,-height-10],[-width/2,10],[10,-height-8],[-width-10,8]];
  let pos;
  for(const [dx,dy] of shifts){
   const box={x:spot.x+dx,y:spot.y+dy,w:width,h:height};
   if(box.x<edge||box.y<edge||box.x+width>frame.width-edge||box.y+height>frame.height-edge)continue;
   if(busy.some(b=>overlap(box,b)))continue;
   if(pins.some(p=>overlap(box,p)))continue;
   pos=box;break;
  }
  if(!pos)continue;
  busy.push(pos);
  const x=(pos.x+frame.left-matrix.e)/matrix.a,y=(pos.y+frame.top-matrix.f)/matrix.d;
  const caption=el('g',{class:'place-label'+(questFor(r.id)?' quest-linked':''),'data-id':r.id,transform:'translate('+x+' '+y+') scale('+(1/matrix.a)+')'});
  caption.append(el('rect',{width,height,rx:3}));
  const nameText=el('text',{x:9,y:19});nameText.textContent=label;
  const tip=el('title');tip.textContent=name(r);caption.append(nameText,tip);labels.append(caption)
 }
 $('map-labels').replaceChildren(labels)
}
// The SVG coordinate frame is shared by both versions. Each bitmap has its own native resolution.
let artSize=null;
function setView(){
 const bounds=$('map').getBoundingClientRect();
 if(!bounds.width||!bounds.height)return;
 const fit=Math.min(bounds.width/W,bounds.height/H);

 const w=bounds.width/(fit*zoom),h=bounds.height/(fit*zoom);
 $('map').setAttribute('viewBox',[cx-w/2,cy-h/2,w,h].join(' '));
 $('zoom-value').textContent=new Intl.NumberFormat(lang?'uk':'ru',{style:'percent',maximumSignificantDigits:4}).format(zoom);
 const inv=scaleFactor();for(const p of $('pins').children){p.setAttribute('transform','translate('+p.dataset.anchor+') scale('+inv+')')}
 renderLabels();drawMeasurement();
}
function renderMap(){
 const pins=document.createDocumentFragment();
 for(const r of worldPlaces){
  const quest=questFor(r.id);
  const pin=el('g',{class:'pin site'+(quest?' quest-linked':''),'data-id':r.id,'data-anchor':anchor(r).join(',')});
  if(preparedPlaces.has(r.id)){
   pin.setAttribute('role','button');pin.setAttribute('tabindex','0');
   pin.setAttribute('aria-label',val('openSettlement')+' — '+name(r));
  }
  const tip=el('title');tip.textContent=name(r);pin.append(tip,el('circle',{r:10,fill:'transparent'}));
  if(quest){
   pin.setAttribute('aria-description',$('quest-filter').selectedOptions[0].text);
   pin.append(el('circle',{r:15,class:'quest-ring'}));
  }

   pin.append(el('path',{d:'M-8,-11 L8,-10 9,4 3,5 0,10 -2,5 -9,5 Z',class:'stop-paper'}));
   pin.append(el('path',{d:'M-4,-3 L0,-7 4,-3 M-3,-3 V1 H3 V-3',class:'stop-symbol'}));
  pins.append(pin);
 }
 $('pins').replaceChildren(pins);
 setView()
}
function renderList(){
 const term=$('search').value.trim().toLocaleLowerCase(lang?'uk':'ru');
 const keep=worldPlaces.filter(r=>r.name.some(s=>s.toLocaleLowerCase().includes(term)));
 const fragment=document.createDocumentFragment();
 keep.sort((a,b)=>name(a).localeCompare(name(b),lang?'uk':'ru'));
 for(const r of keep){
  const b=document.createElement('button');b.className='place-row';b.dataset.id=r.id;b.setAttribute('aria-current',String(r.id===lastOpened));
  if(questFor(r.id))b.classList.add('quest-linked');
  const icon=document.createElement('span');icon.className='symbol '+r.group;
  b.append(icon,document.createTextNode(name(r)));
  if(rows.some(o=>o!==r&&name(o)===name(r)))b.append(document.createTextNode(' · '+r.region[lang]));
  fragment.append(b)
 }
 if(!keep.length){const e=document.createElement('p');e.id='empty';e.textContent=val('empty');fragment.append(e)}
 $('list').replaceChildren(fragment)
}
function refresh(){
 host.classList.add('world');
 $('world-mode').textContent=lang?'Глобальна мапа':'Глобальная карта';down('world-mode',!source);
 $('painted').textContent=val('painted');down('painted',source);
 $('fit').textContent=val('fit');
 host.lang=lang?'uk':'ru';host.setAttribute('aria-label',val('title'));
 $('zoom-value').title=val('fit');
 $('mobile-list').textContent=val('mobile');$('search').placeholder=val('search');$('search').setAttribute('aria-label',val('search'));$('map').setAttribute('aria-label',val('map'));$('map-note').textContent=val('error');
 for(const id of ['plus','minus','fit']){$(id).title=val(id);$(id).setAttribute('aria-label',$(id).title)}
 renderList();renderMap();
}
function swap(useSource){
 if(useSource)measuring=false;
 source=useSource;
 $('art').setAttribute('width',W);$('art').setAttribute('height',H);
 const file=source?'gm-atlas/source.jpg':'gm-atlas/island-dorogograd.webp';
 $('map-note').hidden=true;
 const image=new Image();
 artSize=image;
 image.onload=image.onerror=()=>{
  if(image!==artSize)return;
  $('map-note').hidden=Boolean(image.naturalWidth);
  setView();
 };
 image.src=file;
 $('art').setAttribute('href',file);
 refresh();
}
$('world-mode').onclick=()=>swap(false);
$('ruler-button').onclick=()=>setMeasuring(!measuring);
$('painted').onclick=()=>swap(true);
$('mobile-list').onclick=()=>{const open=$('side').classList.toggle('open');$('mobile-list').setAttribute('aria-expanded',String(open))};
$('list').onclick=e=>{const id=e.target.closest('button')?.dataset.id;if(id){const place=rows.find(r=>r.id===id);if(openPlace(place)){$('side').classList.remove('open');$('mobile-list').setAttribute('aria-expanded','false')}}};
function point(clientX,clientY){const ctm=$('map').getScreenCTM();return new DOMPoint(clientX,clientY).matrixTransform(ctm.inverse())}
function magnify(factor,p={x:cx,y:cy}){
 const next=zoom*factor;
 // SVG stores its viewBox in single precision. Stop only at its representable extent.
 const width=Math.fround(W/next),height=Math.fround(H/next);
 if(!Number.isFinite(width)||!Number.isFinite(height)||!width||!height||
    Math.fround(p.x+width)===Math.fround(p.x)||Math.fround(p.y+height)===Math.fround(p.y))return;
 cx=p.x+(cx-p.x)/factor;cy=p.y+(cy-p.y)/factor;zoom=next;setView();
}
$('plus').onclick=()=>magnify(1.5);$('minus').onclick=()=>magnify(1/1.5);$('fit').onclick=$('zoom-value').onclick=()=>{zoom=1;cx=W/2;cy=H/2;setView()};
$('map').addEventListener('wheel',e=>{e.preventDefault();magnify(Math.exp(-Math.max(-300,Math.min(300,e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?400:1)))*.0015),point(e.clientX,e.clientY))},{passive:false});
let drag=null;
$('map').addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx,cy,unit:scaleFactor(),handle:measuring?e.target.dataset.handle:undefined,moved:false,target:e.target.closest('[data-id]')?.dataset.id};$('map').setPointerCapture(e.pointerId)});
$('map').addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.hypot(dx,dy)<4)return;drag.moved=true;
 if(drag.handle!==undefined){waypoints[Number(drag.handle)]=mapPosition(e);drawMeasurement();return}
 cx=drag.cx-dx*drag.unit;cy=drag.cy-dy*drag.unit;$('map').classList.add('drag');setView()});
$('map').addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.id)return;const d=drag;drag=null;$('map').classList.remove('drag');if(!d.moved){const r=rows.find(r=>r.id===d.target);if(measuring){if(d.handle===undefined){waypoints.push(r?anchor(r):mapPosition(e));drawMeasurement()}return}
 openPlace(r)}});
$('map').addEventListener('lostpointercapture',()=>{drag=null;$('map').classList.remove('drag')});
$('pins').addEventListener('keydown',event=>{
 if(event.key!=='Enter'&&event.key!==' ')return;
 const r=rows.find(row=>row.id===event.target.closest('[data-id]')?.dataset.id);
 if(measuring&&r){waypoints.push(anchor(r));drawMeasurement();event.preventDefault();return}
 if(openPlace(r))event.preventDefault();
});
function escape(event){
 if(event.key!=='Escape' || event.defaultPrevented)return;
 if(measuring){
  if($('transport').open)$('transport').open=false;else setMeasuring(false);
  event.preventDefault();return;
 }
 if($('side').classList.contains('open')){
  $('side').classList.remove('open');
  $('mobile-list').setAttribute('aria-expanded','false');
  $('mobile-list').focus();

 }else actions.close();
 event.preventDefault();
}


// Shore-to-shore spans of the painted mainland (sea margins excluded), in atlas units.
const islandSpan={x:1960,y:2150,km:155};
const travelModes=[
 {label:['Пешком','Пішки'],speed:3,art:'images/shop/thumbs/stone-trail-boots.jpg'},
 {label:['Верхом','Верхи'],speed:6,art:'images/shop/thumbs/transport-horse-01.jpg'},
 {label:['На повозке','Возом'],speed:2,art:'images/shop/thumbs/transport-wagon-01.jpg'}
];
function mapPosition(e){
 const p=point(e.clientX,e.clientY);
 return [Math.max(0,Math.min(W,p.x)),Math.max(0,Math.min(H,p.y))];
}
function setMeasuring(on){
 measuring=on;$('transport').open=false;refresh();
}
function drawMeasurement(){
 const button=$('ruler-button'),box=$('ruler-box'),layer=$('measure-path');
 button.textContent=lang?'Лінійка':'Линейка';down('ruler-button',measuring);
 button.hidden=source;box.hidden=!measuring;
 $('map').classList.toggle('measuring',measuring);
 layer.replaceChildren();
 if(source)return;
 const inv=scaleFactor();
 if(waypoints.length>1){
  const d='M'+waypoints.map(p=>p.join(',')).join('L');
  for(const cls of ['route-glow','party-route'])layer.append(el('path',{d,class:cls}));
 }
 let km=0;
 waypoints.forEach(([x,y],i)=>{
  if(i)km+=islandSpan.km*Math.hypot((x-waypoints[i-1][0])/islandSpan.x,(y-waypoints[i-1][1])/islandSpan.y);
  if(measuring)layer.append(el('circle',{cx:x,cy:y,r:6*inv,class:'handle','data-handle':i}));
 });
 if(!measuring)return;
 const locale=lang?'uk':'ru';
 const unit=(v,u)=>new Intl.NumberFormat(locale,{style:'unit',unit:u,unitDisplay:'short',maximumFractionDigits:1}).format(v);
 const minutes=Math.round(km/travelModes[transportIndex].speed*60);
 const days=Math.floor(minutes/480),hours=Math.floor(minutes%480/60),mins=minutes%60;
 const time=[days&&unit(days,'day'),hours&&unit(hours,'hour'),mins&&unit(mins,'minute')].filter(Boolean).join(' ');
 $('ruler-result').textContent=waypoints.length<2?(waypoints.length?(lang?'Додайте наступну точку':'Добавьте следующую точку'):(lang?'Позначте початок шляху':'Отметьте начало пути')):unit(km,'kilometer')+' · '+(time||unit(0,'minute'));
 const current=travelModes[transportIndex];
 const summary=$('transport').querySelector('summary');
 function modeArt(mode){
  const img=document.createElement('img');img.alt='';img.src=mode.art;return img;
 }
 if(summary.dataset.mode!==String(transportIndex)||summary.lang!==locale){
  summary.replaceChildren(modeArt(current),document.createTextNode(current.label[lang]));
  summary.lang=locale;summary.dataset.mode=String(transportIndex);
 }
 travelModes.forEach((mode,i)=>{
  let option=$('ruler-options').children[i];
  if(!option){
   option=document.createElement('button');$('ruler-options').append(option);
   option.onclick=()=>{transportIndex=i;$('transport').open=false;drawMeasurement();$('transport').querySelector('summary').focus()};
  }
  if(option.lang!==locale){
   const speed=document.createElement('small');speed.textContent=mode.speed+(lang?' км/год':' км/ч');
   option.replaceChildren(modeArt(mode),document.createTextNode(mode.label[lang]),speed);
   option.lang=locale;
  }
  option.setAttribute('aria-pressed',String(i===transportIndex));
 });
 $('undo-point').disabled=!waypoints.length;$('undo-point').textContent=lang?'Прибрати точку':'Убрать точку';
 $('finish-path').textContent='Готово';
 positionRuler();
}
function positionRuler(){
 const stage=$('map').getBoundingClientRect(),box=$('ruler-box');
 if(!stage.width||box.hidden)return;
 const last=waypoints.at(-1);
 const end=last?new DOMPoint(...last).matrixTransform($('map').getScreenCTM()):null;
 const x=end?end.x-stage.left:0,y=end?end.y-stage.top:0;
 const previous=waypoints.at(-2);
 const roomLeft=x>box.offsetWidth+16,roomRight=x+box.offsetWidth+16<stage.width;
 const placeLeft=roomLeft&&(!roomRight||(previous&&previous[0]>=last[0]));
 const left=placeLeft?x-box.offsetWidth-16:x+16;
 box.style.left=Math.max(8,Math.min(stage.width-box.offsetWidth-8,left))+'px';
 box.style.top=Math.max(8,Math.min(stage.height-box.offsetHeight-8,y+12))+'px';
}
$('undo-point').onclick=()=>{waypoints.pop();drawMeasurement()};
$('finish-path').onclick=()=>setMeasuring(false);
$('transport').ontoggle=positionRuler;
let layoutFrame=0;
const observer=new ResizeObserver(()=>{
 cancelAnimationFrame(layoutFrame);
 layoutFrame=requestAnimationFrame(setView);
});
observer.observe($('map'));swap(false);
return {setContext,focusAfterVisit,questFor,escape,dispose(){observer.disconnect();cancelAnimationFrame(layoutFrame)}};
};
