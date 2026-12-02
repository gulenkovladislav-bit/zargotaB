// Directional breakers on a small, completely protected rock.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const browser = await chromium.launch({headless:true, executablePath:process.env.BROWSER_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
try {
  const page = await browser.newPage();
  await page.route('https://brush.test/**', async route => {
    const name = new URL(route.request().url()).pathname;
    if (name === '/') return route.fulfill({contentType:'text/html',body:'<canvas></canvas>'});
    if (!/^\/src\/[\w-]+\.mjs$/.test(name)) return route.abort();
    return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('..'+name,import.meta.url))});
  });
  await page.goto('https://brush.test/');
  const report=await page.evaluate(async()=>{
    const {BattlemapRenderer}=await import('/src/renderer.mjs');
    const {createLayer,createProject}=await import('/src/model.mjs');
    const size=360, mid=size/2, radius=48;
    const image=document.createElement('canvas');
    image.width=image.height=size;
    const ctx=image.getContext('2d');
    ctx.fillStyle='#142436';ctx.fillRect(0,0,size,size);
    ctx.fillStyle='#b72a1f';ctx.beginPath();ctx.arc(mid,mid,radius-2,0,Math.PI*2);ctx.fill();
    const scene={...createProject(),asset:{id:'island',width:size,height:size,src:image.toDataURL()}};
    scene.grid.enabled=false;
    const layer=createLayer('water','edge');
    const coast=Array.from({length:80},(_,i)=>{
      const angle=2*Math.PI*i/80;return [(mid+radius*Math.cos(angle))/size,(mid+radius*Math.sin(angle))/size];
    });
    layer.mask.polygons=[{mode:'add',feather:0,points:[[0,0],[1,0],[1,1],[0,1]]},{mode:'erase',feather:0,points:coast}];
    const surf={...layer.params,profile:'shore',shoreStyle:'rocky',strength:1,foam:1,surfaceDetail:0,scale:1,bankWidth:.75,speed:1};
    const r=new BattlemapRenderer(document.querySelector('canvas')),gl=r.gl;
    r.resize(size,size,1);
    function read(t) {
      r.render(t);
      const data=new Uint8Array(size*size*4);
      gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,data);return data;
    }
    async function set(params) {
      await r.setProject({...scene,layers:params?[{...layer,params:{...surf,...params}}]:[]});
    }
    await set(null);const bare=read(0);
    const strips=[[],[]],dry=[],far=[];
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const dx=x-mid,dy=y-mid,d=Math.hypot(dx,dy)-radius;
      const i=4*((size-1-y)*size+x);
      if(d>1 && d<5 && Math.abs(dy)<24)strips[dx<0?0:1].push(i);
      if(d < -4)dry.push(i);
      if(d>48)far.push(i);
    }
    const gain=(pixels,i)=>Math.abs(pixels[i+1]-bare[i+1]);
    const mean=(frame,indices)=>indices.reduce((sum,i)=>sum+gain(frame,i),0)/indices.length;
    async function sample(direction){
      await set({direction});let dryError=0,farError=0;
      const signal=[[],[]],contact=[[],[]];
      for(let k=0;k<104;k++){
        const frame=read(k*.14);
        strips.forEach((strip,j)=>signal[j].push(mean(frame,strip)));
        for (const [j,x] of [mid-radius-2,mid+radius+2].entries()) {
          contact[j].push(gain(frame,4*((size-1-mid)*size+x)));
        }
        dryError=Math.max(dryError,mean(frame,dry));farError=Math.max(farError,mean(frame,far));
      }
      return {mean:signal.map(s=>s.reduce((a,b)=>a+b,0)/s.length),peak:contact.map(s=>Math.max(...s)),quiet:contact.map(s=>Math.min(...s)),dryError,farError};
    }
    const east=await sample(0),west=await sample(180);
    await set({strength:0,direction:0});const off=read(3);
    await set({foam:0,surfaceDetail:0,direction:0});const noFoam=read(7);
    await set({speed:0,direction:0});const hold=read(8),later=read(9);
    const frozen=later.every((v,i)=>v===hold[i]);
    const inactive=off.every((v,i)=>v===bare[i])&&noFoam.every((v,i)=>v===bare[i]);
    // Encode the position of a painted water filament as two colour channels.
    // With generated foam disabled, its phase measures actual image transport.
    // A brightness pulse on top of a fixed pattern cannot pass this check.
    const ink=ctx.createImageData(size,size),period=19;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const index=4*(y*size+x);
      const coordinate=Math.abs(y-mid)<radius*.5 ? y : x;
      const angle=2*Math.PI*coordinate/period;
      ink.data[index]=128+104*Math.cos(angle);
      ink.data[index+1]=128+104*Math.sin(angle);
      ink.data[index+2]=38;ink.data[index+3]=255;
    }
    ctx.putImageData(ink,0,0);
    scene.asset={...scene.asset,id:'painted-water',src:image.toDataURL()};
    await set({direction:0,foam:0,surfaceDetail:0,scale:.71,bankWidth:.121,speed:.57});
    const probes=[[mid,mid-radius-3],[mid,mid+radius+3],[mid+radius+3,mid]];
    const travel=probes.map(()=>[]);
    const sampleInterval=.12;
    for(let k=0;k<120;k++){
      const pixels=read(18+k*sampleInterval);
      probes.forEach(([x,y],j)=>{
        const i=4*((size-1-y)*size+x);
        const angle=Math.atan2(pixels[i+1]-128,pixels[i]-128);
        const previous=travel[j].at(-1)??angle;
        const continuous=previous+Math.atan2(Math.sin(angle-previous),Math.cos(angle-previous));
        travel[j].push(continuous);
      });
    }
    const transportedPixels=travel.map(angles=>(Math.max(...angles)-Math.min(...angles))*period/(2*Math.PI));
    // Normalize speed by the full excursion: merely shrinking the movement
    // cannot hide a fast snap between the two ends of the orbit.
    const peakRate=travel.map((angles,i)=>{
      const steps=angles.slice(1).map((angle,k)=>Math.abs(angle-angles[k]));
      return Math.max(...steps)*period/(2*Math.PI*sampleInterval*transportedPixels[i]);
    });
    const error=gl.getError();r.destroy();return{east,west,inactive,frozen,transportedPixels,peakRate,error};
  });
  console.log(JSON.stringify(report));
  for(const [side,result] of [[0,report.east],[1,report.west]]){
    assert.ok(result.mean[side]>2*result.mean[1-side],'white water favours the incident face');
    assert.ok(result.peak[side]>4 && result.quiet[side]<.1,'contact has a visible impact and a clear interval');
    assert.equal(result.dryError,0);assert.equal(result.farError,0);
  }
  assert.ok(report.inactive && report.frozen);assert.equal(report.error,0);
  const [upper,lower,lee]=report.transportedPixels;
  assert.ok(Math.min(upper,lower)>2,'painted foam travels around both shoulders');
  assert.ok(lee>.5 && lee<Math.min(upper,lower)*.6,'the painted return current stays visible and quieter in the lee');
  assert.ok(Math.max(...report.peakRate.slice(0,2)) < .95,'a shoulder reversal must not snap through its full excursion in one second');
}finally{await browser.close();}
