(function (w) {
  'use strict';
  const WIDTH = 1200, HEIGHT = 675, CAPACITY = 1450;
  const props = 'assets/stories/objects/lin-in/desk-v1/';
  // Both leaves of the four textbook spreads share this registration.
  const paper = new Path2D('M211 61 Q289 43 426 24 Q515 13 547 30 Q579 40 595 66 Q625 30 704 34 L951 44 L1045 558 Q900 580 785 571 Q703 564 660 597 Q613 563 510 570 L215 585 Z');

  function oldSegment(ctx, a, b, size, i) {
    const ink = b[2], pressure = b[3];
    ctx.lineWidth = size * (.66 + pressure * .62) * (.63 + .37 * ink);
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(31,22,15,' + (.52 + .45 * ink) + ')';
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0]+.015, b[1]+.015); ctx.stroke();
    if (i % 4 !== 1) {
      ctx.fillStyle = 'rgba(46,31,21,' + (.19 + ink * .22) + ')';
      ctx.fillRect((a[0]*2+b[0])/3+ctx.lineWidth*.46,(a[1]*2+b[1])/3-.35,.55,.45);
    }
  }

  function fibre(x, y) {
    const n = Math.imul(Math.round(x * 19), 73856093) ^ Math.imul(Math.round(y * 23), 19349663);
    return ((Math.imul(n ^ (n >>> 13), 1274126177) >>> 8) & 65535) / 65535;
  }
  function line(ctx, x, y, x2, y2, width, color) {
    ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x2,y2);
    ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.strokeStyle = color; ctx.stroke();
  }
  function deposit(ctx, x, y, radius, color) {
    ctx.beginPath(); ctx.ellipse(x,y,radius,radius*.69,-.67,0,Math.PI*2);
    ctx.fillStyle=color; ctx.fill();
  }

  // A cut nib opens on the downstroke and leaves two fine tracks as its slit runs dry.
  // Ink, pressure and the shape of the nib are recorded at each sample for exact replay.
  function nibSegment(ctx, a, b, first, wet) {
    const [x,y,ink,pressure,spread] = b;
    const dx=x-a[0], dy=y-a[1], len=Math.hypot(dx,dy);
    const dark = wet ? 'rgb(18,14,13)' : 'rgb(38,29,24)';
    if (first || len < .002) { deposit(ctx,x,y,.57+pressure*.53+ink*.58,dark); return; }
    const nx=-dy/len, ny=dx/len;
    const steps=Math.ceil(len/1.5), grain=.09+(1-ink)*.26;
    let prevX=a[0],prevY=a[1];
    for(let j=1;j<=steps;j++){
      const t=j/steps, px=a[0]+dx*t, py=a[1]+dy*t;
      const noise=fibre(px,py), nibWidth=a[4]+(spread-a[4])*t;
      const breadth=nibWidth*(1+grain*(noise-.5));
      if(ink>.23 || noise<ink*2.4){
        line(ctx,prevX,prevY,px,py,breadth,dark);
      }else{
        const offset=breadth*.32;
        line(ctx,prevX+nx*offset,prevY+ny*offset,px+nx*offset,py+ny*offset,Math.max(.24,breadth*.27),'#49392c');
        if(noise>.51)line(ctx,prevX-nx*offset,prevY-ny*offset,px-nx*offset,py-ny*offset,Math.max(.19,breadth*.19),'#544132');
      }
      if(ink>.45 && noise>.84){
        const sign=noise>.92?-1:1;
        const edge=(breadth*.53+.17)*sign;
        line(ctx,px+nx*edge,py+ny*edge,px+nx*(edge+.43*sign),py+ny*(edge+.43*sign),.34,'rgba(63,45,29,.48)');
      }
      prevX=px;prevY=py;
    }
  }
  function render(ctx, strokes) {
    ctx.save(); ctx.clip(paper);
    for (const stroke of strokes) {
      stroke.points.forEach((point,i) => {
        const prev=stroke.points[Math.max(0,i-1)];
        if (stroke.nib===1) nibSegment(ctx,prev,point,i===0,false);
        else oldSegment(ctx,prev,point,stroke.size,i);
      });
    }
    ctx.restore();
  }
  function segmentCost(length,breadth) { return Math.max(.9,length*(.68+breadth*.19)); }
  function inkSpent(strokes) {
    let total=0;
    for(const stroke of strokes||[]){
      if(Number.isFinite(stroke.inkUsed)){total+=stroke.inkUsed;continue;}
      const points=stroke.points||[];
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(length>0)total+=segmentCost(length,b[4]??stroke.size??2.2);
      }
    }
    return total;
  }
  // Use the project's field recording of a nib moving over paper. Keep one voice
  // alive for a continuous stroke; changing cursor speed changes its grain.
  function createScratch(sound) {
    const recording=new Audio('audio/vtt-actions/gm-action-approved-pencil.mp3');
    recording.preload='auto';
    recording.preservesPitch=false;
    let frame=0, deadline=0, target=0, rate=1, active=false, previous=0;
    function tick(now){
      const dt=Math.max(0,Math.min(48,now-previous));previous=now;
      const volume=now<deadline?target:0;
      recording.volume+=(volume-recording.volume)*(1-Math.exp(-dt/(volume?17:22)));
      recording.playbackRate+=(rate-recording.playbackRate)*.22;
      // Only the central material contains writing. The remainder is room tone.
      // Re-enter on the lighter stroke rather than repeating the attack.
      if(recording.currentTime>=.335 && volume)recording.currentTime=.115+Math.random()*.035;
      if(!volume && (recording.volume<.005 || recording.ended)){
        recording.pause();active=false;frame=0;return;
      }
      frame=requestAnimationFrame(tick);
    }
    function move(speed){
      if(!sound?.()){release();return;}
      const now=performance.now();
      target=.21+Math.min(2,speed)*.14;
      rate=.78+Math.min(2,speed)*.21;
      deadline=now+72;
      if(active)return;
      active=true;previous=now;recording.volume=.01;
      recording.currentTime=.111+Math.random()*.017;
      recording.play().catch(()=>{active=false;cancelAnimationFrame(frame);frame=0;});
      frame=requestAnimationFrame(tick);
    }
    function release(){deadline=0;}
    function dispose(){active=false;cancelAnimationFrame(frame);recording.pause();recording.removeAttribute('src');recording.load();}
    return {move,release,dispose};
  }
  function open(options) {
    const {host,image,state,uk,sound,onInkSpent,onClose,canWrite}=options;
    let strokes=options.strokes;
    const stage=options.stage || host.querySelector('.zg-sketch-stage');
    const scene=host.closest('.zg-story-player')||host;
    const reduced=w.matchMedia('(prefers-reduced-motion: reduce)');
    const tr=(ru,ua)=>uk?ua:ru;
    const events=new AbortController();
    function el(tag,cls,parent) {
      const child=document.createElement(tag);child.className='zg-ink-'+cls;parent?.append(child);return child;
    }
    function bind(node,event,fn) {node.addEventListener(event,fn,{signal:events.signal});}
    const tools=el('div','station',host);
    const rack=el('div','rack',tools), overlay=el('canvas','surface');
    const glow=el('span','portrait-glow');
    glow.setAttribute('aria-hidden','true');
    if(options.hint)tools.append(options.hint);
    // A top-level, non-interactive overlay lets the nib follow across the dialogue, too.
    const cursorLayer=el('div','cursor-layer',document.fullscreenElement||document.body);
    cursorLayer.setAttribute('aria-hidden','true');
    const anchor=el('div','anchor',cursorLayer), feather=el('img','held',anchor);
    bind(document,'fullscreenchange',()=>(document.fullscreenElement||document.body).append(cursorLayer));
    overlay.width=WIDTH*2;overlay.height=HEIGHT*2;
    overlay.setAttribute('aria-label',tr('Рисунок на развороте','Малюнок на розвороті'));
    feather.src=props+'quill.png';feather.alt='';feather.draggable=false;feather.hidden=true;
    const pen=overlay.getContext('2d');pen.scale(2,2);
    function button(parent,label,cls){
      const b=el('button',cls,parent);b.type='button';b.setAttribute('aria-label',label);return b;
    }
    function prop(name,label,file){
      const b=button(rack,label,name),img=el('img',name+'-art',b);
      img.src=props+file;img.alt='';img.draggable=false;return b;
    }
    const pick=prop('pick',tr('Взять перо','Взяти перо'),'quill.png');
    const pot=prop('well',tr('Макнуть перо в чернильницу','Вмочити перо в чорнильницю'),'inkwell.png');
    const frontLip=el('img','front-lip',cursorLayer);frontLip.src=props+'inkwell.png';frontLip.alt='';frontLip.hidden=true;
    const ripple=el('div','ripple',cursorLayer);ripple.hidden=true;
    let held=false, pointer=null, last=null, stroke=null, dipped=false, disposed=false, flight=null, wave=null, carry=null;
    let contactTimer=0;
    let springFrame=0,angle=0,velocity=0,lean=0,frameTime=0,lastMove=0,nibX=null,nibY=null;
    let lastTime=0,redrawTimer=0,startedAtRest=false,carriedAway=false;
    const rasp=createScratch(sound);
    state.remaining=Number.isFinite(state.remaining)?Math.max(0,Math.min(CAPACITY,state.remaining)):0;
    host.classList.add('has-book-ink');
    if(canWrite)host.classList.add('is-ink-guided');
    // Only replace an already-composited reader surface; keep the print under the transparent ink.
    stage.replaceChildren(image,glow,overlay);
    function align(){
      const factor=Math.min(stage.clientWidth/WIDTH,stage.clientHeight/HEIGHT);
      glow.style.width=overlay.style.width=WIDTH*factor+'px';
      glow.style.height=overlay.style.height=HEIGHT*factor+'px';
    }
    const observer=new ResizeObserver(align);observer.observe(stage);align();
    function status(){
      host.classList.toggle('ink-quill-held',held);
      feather.classList.toggle('is-in-hand',held);
      if(!held)feather.hidden=true;
    }
    function repaint(){pen.clearRect(0,0,WIDTH,HEIGHT);render(pen,strokes);status();}
    function dryLater(){clearTimeout(redrawTimer);redrawTimer=setTimeout(repaint,850);}
    function sway(now){
      const dt=Math.min(.032,(now-frameTime)/1000);frameTime=now;
      lean*=Math.exp(-dt*15);
      velocity+=(lean-angle)*210*dt;
      velocity*=Math.exp(-dt*18);
      angle+=velocity*dt;
      if(Math.abs(angle)+Math.abs(lean)+Math.abs(velocity)<.05){
        angle=velocity=lean=springFrame=0;
      }else springFrame=requestAnimationFrame(sway);
      feather.style.setProperty('--ink-lean',angle.toFixed(2)+'deg');
    }
    function moveNib(x,y){
      if(nibX!==null && (x!==nibX||y!==nibY) && !reduced.matches){
        const now=performance.now(),elapsed=Math.max(8,Math.min(72,now-lastMove));
        lean=Math.max(-11,Math.min(11,((x-nibX)*.8+(y-nibY)*.48)/elapsed*4));
        if(!springFrame){frameTime=now;springFrame=requestAnimationFrame(sway);}
      }
      nibX=x;nibY=y;lastMove=performance.now();
      anchor.style.transform='translate3d('+x+'px,'+y+'px,0)';
    }
    function take(x,y){
      const slot=pick.getBoundingClientRect();
      carry?.cancel();host.classList.remove('ink-quill-returning');
      held=true;feather.hidden=false;moveNib(x,y);status();
      pick.setAttribute('aria-label',tr('Положить перо','Покласти перо'));
      options.onHeldChange?.(true);
      if(!reduced.matches){
        // The resting image and the held image share their size, silhouette and nib point.
        const dx=slot.left+slot.width*.1255-x,dy=slot.top+slot.height*.9681-y;
        carry=anchor.animate([{translate:dx+'px '+dy+'px'},{translate:'0 0'}],{duration:210,easing:'cubic-bezier(.22,.75,.28,1)'});
      }
    }
    function audio(){const ctx=sound?.();if(ctx?.state==='suspended')ctx.resume().catch(()=>{});return ctx;}
    function dipSound(){
      const ctx=audio();if(!ctx)return;
      // A short rising bubble resonance followed by a softer, lower bubble.
      for(const [delay,frequency,peak,volume] of [[0,150,410,.18],[.055,110,245,.08]]){
        const osc=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime+delay;
        osc.frequency.setValueAtTime(frequency,now);
        osc.frequency.exponentialRampToValueAtTime(peak,now+.064);
        gain.gain.setValueAtTime(.0001,now);
        gain.gain.exponentialRampToValueAtTime(volume,now+.009);
        gain.gain.exponentialRampToValueAtTime(.0001,now+.115);
        osc.connect(gain);gain.connect(ctx.destination);osc.start(now);osc.stop(now+.12);
        osc.onended=()=>{osc.disconnect();gain.disconnect();};
      }
    }
    function lift(){
      const id=pointer;pointer=null;last=null;stroke=null;
      if(id!==null&&host.hasPointerCapture(id))host.releasePointerCapture(id);
      rasp.release();dryLater();
    }
    function bottleShape(){
      const bottle=pot.firstChild, slot=bottle.getBoundingClientRect();
      const ratio=(bottle.naturalWidth||403)/(bottle.naturalHeight||512);
      const bw=Math.min(slot.width,slot.height*ratio), bh=bw/ratio;
      const bx=slot.left+(slot.width-bw)/2, by=slot.top+(slot.height-bh)/2;
      return {bw,bh,bx,by,x:bx+bw*.54,y:by+bh*.21};
    }
    function leaveMouth(){
      clearTimeout(contactTimer);dipped=false;flight?.cancel();wave?.cancel();frontLip.hidden=true;ripple.hidden=true;
    }
    function dip(bottle){
      if(dipped)return;
      carry?.cancel();dipped=true;last=null;stroke=null;rasp.release();
      const {bw,bh,bx,by,x,y}=bottle;
      frontLip.hidden=false;
      Object.assign(frontLip.style,{left:bx+'px',top:by+'px',width:bw+'px',height:bh+'px'});
      const deep={translate:(x-nibX)+'px '+(y-nibY+bh*.34)+'px'};
      flight=anchor.animate([{translate:'0 0'},deep],{
        duration:reduced.matches?0:270,easing:'cubic-bezier(.32,0,.32,1)',fill:'forwards'
      });
      function touchInk(){
        state.remaining=CAPACITY;dipSound();status();
        if(reduced.matches)return;
        ripple.hidden=false;
        Object.assign(ripple.style,{left:(x-bw*.18)+'px',top:(y-bh*.04)+'px',width:bw*.36+'px',height:bh*.08+'px'});
        wave=ripple.animate([{transform:'scale(.2)',opacity:.85},{transform:'scale(1)',opacity:0}],{duration:410,easing:'ease-out'});
        wave.onfinish=()=>{ripple.hidden=true;};
      }
      if(reduced.matches)touchInk();else contactTimer=setTimeout(touchInk,75);
    }
    function inside(r,e){return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;}
    function overRest(e){return pick.contains(document.elementFromPoint(e.clientX,e.clientY));}
    function write(e){
      if((canWrite&&!canWrite())||!state.remaining)return;
      carry?.cancel();
      const r=overlay.getBoundingClientRect();
      const x=(e.clientX-r.left)/r.width*WIDTH,y=(e.clientY-r.top)/r.height*HEIGHT;
      if(!pen.isPointInPath(paper,x*2,y*2)){last=null;stroke=null;rasp.release();return;}
      const dx=last?x-last[0]:0,dy=last?y-last[1]:0,len=Math.hypot(dx,dy);
      if(last&&len<.42)return;
      const dt=Math.max(1,e.timeStamp-lastTime),speed=Math.min(2.6,len/dt);
      const pressure=e.pointerType==='pen'&&e.pressure>0?e.pressure:.52;
      const cross=len?Math.abs(dx*.63+dy*.78)/len:.65;
      const ink=Math.min(1,state.remaining/(CAPACITY*.5));
      const target=(.65+cross*1.95)*(.55+.72*pressure)*(.78+.22*ink)/(1+speed*.085);
      const breadth=last?last[4]+(target-last[4])*Math.min(1,.22+len*.15):target;
      const cost=segmentCost(len,breadth),spent=Math.min(state.remaining,cost);
      const fraction=Math.min(1,state.remaining/cost);
      const b=[+(last?last[0]+dx*fraction:x).toFixed(2),+(last?last[1]+dy*fraction:y).toFixed(2),+ink.toFixed(3),+pressure.toFixed(2),+breadth.toFixed(3)];
      if(!stroke){stroke={nib:1,size:2.2,points:[],inkUsed:0};strokes.push(stroke);}
      pen.save();pen.clip(paper);nibSegment(pen,last||b,b,!last,true);pen.restore();
      stroke.points.push(b);last=b;lastTime=e.timeStamp;
      state.remaining-=spent;
      if(len){stroke.inkUsed+=spent;rasp.move(speed);onInkSpent?.(spent);}
    }
    function capture(e) {
      e.preventDefault();e.stopPropagation();
      pointer=e.pointerId;host.setPointerCapture(pointer);
      clearTimeout(redrawTimer);moveNib(e.clientX,e.clientY);
    }
    function grab(e){
      if(!held||e.button!==0||pointer!==null||(canWrite&&!canWrite()))return;
      const r=overlay.getBoundingClientRect();
      const x=(e.clientX-r.left)*WIDTH/r.width, y=(e.clientY-r.top)*HEIGHT/r.height;
      if(!pen.isPointInPath(paper,x*2,y*2)){e.preventDefault();e.stopPropagation();return;}
      capture(e);write(e);
    }
    function nearMouth(e){
      if(!inside(pot.getBoundingClientRect(),e)){if(dipped)leaveMouth();return false;}
      const b=bottleShape();
      const distance=Math.hypot((e.clientX-b.x)/Math.max(6,b.bw*.23),(e.clientY-b.y)/Math.max(5,b.bh*.085));
      if(distance<=1)dip(b);
      else if(dipped && distance>1.55)leaveMouth();
      return true;
    }
    function dock(){
      carry?.cancel();lift();held=false;startedAtRest=false;carriedAway=false;leaveMouth();status();
      pick.setAttribute('aria-label',tr('Взять перо','Взяти перо'));
      options.onHeldChange?.(false);
      if(!reduced.matches){
        const slot=pick.getBoundingClientRect();
        const dx=slot.left+slot.width*.1255-nibX,dy=slot.top+slot.height*.9681-nibY;
        feather.hidden=false;host.classList.add('ink-quill-returning');
        carry=anchor.animate([{translate:'0 0'},{translate:dx+'px '+dy+'px'}],{duration:210,easing:'cubic-bezier(.22,.75,.28,1)'});
        carry.onfinish=()=>{if(!held){host.classList.remove('ink-quill-returning');feather.hidden=true;}};
      }
      cancelAnimationFrame(springFrame);springFrame=angle=lean=velocity=0;nibX=nibY=null;
      feather.style.removeProperty('--ink-lean');
    }
    bind(overlay,'pointerdown',grab);
    bind(pick,'pointerdown',e=>{
      if(e.button!==0||pointer!==null)return;
      if(held){e.preventDefault();e.stopPropagation();dock();return;}
      startedAtRest=true;carriedAway=false;
      take(e.clientX,e.clientY);capture(e);
    });
    bind(pick,'click',e=>{
      // Keyboard activation of the drawn prop. Pointer pickup happens on press.
      if(e.detail!==0)return;
      if(held){dock();return;}
      const r=pick.getBoundingClientRect();take(r.left+r.width*.25,r.top+r.height*.8);
    });
    bind(pot,'pointerdown',e=>{
      if(!held||e.button!==0||pointer!==null)return;
      capture(e);nearMouth(e);
    });
    bind(pot,'click',e=>{if(held&&e.detail===0){const b=bottleShape();moveNib(b.x,b.y);dip(b);}});
    // The dialogue and the white space beside the book are siblings of the
    // stage. Track the pointer on the window so the feather never freezes there.
    bind(w,'pointermove',e=>{
      if(!held || (pointer!==null && pointer!==e.pointerId))return;
      if(!inside(scene.getBoundingClientRect(),e)){
        feather.hidden=true;last=null;stroke=null;rasp.release();if(dipped)leaveMouth();return;
      }
      feather.hidden=false;
      if(dipped && nearMouth(e) && dipped)return;
      moveNib(e.clientX,e.clientY);
      if(pointer!==null && !overRest(e))carriedAway=true;
      if(nearMouth(e) || pointer===null)return;
      const samples=e.getCoalescedEvents?.()||[];
      for(const p of samples.length?samples:[e])write(p);
    });
    bind(host,'pointerup',e=>{
      if(pointer!==e.pointerId)return;
      const shouldDock=overRest(e) && (!startedAtRest||carriedAway);
      startedAtRest=false;carriedAway=false;if(shouldDock)dock();else lift();
    });
    for(const event of ['lostpointercapture','pointercancel'])bind(host,event,e=>{
      if(e.pointerId===pointer){startedAtRest=false;carriedAway=false;lift();}
    });
    bind(w,'blur',()=>{if(held){leaveMouth();feather.hidden=true;lift();}});
    bind(overlay,'click',e=>e.stopPropagation());bind(tools,'click',e=>e.stopPropagation());
    function close(notify){
      if(disposed)return;disposed=true;events.abort();observer.disconnect();lift();rasp.dispose();clearTimeout(redrawTimer);
      carry?.cancel();cancelAnimationFrame(springFrame);leaveMouth();host.classList.remove('has-book-ink','ink-quill-held','ink-quill-returning','is-ink-guided');overlay.remove();glow.remove();tools.remove();cursorLayer.remove();
      if(notify)onClose?.();
    }
    const stop=()=>close(false);
    stop.setPage=(paper,marks)=>{
      lift();clearTimeout(redrawTimer);strokes=marks;
      stage.replaceChildren(paper,glow,overlay);align();repaint();
    };
    repaint();return stop;
  }
  w.ZargotaBookInk={open,render,createScratch,inkSpent};
})(window);
