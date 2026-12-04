import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
try {
  const page=await browser.newPage();
  await page.route('https://zone.test/**',async route=>{
    const pathname=new URL(route.request().url()).pathname;
    if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<main></main>'});
    if(!/^\/src\/[\w-]+\.mjs$/.test(pathname))return route.abort();
    return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('..'+pathname,import.meta.url))});
  });
  await page.goto('https://zone.test/');
  for(const force2D of [false,true]) {
    const report=await page.evaluate(async force2D=>{
      const {BattlemapRenderer,imageToScreenPoint}=await import('/src/renderer.mjs');
      const {createLayer,createProject}=await import('/src/model.mjs');
      const width=384,height=256;
      const canvas=document.createElement('canvas');
      let failMask;
      const image=(color)=>{
        const art=document.createElement('canvas');art.width=width;art.height=height;
        const ctx=art.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,width,height);
        return art.toDataURL();
      };
      const renderer=new BattlemapRenderer(canvas,{force2D,resolveAsset:a=>a.id==='late-mask'?new Promise((_,reject)=>{failMask=reject;}):a.src});
      renderer.resize(width,height,1);
      const zone=(id,left,right)=>{
        const layer=createLayer('fog',id);
        layer.params.profile='concealment';layer.opacity=0;layer.params.strength=0;
        layer.mask.polygons=[{mode:'add',feather:0,points:[[left,0],[right,0],[right,1],[left,1]]}];return layer;
      };
      const left=zone('left',0,.54),right=zone('right',.46,1);
      const makeAsset=(id,color)=>({id,width,height,src:image(color)});
      const white=makeAsset('white','#ffffff'),red=makeAsset('red','#ff0000');
      const p={...createProject(),grid:{enabled:false},asset:white};
      const glow=createLayer('light','light');glow.mask=left.mask;glow.params.strength=1;
      const set=(asset,layers,more={})=>renderer.setProject({...p,asset,layers,...more});
      const frame=(t=1)=>{
        renderer.render(t);const ref=document.createElement('canvas');ref.width=width;ref.height=height;
        const ctx=ref.getContext('2d');ctx.drawImage(canvas,0,0);return ctx.getImageData(0,0,width,height).data;
      };
      const at=(u,v)=>4*(Math.floor(v*height)*width+Math.floor(u*width));
      const rgb=(data,u,v)=>Array.from(data.slice(at(u,v),at(u,v)+3));
      const delta=(a,b)=>{
        let total=0,max=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);max=Math.max(d,max);total+=d;}
        return {max,total};
      };
      await set(white,[left,glow,right]);const initial=frame();
      await set(red,[right,glow,left]);const reordered=frame();
      const noLeak=delta(initial,reordered),cloudMotion=delta(reordered,frame(8));
      const open={...left,enabled:false};
      await set(red,[open,right,glow]);const fadeStart=frame(8);
      await new Promise(r=>setTimeout(r,720));const half=frame(8);
      const openRGB=rgb(half,.30,.4),overlapRGB=rgb(half,.5,.4),hiddenRGB=rgb(half,.7,.4);
      await set(red,[glow]);
      const bareOverlap=rgb(frame(8),.5,.4);
      await set(white,[open,right,glow]);const after=frame(8);
      const protectedUnchanged=delta(hiddenRGB,rgb(after,.7,.4));
      const openedChanged=delta(openRGB,rgb(after,.3,.4));
      await set(white,[right,left]);const rehidden=rgb(frame(8),.3,.4);
      const cb=renderer.concealment.image;await set(white,[left,right]);const cached=renderer.concealment.image===cb;

      await set(red,[open,right],{view:{zoom:1.2,panX:.04,panY:0,rotation:90}});
      const view=renderer.getTransform();const revealPos=imageToScreenPoint(view,.3,.4),closedPos=imageToScreenPoint(view,.7,.4);
      const rotated=frame(8);
      const rotatedOpen=rgb(rotated,revealPos.x/width,revealPos.y/height);
      const rotatedClosed=rgb(rotated,closedPos.x/width,closedPos.y/height);
      const pendingZone={...left,mask:{...left.mask,raster:{id:'late-mask',width,height,src:'pending'}}};
      await set(red,[]);
      const pending=set(red,[pendingZone]);await new Promise(r=>setTimeout(r,15));
      const safeLoading=rgb(frame(8),.5,.5);
      failMask(new Error('unreadable mask'));
      await pending.catch(()=>{});const safeFailure=rgb(frame(8),.5,.5);
      await set(red,[]);const recovered=rgb(frame(8),.5,.5);
      let restored;
      if(renderer.gl) {
        const ext=renderer.gl.getExtension('WEBGL_lose_context');
        const event=name=>new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(new Error('Timed out waiting for '+name)),5000);
          canvas.addEventListener(name,()=>{clearTimeout(timer);resolve();},{once:true});
        });
        const lost=event('webglcontextlost');ext.loseContext();await lost;
        await set(red,[left,right]); // A newer snapshot arrives while the player is recovering.
        const ready=event('webglcontextrestored');
        await new Promise(r=>setTimeout(r,80));ext.restoreContext();await ready;
        restored=rgb(frame(8),.5,.5);
      }
      const pocket=createLayer('fog','pocket');
      pocket.params={...pocket.params,profile:'concealment',fogStyle:'sea-bank'};
      const mask=document.createElement('canvas');mask.width=width;mask.height=height;
      const ctx=mask.getContext('2d'),ramp=ctx.createLinearGradient(width*.33,0,width*.67,0);
      ramp.addColorStop(0,'white');ramp.addColorStop(1,'black');ctx.fillStyle=ramp;ctx.fillRect(0,0,width,height);
      pocket.mask.raster={id:'coastal-ramp',width,height,src:mask.toDataURL()};
      await set(white,[pocket]);const pale=[frame(13),frame(21)];
      await set(red,[pocket]);const dark=[frame(13),frame(21)];
      // The green-channel difference on white vs red is the transmission of
      // the mask itself, independent of changing cloud colour.
      let changingEdges=0;
      for(let y=32;y<height-32;y+=4)for(let x=width*.44|0;x<width*.56;x+=4){
        const i=4*(y*width+x)+1;
        if(Math.abs((pale[0][i]-dark[0][i])-(pale[1][i]-dark[1][i]))>12)changingEdges++;
      }
      // Measure fine light changes within the opaque body on flat artwork.
      // A screen blur beneath stationary grey paint could pass a motion test.
      let bodyGradient=0,pairs=0;
      for(let y=38;y<height-38;y+=2)for(let x=12;x<width*.29;x+=2) {
        const i=4*(width*y+x);
        bodyGradient+=Math.abs(pale[0][i+1]-pale[0][i+9]);
        pairs++;
      }
      bodyGradient/=pairs;
      const coastalProtected=delta(rgb(pale[0],.2,.4),rgb(dark[0],.2,.4));
      const coastalClear=rgb(dark[1],.85,.4);
      await set(red,[{...pocket,params:{...pocket.params,fogStyle:undefined}}]);
      const changedStyle=delta(frame(13),dark[0]);
      const cliff=zone('cliff',0,.5);cliff.params.fogStyle='sea-bank';
      await set(red,[cliff]);const redEdge=frame(5);
      await set(white,[cliff]);const whiteEdge=frame(5);
      const transmittance=x=>{
        let sum=0,n=0;
        for(let y=42;y<height-42;y++){
          const i=4*(y*width+x)+1;
          sum+=whiteEdge[i]-redEdge[i];n++;
        }
        return sum/(n*255);
      };
      const fringe=[-2,0,1,2,3,6,12].map(dx=>transmittance(width/2+dx));
      renderer.destroy();
      return {backend:renderer.backend,noLeak,cloudMotion,cached,protectedUnchanged,openedChanged,openRGB,overlapRGB,bareOverlap,hiddenRGB,rehidden,rotatedOpen,rotatedClosed,safeLoading,safeFailure,recovered,restored,fadeStart:rgb(fadeStart,.3,.4),coastalProtected,coastalClear,changingEdges,changedStyle,bodyGradient,fringe};
    },force2D);
    assert.equal(report.backend,force2D?'canvas2d':'webgl2');
    assert.equal(report.noLeak.max,0,'fully covered pixels must not depend on bright landmarks or underlying effects');
    if(!force2D){
      assert.ok(report.cloudMotion.total>60000,'fog must roll through the map');
      assert.ok(report.fadeStart[0]<180,'newly revealed terrain should dissolve into view');
      assert.ok(report.restored[0]<125,'restoring WebGL must apply the latest cover');
    }
    assert.equal(report.protectedUnchanged.max,0);
    assert.ok(report.bodyGradient>2,'closed banks should retain visible inner texture on flat artwork');
    assert.ok(report.fringe[1]<.998 && report.fringe[2]>report.fringe[1],
      'the outermost cover should thin gradually beyond a coastal silhouette');
    assert.equal(report.fringe.at(-1),1,'the coastal fringe must stop before the next landmark');
    assert.equal(report.coastalProtected.max,0,'a coastal core hides even high-contrast landmarks');
    assert.deepEqual(report.coastalClear,[255,0,0],'the coastal style cannot add haze outside its mask');
    assert.ok(report.changedStyle.max>3,'changing styles on a cached mask must update its colour');
    if(!force2D)assert.ok(report.changingEdges>60,'the wind should displace the translucent fringe');
    assert.ok(report.openedChanged.max>100);
    assert.equal(report.cached,true,'reordering zone layers must reuse the aggregate');
    assert.ok(report.rehidden[0]<125);
    assert.deepEqual(report.rotatedOpen,[255,0,0]);
    assert.ok(report.rotatedClosed[0]<125);
    assert.deepEqual(report.overlapRGB,report.bareOverlap,'the opened zone wins the overlap');
    assert.ok(report.safeLoading[0]<125&&report.safeFailure[0]<125,'unloaded covers must conceal the previous artwork');
    assert.deepEqual(report.recovered,[255,0,0]);
    console.log(JSON.stringify(report));
  }
} finally {await browser.close();}
