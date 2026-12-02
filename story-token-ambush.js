(function(w){
 'use strict';
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const local=(o,k)=>w.ZargotaI18n?.getLocale()==='uk'?(o[k+'Uk']||o[k]):o[k];
 // Coordinates are authored percentages; distances and collisions use board pixels.
 function distance(a,b,width,height){return Math.hypot((a.x-b.x)*width/100,(a.y-b.y)*height/100);}
 function crosses(from,to,center,radius,width,height){
  const ax=(from.x-center.x)*width/100,ay=(from.y-center.y)*height/100;
  const dx=(to.x-from.x)*width/100,dy=(to.y-from.y)*height/100;
  // Always let a hero already touching the creature move away.
  if(Math.hypot(ax,ay)<radius&&ax*dx+ay*dy>=0)return false;
  const q=clamp(-(ax*dx+ay*dy)/(dx*dx+dy*dy||1),0,1);
  return Math.hypot(ax+q*dx,ay+q*dy)<radius;
 }
 function create(ctx){
  let cfg,mem,token,landing,shadow,world,frame=0,last=0,closed=true;
  let width=1536,height=1024,musicStarted=false,reduced=false;
  let struggle=null,struggleButton=null,grip=null,grabShade=null,lastPress=-Infinity,slowLeft=0;
  const struggleParticles=new Map();
  function place(p){mem.pos={...p};}
  function startMusic(){if(!musicStarted&&cfg.music){musicStarted=true;ctx.music?.(cfg.music);}}
  function announce(){if(!mem.announced){mem.announced=true;ctx.dialogue?.(cfg.revealNodeId);}}
  function immediateArrival(){return cfg.grab?.enabled&&cfg.grab.immediateFirstAttack;}
  function guardLine(){const line=cfg.guardLine||{y:63,left:39,right:66};return {...line,y:cfg.advance?Math.min(line.y,mem.frontY??line.y):line.y};}
  function phase(name){mem.phase=name;mem.age=0;token.dataset.ambushPhase=name;ctx.phase?.(name);}
  function active(){return mem&&['reveal','hold','crouch','jump'].includes(mem.phase);}
  function road(){return cfg?.mode==='road';}
  function threatening(){return !closed&&road()&&mem&& !['dormant','spent'].includes(mem.phase);}
  function timing(key,fallback){return Math.max(.12,Number(cfg.timing?.[key])||fallback);}
  function text(ru,uk){return ctx.t?ctx.t(ru,uk):(w.ZargotaI18n?.getLocale()==='uk'?uk:ru);}
  function isGrabbing(){return !closed&&mem?.phase==='grab';}
  function speedFactor(){return slowLeft>0?clamp(Number(cfg?.grab?.slowFactor)||.68,.35,1):threatening()&&cfg.grab?.enabled?clamp(Number(cfg?.pursuitSpeedFactor)||1.18,1,1.5):1;}
  function removeStruggle(){
   if(struggle){struggle.remove();struggle=null;struggleButton=null;}
   grip?.remove();grip=null;grabShade?.remove();grabShade=null;
   struggleParticles.forEach(function(animation,piece){animation?.cancel();piece.remove();});struggleParticles.clear();
   ctx.root?.removeEventListener('keydown',struggleKey,true);
   ctx.root?.classList.remove('is-reeds-grabbed');ctx.onGrab?.(false);
  }
  function struggleKey(e){
   if(!isGrabbing()||!['Space','Enter'].includes(e.code))return;
   e.preventDefault();e.stopPropagation();if(!e.repeat)strugglePress();
  }
  function strugglePress(){
   if(!isGrabbing()||document.hidden||ctx.paused()||performance.now()-lastPress<115)return;
   lastPress=performance.now();mem.grab.presses++;
   const q=clamp(mem.grab.presses/(Number(cfg.grab.presses)||6),0,1);
   struggle.style.setProperty('--struggle-progress',String(q));
   struggleButton.classList.remove('is-pulling');
   // Separate press animations via Web Animations; no forced layout reads.
   if(!reduced&&struggleButton.animate)struggleButton.animate([{transform:'translateX(-4px) rotate(-1deg) scale(.96)'},{transform:'translateX(4px) rotate(1deg)'},{transform:'translateX(-2px) rotate(-.4deg)'},{transform:'translateX(0) rotate(0) scale(1)'}],{duration:260,easing:'ease-out'});
   emitStruggleParticles();
   mem.grab.kick=.2;
   if(q===1)endGrab(true);
  }
  function emitStruggleParticles(){
   if(reduced||!struggle)return;
   for(let i=0;i<8;i++){
    const piece=document.createElement('i');piece.className='zg-ambush-struggle-particle';piece.setAttribute('aria-hidden','true');struggle.append(piece);
    const angle=-Math.PI+Math.random()*Math.PI*2,reach=22+Math.random()*29;
    const animation=piece.animate?.([{opacity:.8,transform:'translate3d(0,0,0) rotate(0)'},{opacity:0,transform:'translate3d('+(Math.cos(angle)*reach)+'px,'+(Math.sin(angle)*reach+12)+'px,0) rotate('+(Math.random()*100-50)+'deg)'}],{duration:450,easing:'cubic-bezier(.16,.65,.45,1)',fill:'forwards'});
    if(!animation?.finished){piece.remove();continue;}
    struggleParticles.set(piece,animation);
    const remove=()=>{struggleParticles.delete(piece);piece.remove();};animation.finished.then(remove,remove);
   }
  }
  function showStruggle(){
   removeStruggle();lastPress=-Infinity;
   if(!ctx.root)return;
   grabShade=document.createElement('i');grabShade.className='zg-ambush-struggle-shade';grabShade.setAttribute('aria-hidden','true');ctx.root.append(grabShade);
   struggle=document.createElement('div');struggle.className='zg-ambush-struggle';
   struggle.style.setProperty('--struggle-progress',String((mem.grab?.presses||0)/(Number(cfg.grab.presses)||6)));
   struggleButton=document.createElement('button');struggleButton.type='button';struggleButton.className='zg-ambush-struggle-button';
   struggleButton.setAttribute('aria-label',text('Вырваться — нажимай несколько раз','Вирватися — натискай кілька разів'));
   const icon=document.createElement('span');icon.className='zg-ambush-struggle-icon';icon.setAttribute('aria-hidden','true');
   icon.innerHTML='<svg viewBox="0 0 64 64" fill="none"><path d="M27 37L19 45C13 51 5 43 11 37L21 27C25 23 30 25 32 28M37 27L45 19C51 13 43 5 37 11L27 21C23 25 25 30 28 32"/><path d="M29 39L26 47M39 29L47 26M35 39L40 44M39 35L44 40"/></svg>';
   const label=document.createElement('span');label.textContent=text('Вырваться','Вирватися');
   struggleButton.append(icon,label);struggleButton.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();strugglePress();});
   struggleButton.addEventListener('pointerdown',function(e){e.stopPropagation();});
   const hint=document.createElement('span');hint.className='zg-ambush-struggle-hint';hint.textContent=text('Нажимай · пробел или кнопка','Натискай · пробіл або кнопка');
   struggle.append(struggleButton,hint);ctx.root.append(struggle);
   ctx.root.addEventListener('keydown',struggleKey,true);ctx.root.classList.add('is-reeds-grabbed');
   grip=document.createElement('i');grip.className='zg-ambush-grip';grip.setAttribute('aria-hidden','true');world.append(grip);
   ctx.onGrab?.(true);struggleButton.focus({preventScroll:true});
  }
  function beginGrab(p){
   mem.grab={from:{...p},lastSafe:{...p},water:{...(cfg.grab.water||cfg.roadOrigin||cfg.bank)},presses:0,kick:0};
   phase('grab');showStruggle();
  }
  function endGrab(escaped){
   const returnTo={...mem.pos},g=mem.grab,water=g.water;
   // Older saved grabs may already have crossed the shore mask. Recover their
   // last legal point as well; current drags never leave navigable land.
   if(!ctx.canOccupy(ctx.position())){const safe=[g.lastSafe,g.from].find(p=>p&&ctx.canOccupy(p));if(safe)ctx.dragTo?.(safe);}
   const hero=ctx.position();
   // The broken grip throws the creature away from the hero before it resumes
   // pursuit; recovery is visible and leaves room for the first retreat step.
   if(escaped){const dx=(water.x-hero.x)*width/100,dy=(water.y-hero.y)*height/100,d=Math.hypot(dx,dy)||1;
    returnTo.x=clamp(mem.pos.x+dx/d*54/width*100,2,98);returnTo.y=clamp(mem.pos.y+dy/d*54/height*100,2,98);}
   removeStruggle();
   if(!escaped&&ctx.damage?.(Number(cfg.grab.failureDamage)||1)===false){phase('spent');if(musicStarted){ctx.stopMusic?.();musicStarted=false;}return;}
   slowLeft=escaped?(Number(cfg.grab.slowSeconds)||3):(Number(cfg.grab.woundSlowSeconds)||4.5);
   mem.origin={...mem.pos};mem.target=returnTo;mem.recoverySeconds=Number(cfg.grab.recoverySeconds)||3.4;
   phase('recover');ctx.phase?.('breakaway');
   if(escaped)ctx.flags['route-lurker-broke-free']=true;
   mem.grab=null;
   // Let the ambush land before the hero speaks. The ordinary dialogue pauses
   // recovery too, so reading the escape cue never spends the retreat window.
   if(immediateArrival())announce();
  }
  function dragTick(dt){
   const g=mem.grab,q=clamp(mem.age/(Number(cfg.grab.durationSeconds)||7),0,1),e=q*q*(3-2*q);
   const candidate={x:g.from.x+(g.water.x-g.from.x)*e,y:g.from.y+(g.water.y-g.from.y)*e};
   if(!g.shoreReached){if(ctx.canOccupy(candidate))g.lastSafe={...candidate};else g.shoreReached=true;}
   const p={...(g.lastSafe||g.from)};
   ctx.dragTo?.(p);
   const dx=(g.water.x-p.x)*width/100,dy=(g.water.y-p.y)*height/100,d=Math.hypot(dx,dy)||1;
   const lead=Math.min(64,d);g.kick=Math.max(0,(g.kick||0)-dt);
   place({x:p.x+dx/d*lead/width*100,y:p.y+dy/d*lead/height*100});
   if(grip){grip.style.width=lead+'px';grip.style.transform='translate3d('+(p.x*width/100)+'px,'+(p.y*height/100)+'px,0) rotate('+Math.atan2(dy,dx)+'rad)';}
   if(q===1)endGrab(false);
  }
  function chaseLanding(p){
   // Alternate lateral bursts around the direct approach, so a hero on either
   // branch remains pursued instead of the creature repeating fixed patrol Xs.
   const stop=Number(cfg.advance?.stopY)||28;
   const goal={x:p.x,y:Math.max(stop,p.y)};
   const dx=(goal.x-mem.pos.x)*width/100,dy=(goal.y-mem.pos.y)*height/100,d=Math.hypot(dx,dy);
   if(d<45)return null;
   const step=Math.min(Number(cfg.advance.stepPixels)||120,Math.max(0,d-65)),side=-(mem.side||1);
   const lateral=Math.min(Number(cfg.advance.zigzagPixels)||75,d*.3);
   const point=(bend)=>({x:clamp(mem.pos.x+(dx/d*step-dy/d*bend)/width*100,4,96),y:Math.max(stop,mem.pos.y+(dy/d*step+dx/d*bend)/height*100)});
   const options=[point(lateral*side),point(lateral*-side),point(0)];
   const next=options.find(q=>ctx.canOccupy(q)&&distance(q,mem.pos,width,height)>30&&distance(q,goal,width,height)<d-8);
   if(next)mem.side=side;return next;
  }
  function roadAttack(p,immediate=false){
   if(!['hold','guard'].includes(mem.phase)||(!immediate&&mem.age<timing('reactionSeconds',.8)))return;
   mem.origin={...mem.pos};mem.target={...p};mem.returnTo={...mem.pos};mem.didHit=false;phase(immediate?'lunge':'windup');
   ctx.sound(immediate?(cfg.attackSound||cfg.sound):(cfg.warnSound||cfg.landSound));
  }
  function roadTick(dt,p){
   const line=guardLine(),points=cfg.patrol||[{x:45,y:63},{x:59,y:63}];
   if(mem.phase==='dormant'){
    // Quiet, irregular cues only while exploring this shore, not during reading.
    if(p.y<62&&p.y>25&&p.x>42){
     mem.noiseAge=(mem.noiseAge||0)+dt;
     if(mem.noiseAge>=(mem.nextNoise||4)){
      const cues=cfg.cueSounds||[];if(cues.length)ctx.sound(cues[Math.floor(Math.random()*cues.length)],.16);
      mem.noiseAge=0;mem.nextNoise=5+Math.random()*7;
     }
    }
    if(ctx.flags[cfg.triggerFlag]&&(cfg.triggerAnywhere||p.y<line.y-7)){
     ctx.flags['route-lurker-met']=true;ctx.flags['route-grove-known']=true;
     mem.seen=true;mem.origin={...(cfg.roadOrigin||cfg.bank)};
     mem.target={...(immediateArrival()?p:points[1])};mem.frontY=points[1].y;place(mem.origin);phase('reveal');ctx.lockBag?.(true);startMusic();ctx.sound(cfg.sound);
    }
   }else if(mem.phase==='reveal'){
    const q=clamp(mem.age/timing('revealSeconds',.65),0,1),e=1-Math.pow(1-q,3);
    place({x:mem.origin.x+(mem.target.x-mem.origin.x)*e,y:mem.origin.y+(mem.target.y-mem.origin.y)*e});
    if(q===1){phase('hold');ctx.sound(cfg.landSound);if(immediateArrival())roadAttack(p,true);else announce();}
   }else if(mem.phase==='hold'||mem.phase==='guard'){
    if(distance(p,mem.pos,width,height)<(cfg.attackRadius||175)&&(!cfg.advance||p.y>(cfg.advance.stopY||28)-2)){roadAttack(p);}
    if(['hold','guard'].includes(mem.phase)&&mem.age>(cfg.advance?.pauseSeconds||2.2)){
     // Advance one readable step, alternating sides, never leap beyond the hero.
     const nextY=cfg.advance?Math.min(mem.pos.y,Math.max(cfg.advance.stopY||28,p.y+9,mem.pos.y-(cfg.advance.step||2.5))):line.y;
     const patrol=cfg.advance?points.map(q=>({x:q.x,y:nextY})):points;
     const options=patrol.filter(q=>ctx.canOccupy(q)&&distance(q,mem.pos,width,height)>40);
     const next=cfg.advance?.directChase?chaseLanding(p):options.sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];
     if(next){mem.origin={...mem.pos};mem.target={...next};phase('sidestep');}
    }
   }else if(mem.phase==='sidestep'){
    const q=clamp(mem.age/timing('sidestepSeconds',.45),0,1),e=q*q*(3-2*q);
    place({x:mem.origin.x+(mem.target.x-mem.origin.x)*e,y:mem.origin.y+(mem.target.y-mem.origin.y)*e});
    if(q===1){mem.hops=(mem.hops||0)+1;mem.frontY=Math.min(mem.frontY??line.y,mem.pos.y);phase('hold');ctx.sound(cfg.landSound,.22);}
   }else if(mem.phase==='windup'){
    if(mem.age>=timing('windupSeconds',.65)){phase('lunge');ctx.sound(cfg.attackSound||cfg.sound);}
   }else if(mem.phase==='lunge'){
    const q=clamp(mem.age/timing('lungeSeconds',.24),0,1),previous={...mem.pos};
    place({x:mem.origin.x+(mem.target.x-mem.origin.x)*q,y:mem.origin.y+(mem.target.y-mem.origin.y)*q});
    if(!mem.didHit&&(distance(p,mem.pos,width,height)<85||crosses(previous,mem.pos,p,85,width,height))){
     mem.didHit=true;mem.contacts=(Number(mem.contacts)||0)+1;
     if(cfg.grab?.enabled&&mem.contacts%Math.max(1,Math.round(Number(cfg.grab.everyContacts)||2))===0){beginGrab(p);return;}
     ctx.flags['route-lurker-wounded']=true;
     if(ctx.damage?.(cfg.damage||1)===false){phase('spent');if(musicStarted){ctx.stopMusic?.();musicStarted=false;}return;}
     if(cfg.grab?.enabled)slowLeft=Number(cfg.grab.woundSlowSeconds)||4.5;
    }
    if(q===1){mem.origin={...mem.pos};mem.target={...mem.returnTo};mem.recoverySeconds=0;phase('recover');if(immediateArrival())announce();}
   }else if(mem.phase==='grab'){
    dragTick(dt);
   }else if(mem.phase==='recover'){
    const q=clamp(mem.age/.8,0,1),e=q*q*(3-2*q);
    place({x:mem.origin.x+(mem.target.x-mem.origin.x)*e,y:mem.origin.y+(mem.target.y-mem.origin.y)*e});
    if(mem.age>=(mem.recoverySeconds||timing('recoverSeconds',3.2)))phase('hold');
   }
  }
  function paint(){
   const hidden=mem.phase==='dormant';token.hidden=hidden;shadow.hidden=hidden;
   token.dataset.ambushPhase=mem.phase;

   let lift=0,scale=1,tilt=0;
   if(mem.phase==='reveal'){scale=.6+.4*clamp(mem.age/.7,0,1);lift=-Math.sin(clamp(mem.age/.7,0,1)*Math.PI)*18;}
   if(mem.phase==='crouch'){scale=1-.12*clamp(mem.age/.95,0,1);tilt=mem.side*7;}
   if(mem.phase==='jump'){lift=-Math.sin(clamp(mem.age/.68,0,1)*Math.PI)*54;tilt=mem.side*12;}
   if(road()){
    if(mem.phase==='reveal'){const q=clamp(mem.age/timing('revealSeconds',.65),0,1);lift=-Math.sin(q*Math.PI)*32;scale=.6+.4*q;}
    if(mem.phase==='sidestep'){lift=-Math.sin(clamp(mem.age/timing('sidestepSeconds',.45),0,1)*Math.PI)*3;tilt=mem.target.x>mem.origin.x?3:-3;}
    if(mem.phase==='windup'){scale=1-.1*clamp(mem.age/timing('windupSeconds',.65),0,1);tilt=-7;}
    if(mem.phase==='lunge'){lift=-Math.sin(clamp(mem.age/timing('lungeSeconds',.24),0,1)*Math.PI)*26;scale=1.08;}
    if(mem.phase==='grab'){tilt=Math.sin(mem.age*11)*(mem.grab.kick>0?8:2);scale=1.025;}
   }
   token.style.transform='translate3d('+(mem.pos.x*width/100)+'px,'+(mem.pos.y*height/100)+'px,0) translate(-50%,calc(-50% + '+(reduced?0:lift)+'px)) rotate('+(reduced?0:tilt)+'deg) scale('+scale+')';
   token.style.opacity=mem.phase==='reveal'?String(clamp(mem.age/(road()?Math.min(.5,timing('revealSeconds',.65)):.5),0,1)):'1';
   landing.hidden=road()||mem.phase!=='crouch';
   shadow.style.transform='translate3d('+(mem.pos.x*width/100)+'px,'+(mem.pos.y*height/100)+'px,0) translate(-50%,45px)';
   shadow.style.opacity=mem.phase==='jump'?'.25':'.6';
  }
  function chooseLanding(){
   const p=ctx.position(),goal=ctx.destination()||p;
   const direction=goal.y>p.y+.5?1:goal.y<p.y-.5?-1:(p.y>mem.pos.y?1:-1);
   mem.side=-(mem.side||1);
   const aim={x:clamp(p.x+mem.side*6,41,65),y:clamp(p.y+direction*6,31,68)};
   const choices=[aim,{x:clamp(p.x-mem.side*6,41,65),y:aim.y},{x:52,y:56},{x:47,y:44},{x:53,y:35},{x:57,y:64}];
   const found=choices.find(q=>ctx.canOccupy(q)&&distance(q,p,width,height)>88&&distance(q,mem.pos,width,height)>50);
   if(!found)return false;
   mem.origin={...mem.pos};mem.target=found;
   landing.style.left=found.x+'%';landing.style.top=found.y+'%';
   phase('crouch');return true;
  }
  function retreat(){
   ctx.flags['route-lurker-escaped']=true;
   if(ctx.position().y>76)ctx.flags['route-lurker-retreated']=true;
   mem.origin={...mem.pos};mem.target={...cfg.bank};phase('withdraw');
  }
  function tick(now){
   if(closed)return;
   const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;
   const paused=document.hidden||ctx.paused();
   if(!paused){
    mem.age+=dt;slowLeft=Math.max(0,slowLeft-dt);const p=ctx.position();
    if(road()){roadTick(dt,p);paint();if(!closed)frame=requestAnimationFrame(tick);return;}
    if(mem.phase==='dormant'&&ctx.flags[cfg.triggerFlag]){
     ctx.flags['route-lurker-met']=true;mem.seen=true;place(cfg.bank);phase('reveal');ctx.sound(cfg.sound);
    }else if(mem.phase==='reveal'&&mem.age>=.9){phase('hold');}
    else if(active()&&(p.y>76||p.y<25||p.x<28)){retreat();}
    else if(mem.phase==='hold'&&mem.age>=1.5){chooseLanding();}
    else if(mem.phase==='crouch'&&mem.age>=.95){phase('jump');}
    else if(mem.phase==='jump'){
     const q=clamp(mem.age/.68,0,1),ease=q*q*(3-2*q);
     place({x:mem.origin.x+(mem.target.x-mem.origin.x)*ease,y:mem.origin.y+(mem.target.y-mem.origin.y)*ease});
     if(q===1){mem.hops=(mem.hops||0)+1;phase('hold');ctx.sound(cfg.landSound||cfg.sound);}
    }else if(mem.phase==='withdraw'){
     const q=clamp(mem.age/1.4,0,1);place({x:mem.origin.x+(mem.target.x-mem.origin.x)*q,y:mem.origin.y+(mem.target.y-mem.origin.y)*q});
     if(q===1)phase('guard');
    }else if(mem.phase==='guard'&&p.x>38&&p.y>29&&p.y<69){phase('hold');}
    paint();
   }
   if(!closed)frame=requestAnimationFrame(tick);
  }
  function mount(config,sceneId,scene){
   dispose();cfg=config;if(!cfg?.enabled)return;
   world=ctx.world();token=Array.from(world.querySelectorAll('[data-token-id]')).find(e=>e.dataset.tokenId===cfg.tokenId);if(!token)return;
   width=(scene.boardWidth||24)*(scene.gridSize||64);height=(scene.boardHeight||16)*(scene.gridSize||64);
   mem=ctx.progress[sceneId]||(ctx.progress[sceneId]={phase:ctx.flags['route-lurker-met']?'guard':'dormant',age:0,pos:{...cfg.bank},side:1,hops:0,seen:!!ctx.flags['route-lurker-met']});
   if(road()&&mem.mode!=='road'){
    Object.assign(mem,{mode:'road',phase:mem.seen?'hold':'dormant',age:0,pos:{...(cfg.patrol?.[1]||cfg.bank)},announced:!!mem.seen});
   }
   if(mem.phase==='dormant'&&ctx.flags['route-lurker-met']){mem.phase='guard';mem.age=0;mem.seen=true;}
   reduced=w.matchMedia('(prefers-reduced-motion: reduce)').matches;token.style.left='0px';token.style.top='0px';
   token.classList.add('is-ambush-creature');token.tabIndex=-1;token.style.pointerEvents='none';token.setAttribute('aria-hidden','true');
   shadow=document.createElement('i');shadow.className='zg-ambush-shadow';shadow.style.left='0px';shadow.style.top='0px';world.append(shadow);
   landing=document.createElement('i');landing.className='zg-ambush-landing';landing.setAttribute('aria-hidden','true');world.append(landing);
   if(mem.target){landing.style.left=mem.target.x+'%';landing.style.top=mem.target.y+'%';}
   place(mem.pos);paint();closed=false;if(mem.phase==='grab'&&cfg.grab?.enabled&&mem.grab)showStruggle();ctx.lockBag?.(!!threatening());if(threatening())startMusic();last=performance.now();frame=requestAnimationFrame(tick);
  }
  function block(from,to){
   if(isGrabbing())return text('Нужно вырваться!','Треба вирватися!');
   if(road()){
    if(!threatening()||to.y<from.y)return '';
    const line=guardLine();
    // Stop at the guarded throat of the path, never at the initial distant click.
    // Northward retreat always stays available, including while tokens overlap.
    const crossesRoad=from.y<=line.y&&to.y>line.y&&to.x>=line.left&&to.x<=line.right;
    if(crossesRoad&&distance(from,to,width,height)<16){roadAttack(from);return local(cfg,'blocked');}
    return '';
   }
   if(closed||!mem||['dormant','reveal','jump','withdraw'].includes(mem.phase))return '';
   return crosses(from,to,mem.pos,cfg.radius||84,width,height)?local(cfg,'blocked'):'';
  }
  function depart(destination){
   if(!closed&&mem?.seen&&destination===cfg.groveScene){ctx.flags['route-lurker-fled-grove']=true;ctx.flags['route-lurker-escaped']=true;}
   if(mem&&mem.phase!=='dormant'){mem.phase=road()?'hold':'guard';mem.pos={...(road()?cfg.patrol[1]:cfg.bank)};mem.age=0;mem.frontY=cfg.guardLine?.y;}
  }
  function dispose(){removeStruggle();slowLeft=0;if(musicStarted){ctx.stopMusic?.();musicStarted=false;}closed=true;cancelAnimationFrame(frame);frame=0;ctx.lockBag?.(false);landing?.remove();shadow?.remove();landing=shadow=null;token=null;}
  return {mount,block,depart,dispose,threatening,isGrabbing,speedFactor};
 }
 w.ZargotaTokenAmbush={create,crosses};
})(window);
