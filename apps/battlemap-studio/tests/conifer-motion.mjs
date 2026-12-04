import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const browser = await chromium.launch({
  executablePath:process.env.BROWSER_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  headless:true
});
try {
  const page = await browser.newPage();
  await page.route('https://branches.test/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/') return route.fulfill({contentType:'text/html', body:'<canvas></canvas>'});
    if (!/^\/src\/[a-z-]+\.mjs$/.test(pathname)) return route.abort();
    return route.fulfill({contentType:'text/javascript', body:await readFile(new URL('..' + pathname, import.meta.url))});
  });
  await page.goto('https://branches.test/');
  const result = await page.evaluate(async () => {
    const {BattlemapRenderer} = await import('/src/renderer.mjs');
    const {createLayer, createProject} = await import('/src/model.mjs');
    const {createCanvas} = await import('/src/masks.mjs');
    const width = 360, height = 240, canvas = document.querySelector('canvas');
    const renderer = new BattlemapRenderer(canvas);
    if (!renderer.gl) throw Error('Missing WebGL2 for conifer brush');
    renderer.resize(width,height);
    const bitmap = createCanvas(width,height), paint = bitmap.getContext('2d');
    paint.fillStyle = '#162b25'; paint.fillRect(0,0,width,height);
    for (const x of [90,145,200,280]) {
      paint.fillStyle = '#f6d46a'; paint.fillRect(x-3,110-3,6,6);
    }
    const base = createLayer('grass');
    const grass = {...base, params:{...base.params, profile:'conifer', speed:.7, strength:1, gust:.7, direction:90},
      mask:{raster:null,strokes:[], polygons:[{mode:'add', feather:0,points:[[.1,.25],[.92,.25],[.92,.70],[.1,.70]]}]},
      flow:[{points:[[90/width,110/height],[200/width,110/height]], strength:1}]};
    const scene = {...createProject(), asset:{id:'bough',width,height,src:bitmap.toDataURL()}, grid:{enabled:false}};
    const set = layer => renderer.setProject({...scene,layers:[layer]});
    await set(grass);
    const field = () => renderer.layers.get(grass.id).flowCanvas;
    const guided = field(), curve = [];
    for (let step = 0; step < 30; step++) {
      renderer.render(step*.2);
      const gl=renderer.gl, rgba = new Uint8Array(width*height*4);
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
      curve.push([90,145,200,280].map(x => {
        let sum=0, mass=0;
        for (let y=87;y<133;y++) for(let col=x-9;col<=x+9;col++){
          const weight=Math.max(0,rgba[((height-1-y)*width+col)*4]-30);
          mass+=weight; sum+=y*weight;
        }
        return sum/mass;
      }));
    }
    const travel = curve[0].map((_,i)=>Math.max(...curve.map(c=>c[i]))-Math.min(...curve.map(c=>c[i])));
    await set({...grass,params:{...grass.params,direction:180}});
    const reused = guided === field();
    await set({...grass,flow:[{...grass.flow[0],points:[...grass.flow[0].points].reverse()}]});
    const reversed = guided !== field();
    const redrawn = field().getContext('2d');
    const flexAt = x => redrawn.getImageData(x,110,1,1).data[2];
    const newPin = flexAt(200), newTip = flexAt(90);
    await set({...grass,flow:[]});
    const crown = field().getContext('2d');
    const automatic = [180,260].map(x=>crown.getImageData(x,110,1,1).data[2]);
    await set({...grass,params:{...grass.params,profile:'tall'}});
    const tall = field();
    await set(grass);
    const refreshed = tall !== field();
    await set({...grass,params:{...grass.params,profile:'canopy'}});
    const mixed = field().getContext('2d');
    const guidedFork = mixed.getImageData(90,110,1,1).data[2];
    const unguidedTip = mixed.getImageData(260,110,1,1).data[2];
    renderer.destroy();
    return {travel,reused,reversed,newPin,newTip,automatic,refreshed,guidedFork,unguidedTip};
  });
  console.log(JSON.stringify(result));
  const [pin,middle,tip,outside] = result.travel;
  assert.ok(pin < .02 && outside < .02, 'branch forks and scenery outside guide reach stay pinned');
  assert.ok(middle > 1 && tip > middle * 1.8, 'two source landmarks bend progressively around the fork');
  assert.ok(result.reused && result.reversed && result.refreshed, 'field cache handles parameters, new geometry and profile changes');
  assert.ok(result.newPin < 35 && result.newTip > 190, 'reversing the guide reassigns its fork');
  assert.ok(result.automatic[0] < 45 && result.automatic[1] > 140, 'unguided crown gets an interior pivot');
  assert.ok(result.guidedFork < 55 && result.unguidedTip > 140, 'a hand-guided branch keeps the rest of the painted canopy alive');
} finally { await browser.close(); }
