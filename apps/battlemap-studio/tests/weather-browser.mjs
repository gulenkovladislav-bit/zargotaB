// Verify output on the actual demo artwork at a player-window resolution.
// Browser routing serves local app files without opening a live user project.
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.join(root, 'test-results/weather');
await mkdir(out, {recursive:true});
const browser = await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
try {
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  await page.route('https://battlemap.test/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/') return route.fulfill({contentType:'text/html',body:'<!doctype html><style>*{margin:0}canvas{display:block}</style><canvas></canvas>'});
    if (!/^\/(src\/[a-z-]+\.mjs|assets\/woodland\.webp)$/.test(url.pathname)) return route.abort();
    const contentType = url.pathname.endsWith('.webp') ? 'image/webp' : 'application/javascript';
    await route.fulfill({contentType,body:await readFile(path.join(root,url.pathname))});
  });
  await page.goto('https://battlemap.test/');
  const reports = {};
  for(const type of ['rain','snow']) {
    const report = await page.evaluate(async type => {
      const {BattlemapRenderer} = await import('/src/renderer.mjs');
      const {createProject,createLayer} = await import('/src/model.mjs');
      const canvas = document.querySelector('canvas');
      const [w,h] = [1280,720];
      const renderer = new BattlemapRenderer(canvas);
      renderer.resize(w,h);
      const asset = {id:'art',src:'/assets/woodland.webp',width:1672,height:941};
      const scene = {...createProject(),asset,grid:{enabled:false},layers:[]};
      await renderer.setProject(scene);
      const gl = renderer.gl;
      if (!gl) throw Error('Weather check requires WebGL2');
      function frame(t) {
        renderer.render(t);
        const px = new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,px);
        return px;
      }
      function stats(a,b,x0=0,x1=w) {
        let different=0,unchanged=0,max=0,n=0;
        for(let y=6;y<h-6;y++)for(let x=x0;x<x1;x++){
          const i=(y*w+x)*4;
          const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
          different+=d>=5;unchanged+=d===0;max=Math.max(max,d);n++;
        }
        return {changed:different/n,still:unchanged/n,max};
      }
      const base = frame(0);
      const layer=createLayer(type);
      await renderer.setProject({...scene,layers:[layer]});
      const first=frame(4.2),second=frame(4.35);
      const coverage=stats(base,first),motion=stats(first,second);
      // An explicitly masked weather layer leaves the other half untouched.
      const mask={...layer.mask,polygons:[{...layer.mask.polygons[0],points:[[0,0],[.5,0],[.5,1],[0,1]]}]};
      await renderer.setProject({...scene,layers:[{...layer,mask}]});
      const partial=frame(5);
      const protectedMax=stats(base,partial,650,w).max;
      const selected=stats(base,partial,10,620).changed;
      await renderer.setProject({...scene,layers:[layer]});
      const beforeRateChange=frame(1720);
      const faster={...layer,params:{...layer.params,speed:.91}};
      await renderer.setProject({...scene,layers:[faster]});
      const rateJump=stats(beforeRateChange,frame(1720)).max;
      const afterFast=frame(1720.15);
      const fastMovement=stats(beforeRateChange,afterFast).changed;
      const stopped={...faster,params:{...faster.params,speed:0}};
      await renderer.setProject({...scene,layers:[stopped]});
      const speedZeroDrift=stats(afterFast,frame(1765)).max;
      await renderer.setProject({...scene,layers:[faster],playback:{paused:true}});
      const pausedFrame=frame(1770);
      const pausedMax=stats(pausedFrame,frame(1880)).max;
      await renderer.setProject({...structuredClone(scene),layers:[structuredClone(faster)]});
      const resumeJump=stats(pausedFrame,frame(1880)).max;
      const motionAfterResume=stats(pausedFrame,frame(1880.15)).changed;
      renderer.destroy();
      return {coverage,motion,protectedMax,selected,rateJump,fastMovement,speedZeroDrift,pausedMax,
        resumeJump,motionAfterResume,glError:gl.getError()};
    },type);
    reports[type]=report;
    await page.screenshot({path:path.join(out,type+'.png')});
    assert.equal(report.glError,0);assert.equal(report.protectedMax,0);
    assert.equal(report.pausedMax,0);
    assert.equal(report.rateJump,0);assert.equal(report.speedZeroDrift,0);assert.equal(report.resumeJump,0);
    assert.ok(report.fastMovement>.005 && report.motionAfterResume>.005);
    assert.ok(report.selected>.003 && report.motion.changed>.005, JSON.stringify(report));
    assert.ok(report.coverage.still>.6 && report.coverage.max>50, JSON.stringify(report));
    await page.reload();
  }
  console.log(JSON.stringify(reports,null,2));
} finally {await browser.close();}
