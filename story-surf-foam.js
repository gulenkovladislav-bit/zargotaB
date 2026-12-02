(function(w){
 'use strict';
 const cache=new Map(),active=new Set(),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));let frame=0,last=0;
 const reduced=w.matchMedia('(prefers-reduced-motion: reduce)');
 function hash(x,y){let n=Math.imul(x,374761393)^Math.imul(y,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
 function field(bitmap){
  const key=bitmap.data;if(cache.has(key))return cache.get(key);
  const pending=new Promise((resolve,reject)=>{const img=new Image();img.onerror=reject;img.onload=()=>{
   try{
    const scale=Math.min(1,960/img.naturalWidth,960/img.naturalHeight,Math.sqrt(180000/(img.naturalWidth*img.naturalHeight)));
    const width=Math.max(3,Math.round(img.naturalWidth*scale)),height=Math.max(3,Math.round(img.naturalHeight*scale)),count=width*height;
    const c=document.createElement('canvas');c.width=width;c.height=height;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,width,height);
    const rgba=ctx.getImageData(0,0,width,height).data,alpha=new Uint8Array(count),labels=new Int32Array(count),phase=new Float32Array(count),fixed=new Uint8Array(count),indices=[];
    for(let i=0;i<count;i++){alpha[i]=rgba[i*4+3];if(alpha[i]>24)indices.push(i);}
    let label=0;const queue=new Int32Array(count),components=[];
    for(const start of indices){if(labels[start])continue;label++;let end=1;queue[0]=start;labels[start]=label;let sx=0,sy=0,sxx=0,syy=0,sxy=0;
     for(let head=0;head<end;head++){const i=queue[head],x=i%width,y=Math.floor(i/width);sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y;
      for(const j of [x?i-1:-1,x<width-1?i+1:-1,y?i-width:-1,y<height-1?i+width:-1])if(j>=0&&alpha[j]>24&&!labels[j]){labels[j]=label;queue[end++]=j;}}
     const angle=.5*Math.atan2(2*(sxy-sx*sy/end),sxx-sx*sx/end-syy+sy*sy/end),tx=Math.cos(angle),ty=Math.sin(angle);let nx=-ty,ny=tx;if(ny<0||(Math.abs(ny)<.1&&nx<0)){nx=-nx;ny=-ny;}
     const bins=new Map(),pixels=queue.slice(0,end);for(const i of pixels){const x=i%width,y=Math.floor(i/width),bin=Math.round(x*tx+y*ty),n=x*nx+y*ny,b=bins.get(bin)||[Infinity,-Infinity];b[0]=Math.min(b[0],n);b[1]=Math.max(b[1],n);bins.set(bin,b);}
     for(const i of pixels){const x=i%width,y=Math.floor(i/width),b=bins.get(Math.round(x*tx+y*ty));phase[i]=clamp((x*nx+y*ny-b[0])/Math.max(1,b[1]-b[0]),0,1);
      const left=x&&alpha[i-1]>24,right=x<width-1&&alpha[i+1]>24,up=y&&alpha[i-width]>24,down=y<height-1&&alpha[i+width]>24;
      if(!left||!right||!up||!down){const inward=(Number(right)-Number(left))*nx+(Number(down)-Number(up))*ny;if(Math.abs(inward)>.35){fixed[i]=1;phase[i]=inward>0?0:1;}}}
     components.push(end);
    }
    // A harmonic coordinate joins the two banks of each stroke. Its contours
    // follow bends and erased holes instead of repeating straight texture rows.
    for(let pass=0;pass<70;pass++)for(let k=pass%2?indices.length-1:0;pass%2?k>=0:k<indices.length;k+=pass%2?-1:1){const i=indices[k];if(fixed[i])continue;const x=i%width,y=Math.floor(i/width);let total=0,n=0;
     for(const j of [x?i-1:-1,x<width-1?i+1:-1,y?i-width:-1,y<height-1?i+width:-1])if(j>=0&&labels[j]===labels[i]){total+=phase[j];n++;}if(n)phase[i]=total/n;}
    const lace=new Float32Array(count),noise=new Float32Array(count);
    for(const i of indices){const x=i%width,y=Math.floor(i/width),gx=Math.floor(x/7),gy=Math.floor(y/7);let first=1e9,second=1e9;
     for(let yy=gy-1;yy<=gy+1;yy++)for(let xx=gx-1;xx<=gx+1;xx++){const dx=x-(xx+hash(xx,yy)*.8+.1)*7,dy=y-(yy+hash(xx+37,yy-19)*.8+.1)*7,d=dx*dx+dy*dy;if(d<first){second=first;first=d;}else if(d<second)second=d;}
     lace[i]=Math.exp(-Math.pow((Math.sqrt(second)-Math.sqrt(first))/.7,2));noise[i]=Math.sin(x*.09+y*.07)*.55+Math.sin(x*.23-y*.18)*.25+hash(x,y)*.2;
    }
    resolve({width,height,alpha,indices,phase,lace,noise,components});
   }catch(e){reject(e);}
  };img.src='data:image/png;base64,'+bitmap.data;});
  cache.set(key,pending);while(cache.size>6)cache.delete(cache.keys().next().value);pending.catch(()=>cache.delete(key));return pending;
 }
 function draw(state,time){
  const f=state.field,rgba=state.pixels.data,item=state.item,period=clamp(Number(item.duration)||6,.3,120)*1000;
  const clock=reduced.matches ? .27 : ((time/period+.27)%1),travel=clamp((Number(item.drift)||0)/12,0,1);
  const fronts=[clock,(clock+.51)%1].map((p,index)=>({at:.5+((p<.62?.08+.84*p/.62:.92-.25*(p-.62)/.38)-.5)*travel,opacity:Math.pow(Math.sin(Math.PI*p),.8)*(index?.42:1)}));
  for(const i of f.indices){let p=item.foamReverse?1-f.phase[i]:f.phase[i],a=0;const noise=f.noise[i];
   for(const wave of fronts){const delta=p-wave.at-noise*.026,crest=Math.exp(-Math.pow(delta/.025,2)),trail=delta<0&&delta>-.23?Math.sin(-delta/.23*Math.PI):0;a+=wave.opacity*(crest*(.5+f.lace[i]*.35)+trail*f.lace[i]*.58);}
   const edge=clamp(Math.min(p,1-p)*18,0,1),k=i*4;rgba[k]=219;rgba[k+1]=232;rgba[k+2]=226;rgba[k+3]=Math.round(clamp(a,0,.95)*f.alpha[i]*edge);
  }
  state.ctx.putImageData(state.pixels,0,0);state.canvas.dataset.frame=String((Number(state.canvas.dataset.frame)||0)+1);
 }
 function tick(time){frame=0;for(const s of active)if(!s.canvas.isConnected){s.observer?.disconnect();active.delete(s);}
  if(time-last>=50){last=time;for(const s of active)if(s.visible&&s.canvas.getClientRects().length)draw(s,time);}
  if(active.size&&!document.hidden&&!reduced.matches)frame=requestAnimationFrame(tick);
 }
 function start(){if(!frame&&active.size&&!document.hidden&&!reduced.matches)frame=requestAnimationFrame(tick);}
 document.addEventListener('visibilitychange',start);reduced.addEventListener('change',()=>{for(const s of active)draw(s,performance.now());start();});
 function render(host,item){
  const canvas=document.createElement('canvas');canvas.className='zg-surf-foam';canvas.setAttribute('aria-hidden','true');host.appendChild(canvas);
  field(item.waterMask).then(f=>{if(!canvas.isConnected)return;canvas.width=f.width;canvas.height=f.height;const ctx=canvas.getContext('2d'),state={canvas,ctx,field:f,item,pixels:ctx.createImageData(f.width,f.height),visible:true};
   state.observer=new IntersectionObserver(entries=>{state.visible=entries[0].isIntersecting;if(!canvas.isConnected){state.observer.disconnect();active.delete(state);}});state.observer.observe(canvas);draw(state,performance.now());canvas.dataset.ready='true';active.add(state);start();
  }).catch(()=>{canvas.dataset.error='true';});return canvas;
 }
 w.ZargotaSurfFoam={render,prepare:field};
})(window);
