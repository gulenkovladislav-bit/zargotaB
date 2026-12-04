(function(w){
 'use strict';
 const t=(ru,uk)=>w.ZargotaI18n?.getLocale()==='uk'?uk:ru;
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const base='assets/stories/items/esteros/worm-dig-v1/';
 const soil='assets/stories/esteros/root-pull/soil-closeup-v1.png';
 const stageImages=Array.from({length:8},(_,i)=>'assets/stories/items/esteros/worm-dig-v2/soil-'+i+'.png');
 function framesFor(cfg={}){
  if(Array.isArray(cfg.stageImages)&&cfg.stageImages.length>=2&&cfg.stageImages.every(x=>typeof x==='string'&&x.trim()))return cfg.stageImages;
  return !cfg.image||cfg.image===soil||stageImages.includes(cfg.image)?stageImages:[cfg.image];
 }
 function stageIndex(strokes,needed,count){return clamp(Math.floor(clamp(strokes/needed,0,1)*(count-1)),0,count-1);}
 const soundsBase='assets/stories/audio/surfaces/recorded-v1/';
 const effortScale=.6,impactScale=1.3;
 function createState(cfg={}){
  const needed=clamp(Math.round(Number(cfg.strokes)||7),3,20);
  return {strokes:0,needed,soilForce:4/(Math.max(9,needed*1.65)*effortScale),distance:0,last:null,lastStroke:-Infinity,complete:false};
 }
 // Intent comes only from pointer samples, never the spring or recoil animation.
 function resetSwing(s){s.last=null;s.swing=null;}
 function scrape(s,x,y,held,time){
  if(s.complete)return false;
  if(!held){resetSwing(s);return false;}
  const p={x,y,time},prev=s.last;s.last=p;
  if(!prev){s.swing={origin:p,apex:p};return false;}
  const mx=x-prev.x,my=y-prev.y,elapsed=Math.max(8,time-prev.time);
  const swing=s.swing||(s.swing={origin:prev,apex:prev});
  if(y<swing.apex.y)swing.apex=p;
  const lift=swing.origin.y-swing.apex.y,returned=y-swing.apex.y;
  const down=my/elapsed;
  // Lifting the downward-facing tip is always a backswing, never a strike.
  const atSoil=Math.hypot((x-.5)/.49,(y-.5)/.43)<=1;
  const powered=lift>=.16&&returned>=Math.max(.12,lift*.7)&&my>Math.abs(mx)*.35&&down>=.00065;
  if(powered&&atSoil&&time-s.lastStroke>=160){
   const movement=Math.hypot(mx,my);
   s.impact={dx:mx/movement,dy:my/movement,strength:clamp((down-.00065)/.004,0,1)};
   s.lastStroke=time;s.strokes++;s.swing={origin:p,apex:p};return true;
  }
  // A slow placement finishes a gesture too; it cannot leave a latent hit armed.
  if(y>=swing.origin.y-.02&&my>=0)s.swing={origin:p,apex:p};
  return false;
 }
 // A persistent depth field: local excavation can only deepen, never restore earth.
 function createSoil(){return {size:128,depth:new Float32Array(128*128),progress:0,center:{x:.5,y:.5}};}
 function digSoil(soil,x,y,seed,force=.38){
  const n=soil.size,r=.185;
  for(let j=Math.max(0,Math.floor((y-r*1.3)*n));j<Math.min(n,Math.ceil((y+r*1.3)*n));j++)for(let i=Math.max(0,Math.floor((x-r*1.3)*n));i<Math.min(n,Math.ceil((x+r*1.3)*n));i++){
   const dx=i/n-x,dy=j/n-y,a=Math.atan2(dy,dx),edge=r*(1+.12*Math.sin(a*7+seed)+.09*Math.cos(a*13-seed));
   const distance=Math.hypot(dx,dy)/edge;if(distance>=1)continue;
   const k=j*n+i;soil.depth[k]=Math.min(4,soil.depth[k]+force*Math.min(1,(1-distance)*5));
   if(Math.hypot(i/n-.5,j/n-.5)<.29&&soil.depth[k]>soil.progress){soil.progress=soil.depth[k];soil.center={x:i/n,y:j/n};}
  }
  return soil.progress>=4;
 }
 const searchSize=48;
 // Plain arrays keep an interrupted search serializable with the episode run.
 function createGroveSearchState(saved={}){
  const state=saved&&typeof saved==='object'&&!Array.isArray(saved)?saved:{};
  state.version=1;
  if(!['brush','dig','sift','collect'].includes(state.phase))state.phase='brush';
  for(const key of ['brush','sift']){
   const old=state[key];state[key]=Array.from({length:searchSize*searchSize},(_,i)=>clamp(Number(old?.[i])||0,0,1));
  }
  if(!Array.isArray(state.patches)||state.patches.length!==3||state.patches.some(p=>!Number.isFinite(p?.x)||!Number.isFinite(p?.y)))state.patches=[{x:.33,y:.45},{x:.64,y:.44},{x:.5,y:.68}];
  return state;
 }
 function searchEnvelope(x,y,patch){
  const dx=(x-patch.x)/patch.rx,dy=(y-patch.y)/patch.ry,a=Math.atan2(dy,dx);
  const edge=1+.09*Math.sin(a*5+patch.x*13)+.065*Math.cos(a*9+patch.y*11);
  return clamp((1-Math.hypot(dx,dy)/edge)*5,0,1);
 }
 function searchPatches(state){return state.phase==='brush'?[{x:.5,y:.5,rx:.34,ry:.27}]:state.patches.map(p=>({...p,rx:.145,ry:.115}));}
 function searchProgress(state){
  const field=state.phase==='brush'?state.brush:state.sift;
  return searchPatches(state).map(p=>{
   let cleared=0,total=0;for(let y=0;y<searchSize;y++)for(let x=0;x<searchSize;x++){
    const weight=searchEnvelope((x+.5)/searchSize,(y+.5)/searchSize,p);total+=weight;cleared+=weight*field[y*searchSize+x];
   }
   return total?clamp(cleared/total/.68,0,1):0;
  });
 }
 function strokeSearch(state,from,to){
  if(!['brush','sift'].includes(state.phase)||!from||!to||![from.x,from.y,to.x,to.y].every(Number.isFinite))return false;
  const dx=to.x-from.x,dy=to.y-from.y,length2=dx*dx+dy*dy;if(length2<.000016)return false;
  const field=state.phase==='brush'?state.brush:state.sift,patches=searchPatches(state),radius=state.phase==='brush'?.075:.055;
  let changed=false;
  for(let y=0;y<searchSize;y++)for(let x=0;x<searchSize;x++){
   const px=(x+.5)/searchSize,py=(y+.5)/searchSize;
   if(!patches.some(p=>searchEnvelope(px,py,p)>0))continue;
   const along=clamp(((px-from.x)*dx+(py-from.y)*dy)/length2,0,1),distance=Math.hypot(px-from.x-dx*along,py-from.y-dy*along);
   const value=clamp((1-distance/radius)*3,0,1),k=y*searchSize+x;
   if(value>field[k]+.001){field[k]=value;changed=true;}
  }
  if(changed&&searchProgress(state).every(p=>p>=1))state.phase=state.phase==='brush'?'dig':'collect';
  return changed;
 }
 function prepare(cfg,spot,run,random=Math.random){
  const flag=spot.doneFlag||'worm-dig-'+spot.startNodeId;
  run.flags=run.flags||{};
  if(run.flags[flag])return {status:'done',flag};
  if(cfg.toolItemId&&!(run.character?.inventoryItems||[]).some(i=>i.itemId===cfg.toolItemId&&Number(i.qty??1)>0))return {status:'no-tool',flag};
  const roll=flag+'-found-roll';
  if(!Object.prototype.hasOwnProperty.call(run.flags,roll)){
   const value=Number(cfg.findChance??20),chance=Number.isFinite(value)?clamp(value,0,100):20;
   run.flags[roll]=random()*100<chance;
  }
  return {status:'ready',flag,outcome:run.flags[roll]?'found':'empty'};
 }
 function open(cfg={},sound,done){
  const d=document.createElement('dialog');d.className='zg-worm-dig';d.setAttribute('aria-label',t('Поиск червей','Пошук черв’яків'));
  const search=cfg.groveSearch===true?createGroveSearchState(cfg.groveSearchState):null;
  if(search)d.classList.add('is-grove-search');
  const frames=framesFor(cfg);
  d.style.backgroundImage='url('+JSON.stringify(frames[0])+')';
  d.innerHTML='<p class="zg-worm-guide"></p><button class="zg-worm-exit" type="button"></button><div class="zg-worm-tool-clip"><div class="zg-worm-area"><canvas aria-hidden="true"></canvas><button type="button" class="zg-worm-ground"></button><img class="zg-worm-find" alt="" draggable="false"><img class="zg-worm-stick" alt="" draggable="false"></div></div><footer><p class="zg-worm-status" aria-live="polite"></p><progress max="1" value="0"></progress></footer>';
  const q=s=>d.querySelector(s),area=q('.zg-worm-area'),target=q('.zg-worm-ground'),stick=q('.zg-worm-stick'),canvas=q('canvas'),ctx=canvas.getContext('2d'),status=q('.zg-worm-status');
  const terrain=document.createElement('div');terrain.className='zg-worm-terrain';terrain.setAttribute('aria-hidden','true');const terrainClip=document.createElement('div');terrainClip.className='zg-worm-terrain-clip';terrainClip.append(terrain);d.prepend(terrainClip);
  const layers=frames.map((src,i)=>{const img=new Image();if(!i){img.className='zg-worm-stage is-base';img.alt='';terrain.append(img);}return img;});
  const earth=createSoil(),mask=document.createElement('canvas'),buffer=document.createElement('canvas');mask.width=mask.height=earth.size;buffer.width=buffer.height=600;const mc=mask.getContext('2d'),bc=buffer.getContext('2d');
  const debris=document.createElement('div');debris.className='zg-worm-debris';d.append(debris);
  q('.zg-worm-guide').textContent=t('Нажми на палку, чтобы взять её. Подними кончик и резко опусти к земле. Удерживать кнопку не нужно. Ещё один клик — отпустить. Клавиатура: удерживай пробел и чередуй стрелки влево и вправо.','Натисни на палицю, щоб узяти її. Підніми кінчик і різко опусти до землі. Утримувати кнопку не потрібно. Ще один клік — відпустити. Клавіатура: утримуй пробіл і чергуй стрілки ліворуч і праворуч.');
  q('.zg-worm-exit').textContent=t('Отложить','Відкласти');
  target.setAttribute('aria-label',t('Раскопать сырую землю','Розкопати вологу землю'));
  stick.src=cfg.toolImage||base+'digging-stick.png';q('.zg-worm-find').src=cfg.wormImage||base+'worms.png';
  canvas.width=canvas.height=600;
  const s=createState(cfg),audio=new Set();let closed=false,ending=false,pointer=null,timer=0,keyHeld=false,keySide=0,keyTime=-Infinity,ready=false,strike=null,resize=null,raf=0;
  let pose={x:.52,y:.55},aim={...pose},grip={x:0,y:0},pointerType=null;
  let brushLast=null,brushSoundAt=-Infinity,brushSoundIndex=0,keyboardSweep=0;
  if(search?.soil?.depth?.length===earth.depth.length){
   earth.depth.set(search.soil.depth.map(v=>clamp(Number(v)||0,0,4)));earth.progress=clamp(Number(search.soil.progress)||0,0,4);
   earth.center={x:clamp(Number(search.soil.center?.x)||.5,.15,.85),y:clamp(Number(search.soil.center?.y)||.5,.15,.85)};
   s.strokes=Math.max(0,Number(search.soil.strokes)||0);s.complete=earth.progress>=4;
  }
  const reduced=!!w.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function saveSearch(){if(search)search.soil={depth:Array.from(earth.depth,v=>Math.round(v*1000)/1000),progress:earth.progress,center:{...earth.center},strokes:s.strokes};}
  function handsOnSoil(){return search&&(search.phase==='brush'||search.phase==='sift');}
  function searchUi(){
   if(!search||d.dataset.searchPhase===search.phase)return;d.dataset.searchPhase=search.phase;
   const text=search.phase==='brush'?t('Смахни листья с сырой земли: зажми и проведи рукой.','Змети листя з вологої землі: затисни й проведи рукою.'):
    search.phase==='dig'?t('Возьми палку одним нажатием, подними кончик и ударь по земле.','Візьми палицю одним натисканням, підніми кінчик і вдар по землі.'):
    search.phase==='sift'?t('Раздвинь три комка сырой земли — проведи по каждому рукой.','Розсунь три грудки вологої землі — проведи по кожній рукою.'):
    cfg.outcome==='found'?t('Подбери то, что шевелится в земле.','Підбери те, що ворушиться в землі.'):
    t('В земле больше ничего нет.','У землі більше нічого немає.');
   q('.zg-worm-guide').textContent=text;
   target.setAttribute('aria-label',text+' '+t('Клавиатура: держи пробел и чередуй стрелки влево и вправо.','Клавіатура: тримай пробіл і чергуй стрілки ліворуч і праворуч.'));
   q('.zg-worm-guide').title=t('Клавиатура: держи пробел и чередуй стрелки влево и вправо.','Клавіатура: тримай пробіл і чергуй стрілки ліворуч і праворуч.');
  }
  function fitTerrain(){
   const img=layers[0],width=d.clientWidth,height=d.clientHeight,scale=Math.max(width/img.naturalWidth,height/img.naturalHeight),drawWidth=img.naturalWidth*scale,drawHeight=img.naturalHeight*scale;
   Object.assign(terrain.style,{width:drawWidth+'px',height:drawHeight+'px',left:(width-drawWidth)/2+'px',top:(height-drawHeight)/2+'px'});
   area.style.top=(height/2+drawHeight*.07)+'px';if(ready)paint();
  }
  function paint(){
   if(!ready)return;ctx.clearRect(0,0,600,600);
   const ar=area.getBoundingClientRect(),tr=terrain.getBoundingClientRect(),image=layers[0];
   const sx=(ar.left-tr.left)/tr.width*image.naturalWidth,sy=(ar.top-tr.top)/tr.height*image.naturalHeight;
   const sw=ar.width/tr.width*image.naturalWidth,sh=ar.height/tr.height*image.naturalHeight;
   function maskedTexture(img,alpha,clod){
    const pixels=mc.createImageData(earth.size,earth.size);
    for(let y=0;y<earth.size;y++)for(let x=0;x<earth.size;x++)pixels.data[(y*earth.size+x)*4+3]=Math.round(clamp(alpha((x+.5)/earth.size,(y+.5)/earth.size),0,1)*255);
    mc.putImageData(pixels,0,0);bc.clearRect(0,0,600,600);bc.globalCompositeOperation='source-over';
    if(clod){
     // Reuse photographed loose soil, not a drawn mound or an interface target.
     bc.filter='brightness(1.08) contrast(1.12)';
     bc.drawImage(img,img.naturalWidth*(.43+clod.index*.035),img.naturalHeight*.61,img.naturalWidth*.12,img.naturalHeight*.15,(clod.x-clod.rx*1.2)*600,(clod.y-clod.ry*1.2)*600,clod.rx*1440,clod.ry*1440);
     bc.filter='none';
    }else bc.drawImage(img,sx,sy,sw,sh,0,0,600,600);
    bc.globalCompositeOperation='destination-in';bc.drawImage(mask,0,0,600,600);
    ctx.save();if(clod){ctx.shadowColor='#120d0780';ctx.shadowBlur=7;ctx.shadowOffsetY=4;}ctx.drawImage(buffer,0,0);ctx.restore();
   }
   function fieldAt(field,x,y){
    const px=clamp(x*searchSize-.5,0,searchSize-1),py=clamp(y*searchSize-.5,0,searchSize-1),ix=Math.floor(px),iy=Math.floor(py),fx=px-ix,fy=py-iy;
    const x2=Math.min(ix+1,searchSize-1),y2=Math.min(iy+1,searchSize-1);
    return (field[iy*searchSize+ix]*(1-fx)+field[iy*searchSize+x2]*fx)*(1-fy)+(field[y2*searchSize+ix]*(1-fx)+field[y2*searchSize+x2]*fx)*fy;
   }
   if(search)maskedTexture(layers[Math.min(1,layers.length-1)],(x,y)=>fieldAt(search.brush,x,y)*searchEnvelope(x,y,{x:.5,y:.5,rx:.34,ry:.27}));
   for(let level=0;level<(search?.phase==='brush'?0:4);level++){
    const pixels=mc.createImageData(earth.size,earth.size);
    for(let k=0;k<earth.depth.length;k++){pixels.data[k*4+3]=Math.round(clamp(earth.depth[k]-level,0,1)*255);}
    mc.putImageData(pixels,0,0);bc.clearRect(0,0,600,600);bc.globalCompositeOperation='source-over';
    const image=layers[Math.min(layers.length-1,Math.round((level+1)*(layers.length-1)/4))];
    bc.drawImage(image,sx,sy,sw,sh,0,0,600,600);
    bc.globalCompositeOperation='destination-in';bc.drawImage(mask,0,0,600,600);ctx.drawImage(buffer,0,0);
   }
   if(search?.phase==='sift'){
    const progress=searchProgress(search);
    searchPatches(search).forEach((patch,i)=>maskedTexture(layers[Math.min(3,layers.length-1)],(x,y)=>searchEnvelope(x,y,patch)*(1-fieldAt(search.sift,x,y))*clamp((1-progress[i])*3,0,1),{...patch,index:i}));
   }
   d.dataset.stage=String(Math.floor(earth.progress));d.dataset.depth=earth.progress.toFixed(2);
  }
  function scatter(x,y){
   if(w.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
   const r=area.getBoundingClientRect(),dr=d.getBoundingClientRect();
   for(let i=0;i<5;i++){
    const c=document.createElement('i');
    c.style.left=(r.left-dr.left+x*r.width)+'px';c.style.top=(r.top-dr.top+y*r.height)+'px';
    c.style.setProperty('--dx',((Math.random()-.5)*64*impactScale)+'px');c.style.setProperty('--dy',((12+Math.random()*20)*impactScale)+'px');
    c.style.setProperty('--rise',(-27*impactScale)+'px');
    c.style.setProperty('--turn',(Math.random()*150-75)+'deg');debris.append(c);c.onanimationend=()=>c.remove();
   }
  }
  function cue(gain=1,index=s.strokes-1){
   if(!sound||cfg.soundEnabled===false||closed)return;
   if(audio.size>=2){const a=audio.values().next().value;a.pause();audio.delete(a);}
   const paths=Array.isArray(cfg.scrapeSounds)&&cfg.scrapeSounds.length?cfg.scrapeSounds:[soundsBase+'dirt-01.wav',soundsBase+'dirt-02.wav',soundsBase+'mud-01.wav'];
   const a=new Audio(paths[((index%paths.length)+paths.length)%paths.length]);a.volume=clamp((Number(cfg.soundVolume??.25)||0)*gain,0,1);audio.add(a);a.onended=a.onerror=()=>audio.delete(a);a.play().catch(()=>audio.delete(a));
  }
  function release(){const id=pointer;if(strike&&id!==null){strike.x=aim.x;strike.y=aim.y-strike.hover/strike.height;}pointer=null;pointerType=null;brushLast=null;grip={x:0,y:0};d.classList.remove('has-tool-cursor');if(!strike){cancelAnimationFrame(raf);raf=0;}resetSwing(s);keyHeld=false;keySide=0;d.classList.remove('is-digging');if(id!==null&&target.hasPointerCapture(id))target.releasePointerCapture(id);}
  function cleanup(){if(closed)return;saveSearch();closed=true;clearTimeout(timer);strike=null;resize?.disconnect();w.removeEventListener('blur',release);w.removeEventListener('pointermove',moveTool);release();for(const a of audio){a.pause();a.removeAttribute('src');a.load();}audio.clear();d.close();d.remove();}
  function finish(result){if(closed)return;cleanup();done(result);}
  function update(){
   if(search){
    if(s.complete&&search.phase==='dig'){
     search.phase='sift';const cx=clamp(earth.center.x,.35,.65),cy=clamp(earth.center.y,.36,.6);
     search.patches=[{x:cx-.16,y:cy-.03},{x:cx+.15,y:cy-.05},{x:cx,y:cy+.18}];
     strike=null;release();saveSearch();
    }
    searchUi();
    if(handsOnSoil()){
     paint();const progress=searchProgress(search);q('progress').value=progress.reduce((a,b)=>a+b,0)/progress.length;
     status.textContent=search.phase==='brush'?t('Листва закрывает землю.','Листя вкриває землю.'):t('Под сырой землёй может что-то остаться.','Під вологою землею може щось залишитися.');return;
    }
   }
   paint();q('progress').value=earth.progress/4;status.textContent=t('Земля поддаётся','Земля піддається');
   if(s.complete&&!ending){ending=true;release();d.classList.add('is-complete');const found=cfg.outcome==='found';d.classList.toggle('has-worms',found);status.textContent=found?t('Под комком что-то шевелится.','Під грудкою щось ворушиться.'):t('Только сырая земля.','Лише волога земля.');if(found){const find=q('.zg-worm-find');find.style.left=(earth.center.x*100-8)+'%';find.style.top=(earth.center.y*100-5)+'%';find.setAttribute('role','button');find.tabIndex=0;find.setAttribute('aria-label',t('Подобрать червей','Підібрати черв’яків'));find.onclick=()=>finish('found');find.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();finish('found');}};status.textContent=t('Что-то шевелится. Можно подобрать.','Щось ворушиться. Можна підібрати.');if(d.dataset.keyboardInput)find.focus();}else{timer=setTimeout(()=>finish('empty'),1100);}}
  }
  function hit(x,y){
   s.complete=digSoil(earth,x,y,s.strokes,s.soilForce);
   d.dataset.hits=String(s.strokes);scatter(x,y);cue();saveSearch();update();
  }
  function sweep(from,to){
   const phase=search.phase;if(!strokeSearch(search,from,to))return;
   const now=performance.now();if(now-brushSoundAt>420){cue(.32,brushSoundIndex++);brushSoundAt=now;}
   if(search.phase!==phase){keyboardSweep=0;release();saveSearch();}
   update();
  }
  // The source PNG tip is at (4%, 94%). Both translation and rotation pivot there.
  function drawStick(x,y,angle=-23,lift=40){
   stick.style.left=x*100+'%';stick.style.top=y*100+'%';
   stick.style.setProperty('--dig-angle',angle+'deg');
   stick.style.setProperty('--dig-lift',lift+'px');
   stick.style.setProperty('--dig-shadow-y',(4+lift*.38)+'px');
   stick.style.setProperty('--dig-shadow-blur',(1+lift*.08)+'px');

  }
  function beginStrike(x,y,time,impact={dx:0,dy:1,strength:.5}){
   const r=area.getBoundingClientRect(),scale=Math.hypot(impact.dx*r.width,impact.dy*r.height)||1;
   const distance=((reduced?6:32)+(reduced?6:36)*impact.strength)*impactScale;
   strike={x,y,start:time,height:r.height,hover:reduced?10:40,
    back:{x:-impact.dx*r.width/scale*distance/r.width,y:-impact.dy*r.height/scale*distance/r.height},strength:impact.strength};
   // Contact is the tip at the current pointer, not a delayed trip to an old target.
   pose={x,y:y+strike.hover/r.height};drawStick(x,y,-23+7*impactScale,0);
   d.dataset.phase='contact';hit(x,y);
   if(!raf&&!ending)raf=requestAnimationFrame(tick);
  }
  function tick(time){
   raf=0;if(closed||ending)return;
   if(strike){
    const shot=strike,age=time-shot.start,phase=clamp((age-24)/136,0,1);
    const bounce=Math.sin(phase*Math.PI),lift=shot.hover*clamp(age/90,0,1);
    // Track the hand throughout recovery; only a small offset recoils against it.
    const hand=pointer!==null?{x:aim.x,y:aim.y-shot.hover/shot.height}:{x:shot.x,y:shot.y};
    drawStick(hand.x+shot.back.x*bounce,hand.y+shot.back.y*bounce+lift/shot.height,-23+(7*Math.max(0,1-age/70)-(8+6*shot.strength)*bounce)*impactScale,lift);
    if(age>=24)d.dataset.phase='recoil';
    if(age>=480){strike=null;pose={x:hand.x,y:hand.y+shot.hover/shot.height};d.dataset.phase='hover';}
   }else if(pointer!==null){
    pose={...aim};drawStick(pose.x,pose.y,-23,reduced?10:40);
   }
   if((pointer!==null||strike)&&!closed&&!ending&&!raf)raf=requestAnimationFrame(tick);
  }
  function position(e){const r=target.getBoundingClientRect();return {x:clamp((e.clientX-r.x)/r.width+grip.x,-.35,1.35),y:clamp((e.clientY-r.y)/r.height+grip.y,-.35,1.35)};}
  function follow(p){aim={x:p.x,y:p.y+(reduced?10:40)/area.getBoundingClientRect().height};}
  d.onpointerdown=e=>{
   if(!ready||ending||e.button!==0||e.target.closest('.zg-worm-exit,.zg-worm-find'))return;
   if(pointer!==null){if(pointerType==='mouse'&&e.pointerType==='mouse'){e.preventDefault();release();}return;}
   if(e.target!==target&&e.target!==stick)return;
   e.preventDefault();target.focus({preventScroll:true});pointer=e.pointerId;pointerType=e.pointerType;
   if(handsOnSoil()){
    grip={x:0,y:0};brushLast=position(e);target.setPointerCapture(pointer);d.classList.add('is-digging');return;
   }
   // Clicking the shaft keeps the grip point, rather than teleporting the tip to it.
   grip={x:0,y:0};const mouse=position(e),r=area.getBoundingClientRect();
   if(e.target===stick)grip={x:parseFloat(stick.style.left||'52%')/100-mouse.x,y:parseFloat(stick.style.top||'55%')/100-parseFloat(stick.style.getPropertyValue('--dig-lift')||String(reduced?10:40))/r.height-mouse.y};
   if(pointerType!=='mouse')target.setPointerCapture(pointer);
   d.classList.add('is-digging');d.classList.toggle('has-tool-cursor',pointerType==='mouse');
   const p=position(e);follow(p);resetSwing(s);strike=null;pose={...aim};drawStick(pose.x,pose.y,-23,reduced?10:40);scrape(s,p.x,p.y,true,performance.now());if(!raf)raf=requestAnimationFrame(tick);
  };
  function moveTool(e){
   if(pointer!==e.pointerId||ending)return;
   if(handsOnSoil()){
    if(!(e.buttons&1)){release();return;}
    const p=position(e),previous=brushLast;sweep(previous,p);if(pointer===e.pointerId)brushLast=p;return;
   }
   if(pointerType!=='mouse'&&!(e.buttons&1)){release();return;}
   const p=position(e);follow(p);
   if(scrape(s,p.x,p.y,true,performance.now()))beginStrike(p.x,p.y,performance.now(),s.impact);
  }
  d.onpointerup=function(){if(pointerType!=='mouse'||handsOnSoil())release();};
  d.onpointercancel=release;target.onlostpointercapture=function(){if(pointerType!=='mouse'||handsOnSoil())release();};
  w.addEventListener('pointermove',moveTool);
  d.onkeydown=e=>{
   if(pointer!==null)release();
   d.dataset.keyboardInput='true';e.stopPropagation();
   if(e.code==='Space'&&e.target===target){e.preventDefault();keyHeld=true;}
   if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&e.target===target){
    e.preventDefault();const side=e.key==='ArrowLeft'?-1:1,now=performance.now();
    if(ready&&keyHeld&&!ending&&!e.repeat&&side!==keySide&&now-keyTime>=340){
     keySide=side;keyTime=now;
     if(handsOnSoil()){
      const progress=searchProgress(search),patch=searchPatches(search)[Math.max(0,progress.findIndex(p=>p<1))];
      const row=keyboardSweep++%5,y=patch.y+(row/4-.5)*patch.ry*1.6;
      sweep({x:patch.x-patch.rx,y},{x:patch.x+patch.rx,y});
     }else{s.strokes++;s.lastStroke=now;beginStrike(.5,.5,now);}
    }
   }
  };
  d.onkeyup=e=>{e.stopPropagation();if(e.code==='Space'){e.preventDefault();release();}};
  d.addEventListener('focusout',e=>{if(!d.contains(e.relatedTarget))release();});
  q('.zg-worm-exit').onclick=()=>{finish(!search&&ending&&cfg.outcome==='found'?'found':'aborted');};d.oncancel=e=>{e.preventDefault();finish(!search&&ending&&cfg.outcome==='found'?'found':'aborted');};
  w.addEventListener('blur',release);document.body.append(d);paint();d.showModal();target.disabled=true;status.textContent=t('Загрузка земли…','Завантаження землі…');
  Promise.all(layers.map((img,i)=>new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=frames[i];}))).then(()=>{if(closed)return;fitTerrain();resize=new ResizeObserver(()=>{release();fitTerrain();});resize.observe(d);ready=true;target.disabled=false;update();target.focus();},()=>{if(!closed)status.textContent=t('Не удалось загрузить землю. Закрой и открой раскопку снова.','Не вдалося завантажити землю. Закрий і відкрий розкопку знову.');});
  return cleanup;
 }
 function edit(data,save,host){
  const cfg=data.minigames?.wormDig||{};
  function field(ru,uk,key,type,fallback){const label=document.createElement('label'),input=document.createElement('input');label.textContent=t(ru,uk);input.type=type||'text';if(type==='checkbox')input.checked=cfg[key]??fallback;else input.value=cfg[key]??fallback??'';input.onchange=()=>save(p=>{p.minigames=p.minigames||{};p.minigames.wormDig=Object.assign({},p.minigames.wormDig,{[key]:type==='checkbox'?input.checked:type==='number'?Number(input.value):input.value});});label.append(input);host.append(label);return input;}
  field('Включить','Увімкнути','enabled','checkbox',false);
  const chance=field('Шанс находки на участок, %','Шанс знахідки на ділянку, %','findChance','number',20);chance.min=0;chance.max=100;
  const strokes=field('Усилие раскопки','Зусилля розкопування','strokes','number',7);strokes.min=3;strokes.max=20;
  field('Нужный предмет · ID','Потрібний предмет · ID','toolItemId','text');
  for(const [key,ru,uk,fallback] of [['image','Земля · крупный план','Земля · великий план',soil],['toolImage','Палка · PNG','Палиця · PNG',base+'digging-stick.png'],['wormImage','Черви · PNG','Черв’яки · PNG',base+'worms.png']])w.ZargotaStoryAssets?.attach(field(ru,uk,key,'text',fallback),'image');
  const stages=document.createElement('details'),summary=document.createElement('summary');summary.textContent=t('Стадии раскопки · от целой земли до ямки','Стадії розкопування · від цілої землі до ямки');stages.append(summary);host.append(stages);
  framesFor(cfg).forEach((src,i)=>{const label=document.createElement('label'),input=document.createElement('input');label.textContent=i?t('Стадия ','Стадія ')+i:t('До первого движения','До першого руху');input.value=src;input.onchange=()=>save(p=>{p.minigames=p.minigames||{};const c=p.minigames.wormDig=p.minigames.wormDig||{};c.stageImages=framesFor(c).slice();c.stageImages[i]=input.value;});label.append(input);stages.append(label);w.ZargotaStoryAssets?.attach(input,'image');});
  field('Звук раскапывания','Звук розкопування','soundEnabled','checkbox',true);
  const volume=field('Громкость · 0–1','Гучність · 0–1','soundVolume','number',.25);volume.min=0;volume.max=1;volume.step=.05;
  for(let i=0;i<3;i++){const label=document.createElement('label'),input=document.createElement('input');label.textContent=t('Звук движения ','Звук руху ')+(i+1);input.value=cfg.scrapeSounds?.[i]||soundsBase+(i===2?'mud-01.wav':'dirt-0'+(i+1)+'.wav');input.onchange=()=>save(p=>{p.minigames=p.minigames||{};const c=p.minigames.wormDig=p.minigames.wormDig||{};c.scrapeSounds=c.scrapeSounds||[soundsBase+'dirt-01.wav',soundsBase+'dirt-02.wav',soundsBase+'mud-01.wav'];c.scrapeSounds[i]=input.value;});label.append(input);host.append(label);w.ZargotaStoryAssets?.attach(input,'audio');}
  for(const spot of cfg.encounters||[]){const group=document.createElement('details'),summary=document.createElement('summary');summary.textContent=t(spot.name||spot.startNodeId,spot.nameUk||spot.name||spot.startNodeId);group.append(summary);for(const [key,ru,uk] of [['startNodeId','Запуск','Запуск'],['doneFlag','Флаг раскопанного места','Прапорець розкопаної ділянки'],['foundNodeId','Находка','Знахідка'],['emptyNodeId','Пусто','Порожньо'],['noToolNodeId','Нет инструмента','Немає знаряддя'],['abortNodeId','Отложить','Відкласти'],['repeatNodeId','Уже раскопано','Уже розкопано']]){const label=document.createElement('label'),input=document.createElement('input');label.textContent=t(ru,uk);input.value=spot[key]||'';input.onchange=()=>save(p=>{const dest=p.minigames.wormDig.encounters.find(s=>s.id===spot.id);if(dest)dest[key]=input.value;});label.append(input);group.append(label);}host.append(group);}
  const preview=document.createElement('button');preview.type='button';preview.textContent=t('Проверить раскапывание','Перевірити розкопування');preview.onclick=()=>open(Object.assign({},data.minigames?.wormDig,{outcome:'found'}),true,()=>{});host.append(preview);
 }
 w.ZargotaWormDig={open,createState,scrape,prepare,framesFor,stageIndex,createSoil,digSoil,createGroveSearchState,strokeSearch,searchProgress};
 w.ZargotaMinigames.register({id:'wormDig',name:'Поиск червей',nameUk:'Пошук черв’яків',description:'Раскопать сырую землю палкой. Один результат на участок.',descriptionUk:'Розкопати вологу землю палицею. Один результат на ділянку.',edit});
})(window);
