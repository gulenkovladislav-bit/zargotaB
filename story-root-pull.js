(function(w){
 'use strict';
 const t=(ru,uk)=>w.ZargotaI18n?.getLocale()==='uk'?uk:ru;
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const assets='assets/stories/esteros/root-pull/';
 // Normalized input makes the same gestures work at every viewport size.
 function createState(){return {x:0,y:0,loose:0,strain:0,lastSide:0,elapsed:0,lastRock:-1,lift:0,result:null};}
 function step(s,input,dt){
  if(s.result)return s;
  dt=clamp(dt,0,.04);if(!dt)return s;s.elapsed+=dt;
  const held=!!input.held,tx=held?clamp(input.x,-1.4,1.4):0,ty=held?clamp(input.y,0,1.4):0;
  const old=s.x;s.x+=(tx-s.x)*Math.min(1,dt*10);s.y+=(ty-s.y)*Math.min(1,dt*8);
  const velocity=Math.abs(s.x-old)/dt;
  const earlyPull=s.loose<1?Math.max(0,s.y-.15)*1.7:0;
  const overload=held?(Math.max(0,Math.abs(s.x)-.88)*2.5+Math.max(0,velocity-3.1)*.17+earlyPull):0;
  s.strain=clamp(s.strain+(overload>0?overload:.0)*dt-(overload>0?0:.27*dt),0,1);
  if(s.strain>=1){s.result='failed';return s;}
  const side=s.x>.55?1:s.x<-.55?-1:0;
  if(held&&side&&side!==s.lastSide&&s.elapsed-s.lastRock>.38&&velocity<3.1&&s.y<.2){
   s.lastSide=side;s.lastRock=s.elapsed;s.loose=Math.min(1,Math.round((s.loose+.125)*1000)/1000);
  }
  if(s.loose>=1&&held&&s.y>.2){s.lift=clamp(s.lift+dt*(s.y-.2)*.85,0,1);if(s.lift>=1)s.result='success';}
  return s;
 }
 function open(cfg,sound,done){
  cfg=cfg||{};const d=document.createElement('dialog');d.className='zg-root-pull';d.setAttribute('aria-label',t('Вытащить корень','Витягти корінь'));
  d.innerHTML='<div class="zg-root-stage"><div class="zg-root-shadow"></div><div class="zg-root-window"><img class="zg-root-sprite" alt="" draggable="false"></div><button class="zg-root-grip" type="button"></button><div class="zg-root-dust" aria-hidden="true"></div></div><footer><p class="zg-root-instruction"></p><div class="zg-root-meters"><label><span class="zg-root-loose-label"></span><meter class="zg-root-loose" min="0" max="1" value="0"></meter></label><label><span class="zg-root-strain-label"></span><meter class="zg-root-strain" min="0" max="1" value="0"></meter></label></div><button class="zg-root-exit" type="button"></button></footer>';
  const q=s=>d.querySelector(s),stage=q('.zg-root-stage'),sprite=q('.zg-root-sprite'),grip=q('.zg-root-grip'),instruction=q('.zg-root-instruction');
  stage.style.backgroundImage='url('+JSON.stringify(cfg.image||assets+'soil-closeup-v1.png')+')';sprite.src=cfg.rootImage||assets+'root-sprite-v1.png';
  grip.setAttribute('aria-label',t('Удерживать корень. Стрелки в стороны — раскачивать, вверх — тянуть.','Утримувати корінь. Стрілки вбік — розхитувати, вгору — тягнути.'));
  const instructions=[t('Зажми стебли и медленно раскачивай влево-вправо. Не тяни вверх, пока земля не отпустит.','Затисни стебла й повільно розхитуй ліворуч-праворуч. Не тягни вгору, поки земля не відпустить.'),t('Земля поддалась. Теперь осторожно тяни вверх.','Земля піддалася. Тепер обережно тягни вгору.')];
  instruction.textContent=instructions[0];q('.zg-root-loose-label').textContent=t('Земля отпускает','Земля відпускає');q('.zg-root-strain-label').textContent=t('Натяжение','Натяг');q('.zg-root-exit').textContent=t('Отпустить и уйти','Відпустити й піти');
  const s=createState(),input={held:false,x:0,y:0},keys=new Set();let closed=false,ending=false,raf=0,timer=0,last=0,drag=null;
  const sounds=new Set(),soundBase='assets/stories/audio/esteros/root-pull/';
  let heardLoose=0,heardStrain=false,lastStrain=-10;
  function cue(name){
   if(!sound||cfg.soundEnabled===false||closed)return;
   const src=cfg[name+'Sound']||soundBase+name+'.wav';
   // Bound overlapping rustles, and stop every owned sound on exit.
   if(sounds.size>=3){const oldest=sounds.values().next().value;oldest.pause();sounds.delete(oldest);}
   const audio=new Audio(src);audio.volume=clamp(Number(cfg.soundVolume??.3)||0,0,1);
   sounds.add(audio);audio.onended=()=>sounds.delete(audio);audio.onerror=()=>sounds.delete(audio);audio.play().catch(()=>sounds.delete(audio));
  }
  function cleanup(){if(closed)return;closed=true;for(const a of sounds){a.pause();a.removeAttribute('src');a.load();}sounds.clear();clearTimeout(timer);cancelAnimationFrame(raf);d.close();d.remove();}
  function finish(result){if(closed)return;cleanup();done(result);}
  function release(){drag=null;input.held=false;keys.clear();}
  function render(){
   if(s.loose>heardLoose){heardLoose=s.loose;cue('rock');}
   if(s.strain>.55&&!heardStrain&&s.elapsed-lastStrain>1){lastStrain=s.elapsed;cue('strain');}
   heardStrain=s.strain>.55;
   const pull=s.loose*.12+s.lift*.88;
   stage.style.setProperty('--root-rock',s.x*13+'deg');stage.style.setProperty('--root-rise',(-pull*52)+'%');stage.style.setProperty('--root-strain',s.strain);
   q('.zg-root-loose').value=s.loose;q('.zg-root-strain').value=s.strain;
   d.classList.toggle('is-strained',s.strain>.55);instruction.textContent=s.strain>.55?t('Стебли трещат. Ослабь хватку.','Стебла тріщать. Послаб хватку.'):instructions[s.loose>=1?1:0];
   if(s.result&&!ending){ending=true;cue(s.result==='success'?'release':'break');release();d.classList.add('is-'+s.result);instruction.textContent=s.result==='success'?t('Вышел целиком.','Вийшов цілим.'):t('Стебли оборвались. Корень остался в земле.','Стебла обірвалися. Корінь лишився в землі.');timer=setTimeout(()=>finish(s.result),s.result==='success'?900:1200);}
  }
  grip.onpointerdown=e=>{if(ending||drag)return;e.preventDefault();grip.focus();drag={id:e.pointerId,x:e.clientX,y:e.clientY,ix:s.x,iy:s.y};input.held=true;grip.setPointerCapture(e.pointerId);};
  grip.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;const r=stage.getBoundingClientRect();input.x=drag.ix+(e.clientX-drag.x)/(r.width*.13);input.y=drag.iy+(drag.y-e.clientY)/(r.height*.25);};
  grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=release;
  d.onkeydown=e=>{e.stopPropagation();if(e.key.startsWith('Arrow')){e.preventDefault();if(!ending)keys.add(e.key);}};
  d.onkeyup=e=>{e.stopPropagation();keys.delete(e.key);if(!keys.size&&!drag)input.held=false;};
  d.addEventListener('focusout',e=>{if(!d.contains(e.relatedTarget))release();});
  q('.zg-root-exit').onclick=()=>{if(!ending)finish('aborted');};d.oncancel=e=>{e.preventDefault();if(!ending)finish('aborted');};
  function tick(now){const dt=last?Math.min(.04,(now-last)/1000):0;last=now;if(keys.size&&!ending){input.held=true;input.x=clamp(input.x+((keys.has('ArrowRight')?1:0)-(keys.has('ArrowLeft')?1:0))*dt*1.4,-1.1,1.1);input.y=clamp(input.y+((keys.has('ArrowUp')?1:0)-(keys.has('ArrowDown')?1:0))*dt*.65,0,1.2);}if(!ending){step(s,input,dt);render();}if(!closed)raf=requestAnimationFrame(tick);}
  document.body.append(d);d.showModal();grip.focus();raf=requestAnimationFrame(tick);return cleanup;
 }
 function edit(data,save,host){
  const cfg=data.minigames?.rootPull||{};
  function field(ru,uk,key,type){const l=document.createElement('label'),i=document.createElement('input');l.textContent=t(ru,uk);i.type=type||'text';if(type==='checkbox')i.checked=!!cfg[key];else i.value=cfg[key]||'';i.onchange=()=>save(p=>{p.minigames=p.minigames||{};p.minigames.rootPull=Object.assign({},p.minigames.rootPull,{[key]:type==='checkbox'?i.checked:i.value});});l.append(i);host.append(l);return i;}
  field('Включить','Увімкнути','enabled','checkbox');
  [['startNodeId','Диалог запуска','Діалог запуску'],['successNodeId','Корень извлечён','Корінь витягнуто'],['failureNodeId','Корень оборван','Корінь обірвано'],['abortNodeId','Выход без попытки','Вихід без спроби'],['repeatNodeId','Повтор после успеха','Повтор після успіху'],['failureRepeatNodeId','Повтор после обрыва','Повтор після обриву'],['successFlag','Флаг успеха','Прапорець успіху'],['failureFlag','Флаг обрыва','Прапорець обриву']].forEach(v=>field(v[1],v[2],v[0]));
  [['image','Ближний кадр','Ближній кадр','soil-closeup-v1.png'],['rootImage','Корень · PNG с прозрачностью','Корінь · PNG з прозорістю','root-sprite-v1.png']].forEach(v=>{const i=field(v[1],v[2],v[0]);i.value=cfg[v[0]]||assets+v[3];w.ZargotaStoryAssets?.attach(i,'image');});
  const enabled=field('Звуки мини-игры','Звуки мінігри','soundEnabled','checkbox');enabled.checked=cfg.soundEnabled!==false;
  const volume=field('Громкость · 0–1','Гучність · 0–1','soundVolume','number');volume.min=0;volume.max=1;volume.step=.05;volume.value=cfg.soundVolume??.3;
  [['rock','Расшатывание','Розхитування'],['strain','Надрыв','Надрив'],['break','Обрыв','Обрив'],['release','Вытягивание','Витягування']].forEach(v=>{const i=field(v[1],v[2],v[0]+'Sound');i.value=cfg[v[0]+'Sound']||'assets/stories/audio/esteros/root-pull/'+v[0]+'.wav';w.ZargotaStoryAssets?.attach(i,'audio');});
  const preview=document.createElement('button');preview.type='button';preview.textContent=t('Проверить мини-игру','Перевірити мінігру');preview.onclick=()=>open(data.minigames?.rootPull||{},true,()=>{});host.append(preview);
 }
 w.ZargotaRootPull={open,createState,step};
 w.ZargotaMinigames.register({id:'rootPull',name:'Расшатать корень',nameUk:'Розхитати корінь',description:'Освободить корень из земли, не оборвав стебли.',descriptionUk:'Звільнити корінь із землі, не обірвавши стебла.',edit});
})(window);
