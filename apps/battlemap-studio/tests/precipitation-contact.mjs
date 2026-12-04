// Pixel checks on generated light and dark maps. Predict the time and position
// of individual near-plane events, then observe the normal composite WebGL
// renderer before, during and after touchdown at those coordinates.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH||'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
try {
  const page=await browser.newPage({viewport:{width:720,height:720}});
  await page.route('https://landing.test/**',async route=>{
    const name=new URL(route.request().url()).pathname;
    if(name==='/') return route.fulfill({contentType:'text/html',body:'<!doctype html><canvas></canvas>'});
    if(!/^\/src\/[a-z-]+\.mjs$/.test(name))return route.abort();
    return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('..'+name,import.meta.url))});
  });
  await page.goto('https://landing.test/');
  const reports=await page.evaluate(async()=>{
    const {BattlemapRenderer}=await import('/src/renderer.mjs');
    const {createProject,createLayer}=await import('/src/model.mjs');
    const width=720,height=720,canvas=document.querySelector('canvas');
    const renderer=new BattlemapRenderer(canvas);renderer.resize(width,height);
    const gl=renderer.gl;if(!gl)throw Error('WebGL2 required');
    // Unsigned operations make the event locations reproducible across GPU vendors.
    const hash=value=>{
      value=Math.imul(value ^ (value>>>16),0x7feb352d);
      value=Math.imul(value ^ (value>>>15),0x846ca68b);
      return (value ^ (value>>>16))>>>0;
    };
    const rand=value=>[0,8,16,24].map(shift=>(((value>>>shift)&255)+.5)/256);
    const mix=(low,high,t)=>low+(high-low)*t;
    const trace=(snow,col,row)=>{
      const pitch=snow?[79,105]:[44,84],offset=snow?[57,76]:[31,6],seed=snow?173:127,cycle=4;
      const id=Math.imul(col,2246822519)^Math.imul(row,3266489917)^seed;
      const rhythm=rand(hash(id)),pick=rand(hash(id ^ Math.imul(cycle+1,747796405)));
      const x=(col+mix(.21,.79,pick[0]))*pitch[0]-offset[0];
      const y=(row+mix(.13,.87,pick[1])+rand(hash(col^seed))[0])*pitch[1]-offset[1];
      const time=phase=>(cycle+phase-rhythm[1])/((snow?.62:1.88)*mix(.76,1.26,rhythm[0]));
      const touch=mix(.49,.67,rhythm[2]);
      const head=flight=>{
        const wind=snow?(Math.sin(flight*(4.8+1.7*rhythm[1])+rhythm[3]*Math.PI*2)
            +.28*Math.sin(flight*9.7+pick[0]*Math.PI*2))*Math.sin(flight*Math.PI)*pitch[0]*(.035+.1*.4):0;
        return [x+wind,y-(1-flight)*pitch[1]*mix(.49,.77,pick[2])];
      };
      return {x,y,head,time,touch,pick};
    };
    const src=document.createElement('canvas');src.width=src.height=720;
    const ctx=src.getContext('2d');
    const dark='#354756',light='#ecebe6';
    const results={};
    for(const type of ['rain','snow']){
      const snow=type==='snow',layer=createLayer(type);
      layer.params={...layer.params,direction:90,speed:1,strength:1,gust:.4,scale:1};
      const baseView={panX:0,panY:0,zoom:1.5,rotation:0,locked:false};
      const geometry=layer.mask;
      const bands=[];
      let cameraError=0,surfaceResponse;
      for(const [index,target] of [[0,[445,310]],[1,[653,550]],[2,[543,758]]]){
        // Exercise differing maps, including non-square source formats.
        const assetWidth=index===1?1080:720,assetHeight=720;
        src.width=assetWidth;src.height=assetHeight;ctx.fillStyle=index===1?light:dark;ctx.fillRect(0,0,assetWidth,assetHeight);
        const scene={...createProject(),view:{...baseView,zoom:1.5*assetWidth/assetHeight},grid:{enabled:false},
          asset:{id:type+index,src:src.toDataURL(),width:assetWidth,height:assetHeight},layers:[]};
        const mapW=1080*assetWidth/assetHeight;
        const norm=([x,y])=>[x/mapW,y/1080];
        const point=([x,y])=>renderer.imageToScreen(...norm([x,y]));
        let event,distance=Infinity;
        for(let c=2;c<35;c++)for(let r=2;r<17;r++){
          const e=trace(snow,c,r);if(e.pick[3]>.78)continue;
          const d=Math.hypot(target[0]-e.x,target[1]-e.y);
          if(d<distance){distance=d;event=e;}
        }
        const ground=[event.x,event.y],touch=event.touch;
        const pre=event.time(touch*.74),near=event.time(touch*.97);
        const post=event.time(touch+(1-touch)*.11),middle=event.time(touch+(1-touch)*.45),late=event.time(touch+(1-touch)*.995);
        const at=(t,place,r=5)=>{
          renderer.render(t);
          const {x,y}=point(place);const dim=r*2+1,out=new Uint8Array(dim*dim*4);
          gl.readPixels(Math.round(x)-r,height-1-Math.round(y)-r,dim,dim,gl.RGBA,gl.UNSIGNED_BYTE,out);
          return out;
        };
        const diff=(a,b)=>{
          let sum=0,max=0,changed=0;
          for(let i=0;i<a.length;i+=4){
            const delta=Math.max(...[0,1,2].map(c=>Math.abs(a[i+c]-b[i+c])));
            sum+=delta;max=Math.max(max,delta);changed+=delta>=3;
          }
          return {sum,max,changed};
        };
        async function setup(impact,mask=geometry,view=scene.view,terrain=[]) {
          await renderer.setProject({...scene,view,layers:[...terrain,{...layer,mask,params:{...layer.params,impact}}]});
        }
        // A narrow shaft isolates the tested event. Other visible heads with a
        // landing outside this shaft are excluded by their own destination mask.
        const limits=(x0,y0,x1,y1)=>[norm([x0,y0]),norm([x1,y0]),norm([x1,y1]),norm([x0,y1])];
        const rect={mode:'add',order:0,feather:0,points:limits(event.x-11,event.y-82,event.x+11,event.y+10)};
        const mask={raster:null,polygons:[rect],strokes:[]};
        await renderer.setProject(scene);
        const plain=at(pre,event.head(.74),2);
        await setup(0,mask);
        const flying=diff(plain,at(pre,event.head(.74),2)).max;
        const arriving=diff(plain,at(near,event.head(.97),2)).max;
        const off=[at(post,ground,10),at(middle,ground,10),at(late,ground,10)];
        await setup(1,mask);
        const touchdown=diff(off[0],at(post,ground,10));
        const halfway=diff(off[1],at(middle,ground,10));
        const expired=diff(off[2],at(late,ground,10));
        const beforeImpactToggle=at(pre,event.head(.74),2);
        const hole={mode:'erase',order:1,feather:0,points:limits(event.x-4,event.y-4,event.x+4,event.y+4)};
        const masked={...mask,polygons:[rect,hole]};
        await setup(1,masked);
        const shelter=diff(plain,at(pre,event.head(.74),2));
        // The airborne head lies outside the erased square: sheltering the
        // destination really cancels this event before it reaches the opening.
        const anchorSuppression=diff(beforeImpactToggle,at(pre,event.head(.74),2)).max;
        if(index===0){
          await setup(1,mask);
          const before=at(post,ground,9);
          // Exact integer screen-space translation leaves pixel coverage invariant.
          await setup(1,mask,{...scene.view,panX:51/width,panY:-31/height});
          const moved=at(post,ground,9);cameraError=diff(before,moved).max;
          await setup(1,mask,{...scene.view,rotation:90,zoom:1.8});
          const rotated=at(post,ground,11);
          await setup(0,mask,{...scene.view,rotation:90,zoom:1.8});
          const rotatedSignal=diff(rotated,at(post,ground,11));
          if(rotatedSignal.max<15)throw Error('Ground contact lost after rotation and zoom: '+type);
          const water=(id,mask)=>{
            const waterLayer=createLayer('water',id);
            return {...waterLayer,mask,params:{...waterLayer.params,strength:0,foam:0,surfaceDetail:0}};
          };
          const other=water('other',{...mask,polygons:[{...rect,points:limits(26,60,50,95)}]});
          const pool=water('pool',mask);
          await setup(1,mask);
          const dryGround=at(middle,ground,10);
          await setup(1,mask,scene.view,[other,pool]);
          const wetGround=at(middle,ground,10);
          const waterChanged=diff(dryGround,wetGround);
          // Disabling the relevant member of the union restores dry contact.
          await setup(1,mask,scene.view,[other,{...pool,enabled:false}]);
          const removed=diff(dryGround,at(middle,ground,10));
          // A soft author-supplied PNG mask gives an intermediate surface.
          const texture=document.createElement('canvas');texture.width=texture.height=4;
          const terrainContext=texture.getContext('2d');terrainContext.fillStyle='#7f7f7f';terrainContext.fillRect(0,0,4,4);
          const partial=water('pool',{polygons:[],strokes:[],raster:{id:'half',width:4,height:4,src:texture.toDataURL()}});
          await setup(1,mask,scene.view,[other,partial]);
          const soft=at(middle,ground,10);
          const contextLoss=gl.getExtension('WEBGL_lose_context');
          if(!contextLoss)throw Error('Context restoration extension unavailable');
          const lost=new Promise(done=>canvas.addEventListener('webglcontextlost',done,{once:true}));
          contextLoss.loseContext();await lost;
          const restored=new Promise((done,fail)=>{
            const timeout=setTimeout(()=>fail(Error('Graphics context restoration timed out')),7000);
            canvas.addEventListener('webglcontextrestored',()=>{clearTimeout(timeout);done();},{once:true});
          });
          // Chromium completes loss-event dispatch before accepting restoration.
          await new Promise(done=>setTimeout(done,80));contextLoss.restoreContext();await restored;
          const afterRestore=at(middle,ground,10);
          surfaceResponse={waterChanged:waterChanged.max,removed:removed.max,fromDry:diff(soft,dryGround).sum,
            fromWet:diff(soft,wetGround).sum,contextRestore:diff(soft,afterRestore).max};
        }
        bands.push({y:Math.round(event.y),flying,arriving,touchdown,halfway,expired,shelter,anchorSuppression});
      }
      results[type]={bands,cameraError,surfaceResponse};
    }
    renderer.destroy();return results;
  });
  console.log(JSON.stringify(reports,null,2));
  for(const [type,{bands,cameraError,surfaceResponse}] of Object.entries(reports)){
    assert.ok(cameraError<=2,type+' contact stays on the same texels after camera pan');
    assert.ok(bands[2].y-bands[0].y>300,'Landings span the map');
    assert.ok(surfaceResponse.waterChanged>12 && surfaceResponse.removed===0,type+' uses the active water-mask union');
    assert.ok(surfaceResponse.fromDry>15 && surfaceResponse.fromWet>15,type+' responds to partial water coverage');
    assert.equal(surfaceResponse.contextRestore,0,type+' restores combined masks after loss of the graphics context');
    for(const r of bands){
      assert.ok(r.flying>24&&r.arriving>24,type+' head follows its predicted path to its own touchdown');
      assert.ok(r.touchdown.max>18&&r.halfway.max>8,type+' leaves a visible local contact');
      assert.ok(r.expired.max<4,type+' footprint melts or fades before the next event');
      assert.ok(r.anchorSuppression>21&&r.shelter.max<7,type+' erased landing protects its incoming trail');
    }
  }
}finally{await browser.close();}
