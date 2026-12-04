import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const browser = await chromium.launch({
  executablePath:process.env.BROWSER_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  headless:true
});
try {
  const page = await browser.newPage();
  await page.route('https://atmosphere.test/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/') return route.fulfill({contentType:'text/html', body:'<canvas></canvas>'});
    if (!/^\/src\/[a-z-]+\.mjs$/.test(pathname)) return route.abort();
    return route.fulfill({contentType:'text/javascript', body:await readFile(new URL('..' + pathname, import.meta.url))});
  });
  await page.goto('https://atmosphere.test/');
  const result = await page.evaluate(async () => {
    const { BattlemapRenderer } = await import('/src/renderer.mjs');
    const { createLayer, createProject } = await import('/src/model.mjs');
    const width=640,height=360,canvas=document.querySelector('canvas');
    const renderer=new BattlemapRenderer(canvas),gl=renderer.gl;
    if (!gl) throw Error('WebGL2 required');
    renderer.resize(width,height);
    const paint=document.createElement('canvas');paint.width=width;paint.height=height;
    const context=paint.getContext('2d');
    context.fillStyle='#233526';context.fillRect(0,0,width,height);
    context.fillStyle='#bad5a3';
    for (let x=32;x<width;x+=11)context.fillRect(x,45,3,265);
    const scene={...createProject(),asset:{id:'forest',width,height,src:paint.toDataURL()},grid:{enabled:false}};
    const mask={strokes:[],polygons:[{mode:'add',feather:0,points:[[.14,.08],[.93,.08],[.93,.92],[.14,.92]]}]};
    const glow=createLayer('light','test-light');
    const light=(profile,params={})=>({...glow,mask,params:{...glow.params,profile,speed:.73,strength:.85,direction:45,gust:.7,...params}});
    async function set(layers){await renderer.setProject({...scene,layers});}
    function frame(t){
      renderer.render(t);
      const out=new Uint8Array(width*height*4);
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,out);
      return out;
    }
    function compare(a,b){
      const channels=[0,0,0];let count=0,border=0;
      const cores=new Uint8Array(width*height);
      for(let i=0;i<a.length;i+=4){
        let peak=0;
        for(let c=0;c<3;c++){const d=Math.abs(a[i+c]-b[i+c]);channels[c]+=d;peak=Math.max(peak,d);}
        if(peak>3)count++;
        if(peak>18)cores[i/4]=1;
        if((i/4)%width<width*.12)border=Math.max(border,peak);
      }
      let motes=0;
      for(let i=0;i<cores.length;i++){
        if(!cores[i])continue;
        const stack=[i];cores[i]=0;motes++;
        while(stack.length){
          const p=stack.pop();
          for(const n of [p-1,p+1,p-width,p+width]){
            if(cores[n]){cores[n]=0;stack.push(n);}
          }
        }
      }
      return {channels,count,border,motes,sum:channels.reduce((a,b)=>a+b,0)};
    }
    await set([]);
    const base=frame(2),stats={};
    for(const profile of ['sunshaft','moonlight','pollen','fireflies']){
      await set([light(profile)]);
      const first=frame(2),near=frame(2+1/120),later=frame(3.5);
      const visible=compare(base,first),short=compare(first,near),long=compare(first,later);
      await set([light(profile,{strength:0})]);
      stats[profile]={...visible,short:short.sum,long:long.sum,zero:compare(base,frame(4)).sum};
    }
    await set([]);
    const beacon=light('beacon',{direction:0,gust:0,speed:1});
    beacon.flow=[{points:[[.49,.47],[.83,.47]],strength:1}];
    beacon.mask={...mask,polygons:[...mask.polygons,{mode:'erase',feather:0,
      points:[[.62,.45],[.65,.45],[.65,.49],[.62,.49]]}]};
    await set([beacon]);
    function redGain(pixels,u,v){
      const x=Math.floor(u*width),y=height-1-Math.floor(v*height);
      let gain=0;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        const i=4*((y+dy)*width+x+dx);gain+=pixels[i]-base[i];
      }
      return gain/9;
    }
    const east=frame(0);
    const sweep={
      east:redGain(east,.59,.47),west:redGain(east,.39,.47),
      opening:redGain(east,.61,.47),hole:redGain(east,.635,.47),
      border:compare(base,east).border,southAfterEast:0
    };
    // The ray must leave its first bearing and reach another point at the same
    // projected radius. A globally pulsing wedge would fail this condition.
    for(let t=.25;t<=5;t+=.25){
      const pixels=frame(t);
      if(redGain(pixels,.59,.47)<4)sweep.southAfterEast=Math.max(sweep.southAfterEast,redGain(pixels,.49,.54));
    }
    await renderer.setProject({...scene,layers:[beacon],playback:{...scene.playback,paused:true}});
    const frozen=frame(5);sweep.paused=compare(frozen,frame(20)).sum;
    const shifted={...beacon,flow:[{points:[[.31,.28],[.76,.28]],strength:1}]};
    // Opening a new scene resets the transport after the 15-second pause.
    const reaimScene={...scene,id:'reaim-beacon'};
    await renderer.setProject({...reaimScene,layers:[beacon]});frame(0);
    await renderer.setProject({...reaimScene,layers:[shifted]});
    const relocated=frame(0);
    sweep.newRay=redGain(relocated,.42,.28);sweep.oldRay=redGain(relocated,.59,.47);
    await set([]);
    const grass=createLayer('grass','grass');
    grass.mask=mask;grass.params={...grass.params,strength:.9,direction:0,speed:.8};
    const sun=light('sunshaft',{speed:0});
    await set([]);await set([sun]);const lit=frame(3.5);
    await set([grass]);const bent=frame(3.5);
    await set([grass,sun]);const mixed=frame(3.5);
    let checked=0,maxError=0,squaredError=0;
    for(let i=0;i<base.length;i+=4)for(let c=0;c<3;c++){
      const j=i+c;
      if(Math.abs(bent[j]-base[j])<12||Math.abs(lit[j]-base[j])<3)continue;
      const attenuation=(255-lit[j])/(255-base[j]);
      const expected=lit[j]+(bent[j]-base[j])*attenuation;
      const delta=expected-mixed[j];
      maxError=Math.max(maxError,Math.abs(delta));squaredError+=delta*delta;
      checked++;
    }
    const glError=gl.getError();renderer.destroy();
    return {stats,sweep,checked,maxError,rmsError:Math.sqrt(squaredError/checked),glError};
  });
  console.log(JSON.stringify(result));
  for(const [profile,s] of Object.entries(result.stats)){
    assert.ok(s.count>25,profile+' must be visible');
    assert.equal(s.zero,0,profile+' must be neutral at zero strength');
    assert.equal(s.border,0,profile+' must stay in its mask');
    assert.ok(s.long>100 && s.short<s.long*.18,profile+' should move without abrupt changes');
  }
  assert.ok(result.stats.sunshaft.channels[0]>result.stats.sunshaft.channels[2]*1.7);
  assert.ok(result.stats.moonlight.channels[2]>result.stats.moonlight.channels[0]*1.6);
  assert.ok(result.stats.pollen.motes>result.stats.fireflies.motes*2,'pollen should read as the denser population');
  const sweep=result.sweep;
  assert.ok(sweep.east>20&&sweep.west<3&&sweep.southAfterEast>20,'beacon should sweep away from its initial forward bearing');
  assert.ok(sweep.opening>15&&sweep.hole===0&&sweep.border===0,'masked light should stop at the protected cutout and border');
  assert.equal(sweep.paused,0,'pausing must hold the same beam phase');
  assert.ok(sweep.newRay>20&&sweep.oldRay<3,'a replaced guide should move the lens and beam together');
  // Each reference is an RGBA8 readback. Inferring transmittance from a
  // bright reference amplifies rounding by a few levels even for a correct blend.
  assert.ok(result.checked>350&&result.rmsError<1&&result.maxError<5,'light must preserve moving blades underneath');
  assert.equal(result.glError,0);
} finally {await browser.close();}
