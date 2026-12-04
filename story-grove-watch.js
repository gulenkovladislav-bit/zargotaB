(function(w){
 'use strict';
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const t=(ru,uk)=>w.ZargotaI18n?.getLocale()==='uk'?uk:ru;
 const smooth=q=>q*q*(3-2*q);
 const between=(a,b,q)=>a+(b-a)*q;
 function create(ctx,config,id){
  let cfg=config,watch=cfg.watch||{},rest=cfg.respite||{};
  const saved=ctx.progress[id];
  const state=saved?.mode==='whisper-watch'&&saved.version===1?saved:
   {mode:'whisper-watch',version:1,age:0,watched:0,observedSeconds:0,lateStarted:false,unlocked:false};
  // Keep existing saves at the same visual stage when slowing the timeline.
  if(saved&&state.tempoVersion!==2){state.age*=2;state.watched*=2;if(state.worldPosition)state.worldPosition.speed/=2;}
  state.tempoVersion=2;
  state.motionClock=Number(state.motionClock)||0;
  ctx.progress[id]=state;
  if(!ctx.completed?.()[state.lateNodeId||rest.lateNodeId])state.lateStarted=false;
  let death=null,sprite=null,modal=null,figure=null,background=null,frame=0,last=performance.now(),lastPaint=0,closed=false,audioStarted=false,lastGain=-1;
  let closingLook=null,closeAnimation=null,warning=null;
  let closeCry=null,nextCryAt=0,cryIndex=0,departed=false;
  const closeCryFiles=w.ZargotaGroveCloseCryFiles||{forward:'assets/stories/esteros/whisperer-audio/cry-forward.wav',reverse:'assets/stories/esteros/whisperer-audio/cry-reverse.wav',duration:7.032};
  function stopCry(){if(closeCry)closeCry();closeCry=null;}
  function updateCloseCry(active){
   const near=state.worldPosition?clamp(1-(distanceToHero()-contactRadius())/(geometry().gridSize*3.75),0,1):0;
   if(!active||departed||state.dead||near<=0){stopCry();nextCryAt=state.age;return;}
   if(!closeCryFiles||!ctx.cue||state.age<nextCryAt)return;
   stopCry();
   // Alternate directions; vary pitch and breathing room without stacking voices.
   const reverse=cryIndex%3===1;
   const rate=cryIndex===0?1:(reverse?.78:.88)+Math.random()*.25;
   const gain=.38+.22*near;
   closeCry=ctx.cue(reverse?closeCryFiles.reverse:closeCryFiles.forward,gain,{rate});
   nextCryAt=state.age+(closeCryFiles.duration||7)/rate+.12+Math.random()*.4;
   cryIndex++;
  }
  let lookBox={width:0,height:0,left:0,top:0};
  const reduced=()=>!!w.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function calm(){return Math.max(0,Number(rest.calmSeconds??22));}
  function presence(){return smooth(clamp((state.age-calm()-(watch.appearDelaySeconds??8))/Math.max(1,(watch.appearFadeSeconds??18)),0,1));}
  function passageDuration(){return 2*Math.max(1,watch.passageSeconds??(watch.approachSeconds??75)*.6);}
  function worldDuration(){return 2*Math.max(1,watch.worldApproachSeconds??(watch.approachSeconds??75)*.35);}
  function duration(){return passageDuration()+worldDuration();}
  function atmosphereDuration(){return passageDuration()+Math.max(worldDuration(),(watch.approachSeconds??75)*1.4);}
  function progress(){return clamp(state.watched/duration(),0,1);}
  function passageProgress(){return clamp(state.watched/passageDuration(),0,1);}
  function passageDistance(){return Math.pow(passageProgress(),2.6);}
  function worldProgress(){return clamp((state.watched-passageDuration())/worldDuration(),0,1);}
  function emerge(){
   if(state.watched<passageDuration())return;
   if(!state.worldDestination){
    const hero=ctx.position?.(),to=watch.worldTo||{x:49,y:58,height:185};
    // Capture once: hero movement must not drag the apparition across the scene.
    state.worldDestination={x:clamp(hero?.x??to.x,0,100),y:clamp(hero?.y??Math.max(to.y,58),0,100),height:Math.max(185,to.height)};
    if(modal)close();
   }
  }
  function geometry(){return ctx.geometry?.()||{width:24,height:16,gridSize:64};}
  function heroPosition(){return ctx.position?.()||state.worldDestination;}
  function contactRadius(){return 24;}
  function distanceToHero(){
   const p=state.worldPosition,h=heroPosition(),g=geometry();
   return p&&h?Math.hypot((h.x-p.x)*g.width*g.gridSize/100,(h.y-p.y)*g.height*g.gridSize/100):Infinity;
  }
  function pursue(dt){
   if(!state.worldDestination||departed)return false;
   const g=geometry(),from=watch.worldFrom||{x:49,y:27,height:90};
   if(!state.worldPosition){
    // Preserve the visible position when loading a save from the old timed path.
    const p=pose(from,state.worldDestination,smooth(worldProgress()));
    const length=Math.hypot((state.worldDestination.x-from.x)*g.width*g.gridSize/100,(state.worldDestination.y-from.y)*g.height*g.gridSize/100);
    state.worldPosition={...p,speed:Math.max(15,length/worldDuration())};
   }
   const p=state.worldPosition,h=heroPosition(),d=distanceToHero();
   p.speed=180+220*clamp(1-d/600,0,1);
   const step=Math.min(d,p.speed*dt),q=d>0?step/d:0;
   p.x+=(h.x-p.x)*q;p.y+=(h.y-p.y)*q;
   p.height=between(from.height,state.worldDestination.height,clamp((state.watched-passageDuration())/2,0,1));
   const touching=distanceToHero()<=contactRadius();
   // The warning grants a silent escape window; pursuit itself never pauses.
   const protectedUntil=Number(state.escapeProtectedUntil)||0;
   state.contactSeconds=touching&&state.age>=protectedUntil?(state.contactSeconds||0)+dt:0;
   // Show the actual contact before replacing the scene with the death screen.
   return state.contactSeconds>=.45;
  }
  function stage(){return state.age<calm()?0:presence()<=0?1:2;}
  function lateNode(){return rest.lateHeardNodeId&&state.age>=calm()+Math.min(5,((watch.whisperFadeSeconds??18)/2)/3)?rest.lateHeardNodeId:rest.lateNodeId;}
  function image(src,cls,parent){const img=document.createElement('img');img.src=src;img.alt='';img.draggable=false;img.className=cls;img.setAttribute('aria-hidden','true');parent.append(img);return img;}
  function attachWorld(){
   const world=ctx.world();
   if(sprite?.isConnected&&sprite.parentNode===world)return;
   sprite?.remove();sprite=image(cfg.sprite,'zg-grove-watch-world',world);
  }
  function pose(from,to,q){return {x:between(from.x,to.x,q),y:between(from.y,to.y,q),height:between(from.height,to.height,q)};}
  function resizeLook(){
   if(!modal)return;
   // Coordinates belong to the source image, including when object-fit:cover
   // crops it on a narrow screen. No layout measurement is needed per frame.
   const width=w.innerWidth,height=w.innerHeight,nw=background?.naturalWidth||1672,nh=background?.naturalHeight||941;
   const scale=Math.max(width/nw,height/nh);
   lookBox={width:nw*scale,height:nh*scale,left:(width-nw*scale)/2,top:(height-nh*scale)/2};
   paint();
  }
  function proximity(){return state.worldPosition?clamp(1-(distanceToHero()-contactRadius())/600,0,1):passageDistance();}
  function paint(){
   const q=smooth(worldProgress()),visible=presence();
   const fear=proximity(),motion=state.motionClock,quiet=reduced();
   // Uneven disappearances, not a full-screen flashing effect.
   const pulse=Math.sin(motion*2.13)+.65*Math.sin(motion*5.37+.8);
   const flicker=quiet?1:pulse<-.75?.04:.48+.52*clamp((pulse+1.2)/2.6,0,1);
   const opacity=clamp(Number(watch.opacity??.12)*1.65,.16,.27)*visible*flicker;
   const twitch=quiet?0:Math.pow(Math.max(0,Math.sin(motion*3.7)*Math.sin(motion*1.31)),8);
   const bend=quiet?0:(Math.sin(motion*2.8)*1.8+twitch*6)*(.18+.82*fear);
   const deform=' skewX('+bend+'deg) scale('+(1-twitch*.12*fear)+','+(1+twitch*.09*fear)+')';
   const fade=smooth(Math.pow(clamp(state.watched/atmosphereDuration(),0,1),1.6));
   ctx.root.style.setProperty('--grove-saturation',String(1-fade*.85));
   ctx.root.style.setProperty('--grove-brightness',String(1-fade*.16));
   ctx.root.classList.add('has-grove-fading');
   document.body?.classList.add('has-grove-fading');
   document.body?.style.setProperty('--grove-saturation',String(1-fade*.85));
   document.body?.style.setProperty('--grove-brightness',String(1-fade*.16));
   const from=watch.worldFrom||{x:49,y:27,height:90},to=watch.worldTo||{x:49,y:38,height:180};
   const destination=state.worldDestination||{x:to.x,y:Math.max(to.y,58),height:Math.max(185,to.height)};
   const p=state.worldPosition||pose(from,destination,q),g=geometry();
   sprite.style.height=(from.height*4)+'px';
   sprite.style.transform='translate3d('+(p.x*g.width*g.gridSize/100)+'px,'+(p.y*g.height*g.gridSize/100)+'px,0) translate(-50%,-100%) scale('+(p.height/from.height)+')';
   sprite.style.transform+=deform;
   sprite.style.opacity=String(opacity*smooth(clamp((state.watched-passageDuration())/1.8,0,1)));
   sprite.dataset.approach=String(worldProgress());
   if(figure){
    const a=watch.lookFrom||{x:50,y:44,height:12},end=watch.lookTo||{x:50,y:69,height:36};
    const b={x:end.x,y:Math.max(100,end.y),height:Math.max(88,end.height)},p=pose(a,b,passageDistance());
    figure.style.height=(a.height*lookBox.height/100)+'px';
    figure.style.transform='translate3d('+(lookBox.left+p.x*lookBox.width/100)+'px,'+(lookBox.top+p.y*lookBox.height/100)+'px,0) translate(-50%,-100%) scale('+(p.height/a.height)+')';
    figure.style.transform+=deform;
    figure.style.opacity=String(opacity*.45);figure.dataset.approach=String(passageProgress());
   }
   ctx.root.dataset.groveDirection='whisper-watch';ctx.root.dataset.groveStage=String(stage());
  }
  function close(){
   if(!modal)return;
   const old=modal;modal=null;figure=null;background=null;
   const finish=()=>{old.close();old.remove();if(closingLook===old){closingLook=null;closeAnimation=null;}if(!state.dead&&!closed&&!modal){ctx.lock(false);ctx.root.focus({preventScroll:true});}};
   if(!state.dead&&!closed&&!reduced()&&old.animate){
    closingLook=old;closeAnimation=old.animate([{opacity:1},{opacity:0}],{duration:650,easing:'ease-in-out',fill:'forwards'});
    closeAnimation.onfinish=finish;
   }else finish();
  }
  function open(){
   if(closed||modal||closingLook||state.dead)return false;
   ctx.lock(true);modal=document.createElement('dialog');modal.className='zg-dread-look is-grove-watch';
   modal.setAttribute('aria-label',t('Всмотреться в проход между деревьями','Вдивитися у прохід між деревами'));
   background=image(cfg.lookImage,'zg-dread-look-bg',modal);background.addEventListener('load',resizeLook);
   if(state.watched<passageDuration())figure=image(cfg.sprite,'zg-grove-watch-figure',modal);
   const shade=document.createElement('div');shade.className='zg-dread-look-shade';modal.append(shade);
   const back=document.createElement('button');back.type='button';back.textContent=t('Отойти','Відійти');back.addEventListener('click',close);modal.append(back);
   modal.addEventListener('cancel',e=>{e.preventDefault();close();});
   modal.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}});
   ctx.root.append(modal);modal.showModal();if(!reduced())modal.animate?.([{opacity:0},{opacity:1}],{duration:650,easing:'ease-in-out'});back.focus();resizeLook();return true;
  }
  function updateSound(active){
   if(state.age<calm())return;
   if(!audioStarted&&cfg.sound){
    ctx.music({action:'play',sound:cfg.sound,loop:true,volume:0,fadeInMs:0,fadeOutMs:900,duck:false,scope:'dread'});
    audioStarted=true;
   }
   if(!audioStarted)return;
   const entry=smooth(clamp((state.age-calm())/18,0,1));
   const near=proximity();
   const level=state.worldPosition?(.6+1.4*near):modal?(.025+.9*near):.65*smooth(clamp((passageDistance()-.65)/.35,0,1));
   const target=active?clamp((watch.soundVolume??.1)*level,0,.25)*entry:0;
   // Same envelope in both views; smooth changes when emerging or moving away.
   const gain=active?Math.max(0,lastGain)+(target-Math.max(0,lastGain))*.04:0;
   if(Math.abs(gain-lastGain)>.00001){ctx.gain(gain);lastGain=gain;}
  }
  function unlock(){state.unlocked=true;ctx.flag?.(rest.readyFlag);}
  function updateWarning(){
   if(!state.escapeWarningShown&&proximity()>=.7){
    const line=ctx.warning?.('route-grove-warning-run');
    if(line?.text){
     state.escapeWarningShown=true;state.escapeWarningUntil=state.age+8;state.escapeProtectedUntil=state.escapeWarningUntil+15;
     warning=document.createElement('div');warning.className='zg-dread-thought';warning.setAttribute('role','status');
     if(line.portrait){const portrait=document.createElement('img');portrait.src=line.portrait;portrait.alt='';portrait.className='zg-dread-thought-portrait';warning.append(portrait);}
     const text=document.createElement('p');text.textContent=line.text;warning.append(text);
    }
   }
   if(warning){if(state.age>=state.escapeWarningUntil){warning.remove();warning=null;}else if(warning.parentNode!==(modal||ctx.root))(modal||ctx.root).append(warning);}
  }
  function tick(now){
   frame=0;if(closed||state.dead)return;
   const dt=clamp((now-last)/1000,0,.1);last=now;
   const active=!document.hidden&&!(ctx.threatPaused?ctx.threatPaused():ctx.paused()&&!modal);
   if(active){
    state.age+=dt;
    state.motionClock+=dt*(state.worldPosition?1.8+2.2*proximity():.035+1.4*Math.pow(proximity(),1.5));
    if(presence()>0){
     state.watched+=dt;
     if(presence()>.4)state.observedSeconds+=dt;
    }
    if(!modal&&state.age>=calm()&&!state.lateStarted){
     const node=lateNode();
     if(!node||ctx.completed?.()[node]||ctx.hasDialogue?.(node)===false){state.lateStarted=true;state.lateNodeId=node;}
     else if(ctx.dialogue(node)){state.lateStarted=true;state.lateNodeId=node;}
    }
    if(!state.unlocked&&presence()>.4)unlock();
    updateWarning();
    emerge();
    if(pursue(dt)){paint();defeat();return;}
   }
   // Interactions keep the threat clock running; only explicit game pauses stop it.
   updateSound(!document.hidden);
   updateCloseCry(active);
   if(now-lastPaint>=33){lastPaint=now;paint();}
   frame=requestAnimationFrame(tick);
  }
  function defeat(){
   if(state.dead&&death)return;
   warning?.remove();warning=null;stopCry();state.dead=true;closeAnimation?.cancel();closingLook?.close();closingLook?.remove();closingLook=null;closeAnimation=null;close();ctx.lock(true);ctx.defeat?.();
   ctx.music({action:'stop',fadeOutMs:500});audioStarted=false;
   ctx.root.classList.add('is-grove-dead');
   death=document.createElement('dialog');death.className='zg-dread-death zg-grove-watch-death';
   death.setAttribute('aria-label',t('Эстерос погиб','Естерос загинув'));
   const title=document.createElement('p');title.textContent=t('Эстерос погиб','Естерос загинув');
   const leave=document.createElement('button');leave.textContent=t('Выйти из эпизода','Вийти з епізоду');leave.onclick=()=>ctx.exit?.();
   death.append(title,leave);death.addEventListener('cancel',e=>e.preventDefault());
   death.addEventListener('keydown',e=>e.stopPropagation());ctx.root.append(death);death.showModal();leave.focus();
  }
  function remount(config){cfg=config;watch=cfg.watch||{};rest=cfg.respite||{};attachWorld();paint();}
  function requestDeparture(){
   if(state.dead)return false;
   if(state.unlocked&&presence()>.4)return true;
   if(!modal)ctx.dialogue(state.age>=calm()?(rest.uneaseBlockedNodeId||watch.blockedNodeId||rest.blockedNodeId):rest.blockedNodeId,true);
   return false;
  }
  function dispose(){
   if(closed)return;warning?.remove();warning=null;stopCry();closed=true;closeAnimation?.cancel();closingLook?.close();closingLook?.remove();closingLook=null;closeAnimation=null;death?.close();death?.remove();ctx.root.classList.remove('is-grove-dead','has-grove-fading');document.body?.classList.remove('has-grove-fading');document.body?.style.removeProperty('--grove-saturation');document.body?.style.removeProperty('--grove-brightness');cancelAnimationFrame(frame);frame=0;close();sprite?.remove();sprite=null;
   w.removeEventListener?.('resize',resizeLook);
   if(audioStarted)ctx.music({action:'stop',fadeOutMs:900});audioStarted=false;
   delete ctx.root.dataset.groveDirection;delete ctx.root.dataset.groveStage;
  }
  attachWorld();emerge();pursue(0);paint();if(state.dead){defeat();return {state,open,close,remount,requestDeparture,depart(){},dispose};}w.addEventListener?.('resize',resizeLook);if(state.unlocked)ctx.flag?.(rest.readyFlag);frame=requestAnimationFrame(tick);
  return {state,open,close,remount,requestDeparture,depart:()=>{departed=true;stopCry();if(state.unlocked)ctx.flag?.(rest.leftFlag);},dispose};
 }
 w.ZargotaGroveWatch={create};
})(window);
