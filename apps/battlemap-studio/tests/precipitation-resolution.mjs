// Compare reduced weather against the native reference over identical detailed
// artwork. Also check protected pixels, layer order, FBO resizing and recovery.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH||'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
try {
  const page=await browser.newPage();
  await page.route('https://highres.test/**',async route=>{
    const name=new URL(route.request().url()).pathname;
    if(name==='/') return route.fulfill({contentType:'text/html',body:'<canvas></canvas>'});
    if(!/^\/src\/[a-z-]+\.mjs$/.test(name))return route.abort();
    return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('..'+name,import.meta.url))});
  });
  await page.goto('https://highres.test/');
  const report=await page.evaluate(async()=>{
    const {BattlemapRenderer}=await import('/src/renderer.mjs'),{createProject,createLayer}=await import('/src/model.mjs');
    const canvas=document.querySelector('canvas'),renderer=new BattlemapRenderer(canvas),gl=renderer.gl;
    renderer.resize(3840,2160);
    const native=(time)=>{renderer.dirty=true;renderer.render(time);const data=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data);return data;};
    const art=document.createElement('canvas');art.width=1024;art.height=576;
    const ctx=art.getContext('2d'),px=ctx.createImageData(1024,576);
    for(let y=0;y<576;y++)for(let x=0;x<1024;x++){
      const i=4*(y*1024+x),tone=(x<512?33:194) + ((x*3+y*5)%7)*5;
      px.data.set([tone,tone+8,tone+11,255],i);
    }ctx.putImageData(px,0,0);
    const scene={...createProject(),asset:{id:'pattern',src:art.toDataURL(),width:1024,height:576},layers:[],grid:{enabled:false}};
    const rect=(x0,y0,x1,y1,mode='add',order=0)=>({mode,order,feather:0,points:[[x0,y0],[x1,y0],[x1,y1],[x0,y1]]});
    const output={};
    for(const type of ['rain','snow']){
      const layer=createLayer(type);layer.mask={polygons:[rect(0,0,1,1),rect(.28,.32,.4,.59,'erase',1)],strokes:[],raster:null};
      const top=createLayer('light','lantern');top.mask={polygons:[rect(.56,.37,.70,.58)],strokes:[],raster:null};
      layer.params={...layer.params,impact:.9};
      await renderer.setProject({...scene,layers:[top]});const base=native(3.3);
      await renderer.setProject({...scene,layers:[layer,top]});
      const pass=renderer.precipitation,draw=pass.draw;
      pass.draw=()=>false;const full=native(3.3);pass.draw=draw;
      const frame=native(3.3);
      const [w,h]=[canvas.width,canvas.height];const sizes=[w,h,pass.width,pass.height];
      let dot=0,lowEnergy=0,highEnergy=0,protectedMax=0,topMax=0,samples=0,oppositePeaks=0;
      for(let y=2;y<h-2;y+=2)for(let x=2;x<w-2;x+=2){
        const uvx=x/w,uvy=1-y/h,i=(y*w+x)*4;
        const high=full[i]-base[i],low=frame[i]-base[i];
        lowEnergy+=low*low;highEnergy+=high*high;dot+=low*high;
        if(Math.abs(high)>8 && low*high<0)oppositePeaks++;
        samples++;
        if(uvx>.285&&uvx<.395&&uvy>.325&&uvy<.585)protectedMax=Math.max(protectedMax,Math.abs(low));
        if(uvx>.565&&uvx<.695&&uvy>.375&&uvy<.575)topMax=Math.max(topMax,Math.abs(low));
      }
      renderer.resize(2560,1600);renderer.render(4.4);
      const resized=[pass.width,pass.height];
      renderer.resize(1280,720);renderer.render(4.4);
      renderer.resize(3840,2160);const back=native(3.3);
      let returnMax=0;
      for(let i=0;i<back.length;i+=20) returnMax=Math.max(returnMax,Math.abs(back[i]-frame[i]));
      const extension=gl.getExtension('WEBGL_lose_context');
      const lost=new Promise(done=>canvas.addEventListener('webglcontextlost',done,{once:true}));
      extension.loseContext();await lost;
      const restore=new Promise((done,fail)=>{
        const timeout=setTimeout(()=>fail(Error('Weather framebuffer restore timed out')),7000);
        canvas.addEventListener('webglcontextrestored',()=>{clearTimeout(timeout);done();},{once:true});
      });
      await new Promise(done=>setTimeout(done,80));extension.restoreContext();await restore;
      const recovered=native(3.3);
      let restoredMax=0;
      for(let i=0;i<recovered.length;i+=20)restoredMax=Math.max(restoredMax,Math.abs(recovered[i]-frame[i]));
      output[type]={sizes,resized,cosine:dot/Math.sqrt(lowEnergy*highEnergy),energyRatio:Math.sqrt(lowEnergy/highEnergy),
        protectedMax,topMax,returnMax,restoredMax,reverseContrast:oppositePeaks/samples,glError:gl.getError()};
    }
    renderer.destroy();return output;
  });
  console.log(JSON.stringify(report,null,2));
  for(const [type,r] of Object.entries(report)){
    assert.deepEqual(r.sizes,[3840,2160,1920,1080]);
    assert.deepEqual(r.resized,[1920,1200]);
    assert.ok(r.cosine>.89,type+' retains the position and contrast of the native weather');
    assert.ok(r.energyRatio>.68&&r.energyRatio<1.35,type+' preserves weather intensity');
    assert.ok(r.reverseContrast<.0001,type+' resampling introduces no visible dark/bright fringes');
    assert.equal(r.topMax,0,'next opaque material covers weather in its original order');
    assert.equal(r.protectedMax,0,'sheltered terrain remains at native resolution');
    assert.equal(r.returnMax,0,'resizing and reusing the target leaves no stale pixels');
    assert.equal(r.restoredMax,0,'the reduced weather pass restores the exact frame after context loss');
    assert.equal(r.glError,0);
  }
}finally{await browser.close();}
