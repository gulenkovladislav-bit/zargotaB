(function(w){
'use strict';
const t=(a,b)=>w.ZargotaI18n?.getLocale()==='uk'?b:a;
let biteEffect=null;
function stopBiteEffect(){if(!biteEffect)return;const effect=biteEffect;biteEffect=null;effect.animation?.cancel();cancelAnimationFrame(effect.audioFrame);if(effect.audio){effect.audio.pause();effect.audio.removeAttribute('src');effect.audio.load();}effect.element.remove();}
function showBiteEffect(audio,gain,cfg={}){
 stopBiteEffect();
 const element=document.createElement('div');element.className='zg-snake-bite-vignette'+(cfg.reedsHit?' is-reeds-hit':'');element.setAttribute('aria-hidden','true');element.setAttribute('popover','manual');
 document.body.append(element);if(element.showPopover)element.showPopover();
 const reduced=w.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const animation=element.animate([{opacity:reduced?.5:.85},{opacity:.5}],{duration:reduced?1:750,fill:'forwards',easing:'ease-out'});
 const effect=biteEffect={element,animation,fading:false,audio,audioFrame:0,holdMs:Math.max(0,Math.min(60,Number(cfg.biteHoldSeconds)||0))*1000,fadeMs:Math.max(1,Math.min(60,Number(cfg.biteFadeSeconds)||10))*1000};
 if(audio){
  audio.muted=false;audio.volume=0;audio.currentTime=0;audio.loop=true;
  const started=performance.now();
  function envelope(now){if(biteEffect!==effect)return;const fade=effect.fadeStarted==null?1:Math.max(0,1-(now-effect.fadeStarted)/10000);audio.volume=gain*Math.min(1,(now-started)/650)*fade;effect.audioFrame=requestAnimationFrame(envelope);}
  audio.play().then(()=>{if(biteEffect!==effect)audio.pause();}).catch(()=>{});
  effect.audioFrame=requestAnimationFrame(envelope);
 }
}
function fadeBiteEffect(reason){
 if(!biteEffect||biteEffect.fading)return;
 if(reason==='resolve'&&biteEffect.holdMs>0)return;
 const effect=biteEffect;effect.fading=true;effect.fadeStarted=performance.now();
 const opacity=getComputedStyle(effect.element).opacity;effect.animation.cancel();
 effect.animation=effect.element.animate([{opacity},{opacity:0}],{delay:effect.holdMs,duration:effect.fadeMs,fill:'both',easing:'ease-in-out'});
 effect.animation.onfinish=()=>{if(biteEffect===effect)stopBiteEffect();};
}
const path=[[470,520],[450,450],[490,395],[530,350],[585,345],[610,300],[650,285]],radius=24,handRadius=12;
function distance(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],u=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(p[0]-a[0]-u*dx,p[1]-a[1]-u*dy);}
function safe(p){return path.slice(1).some((b,i)=>distance(p,path[i],b)<=radius-handRadius-1);}
function segmentSafe(a,b){const steps=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/5);for(let i=1;i<=steps;i++)if(!safe([a[0]+(b[0]-a[0])*i/steps,a[1]+(b[1]-a[1])*i/steps]))return false;return true;}
function open(cfg,sound,done){
 stopBiteEffect();
 const d=document.createElement('dialog');d.className='zg-snake-reach';d.setAttribute('aria-label',t('Достать яйца','Дістати яйця'));
 const instruction=document.createElement('p');instruction.textContent=t('Зажмите светлую точку и осторожно ведите её по проходу к яйцам. Рука дрожит — удерживайте весь круг внутри прохода. Можно двигаться стрелками.','Затисніть світлу точку й обережно ведіть її проходом до яєць. Рука тремтить — утримуйте все коло всередині проходу. Можна рухатися стрілками.');
 const stage=document.createElement('div');stage.className='zg-snake-stage';stage.style.backgroundImage='url("'+(cfg.image||'assets/stories/esteros/snake/root-hollow.png')+'")';
 d.style.backgroundImage=stage.style.backgroundImage;
 const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=562;canvas.tabIndex=0;canvas.setAttribute('aria-label',instruction.textContent);stage.append(canvas);
 const exit=document.createElement('button');exit.textContent=t('Убрать руку','Прибрати руку');d.append(instruction,stage,exit);document.body.append(d);d.showModal();canvas.focus();
 const strike=new Image();strike.src=cfg.scareImage||'assets/stories/esteros/snake/strike.png';if(strike.src.endsWith('/esteros/snake/strike.png'))strike.src+='?v=black-20261024';
 const bite=sound?new Audio(cfg.sound||'assets/stories/audio/esteros/snake-bite-01-tight.wav'):null;if(bite){bite.preload='auto';bite.playbackRate=Math.max(.5,Math.min(4,Number(cfg.soundRate)||4));bite.preservesPitch=true;bite.load();}
 const heartbeat=sound&&cfg.heartbeatSound?new Audio(cfg.heartbeatSound):null;
 const heartbeatGain=Math.max(0,Math.min(1,Number.isFinite(Number(cfg.heartbeatVolume))?Number(cfg.heartbeatVolume):.45));
 let heartbeatTransferred=false;
 if(heartbeat){heartbeat.preload='auto';heartbeat.loop=true;heartbeat.load();}
 const ctx=canvas.getContext('2d');let pos=path[0].slice(),drag=false,finished=false,timer=0,soundTimer=0,audioFade=0,soundUnlocked=false,striking=false,raf=0,keys=new Set(),last=0,closed=false,aim=pos.slice(),heldFor=0;
 function draw(){ctx.clearRect(0,0,1000,562);ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();path.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.strokeStyle='#e8d8a844';ctx.lineWidth=radius*2;ctx.stroke();ctx.strokeStyle='#14120a99';ctx.lineWidth=radius*2-4;ctx.stroke();ctx.strokeStyle='#d8c69e';ctx.lineWidth=2;ctx.beginPath();ctx.arc(...path.at(-1),15,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#fff2ca';ctx.shadowColor='#fff2ca';ctx.shadowBlur=12;ctx.beginPath();ctx.arc(...pos,handRadius,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}
 function cleanup(){if(closed)return;closed=true;clearTimeout(timer);clearTimeout(soundTimer);if(bite){bite.pause();bite.removeAttribute('src');bite.load();}if(heartbeat&&!heartbeatTransferred){heartbeat.pause();heartbeat.removeAttribute('src');heartbeat.load();}cancelAnimationFrame(raf);clearInterval(audioFade);d.close();d.remove();}
 function finish(result){if(closed)return;cleanup();done(result);}
 // Native media playback also works on file://; MediaElementAudioSource silences local files.
 function unlockSound(){if(!bite||closed||soundUnlocked)return;soundUnlocked=true;[bite,heartbeat].filter(Boolean).forEach(a=>{a.muted=true;const pending=a.play();if(pending)pending.then(()=>{if(closed||striking)return;a.pause();a.currentTime=0;a.muted=false;}).catch(()=>{soundUnlocked=false;a.muted=false;});});}
 function hiss(reveal){
  if(!sound||!bite){reveal();return;}
  striking=true;let revealed=false;
  const show=()=>{if(closed||revealed)return;revealed=true;clearTimeout(soundTimer);reveal();};
  bite.muted=false;bite.volume=Math.max(0,Math.min(1,cfg.soundVolume==null?1:Number(cfg.soundVolume)));bite.currentTime=0;
  bite.playbackRate=Math.max(.5,Math.min(4,Number(cfg.soundRate)||4));
  const gain=bite.volume;
  // Start the lunge only once native audio is playing, not on an unrelated delay.
  soundTimer=setTimeout(show,500);
  bite.play().then(()=>{
   if(closed)return;show();
   audioFade=setInterval(()=>{const remaining=(bite.duration-bite.currentTime)/bite.playbackRate;
    bite.volume=gain*Math.max(0,Math.min(1,remaining/.12));
    if(bite.ended){clearInterval(audioFade);}
   },16);
  }).catch(()=>{show();instruction.textContent=t('Назад! Звук не воспроизвёлся — проверьте файл звука в настройках мини-игры.','Назад! Звук не відтворився — перевірте звуковий файл у налаштуваннях мінігри.');});
 }
 function drift(seconds){const ramp=Math.min(1,seconds/.8)*Math.max(0,Math.min(5,Number(cfg.tremorStrength??1)));return [(5*Math.sin(seconds*1.6)+2*Math.sin(seconds*5))*ramp,(5*Math.sin(seconds*1.1)+2*Math.sin(seconds*4.1))*ramp];}

 function move(p){if(finished||closed)return;if(!segmentSafe(pos,p)){finished=true;drag=false;keys.clear();hiss(()=>{d.classList.add('is-striking');heartbeatTransferred=true;showBiteEffect(heartbeat,heartbeatGain,cfg);const snake=strike;snake.alt='';snake.className='zg-snake-strike';const blur=document.createElement('div');blur.className='zg-snake-strike-edges';blur.setAttribute('aria-hidden','true');d.append(blur,snake);instruction.textContent=t('Назад!','Назад!');timer=setTimeout(()=>finish('failed'),1100);});return;}pos=p;draw();if(Math.hypot(pos[0]-path.at(-1)[0],pos[1]-path.at(-1)[1])<15){finished=true;timer=setTimeout(()=>finish('success'),250);}}
 function point(e){const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)/r.width*1000,(e.clientY-r.top)/r.height*562];}
 canvas.onpointerdown=e=>{if(finished||Math.hypot(point(e)[0]-pos[0],point(e)[1]-pos[1])>30)return;e.preventDefault();unlockSound();aim=pos.slice();heldFor=0;drag=true;canvas.setPointerCapture(e.pointerId);};canvas.onpointermove=e=>{if(drag){aim=point(e);const d=drift(heldFor);move([aim[0]+d[0],aim[1]+d[1]]);}};canvas.onpointerup=canvas.onpointercancel=()=>{drag=false;};
 d.onkeydown=e=>{e.stopPropagation();if(e.key.startsWith('Arrow')){e.preventDefault();unlockSound();if(!keys.size){aim=pos.slice();heldFor=0;}keys.add(e.key);}};d.onkeyup=e=>{e.stopPropagation();keys.delete(e.key);};canvas.onblur=()=>keys.clear();
 function tick(now){const dt=Math.min(.035,(now-last)/1000||0);last=now;if((drag||keys.size)&&!finished){heldFor+=dt;if(keys.size){aim[0]+=((keys.has('ArrowRight')?1:0)-(keys.has('ArrowLeft')?1:0))*75*dt;aim[1]+=((keys.has('ArrowDown')?1:0)-(keys.has('ArrowUp')?1:0))*75*dt;}const d=drift(heldFor);move([aim[0]+d[0],aim[1]+d[1]]);}if(!closed)raf=requestAnimationFrame(tick);}

 exit.onclick=()=>{if(!finished)finish('aborted');};d.oncancel=e=>{e.preventDefault();if(!finished)finish('aborted');};draw();raf=requestAnimationFrame(tick);return cleanup;
}
function edit(data,save,host){const cfg=data.minigames?.snakeReach||{};function field(label,key,type){const l=document.createElement('label'),i=document.createElement('input');l.textContent=label;i.type=type||'text';if(type==='checkbox')i.checked=!!cfg[key];else i.value=cfg[key]??'';i.onchange=()=>save(p=>{p.minigames=p.minigames||{};p.minigames.snakeReach=Object.assign({},p.minigames.snakeReach,{[key]:type==='checkbox'?i.checked:type==='number'?Number(i.value):i.value});});l.append(i);host.append(l);return i;}field(t('Включить','Увімкнути'),'enabled','checkbox');[['startNodeId','Диалог запуска','Діалог запуску'],['successNodeId','Диалог успеха','Діалог успіху'],['failureNodeId','Диалог неудачи','Діалог невдачі']].forEach(p=>field(t(p[1],p[2]),p[0]));const audio=field(t('Звук броска змеи','Звук кидка змії'),'sound');audio.value=cfg.sound||'assets/stories/audio/esteros/snake-bite-01-tight.wav';if(w.ZargotaStoryAssets)w.ZargotaStoryAssets.attach(audio,'audio');const volume=field(t('Громкость звука · 0–1','Гучність звуку · 0–1'),'soundVolume','number');volume.min=0;volume.max=1;volume.step=.1;volume.value=cfg.soundVolume??1;const rate=field(t('Ускорение звука · 0,5–4','Прискорення звуку · 0,5–4'),'soundRate','number');rate.min=.5;rate.max=4;rate.step=.25;rate.value=cfg.soundRate||4;const heart=field(t('Сердцебиение при укусе','Серцебиття при укусі'),'heartbeatSound');if(w.ZargotaStoryAssets)w.ZargotaStoryAssets.attach(heart,'audio');const hv=field(t('Громкость сердцебиения · 0–1','Гучність серцебиття · 0–1'),'heartbeatVolume','number');hv.min=0;hv.max=1;hv.step=.05;hv.value=cfg.heartbeatVolume??.45;const hold=field(t('Виньетка после диалога · задержка, с','Віньєтка після діалогу · затримка, с'),'biteHoldSeconds','number');hold.min=0;hold.max=60;hold.step=1;hold.value=cfg.biteHoldSeconds??0;const fade=field(t('Затухание виньетки · секунды','Згасання віньєтки · секунди'),'biteFadeSeconds','number');fade.min=1;fade.max=60;fade.step=1;fade.value=cfg.biteFadeSeconds??10;const tremor=field(t('Сила дрожания руки · множитель','Сила тремтіння руки · множник'),'tremorStrength','number');tremor.min=0;tremor.max=5;tremor.step=.25;tremor.value=cfg.tremorStrength??1;}
w.ZargotaSnakeReach={showBiteEffect,open,safe,segmentSafe,path,handRadius,fadeBiteEffect,stopBiteEffect};w.ZargotaMinigames.register({id:'snakeReach',name:'Змеиная кладка',nameUk:'Зміїна кладка',description:'Осторожно провести руку под корнем.',descriptionUk:'Обережно провести руку під корінням.',edit});
})(window);
