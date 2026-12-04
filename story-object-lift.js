(function(w){
 'use strict';
 const clamp=(n,a,b,f)=>Number.isFinite(Number(n))?Math.max(a,Math.min(b,Number(n))):f;
 function contain(box,width,height){const s=Math.min(box.width/width,box.height/height);return{x:box.left+(box.width-width*s)/2,y:box.top+(box.height-height*s)/2,width:width*s,height:height*s};}
 // Animate the actual transparent asset from its painted rectangle, not its square token box.
 function open(root,node,run,audioContext,bookHooks){
  const cfg=node.objectInspection,source=()=>Array.from(root.querySelectorAll('[data-token-id]')).find(e=>e.dataset.tokenId===cfg.tokenId);
  const token=source() || (cfg.sketchbook?.pageUnlocks && (root.querySelector('.zg-album-shortcut') || root.querySelector('.zg-story-bag-button'))),original=token?.querySelector('img');
  const isTextbook=w.ZargotaStorySketchbook?.isLecture?.(cfg.sketchbook);
  const decoded=original?.complete&&original.naturalWidth&&original.naturalHeight;
  if(!decoded&&!isTextbook)return null;
  const layer=document.createElement('div'),shade=document.createElement('div'),art=document.createElement('img');
  layer.className='zg-object-lift';shade.className='zg-object-lift-shade';art.className='zg-object-lift-art';art.src=node.image;art.alt=original?.alt||'';art.draggable=false;layer.append(shade,art);root.appendChild(layer);
  const width=decoded?original.naturalWidth:16,height=decoded?original.naturalHeight:9,hidden=new Map(),motions=new Set();
  let disposed=false,closing=false,closeDone=null,flight=null,sway=null;
  const reduced=w.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const bookProgress=cfg.sketchbook?.entries&&run?(run.bookChoices||(run.bookChoices={}))[node.id]||((run.bookChoices[node.id])={}):null;
  const album=Array.isArray(cfg.sketchbook?.pages)&&cfg.sketchbook.pages.length?w.ZargotaStorySketchbook?.open(layer,art,cfg.sketchbook,reduced,{...bookHooks,run,audioContext,progress:bookProgress}):null;
  const lecture=typeof album?.pickupBounds==='function';
  let liftEndsAt=0;
  const rotation=clamp(cfg.sourceRotation,-180,180,0),tilt=clamp(cfg.tilt,-8,8,0),liftMs=clamp(cfg.liftMs,200,1600,850),returnMs=clamp(cfg.returnMs,200,1600,700);
  function hideSource(){const e=source();if(e&&!hidden.has(e)){hidden.set(e,e.style.visibility);e.style.visibility='hidden';}}
  function home(){const e=source(),r=e?.getBoundingClientRect();return r?.width?contain(r,width,height):initial;}
  const deskBox=token?.getBoundingClientRect();
  const hasDeskPosition=deskBox?.width>0&&deskBox?.height>0;
  const initial=lecture&&!hasDeskPosition?contain(album.pickupBounds(),16,9):contain(deskBox,width,height);
  const questions=cfg.quill;
  const available=questions?.questions?.length && run && (!questions.afterBookId || run.bookChoices?.[questions.afterBookId]?.finished);
  const quill=available?w.ZargotaStoryQuill?.create(layer,art,questions,run,audioContext,home):null;
  const note=cfg.readableNote;
  let noteSheet=null;
  if(note){
    const local=key=>(w.ZargotaI18n?.getLocale()==='uk' && note[key+'Uk']) || note[key] || '';
    noteSheet=document.createElement('article');
    noteSheet.className='zg-unfolded-note';
    noteSheet.hidden=true;
    noteSheet.setAttribute('aria-label',w.ZargotaI18n?.getLocale()==='uk'?node.titleUk:node.title);
    const page=document.createElement('img'),writing=document.createElement('p'),emphasis=document.createElement('u');
    page.src=note.image;page.alt='';
    emphasis.textContent=local('emphasis');
    writing.append(local('opening'),emphasis,local('closing'));
    noteSheet.append(page,writing);layer.append(noteSheet);
  }
  function target(){
    if(lecture)return contain(album.pickupBounds(),16,9);
    const r=root.getBoundingClientRect();
    if(quill||cfg.tokenId==='linin-desk-quill-object'){
      const b=home();
      return {...b,x:b.x-r.width*.035,y:b.y-r.height*.07};
    }
    const reserve=Math.min(r.height*.46,clamp(cfg.panelHeight,160,480,240)),box={left:r.left+r.width*.08,top:r.top+24,width:r.width*.84,height:Math.max(80,r.height-reserve-44)};
    if(noteSheet){
      const size=Math.min(145,box.height*.4);
      return {x:box.left+(box.width-size)/2,y:box.top+(box.height-size)/2,width:size,height:size};
    }
    return contain(box,width,height);
  }
  function pose(r,angle){return{transform:'translate('+r.x+'px,'+r.y+'px) rotate('+angle+'deg)',width:r.width+'px',height:r.height+'px'};}
  function animate(el,frames,ms,done){if(reduced||!el.animate){Object.assign(el.style,frames.at(-1));done?.();return null;}const a=el.animate(frames,{duration:ms,easing:'cubic-bezier(.22,.7,.22,1)',fill:'forwards'});motions.add(a);a.onfinish=()=>{motions.delete(a);Object.assign(el.style,frames.at(-1));a.cancel();if(!disposed)done?.();};return a;}
  function dispose(){if(disposed)return;disposed=true;quill?.dispose();album?.dispose();observer?.disconnect();w.removeEventListener('resize',resize);for(const a of motions)a.cancel();motions.clear();sway?.cancel();layer.remove();for(const [e,visibility]of hidden)e.style.visibility=visibility;}
  function settled(){if(disposed||closing)return;flight=null;if(noteSheet){noteSheet.hidden=false;art.style.opacity='0';return;}if(quill){quill.show();return;}if(album){album.show();return;}if(!reduced&&art.animate){const r=target();sway=art.animate([pose(r,tilt),pose({...r,y:r.y-3},tilt+.35),pose(r,tilt)],{duration:4400,iterations:Infinity,easing:'ease-in-out'});}}
  function finishClose(){const done=closeDone;closeDone=null;dispose();done?.();}
  function stopFlight() {
    for(const motion of motions)motion.cancel();
    motions.clear();sway?.cancel();
  }
  function close(done){
    if(disposed){done?.();return;}
    if(closing)return;
    closing=true;closeDone=done;
    if(noteSheet && !noteSheet.hidden){
      noteSheet.hidden=true;
      art.style.opacity='1';
    }
    const style=getComputedStyle(art);
    let moving=art,from={transform:style.transform,width:style.width,height:style.height};
    const sheet=lecture && art.style.opacity==='0' && album.returnSurface();
    if(sheet){
      // A later spread can look entirely different from the one painted on the desk.
      // Retain the actual current pixels when the interactive reader is removed.
      moving=document.createElement('canvas');
      moving.className=art.className;
      moving.width=sheet.naturalWidth||sheet.width;moving.height=sheet.naturalHeight||sheet.height;
      moving.getContext('2d').drawImage(sheet,0,0);
      from=pose(target(),0);
      Object.assign(moving.style,from);
      layer.append(moving);
      // Prepare the matching desk token while the returning spread still covers it.
      album.placeOnDesk(source());
    }
    const shadeOpacity=getComputedStyle(shade).opacity;
    stopFlight();
    quill?.dispose();album?.dispose();
    if(moving!==art)art.style.visibility='hidden';
    animate(shade,[{opacity:shadeOpacity},{opacity:0}],returnMs);
    flight=animate(moving,[from,pose(home(),rotation)],returnMs,finishClose);
  }
  let lastWidth=w.innerWidth,lastHeight=w.innerHeight;
  function resize(){
    if(disposed)return;
    if(closing){finishClose();return;}
    if(lastWidth===w.innerWidth && lastHeight===w.innerHeight)return;
    lastWidth=w.innerWidth;lastHeight=w.innerHeight;
    if(quill&&!flight)return;
    if(album){
      const angle=lecture?0:tilt;
      if(!flight){Object.assign(art.style,pose(target(),angle));return;}
      const rect=art.getBoundingClientRect(),from=pose({x:rect.left,y:rect.top,width:rect.width,height:rect.height},0);
      motions.delete(flight);flight.cancel();
      flight=animate(art,[from,pose(target(),angle)],Math.max(1,liftEndsAt-performance.now()),settled);
      return;
    }
    stopFlight();Object.assign(art.style,pose(target(),tilt));shade.style.opacity='1';settled();
  }
  const observer=typeof MutationObserver==='function'?new MutationObserver(hideSource):null;observer?.observe(root.querySelector('[data-play-world]')||root,{childList:true,subtree:true});
  hideSource();w.addEventListener('resize',resize);Object.assign(art.style,pose(initial,rotation));
  const end=target(),mid={x:initial.x+(end.x-initial.x)*.5,y:initial.y+(end.y-initial.y)*.5-22,width:(initial.width+end.width)/2,height:(initial.height+end.height)/2};
  const instant=lecture&&!hasDeskPosition;
  if(!instant)animate(shade,[{opacity:0},{opacity:1}],liftMs);
  if(album)liftEndsAt=performance.now()+liftMs;
  if(instant){
    Object.assign(art.style,pose(end,0));shade.style.opacity='1';settled();
  }else if(lecture){
    flight=animate(art,[pose(initial,rotation),pose(end,0)],liftMs,settled);
  }else{
    flight=animate(art,[pose(initial,rotation),{...pose(mid,tilt-1),offset:.5},pose(end,tilt)],liftMs,settled);
  }
  return{nodeId:node.id,close,dispose,appendBookAnswers:host=>album?.appendAnswers(host),nextBookReading:()=>album?.nextReading(),backBookReading:()=>album?.backReading()};
 }
 w.ZargotaStoryObjectLift={open,contain};
})(window);
