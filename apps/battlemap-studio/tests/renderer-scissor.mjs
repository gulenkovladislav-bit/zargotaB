// Compare cropped and uncropped draw calls on the same GPU and clock.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
try {
  const page=await browser.newPage();
  await page.route('https://scissor.test/**',async route=>{
    const pathname=new URL(route.request().url()).pathname;
    if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<canvas></canvas>'});
    if(!/^\/src\/[\w-]+\.mjs$/.test(pathname))return route.abort();
    return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('..'+pathname,import.meta.url))});
  });
  await page.goto('https://scissor.test/');
  const result=await page.evaluate(async()=>{
    const {BattlemapRenderer}=await import('/src/renderer.mjs');
    const {createLayer,createProject}=await import('/src/model.mjs');
    const {createCanvas}=await import('/src/masks.mjs');
    const checker=createCanvas(623,311),ctx=checker.getContext('2d');
    for(let y=0;y<311;y+=6)for(let x=0;x<623;x+=6){
      ctx.fillStyle=(x/6+y/6)%2?'#304957':'#c87e43';ctx.fillRect(x,y,6,6);
    }
    const asset={width:623,height:311,src:checker.toDataURL(),id:'test-mask-fit'};
    const scene={...createProject(),asset,grid:{enabled:true,cellMm:12,pixelsPerMm:2,referenceWidth:700,referenceHeight:400,opacity:.15,color:'#fff5a0',offsetX:1,offsetY:4}};
    const types=['grass','water','fire','smoke','fog','light'];
    scene.layers=types.map((type,i)=>{
      const layer=createLayer(type,type);
      layer.mask.strokes.push({points:[[.08+i*.13,.53],[.167+i*.133,.58-i*.048]],radius:.029,softness:.83,mode:'add',order:0});
      return layer;
    });
    // Isolated nonzero texels in a PNG mask exercise bilinear filtering on
    // each side of the mask as the camera passes through subpixel positions.
    const dots=createCanvas(623,311),dc=dots.getContext('2d');
    dc.fillStyle='white';dc.fillRect(210,105,2,3);dc.fillRect(271,107,1,1);
    scene.layers.at(-1).mask.raster={id:'dots',src:dots.toDataURL(),width:623,height:311};
    const erased=createLayer('light','erased');
    const boundary={points:[[.1,.1],[.24,.1],[.24,.2],[.1,.2]],feather:0};
    erased.mask.polygons=[{...boundary,mode:'add',order:0},{...boundary,mode:'erase',order:1,points:[[0,0],[1,0],[1,1],[0,1]]}];
    scene.layers.push(erased);
    const canvas=document.querySelector('canvas'),renderer=new BattlemapRenderer(canvas),gl=renderer.gl;
    const nativeScissor=gl.scissor.bind(gl),nativeDraw=gl.drawArrays.bind(gl);
    let full=false,materialCalls=0,submitArea=0;
    gl.drawArrays=(...args)=>{
      if(gl.isEnabled(gl.SCISSOR_TEST))materialCalls++;
      return nativeDraw(...args);
    };
    gl.scissor=(x,y,w,h)=>{
      submitArea+=w*h;
      return full?nativeScissor(0,0,canvas.width,canvas.height):nativeScissor(x,y,w,h);
    };
    const capture=(fullRect,t)=>{
      full=fullRect;renderer.dirty=true;renderer.render(t);
      const bytes=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      return bytes;
    };
    let maxDelta=0,viewCases=0;
    for(const rotation of [0,90,180,270]){
      for(const [zoom,panX,panY,dpr] of [[1,.015,-.017,1.5],[2.48,-.17,.13,2],[11.33,.12,-.17,1]]){
        renderer.resize(413,277,dpr);
        await renderer.setProject({...scene,view:{rotation,zoom,panX,panY}});
        const a=capture(false,4.32),b=capture(true,4.32);
        for(let i=0;i<a.length;i++)maxDelta=Math.max(maxDelta,Math.abs(a[i]-b[i]));
        viewCases++;
      }
    }
    await renderer.setProject({...scene,view:{rotation:180,zoom:2,panX:5,panY:6}});
    materialCalls=0;capture(false,5);const offscreenCalls=materialCalls;
    const offscreenIdle=renderer.render(5.5)===false;
    await renderer.setProject({...scene,layers:[erased]});
    materialCalls=0;capture(false,6);const erasedCalls=materialCalls;
    renderer.resize(1920,1080,1);await renderer.setProject({...scene,grid:{enabled:false},view:{zoom:1}});
    // Real GPU completion and alternating order. Only a single pixel is
    // transferred, avoiding full-image readback dominating the stopwatch.
    gl.drawArrays=nativeDraw;
    const values=[[],[]],pixel=new Uint8Array(4);
    for(let i=0;i<56;i++){
      full=Boolean(i%4===1||i%4===2);submitArea=0;
      const now=performance.now();renderer.render(10+i*.013);
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      if(i>=8)values[Number(full)].push(performance.now()-now);
    }
    const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
    const glError=gl.getError();renderer.destroy();
    return {viewCases,maxDelta,offscreenCalls,offscreenIdle,erasedCalls,medianCroppedMs:median(values[0]),medianFullMs:median(values[1]),maskBoundsAreaFraction:submitArea/(1920*1080*6),glError};
  });
  console.log(JSON.stringify(result));
  assert.equal(result.viewCases,12);
  assert.equal(result.offscreenIdle,true);
  for(const key of ['maxDelta','offscreenCalls','erasedCalls','glError'])assert.equal(result[key],0,key);
  assert.ok(result.maskBoundsAreaFraction<.08,'sparse painted regions must clip the GPU draw rectangles');
}finally{await browser.close();}
