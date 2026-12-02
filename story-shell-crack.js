(function(w){
 'use strict';
 const t=(ru,uk)=>w.ZargotaI18n?.getLocale()==='uk'?uk:ru;
 const base='assets/stories/esteros/shell-crack/';
 function grade(milliseconds){return milliseconds<380?'weak':milliseconds>850?'hard':'good';}
 function outcome(cfg,roll){const chance=Math.max(0,Math.min(100,Number(cfg.spoiledChance)||0));return (roll===undefined?Math.random():roll)*100<chance?'spoiled':'success';}
 function progress(hits,accurate){return Math.max(0,Math.min(3,hits+(accurate?1:-1)));}
 function aimPoint(previous,random=Math.random){
  let p;for(let i=0;i<12;i++){p={x:.5+(random()-.5)*.44,y:.55+(random()-.5)*.22};if(!previous||Math.hypot(p.x-previous.x,p.y-previous.y)>.13)break;}return p;
 }
 function accurateHit(point,aim,width){return Math.hypot(point.x-aim.x*width,point.y-aim.y*width)<=Math.max(23,width*.075);}
 function open(cfg,sound,done){
  cfg=cfg||{};const d=document.createElement('dialog');d.className='zg-shell-crack';d.setAttribute('aria-label',t('Расколоть ракушку','Розколоти мушлю'));
  d.style.backgroundImage='url('+JSON.stringify(cfg.image||base+'stone-background.png')+')';
  d.innerHTML='<p class="zg-shell-guide"></p><button class="zg-shell-exit" type="button"></button><div class="zg-shell-stage"><button class="zg-shell-target" type="button"><img alt="" draggable="false"></button><button class="zg-shell-hammer" type="button"><img alt="" draggable="false"></button><span class="zg-shell-cross" aria-hidden="true"></span><div class="zg-shell-chips" aria-hidden="true"></div></div><footer><p class="zg-shell-status" aria-live="polite"></p></footer>';
  const q=s=>d.querySelector(s),stage=q('.zg-shell-stage'),target=q('.zg-shell-target'),sprite=target.querySelector('img'),hammer=q('.zg-shell-hammer'),stone=hammer.querySelector('img'),chips=q('.zg-shell-chips'),status=q('.zg-shell-status'),cross=q('.zg-shell-cross');
  cross.innerHTML='<svg viewBox="0 0 40 40"><path d="M8 6L17 17 31 33 33 31 23 19 10 7Z M31 5L23 14 7 31 10 34 21 23 34 9Z" fill="#be3632"/><path d="M10 8L29 30M31 9L11 30" stroke="#ed6555" stroke-width="1.6" fill="none"/></svg>';
  stone.src=cfg.hammerImage||base+'hammerstone-v1.png';
  q('.zg-shell-guide').textContent=t('Зажми ЛКМ на камне, отведи его для замаха и ударь движением по красной метке. Кнопку отпускать не нужно. Промах — на шаг назад.','Затисни ЛКМ на камені, відведи його для замаху й удар рухом по червоній мітці. Кнопку відпускати не потрібно. Промах — на крок назад.');
  q('.zg-shell-exit').textContent=t('Отложить','Відкласти');
  hammer.setAttribute('aria-label',t('Взять камень и ударить · перетащи мышью или нажми пробел','Взяти камінь і вдарити · перетягни мишею або натисни пробіл'));
  target.setAttribute('aria-label',t('Ракушка · пробел или Enter — удар камнем','Мушля · пробіл або Enter — удар каменем'));
  const result=cfg.outcome==='spoiled'?'spoiled':cfg.outcome==='success'?'success':outcome(cfg);
  // Keep the whole shell between contacts; the rejected crack texture is not loaded.
  const sources=[cfg.wholeImage||base+'whole.png',result==='spoiled'?(cfg.spoiledImage||base+'open-spoiled.png'):(cfg.openImage||base+'open-meat.png')];
  let closed=false,ready=false,held=false,striking=false,hits=0,raf=0,timer=0,hitIndex=0,drag=null;
  let pose={x:0,y:0,r:0},aim=aimPoint();
  function showAim(){cross.style.left=aim.x*100+'%';cross.style.top=aim.y*100+'%';}showAim();
  const reduced=w.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const audioBase='assets/stories/audio/esteros/shell-crack/',recorded=audioBase+'recorded-v2/';
  const defaultHit=!cfg.hitSound||cfg.hitSound===audioBase+'hit.wav'||cfg.hitSound===recorded+'hit-01.wav';
  const hitSources=defaultHit?[1,2,3].map(n=>recorded+'hit-0'+n+'.wav'):[cfg.hitSound];
  const openSource=!cfg.openSound||cfg.openSound===audioBase+'open.wav'?recorded+'open.wav':cfg.openSound;
  const soundOn=!!sound&&cfg.soundEnabled!==false;
  const volume=Math.max(0,Math.min(1,Number(cfg.soundVolume??.3)||0));
  const audio=new Map();
  if(soundOn)for(const src of [...hitSources,openSource]){const a=new Audio(src);a.preload='auto';a.volume=volume;a.load();audio.set(src,a);}
  target.disabled=hammer.disabled=true;status.textContent=t('Рассматриваю ракушку…','Роздивляюся мушлю…');sprite.src=sources[0];
  const loaded=[...sources,stone.src].map(src=>new Promise((resolve,reject)=>{const im=new Image();im.onload=resolve;im.onerror=reject;im.src=src;}));
  Promise.all(loaded).then(()=>{if(closed)return;ready=true;target.disabled=hammer.disabled=false;status.textContent=t('Попадания: 0 / 3','Влучання: 0 / 3');}).catch(()=>{if(!closed)status.textContent=t('Не удалось загрузить изображение. Проверьте файлы мини-игры.','Не вдалося завантажити зображення. Перевірте файли мінігри.');});
  function cue(final){if(!soundOn)return;const a=audio.get(final?openSource:hitSources[hitIndex++%hitSources.length]);if(!a)return;a.currentTime=0;a.play().catch(()=>{});}
  function moveStone(x,y,r=0){pose={x,y,r};hammer.style.transform='translate('+x+'px,'+y+'px) rotate('+r+'deg)';}
  function endDrag(){const id=drag?.id;drag=null;held=false;d.classList.remove('is-aiming');delete d.dataset.force;if(id!==undefined&&hammer.hasPointerCapture(id))hammer.releasePointerCapture(id);}
  function onResize(){endDrag();cancelAnimationFrame(raf);striking=false;moveStone(0,0);}
  function cleanup(){if(closed)return;closed=true;endDrag();striking=false;clearTimeout(timer);cancelAnimationFrame(raf);w.removeEventListener('blur',endDrag);w.removeEventListener('resize',onResize);d.getAnimations({subtree:true}).forEach(a=>a.cancel());for(const a of audio.values()){a.pause();a.removeAttribute('src');a.load();}audio.clear();d.close();d.remove();}
  function finish(value){if(closed)return;cleanup();done(value);}
  function impact(point,accurate=true){
   if(closed||hits>=3)return;
   hits=progress(hits,accurate);const final=hits===3;striking=true;d.dataset.hit=accurate?'yes':'no';
   // Contact, sound and recoil share one event; holding still never repeats a hit.
   cue(final);d.dataset.impact=String(hits);
   target.getAnimations().forEach(a=>a.cancel());stone.getAnimations().forEach(a=>a.cancel());
   if(!reduced){
    target.animate([{transform:'translate(0,0) rotate(0)'},{transform:'translate(-5px,6px) rotate(-1.8deg)',offset:.12},{transform:'translate(3px,-2px) rotate(1deg)',offset:.35},{transform:'translate(0,0) rotate(0)'}],{duration:210,easing:'ease-out'});
    stone.animate([{transform:'translate(0,0) rotate(0)'},{transform:'translate(8px,6px) rotate(5deg)',offset:.1},{transform:'translate(14px,-48px) rotate(-16deg)',offset:.44},{transform:'translate(0,0) rotate(0)'}],{duration:320,easing:'ease-out'});
    chips.style.left=point.x+'px';chips.style.top=point.y+'px';chips.replaceChildren();for(let i=0;i<(accurate?5:2);i++){const c=document.createElement('i');c.style.setProperty('--chip-x',(-30+i*20)+'px');c.style.setProperty('--chip-y',(12+i%3*8)+'px');c.style.setProperty('--chip-r',(i*41-80)+'deg');chips.append(c);}
   }
   status.textContent=final?t('Открылась.','Відкрилася.'):(!accurate?t('Мимо. ','Повз. '):'')+t('Попадания: ','Влучання: ')+hits+' / 3';
   if(!final)timer=setTimeout(()=>{striking=false;aim=aimPoint(aim);showAim();delete d.dataset.hit;},320);
   if(final){sprite.src=sources[1];endDrag();target.disabled=hammer.disabled=true;d.classList.add('is-open');if(result==='spoiled')status.textContent=t('Внутри всё сгнило.','Усередині все згнило.');timer=setTimeout(()=>finish(result),result==='spoiled'?1800:1000);}
  }
  // The opaque shell sits inside its square PNG. Test its silhouette, not the PNG corners.
  function geometry(){const r=stage.getBoundingClientRect();return {r,cx:r.width*.5,cy:r.height*.55,rx:r.width*.39,ry:r.height*.22};}
  function tip(){return {x:hammer.offsetLeft+pose.x+hammer.offsetWidth*.22,y:hammer.offsetTop+pose.y+hammer.offsetHeight*.70};}
  function aimStone(e){const g=geometry();moveStone(e.clientX-g.r.left-hammer.offsetLeft-drag.gripX,e.clientY-g.r.top-hammer.offsetTop-drag.gripY);}
  d.onpointerdown=e=>{
   if(e.button!==0||!ready||closed||striking||hits>=3||!hammer.contains(e.target))return;
   e.preventDefault();d.dataset.pointerInput='true';held=true;
   const r=hammer.getBoundingClientRect();
   drag={id:e.pointerId,gripX:e.clientX-r.left,gripY:e.clientY-r.top,travel:0,last:tip(),time:performance.now(),armed:false};
   d.classList.add('is-aiming');hammer.focus({preventScroll:true});hammer.setPointerCapture(e.pointerId);
  };
  d.onpointermove=e=>{
   if(!held||!drag||drag.id!==e.pointerId)return;
   if(e.buttons!==1){endDrag();return;}e.preventDefault();
   if(striking)return;
   aimStone(e);const p=tip(),g=geometry(),now=performance.now(),prev=drag.last;
   const distance=Math.hypot(p.x-prev.x,p.y-prev.y),speed=distance/Math.max(8,now-drag.time)/g.r.width;
   const outside=Math.hypot((p.x-g.cx)/g.rx,(p.y-g.cy)/g.ry)>1.08;
   if(outside){drag.travel+=distance/g.r.width;if(drag.travel>=.16)drag.armed=true;}
   // Sweep the moving stone tip so a quick swing cannot skip a small target between events.
   const dx=p.x-prev.x,dy=p.y-prev.y,ax=aim.x*g.r.width,ay=aim.y*g.r.height;
   const u=Math.max(0,Math.min(1,((ax-prev.x)*dx+(ay-prev.y)*dy)/(dx*dx+dy*dy||1)));
   const contact={x:prev.x+dx*u,y:prev.y+dy*u};
   const accurate=accurateHit(contact,aim,g.r.width);
   const inside=Math.hypot((p.x-g.cx)/g.rx,(p.y-g.cy)/g.ry)<=1;
   d.dataset.force=speed>=.00048?'ready':'weak';
   if(drag.armed&&speed>=.00048&&(accurate||(inside&&Math.hypot(p.x-ax,p.y-ay)>Math.hypot(prev.x-ax,prev.y-ay)+1))){
    drag.armed=false;drag.travel=0;impact(accurate?contact:p,accurate);
   }
   drag && Object.assign(drag,{last:p,time:now});
  };
  d.onpointerup=e=>{if(drag?.id===e.pointerId)endDrag();};
  d.onpointercancel=endDrag;
  // Keyboard users strike the marked point through the same impact/outcome path.
  function keyboardStrike(){
   if(!ready||closed||striking||hits>=3)return;endDrag();striking=true;
   const g=geometry(),from={...pose},point={x:aim.x*g.r.width,y:aim.y*g.r.width},end={x:point.x-hammer.offsetLeft-hammer.offsetWidth*.22,y:point.y-hammer.offsetTop-hammer.offsetHeight*.70};let began=null;
   function tick(now){if(closed)return;if(began===null)began=now;const p=Math.min(1,(now-began)/110);moveStone(from.x+(end.x-from.x)*p,from.y+(end.y-from.y)*p);
    if(p<1)raf=requestAnimationFrame(tick);else impact(point,true);
   }raf=requestAnimationFrame(tick);
  }
  d.onkeydown=e=>{delete d.dataset.pointerInput;e.stopPropagation();if((e.key===' '||e.key==='Enter')&&(e.target===target||e.target===hammer)){e.preventDefault();if(!e.repeat)keyboardStrike();}};
  d.onkeyup=e=>{e.stopPropagation();if((e.key===' '||e.key==='Enter')&&(e.target===target||e.target===hammer))e.preventDefault();};
  w.addEventListener('blur',endDrag);w.addEventListener('resize',onResize);
  q('.zg-shell-exit').onclick=()=>finish('aborted');d.oncancel=e=>{e.preventDefault();finish('aborted');};
  document.body.append(d);d.showModal();return cleanup;
 }
 function edit(data,save,host){
  const cfg=data.minigames?.shellCrack||{};
  function field(ru,uk,key,type,owner,change){const l=document.createElement('label'),i=document.createElement('input');l.textContent=t(ru,uk);i.type=type||'text';owner=owner||cfg;if(type==='checkbox')i.checked=!!owner[key];else i.value=owner[key]??'';i.onchange=()=>{const value=type==='checkbox'?i.checked:type==='number'?Number(i.value):i.value;if(change)change(value);else save(p=>{p.minigames=p.minigames||{};p.minigames.shellCrack=Object.assign({},p.minigames.shellCrack,{[key]:value});});};l.append(i);host.append(l);return i;}
  field('Включить','Увімкнути','enabled','checkbox');field('Сначала забрать в рюкзак','Спочатку забрати до рюкзака','collectBeforeCrack','checkbox');const enabled=field('Звук','Звук','soundEnabled','checkbox');enabled.checked=cfg.soundEnabled!==false;
  const volume=field('Громкость · 0–1','Гучність · 0–1','soundVolume','number');volume.value=cfg.soundVolume??.3;volume.min=0;volume.max=1;volume.step=.05;
  const chance=field('Шанс испорченной ракушки · %','Шанс зіпсованої мушлі · %','spoiledChance','number',null,value=>save(p=>{p.minigames=p.minigames||{};p.minigames.shellCrack=Object.assign({},p.minigames.shellCrack,{spoiledChance:Math.max(0,Math.min(100,Number(value)||0))});}));chance.value=cfg.spoiledChance??0;chance.min=0;chance.max=100;chance.step=1;
  const rotten=field('Раскрытая · испорченная','Розкрита · зіпсована','spoiledImage');rotten.value=cfg.spoiledImage||base+'open-spoiled.png';w.ZargotaStoryAssets?.attach(rotten,'image');
  [['image','Фон','Тло','stone-background.png'],['wholeImage','Целая ракушка','Ціла мушля','whole.png'],['openImage','Раскрытая · мясо','Розкрита · м’ясо','open-meat.png'],['hammerImage','Камень для удара','Камінь для удару','hammerstone-v1.png']].forEach(v=>{const i=field(v[1],v[2],v[0]);i.value=cfg[v[0]]||base+v[3];w.ZargotaStoryAssets?.attach(i,'image');});
  [['hitSound','Удар','Удар','hit-01.wav','hit.wav'],['openSound','Раскрытие','Розкриття','open.wav','open.wav']].forEach(v=>{const i=field(v[1],v[2],v[0]),b='assets/stories/audio/esteros/shell-crack/';i.value=cfg[v[0]]&&cfg[v[0]]!==b+v[4]?cfg[v[0]]:b+'recorded-v2/'+v[3];w.ZargotaStoryAssets?.attach(i,'audio');});
  (cfg.encounters||[]).forEach((enc,index)=>{const h=document.createElement('h4');h.textContent=t('Место ','Місце ')+(index+1);host.append(h);[['inventoryItemId','Закрытая ракушка · ID предмета','Закрита мушля · ID предмета'],['startNodeId','Диалог запуска','Діалог запуску'],['successNodeId','После раскрытия','Після розкриття'],['spoiledNodeId','После испорченной','Після зіпсованої'],['spoiledRepeatNodeId','Повторно · испорченная','Повторно · зіпсована'],['abortNodeId','Отложить','Відкласти'],['repeatNodeId','Повторный осмотр','Повторний огляд'],['successFlag','Флаг добычи','Прапорець здобичі']].forEach(v=>field(v[1],v[2],v[0],'text',enc,value=>save(p=>{p.minigames.shellCrack.encounters[index][v[0]]=value;})));});
  const add=document.createElement('button');add.type='button';add.textContent=t('+ Место с ракушкой','+ Місце з мушлею');add.onclick=()=>{save(p=>{p.minigames=p.minigames||{};const c=p.minigames.shellCrack||(p.minigames.shellCrack={});(c.encounters||(c.encounters=[])).push({startNodeId:'',successNodeId:'',abortNodeId:'',repeatNodeId:'',successFlag:'shell-'+Date.now().toString(36)});});host.replaceChildren();edit(data,save,host);};host.append(add);
  const test=document.createElement('button');test.type='button';test.textContent=t('Проверить мини-игру','Перевірити мінігру');test.onclick=()=>open(data.minigames?.shellCrack||{},true,()=>{});host.append(test);
 }
 w.ZargotaShellCrack={open,grade,outcome,progress,aimPoint,accurateHit};w.ZargotaMinigames.register({id:'shellCrack',name:'Расколоть ракушку',nameUk:'Розколоти мушлю',description:'Три аккуратных удара по створке.',descriptionUk:'Три обережні удари по стулці.',edit});
})(window);
