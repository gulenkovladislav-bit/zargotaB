(function(w){
 'use strict';
 const active=new WeakMap();
 const roads=new WeakMap();
 const windowBox={left:.036,top:.12,width:.42,height:.41};

 // Draw back to front, bringing the forest into view in the opposite order.
 const forestBands=[
  {id:'deepwood',seconds:255,depth:.38,start:.63,end:.96},
  {id:'ridge',seconds:228,depth:.445,start:.50,end:.83},
  {id:'meadow',seconds:108,depth:.78,start:.37,end:.72},
  {id:'copse',seconds:52,depth:1.05,start:.25,end:.61,feather:1},
  {id:'canopy',seconds:37,depth:1.16,start:.16,end:.50,feather:.84},
  {id:'understory',seconds:34,depth:1.24,start:.10,end:.42,feather:.8},
  {id:'verge',seconds:21,depth:1.42,start:.05,end:.34,feather:.74}
 ];
 function smooth(t){return t*t*(3-2*t);}
 function entranceMask(ctx,width,band,q){
  const fade=smooth(q);
  // The solid rear painting dissolves under the trees without a moving straight edge.
  if(!band.feather)return 'rgba(0,0,0,'+fade+')';
  const span=width*band.feather;
  const right=width+span-fade*(width+span);
  const gradient=ctx.createLinearGradient(right-span,0,right,0);
  gradient.addColorStop(0,'transparent');
  gradient.addColorStop(.22,'rgba(0,0,0,.13)');
  gradient.addColorStop(.78,'rgba(0,0,0,.87)');
  gradient.addColorStop(1,'black');
  return gradient;
 }

 // A single window-sized canvas is retained through prop/quest redraws.
 function roadView(world,layers,boardWidth,boardHeight,moving,alreadyInForest=false){
  if(!layers.length){roads.get(world)?.cancelJourney?.();roads.delete(world);return null;}
  const key=JSON.stringify([boardWidth,boardHeight,layers]);
  let road=roads.get(world);
  if(road?.key===key)return road.canvas;
  road?.cancelJourney?.();
  const canvas=document.createElement('canvas');
  canvas.className='zg-coach-road-view';
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  if(!ctx){roads.delete(world);return null;}
  canvas.width=Math.max(1,Math.round(boardWidth*windowBox.width));
  canvas.height=Math.max(1,Math.round(boardHeight*windowBox.height));
  for(const [name,ratio] of Object.entries(windowBox))canvas.style[name]=ratio*100+'%';
  const height=boardHeight*windowBox.height*1.1449, top=-boardHeight*windowBox.height*.0721212;
  const stripFor=(layer)=>({
   layer,image:new Image(),width:boardWidth*layer.panWidth,duration:Math.max(1,layer.panSeconds)
  });
  const strips=layers.map(stripFor);
  const byName=new Map(strips.map(strip=>[strip.layer.image.split('/').pop().replace(/^country-|\.webp$/g,''),strip]));
  const fields=forestBands.map(band=>band.id==='deepwood'?[byName.get('sky'),byName.get('clouds')]:[byName.get(band.id)]);
  let forest,forestReady,forestProgress=0,gateProgress=0,estateGate,brakeAt=null,blend;
  road={key,canvas,moving,time:0,offset:0,draw,enterForest};
  roads.set(world,road);

  async function decode(strip){
   const {image,layer}=strip;
   image.src=layer.image.replace('/country-','/view-');
   try{await image.decode();}catch{return false;}
   strip.decoded=true;
   // Bake exposure blur once at source resolution, never on a moving full-screen layer.
   const blur=Math.min(1.65,11*layer.panWidth/strip.duration)*image.naturalWidth/strip.width;
   if(blur>.08){
    const baked=document.createElement('canvas');
    baked.width=image.naturalWidth;baked.height=image.naturalHeight;
    const paint=baked.getContext('2d');
    if(paint){paint.filter='blur('+blur+'px)';paint.drawImage(image,0,0);strip.softened=baked;}
   }
   return true;
  }
  function paintStrip(target,strip){
   if(!strip?.decoded)return;
   const {image,layer,width,duration}=strip;
   const source=road.moving && strip.softened || image;
   const left=(windowBox.left*boardWidth+width*(road.time%duration)/duration)%width;
   const y=top+road.offset*(layer.roadDepth??1);
   const first=Math.min(canvas.width,width-left);
   target.globalAlpha=layer.opacity??1;
   function segment(x,start,length){
    target.drawImage(source,start*image.naturalWidth/width,0,length*image.naturalWidth/width,image.naturalHeight,x,y,length,height);
   }
   segment(0,left,first);
   if(first<canvas.width)segment(first,0,canvas.width-first);
  }
  function buffer(){
   const surface=document.createElement('canvas');
   surface.width=canvas.width;surface.height=canvas.height;
   return surface.getContext('2d');
  }
  function drawGate(){
   if(gateProgress<=0 || !estateGate?.naturalWidth)return;
   // The garden moves into view from the lane. Foreground leaves pass in
   // front of the masonry, and the last few inches follow the wheel inertia.
   const coast=brakeAt===null?0:Math.min(.16,Math.max(0,road.time-brakeAt)*.25);
   const h=canvas.height*1.26;
   const x=canvas.width*(1.02-1.15*gateProgress-coast);
   ctx.globalAlpha=1;
   ctx.drawImage(estateGate,x,-.22*canvas.height+road.offset*.83,h*estateGate.naturalWidth/estateGate.naturalHeight,h);
  }
  function draw(time,offset){
   road.time=time;road.offset=offset;
   if(!strips[0].decoded && !forestProgress)return;
   ctx.clearRect(0,0,canvas.width,canvas.height);
   if(!forestProgress){for(const strip of strips)paintStrip(ctx,strip);return;}
   for(const [i,band] of forestBands.entries()){
    if(band.id==='canopy')drawGate();
    const q=Math.max(0,Math.min(1,(forestProgress-band.start)/(band.end-band.start)));
    if(!q || !forest[i].decoded){for(const strip of fields[i])paintStrip(ctx,strip);continue;}
    if(q===1){paintStrip(ctx,forest[i]);continue;}
    // Premultiplied interpolation keeps cutout edges and sky opaque during a dissolve.
    blend ||= [buffer(),buffer()];
    const [outgoing,incoming]=blend;
    for(const part of blend){part.globalCompositeOperation='source-over';part.clearRect(0,0,canvas.width,canvas.height);}
    for(const strip of fields[i])paintStrip(outgoing,strip);
    paintStrip(incoming,forest[i]);
    const mask=entranceMask(incoming,canvas.width,band,q);
    for(const part of blend){
     part.globalAlpha=1;
     part.globalCompositeOperation=part===outgoing?'destination-out':'destination-in';
     part.fillStyle=mask;part.fillRect(0,0,canvas.width,canvas.height);
    }
    outgoing.globalCompositeOperation='lighter';outgoing.drawImage(incoming.canvas,0,0);
    ctx.globalAlpha=1;ctx.drawImage(outgoing.canvas,0,0);
   }
  }
  function enterForest(timing,done){
   road.cancelJourney?.();
   const staged=timing!==null && typeof timing==='object';
   const milliseconds=value=>Number.isFinite(value)?Math.max(0,value):0;
   const fieldsMs=staged?milliseconds(timing.fieldsMs):0;
   const transitionMs=staged?milliseconds(timing.transitionMs):milliseconds(timing)*.70;
   const forestMs=staged?milliseconds(timing.forestMs):0;
   const gateMs=staged?milliseconds(timing.gateMs):milliseconds(timing)*.30;
   const gateStart=fieldsMs+transitionMs+forestMs, duration=gateStart+gateMs;
   let cancelled=false,frame=0,last,elapsed=0;
   if(!forest){
    const panWidth=layers[0].panWidth;
    forest=forestBands.map(band=>stripFor({panWidth,panSeconds:band.seconds,roadDepth:band.depth,
     image:'assets/stories/backgrounds/lin-in/coach/estate-forest/'+band.id+'.webp'}));
    estateGate=new Image();
    estateGate.src='assets/stories/backgrounds/lin-in/coach/estate-garden-gate.webp';
    forestReady=Promise.all([...forest.map(decode),estateGate.decode().catch(()=>{})]);
   }
   const reduced=w.matchMedia('(prefers-reduced-motion: reduce)');
   function resetClock(){last=undefined;}
   function cancel(){
    if(cancelled)return;
    cancelled=true;
    w.cancelAnimationFrame(frame);
    document.removeEventListener('visibilitychange',resetClock);
    road.cancelJourney=null;
   }
   road.cancelJourney=cancel;
   document.addEventListener('visibilitychange',resetClock);
   function progress(start,length){
    if(elapsed<start)return 0;
    return length?Math.min(1,(elapsed-start)/length):1;
   }
   function step(now){
    if(cancelled)return;
    if(roads.get(world)!==road){cancel();return;}
    if(!staged && reduced.matches)elapsed=duration;
    else if(!document.hidden && last!==undefined)elapsed+=Math.max(0,now-last);
    last=document.hidden?undefined:now;
    const previousForest=forestProgress,previousGate=gateProgress;
    forestProgress=progress(fieldsMs,transitionMs);
    if(staged && forestProgress>0 && forestProgress<1){
     // Span the first foreground feather through the last background dissolve.
     const first=forestBands[forestBands.length-1].start, lastBand=forestBands[0].end;
     forestProgress=first+(lastBand-first)*forestProgress;
    }
    gateProgress=progress(gateStart,gateMs);
    if(elapsed>=duration){
     const settled=(reduced.matches || duration<=0) ? .58 : 0;
     brakeAt=road.time-settled;
     cancel();blend=null;draw(road.time,road.offset);done();return;
    }
    // Reduced motion keeps the view still while the scenery changes on schedule.
    if(reduced.matches && (previousForest!==forestProgress || previousGate!==gateProgress))draw(road.time,road.offset);
    frame=w.requestAnimationFrame(step);
   }
   forestReady.then(()=>{if(!cancelled)frame=w.requestAnimationFrame(step);});
   return cancel;
  }
  if(alreadyInForest){
   // A saved coach at the gate should never briefly show the old sunny fields.
   enterForest(0,()=>{});
  }else{
   Promise.all(strips.map(async(strip,i)=>{
    await decode(strip);
    if(i===0)draw(road.time,road.offset);
   })).then(()=>draw(road.time,road.offset));
  }
  return canvas;
 }
 function sample(t,bump){
  let y=.45*Math.sin(t*2.1)+.22*Math.sin(t*3.7),r=.025*Math.sin(t*1.3);
  if(bump){const u=(t-bump.start)/bump.duration;if(u>=0&&u<=1){y-=bump.height*Math.pow(Math.sin(Math.PI*u),3);r+=.025*Math.sin(2*Math.PI*u);}else if(u>1&&u<1.7)y+=bump.height*.23*Math.pow(Math.sin(Math.PI*(u-1)/.7),3);}
  return {y,rotate:r};
 }
 function looseLatch(door){
  // Most play in the latch produces a short tremor; a harder contact is occasional.
  const knock=Math.random()<.23;
  const direction=Math.random()<.5?-1:1;
  const amplitude=knock ? .65+Math.random()*.35 : .18+Math.random()*.26;
  const strength=direction*amplitude;
  const recoil=knock?[0,1,-.31,.10,0]:[0,.52,-.72,.31,0];
  door.animate(recoil.map(v=>({
   transform:'translateY('+(v*strength)+'px) rotate('+(v*strength*.065)+'deg)',
   easing:'ease-in-out'
  })),{duration:(knock?210:285)+Math.random()*115});
 }
 function settleShades(door,leather,bump){
  const strength=bump.lateral*bump.height;
  for(const shade of [door.querySelector('.is-linen'),leather]){
   if(!shade)continue;
   const stiff=shade===leather;
   const give=stiff?(shade.getAttribute('aria-pressed')==='true'?.31:.1):.96;
   shade.animate([0,1,-.58,.36,-.13,0].map(v=>({
    transform:'skewX('+(v*strength*give)+'deg) scaleY('+(1+v*give*.004)+')',
    easing:'ease-in-out'
   })),{duration:stiff?420:710,delay:55,pseudoElement:'::before'});
  }
 }
 function mount(world,enabled,lantern,panoramas=[],stopped=false,onSpeed){
  if(!world)return;if(!enabled){stop(world);return;}const current=active.get(world);
  const seated=world.querySelector?.('[data-token-id="linin-coach-boblin-passenger"]:not([hidden])');
  if(current){
   current.lantern=lantern;current.panoramas=panoramas;current.road=roads.get(world);
   current.onSpeed=onSpeed;current.setMoving(!stopped);
   if(current.seated!==seated){
    if(!seated || !current.rig?.rebind?.(seated)){
     current.rig?.dispose();
     current.rig=seated?w.ZargotaCoachPassengerRig?.mount(seated):null;
    }
    current.seated=seated;
   }
   return;
  }
  const reduced=w.matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0,last=null,time=0,bump=null,next=1.8+Math.random()*2;
  const ride={lantern,panoramas,seated,road:roads.get(world),rig:seated?w.ZargotaCoachPassengerRig?.mount(seated):null,dispose:null};
  let speed=stopped?0:1,fromSpeed=speed,targetSpeed=speed,transition=1;
  let lastStripSpeed=null,reducedBrakeEnd=0;
  ride.onSpeed=onSpeed;
  function syncSpeed(soundFadeMs=0){
   for(const strip of ride.panoramas){for(const animation of strip.getAnimations?.()||[])animation.playbackRate=speed;}
   if(ride.road)ride.road.moving=speed>.12 && !reduced.matches;
   if(ride.onSpeed)ride.onSpeed(speed,soundFadeMs);
   lastStripSpeed=speed;
   if(!speed && !targetSpeed && ride.atRest){
    const finish=ride.atRest;ride.atRest=null;finish();
   }
  }
  ride.setMoving=moving=>{
   const target=moving?1:0;
   const changed=target!==targetSpeed;
   if(changed){
    fromSpeed=speed;targetSpeed=target;transition=0;
    reducedBrakeEnd=reduced.matches && !moving?Date.now()+1150:0;
   }
   if(reduced.matches){speed=targetSpeed;transition=1;}
   syncSpeed(reduced.matches && changed?(moving?1550:1150):0);
  };
  ride.whenStopped=done=>{
   if(targetSpeed===0 && speed===0){
    // Reduced motion still lets the recorded wheels fade before the door opens.
    const remaining=reducedBrakeEnd-Date.now();
    if(remaining>0){const timer=w.setTimeout(done,remaining);return ()=>w.clearTimeout(timer);}
    done();return;
   }
   ride.atRest=done;
   return ()=>{if(ride.atRest===done)ride.atRest=null;};
  };
  const departureTime=ride.road?.time||0;
  let lastSeatY=null,lastSeatTilt=0,seatBlur=0,seatLean=0;
  let viewOffset=0;
  let angle=0,velocity=0;
  let lift=0,liftSpeed=0,roll=0,rollSpeed=0,nextWheel=.15,nextLatch=2+Math.random()*6;
  let roughness=.65,nextSurface=4;

  const phase=Math.random()*2*Math.PI;
  function tick(now){
   const elapsed=last===null||document.hidden?0:Math.max(0,(now-last)/1000);
   const dt=Math.min(.04,elapsed);
   if(transition<1){
    transition=Math.min(1,transition+elapsed/(targetSpeed?1.55:1.15));
    speed=fromSpeed+(targetSpeed-fromSpeed)*transition*transition*(3-2*transition);
   }
   if(speed!==lastStripSpeed)syncSpeed();
   time+=dt*speed;last=now;
   if(time>=next){bump={start:time,duration:.42+Math.random()*.35,height:1.1+Math.random()*.9,lateral:(Math.random()<.5?-1:1)*(.7+Math.random()*.9)};next=time+2.2+Math.random()*4.5;
    const door=world.querySelector?.('.zg-coach-door');
    if(door)settleShades(door,world.querySelector('.zg-coach-shade.is-leather'),bump);}
   const passenger=!!(ride.lantern && (ride.road || ride.panoramas.length));
   if(passenger){
    if(time>=nextSurface){
     roughness=.45+Math.random()*1.05;
     nextSurface=time+2+Math.random()*5;
    }
    if(time>=nextWheel){
     const impulse=(Math.random()-.46)*46*roughness*speed;
     liftSpeed+=impulse;
     rollSpeed+=(Math.random()-.5)*2.05*roughness*speed;
     nextWheel=time+.12+Math.random()*.38;
    }
    // Short axle shocks settle vertically sooner than the body rolls back to level.
    liftSpeed+=(-84*lift-6.3*liftSpeed)*dt;
    lift+=liftSpeed*dt;
    rollSpeed+=(-12*roll-2.9*rollSpeed)*dt;
    roll+=rollSpeed*dt;
    if(time>=nextLatch){
     const door=world.querySelector('.zg-coach-door');
     if(door)looseLatch(door);
     nextLatch=time+2.6+Math.random()*7.5;
    }
   }
   if(ride.lantern){
    // A suspended mass continues to swing after the wheel has cleared the rut.
    const progress=bump?(time-bump.start)/bump.duration:1;
    const kick=progress<1?bump.lateral*26*Math.sin(Math.PI*progress)**2:0;
    const drift=.48*Math.sin(time*1.83+phase)+.24*Math.sin(time*2.93-phase);
    velocity+=(15*(drift*speed-angle)-1.65*velocity+kick*speed)*dt;
    angle+=velocity*dt;
    ride.lantern.style.rotate=angle.toFixed(3)+'deg';
   }
   const value=sample(time,bump);
   value.y*=speed;value.rotate*=speed;
   if(ride.road || ride.panoramas.length){
    // The seated passenger sees the horizon dip relative to the rising window frame.
    const roadRoll=.7*Math.sin(time*1.37+phase)+.36*Math.sin(time*2.79-phase);
    const horizon=-3.65*value.y-lift*.9+roadRoll*speed;
    viewOffset+=(horizon-viewOffset)*(1-Math.exp(-12*dt));
    ride.road?.draw(departureTime+time,viewOffset);
    for(const strip of ride.panoramas){
     strip.style.translate='0 '+(viewOffset*Number(strip.dataset.roadDepth)).toFixed(3)+'px';
    }
   }
   const y=passenger?lift+value.y*1.2:value.y;
   const tilt=passenger?roll+.10*Math.sin(time*1.19+phase)*speed+value.rotate:value.rotate;
   if(passenger){
    // Shake the viewport about its centre, independently of camera zoom and pan.
    const viewport=world.parentElement;
    const shortSide=Math.max(1,Math.min(w.innerWidth,w.innerHeight));
    const aspect=Math.max(w.innerWidth,w.innerHeight)/shortSide;
    const guard=1+aspect*Math.sin(.6*Math.PI/180)+14/shortSide;
    viewport.style.scale=guard.toFixed(5);
    const bodyY=Math.max(-6,Math.min(6,y)),bodyTilt=Math.max(-.6,Math.min(.6,tilt));
    viewport.style.translate='0 '+bodyY.toFixed(3)+'px';
    viewport.style.rotate=bodyTilt.toFixed(4)+'deg';
    if(ride.seated && !ride.seated.hidden && lastSeatY!==null && dt>0){
     // Exposure follows the actual carriage displacement. The coat pivots at the cushion.
     const vertical=(bodyY-lastSeatY)/dt,angular=(bodyTilt-lastSeatTilt)/dt;
     ride.rig?.step(dt,vertical,angular);
     const targetBlur=Math.min(.85,Math.max(0,Math.abs(vertical)+3*Math.abs(angular)-7)*.026);
     seatBlur+=(targetBlur-seatBlur)*(1-Math.exp(-dt*(targetBlur>seatBlur?36:18)));
     seatLean+=(Math.max(-.85,Math.min(.85,-angular*.38-vertical*.013))-seatLean)*(1-Math.exp(-dt*12));
     ride.seated.style.setProperty('--seat-blur',seatBlur.toFixed(2)+'px');
     ride.seated.style.setProperty('--seat-lean',seatLean.toFixed(2)+'deg');
    }
    lastSeatY=bodyY;lastSeatTilt=bodyTilt;
    ride.viewport=viewport;
   }else{
    clearViewport();
    world.style.translate='0 '+y.toFixed(3)+'px';
    world.style.rotate=tilt.toFixed(4)+'deg';
   }
   frame=w.requestAnimationFrame(tick);
  }
  function clearViewport(){
   lastSeatY=null;seatBlur=0;seatLean=0;
   if(ride.road){ride.road.moving=false;ride.road.draw(ride.road.time,0);}
   ride.rig?.reset();
   ride.seated?.style.removeProperty('--seat-blur');
   ride.seated?.style.removeProperty('--seat-lean');
   if(!ride.viewport)return;
   for(const key of ['scale','translate','rotate'])ride.viewport.style.removeProperty(key);
   ride.viewport=null;
  }
  function preference(){clearViewport();w.cancelAnimationFrame(frame);frame=0;last=null;world.style.removeProperty('scale');world.style.removeProperty('translate');world.style.removeProperty('rotate');ride.lantern?.style.removeProperty('rotate');ride.panoramas.forEach(strip=>strip.style.removeProperty('translate'));if(reduced.matches){speed=targetSpeed;transition=1;}syncSpeed();if(!reduced.matches)frame=w.requestAnimationFrame(tick);}
  ride.dispose=()=>{clearViewport();ride.rig?.dispose();w.cancelAnimationFrame(frame);reduced.removeEventListener('change',preference);world.style.removeProperty('scale');world.style.removeProperty('translate');world.style.removeProperty('rotate');ride.lantern?.style.removeProperty('rotate');ride.panoramas.forEach(strip=>strip.style.removeProperty('translate'));};
  active.set(world,ride);reduced.addEventListener('change',preference);preference();
 }
 function stop(world){const ride=active.get(world);if(ride){ride.dispose();active.delete(world);}roads.get(world)?.cancelJourney?.();roads.delete(world);}
 function forestRide(world,timing,done){
  const road=roads.get(world);
  if(!road){done();return;}
  return road.enterForest(timing,done);
 }
 function whenStopped(world,done){
  const ride=active.get(world);
  if(!ride){done();return;}
  return ride.whenStopped(done);
 }
 w.ZargotaStoryWagonMotion={mount,stop,sample,roadView,forestRide,whenStopped,setMoving:(world,moving)=>active.get(world)?.setMoving(moving),passengerRig:world=>active.get(world)?.rig};
})(window);
