(function(w){
 'use strict';
 const masks=new WeakMap(),decodedMasks=new Map();
 function prepare(bitmap){
  if(!bitmap||bitmap.format!=='png')return null;
  let state=masks.get(bitmap);if(state&&state.source===bitmap.data)return state;
  // Quest gating clones scenes for collision checks. Reuse decoded pixels by
  // PNG contents so every clone does not become an unready blocking mask.
  state=decodedMasks.get(bitmap.data);
  if(state){decodedMasks.delete(bitmap.data);decodedMasks.set(bitmap.data,state);masks.set(bitmap,state);return state;}
  state={ready:false,error:false,source:bitmap.data};masks.set(bitmap,state);decodedMasks.set(bitmap.data,state);
  while(decodedMasks.size>24)decodedMasks.delete(decodedMasks.keys().next().value);
  state.loaded=new Promise(resolve=>{const img=new Image();img.onload=()=>{try{const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
   if(c.width*c.height>4194304)throw Error('Mask too large');
   const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);const pixels=ctx.getImageData(0,0,c.width,c.height).data;
   state.width=c.width;state.height=c.height;state.alpha=new Uint8Array(c.width*c.height);for(let i=0;i<state.alpha.length;i++)state.alpha[i]=pixels[i*4+3];state.ready=true;c.width=c.height=1;
  }catch(e){state.error=true;}resolve(state);};img.onerror=()=>{state.error=true;resolve(state);};img.src='data:image/png;base64,'+bitmap.data;});return state;
 }
 function contains(bitmap,p){const s=prepare(bitmap);if(!s?.ready||p.x<0||p.y<0||p.x>100||p.y>100)return false;return s.alpha[Math.min(s.height-1,Math.floor(p.y*s.height/100))*s.width+Math.min(s.width-1,Math.floor(p.x*s.width/100))]>=32;}
 function blocks(bitmap,from,to){const s=prepare(bitmap);if(!s?.ready)return true;if(contains(bitmap,from))return contains(bitmap,to);const steps=Math.max(1,Math.ceil(Math.max(Math.abs(to.x-from.x)*s.width/100,Math.abs(to.y-from.y)*s.height/100)));for(let i=0;i<=steps;i++)if(contains(bitmap,{x:from.x+(to.x-from.x)*i/steps,y:from.y+(to.y-from.y)*i/steps}))return true;return false;}
 const variants=Object.fromEntries(['water','grass','mud','dirt','gravel','stone'].map(type=>[type,[1,2,3].map(n=>'assets/stories/audio/surfaces/recorded-v1/'+type+'-0'+n+'.wav')]));
 variants.wood=['assets/stories/Evan/audio/wood-step-recorded-v2.mp3'];
 const sounds=Object.fromEntries(Object.entries(variants).map(([type,files])=>[type,files[0]]));
 const stepCounters=new WeakMap();
 function stepSound(settings,type){const files=variants[type]||variants.grass;let counters=stepCounters.get(settings);if(!counters){counters={};stepCounters.set(settings,counters);}const index=counters[type]||0;counters[type]=(index+1)%files.length;return files[index];}
 function effect(world,scene,point,type){
  const mark=document.createElement('span'),grid=Number(scene.gridSize)||64;mark.className='zg-surface-step is-'+type;mark.setAttribute('aria-hidden','true');
  mark.style.left=point.x+'%';mark.style.top=point.y+'%';mark.style.width=grid*.8+'px';mark.style.height=grid*.4+'px';
  const count=type==='water'?2:5;for(let i=0;i<count;i++){const bit=document.createElement('i');bit.style.setProperty('--n',i);if(type==='grass'){bit.style.setProperty('--dx',((i-2)*grid*.12)+'px');bit.style.setProperty('--dy',(-grid*(.1+(i%3)*.06))+'px');}mark.appendChild(bit);}
  world.appendChild(mark);mark.addEventListener('animationend',e=>{if(e.target===mark)mark.remove();});const all=world.querySelectorAll('.zg-surface-step');if(all.length>24)all[0].remove();
 }
 function bendGrass(world,scene,point,zone){
  // Sample the visible background, not invented blades. The stationary mask
  // confines displacement to painted grass; feathering hides the patch edge.
  const sources=Array.from(world.querySelectorAll(':scope > .zg-story-map-layer'));
  if(!sources.length||sources.some(img=>!img.complete||!img.naturalWidth))return false;
  const grid=Number(scene.gridSize)||64,W=(scene.boardWidth||24)*grid,H=(scene.boardHeight||16)*grid;
  const size=Math.round(Math.min(192,grid*2.7)),left=point.x*W/100-size/2,top=point.y*H/100-size/2;
  const patch=document.createElement('span'),canvas=document.createElement('canvas'),mask=document.createElement('canvas');
  patch.className='zg-grass-response';patch.setAttribute('aria-hidden','true');
  Object.assign(patch.style,{left:left+'px',top:top+'px',width:size+'px',height:size+'px'});
  canvas.width=canvas.height=mask.width=mask.height=size;
  const ctx=canvas.getContext('2d'),mc=mask.getContext('2d'),pixels=mc.createImageData(size,size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const radius=Math.hypot((x-size/2)/(size*.5),(y-size/2)/(size*.5));
   if(radius>=1||!w.ZargotaStoryEnvironment.contains(zone,{x:(left+x)/W*100,y:(top+y)/H*100}))continue;
   pixels.data[(y*size+x)*4+3]=Math.round(255*Math.min(1,(1-radius)/.32));
  }
  mc.putImageData(pixels,0,0);patch.style.maskImage='url("'+mask.toDataURL()+'")';
  sources.forEach((img,i)=>{
   const layer=(scene.layers||[]).filter(l=>l.visible!==false)[i]||{},fit=img.style.objectFit;
   const ratio=fit==='contain'?Math.min(W/img.naturalWidth,H/img.naturalHeight):Math.max(W/img.naturalWidth,H/img.naturalHeight);
   const dw=fit==='fill'?W:img.naturalWidth*ratio,dh=fit==='fill'?H:img.naturalHeight*ratio,scale=Number(layer.scale)||1;
   ctx.save();ctx.translate(-left+W/2+(Number(layer.x)||0)*W/100,-top+H/2+(Number(layer.y)||0)*H/100);ctx.scale(scale,scale);
   ctx.globalAlpha=layer.opacity??1;ctx.filter=img.style.filter||'none';ctx.drawImage(img,-dw/2,-dh/2,dw,dh);ctx.restore();
  });
  patch.appendChild(canvas);world.appendChild(patch);
  patch.addEventListener('animationend',()=>patch.remove(),{once:true});
  const patches=world.querySelectorAll(':scope > .zg-grass-response');if(patches.length>4)patches[0].remove();
  return true;
 }
 function step(settings,flags,point,world,scene,reduced,play){
  // Last painted eligible surface wins; overlapping zones never double the sound.
  const z=(settings.zones||[]).slice().reverse().find(z=>z.surface&&!z.blocked&&!z.occlusion&&z.enabled!==false&&(!z.requires||flags?.[z.requires])&&w.ZargotaStoryEnvironment.contains(z,point));
  if(!z)return;
  if(z.surfaceSoundEnabled!==false)play(z.surfaceSound||stepSound(settings,z.surface),false,Math.max(0,Math.min(1,z.surfaceVolume??.25)));
  if(z.surfaceEffects!==false&&!reduced&&(z.surface==='water'||z.surface==='grass')){
   if(z.surface==='grass'&&z.surfaceReactBackground===true&&bendGrass(world,scene,point,z))return;
   effect(world,scene,point,z.surface);
  }
 }
 w.ZargotaSurfaceZones={prepare,contains,blocks,step,sounds,variants};
})(window);
