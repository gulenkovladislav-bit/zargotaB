(function(w){
 'use strict';
 function create(mixer){
  let sceneId=null,config=null,token=null,host=null,audio=null,impact=null,bloodAt=null,lethal=false,deathTimer=0,cleanupTimer=0;
  let vignette=null,fadeFrame=0,carryTarget=null,carryAt=null,carryOpacity=.45,audioRegistered=false;
  const preloaded=new Map();
  function clearVisual(){token?.querySelectorAll('.zg-reeds-token-injury').forEach(e=>e.remove());}
  function draw(){
   clearTimeout(cleanupTimer);clearVisual();if(!token||bloodAt===null||!config)return;
   const elapsed=Math.max(0,performance.now()-bloodAt),duration=9000;
   if(!lethal&&elapsed>=duration)return;
   const overlay=document.createElement('span');overlay.className='zg-reeds-token-injury'+(lethal?' is-lethal':'');overlay.setAttribute('aria-hidden','true');
   for(const [kind,src] of [['drops',config.drops],['claws',config.claws]]){
    if(!src)continue;const img=document.createElement('img');img.alt='';img.draggable=false;img.src=src;img.className='zg-reeds-'+kind;
    img.style.animationDelay=-elapsed+'ms';overlay.append(img);
   }
   token.append(overlay);
   if(!lethal)cleanupTimer=setTimeout(clearVisual,Math.max(0,duration-elapsed));
  }
  function stopAudio(){if(!audio)return;mixer?.unregister(audio);audioRegistered=false;audio.pause();audio.removeAttribute('src');audio.load();audio=null;}
  function stopImpact(){if(!impact)return;mixer?.unregister(impact);impact.pause();impact.removeAttribute('src');impact.load();impact=null;}
  function clearVignette(){cancelAnimationFrame(fadeFrame);fadeFrame=0;vignette?.remove();vignette=null;}
  function dispose(){clearTimeout(deathTimer);clearTimeout(cleanupTimer);deathTimer=cleanupTimer=0;clearVisual();clearVignette();stopAudio();stopImpact();sceneId=null;token=host=null;config=null;bloodAt=null;lethal=false;carryTarget=null;carryAt=null;}
  function carryFraction(now){
   if(carryAt===null)return 0;
   const hold=Math.max(0,Number(config?.carryHoldSeconds??4))*1000,fade=Math.max(1,Number(config?.carryFadeSeconds??14))*1000;
   return Math.max(0,Math.min(1,(now-carryAt-hold)/fade));
  }
  function redLevel(now){return carryAt===null?.45+.45*(1-Math.min(1,Math.max(0,now-bloodAt)/9000)):carryOpacity*(1-carryFraction(now));}
  function envelope(){
   fadeFrame=0;if(bloodAt===null)return;
   const now=performance.now(),q=carryFraction(now);
   if(vignette)vignette.style.opacity=String(redLevel(now));
   if(carryAt!==null&&audio){if(mixer&&audioRegistered)mixer.gain(audio,.55*(1-q));else audio.volume=.55*(1-q);}
   if(carryAt!==null&&q>=1){dispose();return;}
   if(carryAt!==null||now-bloodAt<9000)fadeFrame=requestAnimationFrame(envelope);
  }
  function showVignette(){
   if(!host||bloodAt===null)return;
   if(!vignette){vignette=document.createElement('div');vignette.className='zg-reeds-injury-vignette';vignette.setAttribute('aria-hidden','true');host.append(vignette);}
   cancelAnimationFrame(fadeFrame);envelope();
  }
  // The mixer is reset between scenes. Detach, rather than stop/replay, this
  // one living heartbeat; the destination adopts it after the scene change.
  function prepareTransition(id){
   if(!id||id!==config?.carryToSceneId||bloodAt===null||lethal)return false;
   carryTarget=id;carryOpacity=redLevel(performance.now());
   cancelAnimationFrame(fadeFrame);fadeFrame=0;if(vignette)vignette.style.opacity=String(carryOpacity);
   clearVisual();token=null;stopImpact();
   if(audio&&audioRegistered){mixer?.unregister(audio);audioRegistered=false;}
   return true;
  }
  function mount(id,cfg,hero,root){
   const carried=!cfg&&bloodAt!==null&&!lethal&&(carryTarget===id||(sceneId===id&&carryAt!==null));
   if(carried){
    clearVisual();sceneId=id;token=hero;host=root||host;
    if(carryAt===null)carryAt=performance.now();carryTarget=null;
    if(audio&&!audioRegistered){mixer?.register(audio,'reeds-heartbeat',false,.55*(1-carryFraction(performance.now())));audioRegistered=!!mixer;}
    draw();showVignette();return;
   }
   if(id!==sceneId||!cfg){dispose();sceneId=id;}else clearVisual();
   config=cfg||null;token=hero;host=root||null;if(config){
    const impactSrc=config.impact||'assets/stories/audio/esteros/reeds-hit-v1/flesh-impact-v2.wav';
    if(!impact||impact.getAttribute('src')!==impactSrc){stopImpact();impact=new Audio(impactSrc);impact.preload='auto';impact.load();mixer?.register(impact,'reeds-hit',false,1);if(!mixer)impact.volume=1;}
    for(const src of [config.drops,config.claws])if(src&&!preloaded.has(src)){const img=document.createElement('img');img.src=src;preloaded.set(src,img);img.decode?.().catch(()=>{});}
    draw();showVignette();
   }
  }
  function hit(dead,done){
   if(!config||!token){if(dead)done?.();return;}
   bloodAt=performance.now();lethal=!!dead;carryAt=null;carryTarget=null;draw();showVignette();
   if(impact){const current=impact;current.currentTime=0;current.play()?.then(()=>{if(current!==impact)current.pause();}).catch(()=>{});}
   if(!audio&&config.heartbeat){
    audio=new Audio(config.heartbeat);audio.loop=true;audio.playbackRate=.72;audio.preservesPitch=false;
    mixer?.register(audio,'reeds-heartbeat',false,.55);audioRegistered=!!mixer;if(!mixer)audio.volume=.55;
    const current=audio;const pending=audio.play();pending?.then(()=>{if(current!==audio)current.pause();}).catch(()=>{});
   }
   if(dead){clearTimeout(deathTimer);deathTimer=setTimeout(()=>{deathTimer=0;stopAudio();clearVignette();done?.();},1200);}
  }
  return {mount,hit,prepareTransition,dispose};
 }
 w.ZargotaReedsInjury={create};
})(window);
