(function(w){
 'use strict';
 const t=(ru,uk)=>w.ZargotaI18n?.getLocale()==='uk'?uk:ru;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function sample(seconds,cfg){
  const progress=clamp(seconds/(cfg.riseSeconds||150),0,1);
  const presence=clamp((seconds-(cfg.appearSeconds||90))/(cfg.appearFadeSeconds||35),0,1);
  return {progress,presence,zoom:1+progress*.12,darkness:progress*.66,volume:.055+progress*.19};
 }
 // Poses are authored against landmarks; neither walking nor looking drags the figure.
 function stagingSample(progress,poses){
  const q=clamp(progress,0,1);let index=0;
  for(let i=1;i<poses.length;i++)if(q>=poses[i].at)index=i;
  const pose=poses[index],next=poses[index+1],fade=.009;
  const fadeIn=index?clamp((q-pose.at)/fade,0,1):1;
  const fadeOut=next?clamp((next.at-q)/fade,0,1):1;
  return {pose,index,visibility:Math.min(fadeIn,fadeOut)};
 }
 function create(ctx){
  let cfg=null,id='',elapsed=0,last=0,frame=0,shade=null,sprite=null,modal=null,lookSeconds=0,audioStarted=false,closed=false,lastZoomAt=0,approach=null,thought=null,death=null,contact=null,apparition=null,previousPosition=null;
  const reduced=()=>w.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let respite=null,watch=null,cues=[];
  function cue(src,gain){if(src&&ctx.cue){const stop=ctx.cue(src,gain);if(stop)cues.push(stop);}}
  function img(src,cls,parent){const el=document.createElement('img');el.src=src;el.alt='';el.draggable=false;el.className=cls;parent.append(el);return el;}
  function fogFigure(cls,parent){
   if(!cfg.fogLayers)return img(cfg.sprite,cls,parent);
   const el=document.createElement('div');el.className=cls+' zg-dread-fog-material';el.setAttribute('aria-hidden','true');
   for(let i=0;i<6;i++)img(cfg.sprite,'zg-dread-fog-part',el);
   parent.append(el);return el;
  }
  function closeLook(){if(thought)ctx.root.append(thought);if(!modal)return;respite?.looked();const old=modal;modal=null;old.close();old.remove();ctx.lock(false);ctx.root.focus({preventScroll:true});}
  function dispose(){watch?.dispose();watch=null;cues.forEach(stop=>stop());cues=[];ctx.ambientMix?.(null);delete ctx.root.dataset.groveStage;delete ctx.root.dataset.groveDirection;contact?.dispose();contact=null;closed=true;cancelAnimationFrame(frame);frame=0;closeLook();shade?.remove();sprite?.remove();thought?.remove();thought=null;death?.close();death?.remove();death=null;shade=sprite=null;ctx.root.classList.remove('has-staged-dread','has-corridor-dread');ctx.root.style.removeProperty('--dread-touch');ctx.root.style.removeProperty('--dread-portrait-opacity');if(audioStarted)ctx.music({action:'stop',fadeOutMs:1200});audioStarted=false;ctx.zoom(1);}
  function openLook(){
   if(watch)return watch.open();
   if(cfg?.respite?.direction==='rest-only')return false;
   if(contact)return contact.open();
   if(!cfg||modal||approach?.dead||apparition?.dead)return false;
   ctx.lock(true);lookSeconds=0;
   modal=document.createElement('dialog');modal.className='zg-dread-look';
   if(cfg.staging?.poses?.length||apparition)modal.classList.add('is-staged');
   modal.setAttribute('aria-label',t('Тёмный проход между деревьями','Темний прохід між деревами'));
   img(cfg.lookImage,'zg-dread-look-bg',modal);fogFigure('zg-dread-look-creature',modal);
   const fog=document.createElement('div');fog.className='zg-dread-look-shade';modal.append(fog);
   const leave=document.createElement('button');leave.textContent=t('Отойти','Відійти');leave.onclick=closeLook;modal.append(leave);
   modal.addEventListener('cancel',e=>{e.preventDefault();closeLook();});
   // Stop the player's global Escape handler from exiting the episode.
   modal.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeLook();}});
   ctx.root.append(modal);modal.showModal();leave.focus();if(thought)modal.append(thought);if(approach)paintApproach();if(apparition)paintApparition();return true;
  }
  function mount(config,sceneId){
   const same=sceneId===id;
   if(same&&watch&&config?.enabled&&config.respite?.direction==='whisper-watch'){cfg=config;watch.remount(config);return;}
   if(same&&cfg===config&&shade?.isConnected&&sprite?.isConnected)return;
   dispose();closed=false;cfg=config;id=sceneId;approach=apparition=null;respite=null;previousPosition=null;
   if(cfg?.enabled&&cfg.respite?.direction==='whisper-watch'&&w.ZargotaGroveWatch){watch=w.ZargotaGroveWatch.create(ctx,cfg,id);return;}
   if(cfg?.enabled&&cfg.respite?.enabled&&cfg.respite.direction==='rest-only'&&w.ZargotaGroveRespite){
    const saved=ctx.progress[id],recovered=saved?.mode==='rest-only'?saved.respite:null;
    respite=w.ZargotaGroveRespite.create(cfg.respite,recovered,ctx);
    ctx.progress[id]={mode:'rest-only',respite:respite.state};
    ctx.root.dataset.groveDirection='rest-only';ctx.root.dataset.groveStage=String(respite.state.stage);
    last=performance.now();frame=requestAnimationFrame(tick);return;
   }
   if(cfg?.enabled&&cfg.contact?.enabled&&w.ZargotaWhisperContact){contact=w.ZargotaWhisperContact.create(ctx,cfg,id);return;}
   elapsed=Number(ctx.progress[id])||0;if(!same)lookSeconds=0;
   const saved=ctx.progress[id];
   // A save from the discarded answer-driven encounter has no approach clock.
   if(cfg?.apparitions?.enabled&&cfg.apparitions.poses?.length){
    const poses=cfg.apparitions.poses;
    apparition=saved?.mode==='apparitions'&&Number.isInteger(saved.index)&&poses[saved.index]&&['in','hold','out','gap'].includes(saved.phase)&&Number.isFinite(saved.age)
     ? saved : {mode:'apparitions',index:0,phase:'in',age:0,hold:cfg.apparitions.holdSeconds||16,warned:false,dead:false};
    ctx.progress[id]=apparition;previousPosition={...ctx.position()};
    if(cfg.respite?.enabled&&w.ZargotaGroveRespite){
     const legacy=saved?.mode==='apparitions'&&!saved.respite&&(saved.warned||saved.visited?.length>1);
     const recovered=legacy||ctx.flags?.()[cfg.respite.readyFlag]?{version:1,stage:3,age:0,unlocked:true,looked:true,stepPlayed:true,reactionStarted:true}:apparition.respite;
     respite=w.ZargotaGroveRespite.create(cfg.respite,recovered,Object.assign({},ctx,{cue}));apparition.respite=respite.state;
    }
    // A resumed encounter must not materialise on top of a moved/spawned hero.
    if(!apparition.dead&&distanceToPose(poses[apparition.index])<spawnClearance()){apparition.phase='gap';apparition.age=0;}
   }else approach=cfg?.approach?.enabled?(saved&&Number.isFinite(saved.seconds)&&Number.isFinite(saved.watched)?saved:{seconds:0,watched:0,warnings:0,grace:0,dead:false}):null;
   if(approach)ctx.progress[id]=approach;
   if(!cfg?.enabled)return;
   ctx.root.classList.toggle('has-staged-dread',!!cfg.staging?.poses?.length||!!apparition);
   ctx.root.classList.toggle('has-corridor-dread',!!cfg.fogLayers);
   shade=document.createElement('div');shade.className='zg-dread-vignette';ctx.root.append(shade);
   sprite=fogFigure('zg-dread-world-creature',ctx.world());sprite.style.left=(cfg.x||49)+'%';sprite.style.top=(cfg.y||24)+'%';
   last=performance.now();if(apparition){paintApparition();if(apparition.dead){defeat();return;}}if(approach){paintApproach();if(approach.grace>0)showThought(approach.warnings-1);if(approach.dead){defeat();return;}}frame=requestAnimationFrame(tick);
  }
  function cellPoint(p){const g=ctx.geometry?.()||{width:24,height:16};return {x:p.x*g.width/100,y:p.y*g.height/100};}
  function distanceToPose(p,from=ctx.position(),to=from){
   const anchor=respite&&cfg.apparitions.poses.includes(p)?{x:p.x,y:p.y-p.height*.45/((ctx.geometry?.().height||16)*(ctx.geometry?.().gridSize||64))*100}:p;
   const a=cellPoint(from),b=cellPoint(to),c=cellPoint(anchor),dx=b.x-a.x,dy=b.y-a.y;
   const q=dx*dx+dy*dy?clamp(((c.x-a.x)*dx+(c.y-a.y)*dy)/(dx*dx+dy*dy),0,1):0;
   return Math.hypot(c.x-a.x-q*dx,c.y-a.y-q*dy);
  }
  function spawnClearance(){return (cfg.apparitions.warningRadiusCells||2.8)+1;}
  function apparitionVisibility(){
   if(respite&&!respite.visible())return 0;
   const a=cfg.apparitions;
   if(apparition.phase==='gap')return 0;
   if(apparition.phase==='in')return clamp(apparition.age/(a.fadeInSeconds||2.4),0,1);
   if(apparition.phase==='out')return 1-clamp(apparition.age/(a.fadeOutSeconds||1.6),0,1);
   return 1;
  }
  function paintApparition(){
   const a=cfg.apparitions,p=a.poses[apparition.index],visible=apparitionVisibility();
   const opacity=visible*(p.opacity??.6)*clamp(a.opacityScale??.3,0,1);
   sprite.dataset.dreadStage=String(apparition.index);sprite.dataset.dreadPhase=apparition.phase;
   sprite.style.left=p.x+'%';sprite.style.top=p.y+'%';sprite.style.height=p.height+'px';
   sprite.style.transform='translate(-50%,-100%)';sprite.style.opacity=opacity;
   sprite.style.filter=cfg.respite?.direction==='foraging'?'blur(.35px) brightness(1.08) saturate(.55)':'blur(.8px) brightness(.82) saturate(.55)';
   const mix=respite?.mix();shade.style.opacity=mix?mix.darkness:.12;ctx.zoom(1);
   if(respite){ctx.root.dataset.groveStage=String(respite.state.stage);ctx.root.dataset.groveDirection=cfg.respite.direction||'';}
   if(modal){
    modal.querySelector('.zg-dread-look-bg').style.transform='none';
    modal.querySelector('.zg-dread-look-shade').style.opacity=.14;
    const figure=modal.querySelector('.zg-dread-look-creature');
    // This view shows the actual passage, not a second copy of a figure elsewhere.
    figure.style.left=(p.lookX??50)+'%';figure.style.top=(p.lookY??40)+'%';
    figure.style.height=(p.lookHeight??18)+'%';figure.style.opacity=p.inPassage?opacity:0;
    figure.style.transform='translate(-50%,-100%)';figure.style.filter='blur(1px) brightness(.85) saturate(.55)';
   }
   const proximity=1-clamp(distanceToPose(p)/9,0,1);
   if(cfg.respite?.direction==='foraging')ctx.ambientMix?.(mix.background);
   else{ctx.gain(mix?mix.whisper+visible*proximity*.055:.045+visible*proximity*.09);ctx.duck?.(mix?mix.background:.8-visible*proximity*.3);}
  }
  function relocateApparition(){
   if(!respite&&ctx.moving?.())return false;
   const a=cfg.apparitions,eligible=a.poses.map((p,i)=>i).filter(i=>i!==apparition.index&&distanceToPose(a.poses[i])>=spawnClearance());
   if(!eligible.length)return false;
   // Visit different landmarks before repeating, without a front-to-back order.
   let unseen=eligible.filter(i=>!(apparition.visited||[]).includes(i));
   if(!unseen.length){apparition.visited=[apparition.index];unseen=eligible;}
   apparition.index=unseen[Math.floor(Math.random()*unseen.length)];
   apparition.visited=[...(apparition.visited||[]),apparition.index];
   apparition.phase='in';apparition.age=0;apparition.hold=(a.holdSeconds||16)+Math.random()*4;
   if(respite){apparition.warned=false;respite.didShift?.();}
   previousPosition={...ctx.position()};return true;
  }
  function advanceApparition(dt){
   if(respite){
    const before=respite.visible();respite.tick(dt,{modal:!!modal,moving:!!ctx.moving?.(),visible:apparitionVisibility()});
    if(!before&&respite.visible()){const safe=cfg.apparitions.poses.findIndex(p=>distanceToPose(p)>=spawnClearance());apparition.index=modal?0:safe<0?0:safe;apparition.phase='in';apparition.age=0;apparition.hold=24;}
    if(!respite.visible()){previousPosition={...ctx.position()};paintApparition();return;}
    // Close-up can reveal the passage gradually, but cannot deliver contact damage.
    if(modal){if(apparition.phase==='in'){apparition.age+=dt;if(apparition.age>=cfg.apparitions.fadeInSeconds){apparition.phase='hold';apparition.age=0;}}paintApparition();return;}
    if(respite.shiftRequested?.()&&apparition.phase==='hold'){apparition.phase='out';apparition.age=0;}
   }
   const a=cfg.apparitions,p=a.poses[apparition.index],position=ctx.position(),previous=previousPosition||position;
   previousPosition={...position};
   const moved=distanceToPose(position,previous)>.001,distance=distanceToPose(p),swept=distanceToPose(p,previous,position);
   const visible=apparitionVisibility(),warning=a.warningRadiusCells||2.8;
   // Reading stops movement in the existing dialogue player. A new approach is
   // required afterwards; no timer, invisible figure or relocation can kill.
   if((!respite||respite.unlocked())&&visible>.5&&apparition.phase!=='out'&&moved&&swept<=warning){
    if(!apparition.warned){
     if(ctx.dialogue?.(a.warningNodeId))apparition.warned=true;
     paintApparition();return;
    }
    if(apparition.phase==='hold'&&swept<=(a.lethalRadiusCells||1)&&distance<distanceToPose(p,previous)){
     defeat();return;
    }
   }
   const near=distance<warning+.5;
   if(!(apparition.phase==='hold'&&(near||(respite&&!respite.unlocked()))))apparition.age+=dt;
   if(apparition.phase==='in'&&apparition.age>=(a.fadeInSeconds||2.4)){apparition.phase='hold';apparition.age=0;}
   else if(apparition.phase==='hold'&&apparition.age>=apparition.hold){apparition.phase='out';apparition.age=0;}
   else if(apparition.phase==='out'&&apparition.age>=(a.fadeOutSeconds||1.6)){apparition.phase='gap';apparition.age=0;}
   else if(apparition.phase==='gap'&&apparition.age>=(a.gapSeconds||1.4))relocateApparition();
   paintApparition();
  }
  // Opt-in encounter clock shared by the location and the close-up. Gaze never resets it.
  function showThought(index){
   thought?.remove();const line=ctx.warning?.(cfg.approach.warningNodeIds?.[index]);
   if(!line?.text)return;
   thought=document.createElement('div');thought.className='zg-dread-thought';thought.setAttribute('role','status');
   if(line.portrait)img(line.portrait,'zg-dread-thought-portrait',thought);
   const text=document.createElement('p');text.textContent=line.text;thought.append(text);(modal||ctx.root).append(thought);
  }
  function paintStaged(q){
   const step=stagingSample(q,cfg.staging.poses),p=step.pose;
   ctx.zoom(1);shade.style.opacity=.08+q*.34;
   sprite.dataset.dreadStage=String(step.index);
   sprite.style.left=p.x+'%';sprite.style.top=p.y+'%';sprite.style.height=p.height+'px';
   sprite.style.transform='translate(-50%,-100%)';
   sprite.style.opacity=step.visibility*(p.opacity??(.22+q*.58));
   sprite.style.filter='blur('+Math.max(.35,1.1-q*.8)+'px) brightness('+(cfg.fogLayers ? .72+q*.16 : .55+q*.17)+') saturate(.55)';
   if(modal){
    modal.querySelector('.zg-dread-look-bg').style.transform='none';
    modal.querySelector('.zg-dread-look-shade').style.opacity=.12+q*.27;
    const figure=modal.querySelector('.zg-dread-look-creature');
    figure.style.left=(p.lookX||50)+'%';figure.style.top=(p.lookY||50)+'%';
    figure.style.height=(p.lookHeight||25)+'%';figure.style.opacity=step.visibility*(.3+q*.55);
    figure.style.transform='translate(-50%,-100%)';figure.style.filter='blur('+Math.max(.4,1.4-q)+'px) brightness('+(cfg.fogLayers ? .78+q*.16 : .58+q*.15)+') saturate(.55)';
   }
   // Slow level change preserves continuous sound across the moments of disappearance.
   ctx.gain(.045+q*.17);
   if(cfg.fogLayers){
    ctx.duck?.(.78-q*.72);
    const touch=clamp((q-.84)/.16,0,1);
    ctx.root.style.setProperty('--dread-touch',String(touch));
    ctx.root.style.setProperty('--dread-portrait-opacity',String(1-touch));
   }
  }
  function paintApproach(){
   const q=clamp(approach.seconds/(cfg.approach.durationSeconds||60),0,1),p=ctx.position?.()||{x:50,y:90};
   if(cfg.staging?.poses?.length){paintStaged(q);return;}
   shade.style.opacity=q*.7;
   ctx.zoom(reduced()?1:1+q*.12);
   sprite.style.opacity=.12+q*.76;sprite.style.height=(cfg.size||185)*(.55+q*1.1)+'px';
   // Its feet approach the hero along the same line; there is no walking cycle.
   sprite.style.left=((cfg.x||49)+(p.x-(cfg.x||49))*q*.75)+'%';
   sprite.style.top=((cfg.y||24)+(p.y-(cfg.y||24))*q*.85)+'%';
   sprite.style.transform='translate(-50%,-100%)';
   if(modal){
    modal.querySelector('.zg-dread-look-bg').style.transform='scale('+(reduced()?1:1+q*.2)+')';
    modal.querySelector('.zg-dread-look-shade').style.opacity=.12+q*.5;
    const figure=modal.querySelector('.zg-dread-look-creature');
    figure.style.opacity=.2+q*.67;figure.style.height=(13+q*62)+'%';figure.style.top=(38+q*20)+'%';
    figure.style.transform='translate(-50%,-50%)';
    figure.style.filter='blur(2.3px) brightness('+( .65+q*.2)+')';
   }
   ctx.gain(.055+q*.19);
  }
  function defeat(){
   if(death)return;
   if(apparition)apparition.dead=true;else approach.dead=true;closeLook();thought?.remove();thought=null;ctx.lock(true);ctx.defeat?.();
   death=document.createElement('dialog');death.className='zg-dread-death';
   death.setAttribute('aria-label',t('Эстерос погиб','Естерос загинув'));
   const title=document.createElement('p');title.textContent=t('Эстерос погиб','Естерос загинув');death.append(title);
   const leave=document.createElement('button');leave.textContent=t('Выйти из эпизода','Вийти з епізоду');
   leave.onclick=()=>ctx.exit?.();death.append(leave);death.addEventListener('cancel',e=>e.preventDefault());
   ctx.root.append(death);death.showModal();leave.focus();
   ctx.music({action:'stop',fadeOutMs:1600});audioStarted=false;
  }
  function advanceApproach(dt){
   if(approach.grace>0){approach.grace=Math.max(0,approach.grace-dt);if(!approach.grace){thought?.remove();thought=null;}paintApproach();return;}
   const a=cfg.approach;
   if(modal)approach.watched+=dt;
   const speed=1+clamp((approach.watched-(a.lookAccelerateAfter||10))/(a.lookAccelerateSeconds||12),0,1)*((a.maxSpeed||2.4)-1);
   const duration=a.durationSeconds||60;
   approach.seconds=Math.min(duration,approach.seconds+dt*speed);
   const thresholds=a.warningAt||[.28,.68];
   if(approach.warnings<2&&approach.seconds/duration>=thresholds[approach.warnings]){
    showThought(approach.warnings++);approach.grace=a.warningSeconds||6;
   }
   paintApproach();
   if(approach.seconds>=duration&&approach.warnings>=2&&!approach.grace)defeat();
  }
  function tick(now){
   frame=0;if(closed)return;
   const dt=Math.min(.1,Math.max(0,(now-last)/1000));last=now;
   if(cfg.respite?.direction==='rest-only'&&respite){
    if(!document.hidden&&!ctx.paused())respite.tick(dt,{modal:false});
    ctx.root.dataset.groveStage=String(respite.state.stage);
    frame=requestAnimationFrame(tick);return;
   }
   if(!document.hidden&&(!ctx.paused()||modal)){
    if(!approach&&!apparition){elapsed+=dt;ctx.progress[id]=elapsed;}
    if(cfg.respite?.direction!=='foraging'&&!audioStarted&&(!respite||respite.state.stage>0)){ctx.music({action:'play',sound:cfg.sound,loop:true,volume:respite?0:.055,fadeInMs:cfg.soundFadeInMs||4000,fadeOutMs:1200,duck:true,duckVolume:respite?1:cfg.fogLayers ? .78 : 0,duckFadeMs:cfg.duckFadeMs||1800,scope:'dread'});audioStarted=true;}
    if(apparition){if(modal&&!respite)paintApparition();else advanceApparition(dt);if(!apparition.dead)frame=requestAnimationFrame(tick);return;}
    if(approach){advanceApproach(dt);if(!approach.dead)frame=requestAnimationFrame(tick);return;}
    const s=sample(elapsed,cfg);ctx.gain(s.volume);shade.style.opacity=s.darkness;
    if(now-lastZoomAt>=100){ctx.zoom(reduced()?1:s.zoom);lastZoomAt=now;}
    sprite.style.opacity=s.presence*.78;sprite.style.height=(cfg.size||185)*(1+s.presence*.35)+'px';
    sprite.style.transform='translate(-50%,-100%) translate('+(reduced()?0:Math.sin(elapsed*.16)*3)+'px,'+(s.presence*15)+'px)';
    if(modal){
     lookSeconds+=dt;const q=clamp(lookSeconds/(cfg.lookRiseSeconds||90),0,1);
     modal.querySelector('.zg-dread-look-bg').style.transform='scale('+(reduced()?1:1+q*.2)+')';
     modal.querySelector('.zg-dread-look-shade').style.opacity=.2+q*.5;
     const figure=modal.querySelector('.zg-dread-look-creature');figure.style.opacity=clamp((lookSeconds-(cfg.lookAppearSeconds||28))/(cfg.lookFadeSeconds||40),0,.74);
     figure.style.transform='translate(-50%,-50%) scale('+(1+q*.55)+')';ctx.gain(Math.max(s.volume,.08+q*.18));
    }
   }
   frame=requestAnimationFrame(tick);
  }
  return {mount,openLook,dispose,act:action=>contact?.act(action),requestDeparture:()=>watch?watch.requestDeparture():!respite||respite.requestDeparture(),depart:()=>{watch?.depart();respite?.depart();contact?.depart();}};
 }
 function burst(config,ctx,done){
  const dialog=document.createElement('dialog');dialog.className='zg-dread-burst';dialog.setAttribute('aria-label',t('Существо в камышах','Істота в очереті'));
  const image=document.createElement('img');image.src=config.sprite;image.alt='';dialog.append(image);
  const back=document.createElement('button');back.textContent=t('Отступить','Відступити');back.hidden=true;dialog.append(back);
  let finished=false;const finish=()=>{if(finished)return;finished=true;clearTimeout(timer);dialog.close();dialog.remove();done();};
  back.onclick=finish;dialog.addEventListener('cancel',e=>{e.preventDefault();finish();});
  dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();finish();}});
  ctx.root.append(dialog);dialog.showModal();
  const timer=setTimeout(()=>{back.hidden=false;back.focus();},850);
  return finish;
 }
 w.ZargotaDreadEncounter={create,burst,sample,stagingSample};
})(window);
