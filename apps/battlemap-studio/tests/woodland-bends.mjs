// Inspect the two matched crops from the woodland reference with the saved
// water commands. Run with FILE.zargotamap and optionally a previous app root.
// Other materials are suppressed to distinguish water advection from rainfall.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const bundle=JSON.parse(await readFile(process.argv[2],'utf8'));
const reference=process.argv[3];
const project=bundle.project;
assert.equal(project.asset.id,'444b0afa0a8d742af8395adfac05c9a916c6390bdccb57aeb755c341ab082692');
const art=bundle.assets.find(a=>a.id===project.asset.id);
const output=process.env.BEND_OUTPUT || path.join(root,'test-results','woodland-bends');
await mkdir(output,{recursive:true});
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
const versions=reference?[['previous',reference],['updated',root]]:[['current',root]];
try {
  const page=await browser.newPage();
  await page.route('http://bend.test/**',async route=>{
    const url=new URL(route.request().url());
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<main></main>'});
    const match=url.pathname.match(/^\/(previous|updated|current)\/src\/([\w-]+\.mjs)$/);
    const source=match&&versions.find(([name])=>name===match[1]);
    if(!source)return route.abort();
    return route.fulfill({contentType:'text/javascript',body:await readFile(path.join(source[1],'src',match[2]))});
  });
  await page.goto('http://bend.test/');
  await page.evaluate(async({project,image,versionNames})=>{
    const x0=963,y0=43,width=272,height=785;
    const boxes=[{x:981,y:525,w:239,h:287},{x:982,y:59,w:191,h:143}];
    const water=project.layers.find(l=>l.type==='water'&&l.enabled);
    const scene={...project,asset:{...project.asset,src:image},playback:{...project.playback,paused:false},grid:{...project.grid,enabled:false},layers:[water]};
    const iw=scene.asset.width,ih=scene.asset.height;
    scene.view={rotation:0,zoom:1/Math.min(width/iw,height/ih),panX:(iw/2-x0)/width-.5,panY:(ih/2-y0)/height-.5};
    const renderers=[];
    for(const version of versionNames){
      const {BattlemapRenderer}=await import('/'+version+'/src/renderer.mjs');
      const canvas=document.createElement('canvas');
      const r=new BattlemapRenderer(canvas);
      if(!r.gl)throw Error('WebGL2 required');
      r.resize(width,height,1);await r.setProject(scene);
      renderers.push(r);
    }
    const index=(x,y)=>((height-1-(y-y0))*width+x-x0)*4;
    function frame(r,t){
      r.render(t);
      const bytes=new Uint8Array(width*height*4);
      r.gl.readPixels(0,0,width,height,r.gl.RGBA,r.gl.UNSIGNED_BYTE,bytes);
      return bytes;
    }
    function analyze(r){
      const mask=r.getMaskPreview(water.id).canvas;
      const alpha=mask.getContext('2d').getImageData(0,0,mask.width,mask.height).data;
      const strength=(x,y)=>alpha[4*(Math.floor(y*mask.height/ih)*mask.width+Math.floor(x*mask.width/iw))+3];
      const groups=boxes.map(box=>{
        const wet=[],dry=[];
        for(let y=box.y+3;y<box.y+box.h-3;y+=3)for(let x=box.x+3;x<box.x+box.w-3;x+=3){
          const neighborhood=[strength(x,y),strength(x+2,y),strength(x-2,y),strength(x,y-2),strength(x,y+2)];
          if(Math.min(...neighborhood)>248)wet.push(index(x,y));
          if(Math.max(...neighborhood)===0)dry.push(index(x,y));
        }
        return {wet,dry};
      });
      // Track textured 9×9 windows on each limb using RGB block matching.
      // The tangent is the direction the author drew, in source-pixel space.
      const trials=boxes.map(box=>{
        const patches=[];
        for(const guide of water.flow.filter(g=>!g.kind||g.kind==='current')){
          for(let i=1;i<guide.points.length;i++){
            const a=guide.points[i-1],b=guide.points[i];
            const dx=(b[0]-a[0])*iw,dy=(b[1]-a[1])*ih,n=Math.hypot(dx,dy);
            if(n<1)continue;
            const tx=dx/n,ty=dy/n;
            for(const along of [.25,.75])for(const offset of [-6,0,6]){
              const x=Math.round(a[0]*iw+dx*along-ty*offset),y=Math.round(a[1]*ih+dy*along+tx*offset);
              if(x<box.x+11||y<box.y+11||x>box.x+box.w-11||y>box.y+box.h-11)continue;
              const pixels=[];
              for(let j=-4;j<=4;j+=2)for(let k=-4;k<=4;k+=2)
                if(strength(x+j,y+k)>248)pixels.push(index(x+j,y+k));
              if(pixels.length===25)patches.push({tx,ty,pixels});
            }
          }
        }
        return patches;
      });
      const directions=trials.map(()=>[]);
      function register(a,b,{tx,ty,pixels}){
        let bestScore=Infinity,bestX=0,bestY=0;
        for(let y=-5;y<=5;y++)for(let x=-5;x<=5;x++){
          let score=0;
          const offset=(x-y*width)*4;
          for(const p of pixels)score+=Math.abs(a[p]-b[p+offset])+Math.abs(a[p+1]-b[p+offset+1])+Math.abs(a[p+2]-b[p+offset+2]);
          if(score<bestScore){bestScore=score;bestX=x;bestY=y;}
        }
        const length=Math.hypot(bestX,bestY);
        return length===0?null:(bestX*tx+bestY*ty)/length;
      }
      const period=(water.params.profile==='stream'?.69:.90)/water.params.speed;
      const totals=groups.map(()=>({short:0,lags:[0,0,0,0],outsideMax:0}));
      for(let k=0;k<8;k++){
        const t=10+.247*k,a=frame(r,t),b=frame(r,t+period/2);
        const near=frame(r,t+.12/water.params.speed),lagFrames=[1,2,3,4].map(lag=>frame(r,t+lag*period));
        trials.forEach((patches,g)=>{for(const patch of patches)directions[g].push(register(a,near,patch));});
        groups.forEach(({wet,dry},g)=>{
          const total=totals[g];
          for(const i of wet)for(let c=0;c<3;c++){
            total.short+=Math.abs(a[i+c]-b[i+c]);
            lagFrames.forEach((f,j)=>total.lags[j]+=Math.abs(a[i+c]-f[i+c]));
          }
          for(const i of dry)for(let c=0;c<3;c++)total.outsideMax=Math.max(total.outsideMax,Math.abs(a[i+c]-b[i+c]));
        });
      }
      return totals.map((q,g)=>{
        const mobile=directions[g].filter(v=>v!==null).sort((a,b)=>a-b);
        return {wetSamples:groups[g].wet.length,protectedSamples:groups[g].dry.length,
          referenceMeanRGB:q.short/(8*3*groups[g].wet.length),oldPeriodResidual:q.lags.map(v=>v/q.short),
          protectedMax:q.outsideMax,tracked:mobile.length,stationary:directions[g].length-mobile.length,
          forward:mobile.filter(v=>v>0).length/mobile.length,medianGuideAlignment:mobile[Math.floor(mobile.length/2)]};
      });
    }
    window.review={renderers,scene,water,boxes,x0,y0,width,height,analyze,frame,index};
  },{project,image:'data:'+project.asset.mime+';base64,'+art.data,versionNames:versions.map(x=>x[0])});

  const metrics=await page.evaluate(async()=>{
    const {renderers,scene,water,analyze}=window.review,results=[];
    for(const r of renderers){
      await r.setProject({...scene,layers:[{...water,params:{...water.params,surfaceDetail:0,foam:0}}]});
      results.push(analyze(r));
      await r.setProject(scene);
    }
    return results;
  });
  const report={snapshot:project.revision,speed:project.layers.find(l=>l.type==='water').params.speed,crops:['lower','upper'],versions:Object.fromEntries(versions.map(([key],i)=>[key,metrics[i]]))};
  await writeFile(path.join(output,'motion.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));
  for(const version of metrics)for(const region of version){assert.ok(region.referenceMeanRGB>.6);assert.equal(region.protectedMax,0);}
  for(const region of metrics.at(-1)){
    assert.ok(region.oldPeriodResidual.every(ratio=>ratio>.2),'Visible pigment returned to its start at the former loop period');
    assert.ok(region.tracked>40 && region.forward>.65 && region.medianGuideAlignment>.60,'Most moving patches should follow the authored guide');
  }
  if(process.env.BEND_VIDEO==='1'){
    const labels=await Promise.all(versions.map(async ([key,source])=>{
      const version=JSON.parse(await readFile(path.join(source,'package.json'),'utf8')).version;
      if(key==='previous')return 'До · '+version;
      if(key==='updated')return 'После / Після · '+version;
      return 'Лесной брод / Лісовий брід · '+version;
    }));
    const video=await page.evaluate(async(labels)=>{
      const {renderers,boxes,x0,y0}=window.review;
      const panel=496,h=510,header=34,footer=30;
      const canvas=document.createElement('canvas');canvas.width=panel*renderers.length;canvas.height=h+header+footer;
      const ctx=canvas.getContext('2d',{alpha:false});
      const mime=['video/mp4;codecs=avc1.42001f','video/mp4','video/webm;codecs=vp9'].find(m=>MediaRecorder.isTypeSupported(m));
      const stream=canvas.captureStream(30),rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:6500000});
      const chunks=[];rec.ondataavailable=e=>chunks.push(e.data);
      const finished=new Promise((resolve,reject)=>{rec.onerror=reject;rec.onstop=()=>{
        const reader=new FileReader();reader.onload=()=>resolve({data:reader.result.split(',')[1],ext:mime.includes('mp4')?'mp4':'webm'});reader.readAsDataURL(new Blob(chunks,{type:mime}));
      };});
      const duration=12,start=performance.now();rec.start(300);
      function draw(){
        const t=(performance.now()-start)/1000;
        const shot=t<duration/2?0:1,box=boxes[shot],scale=Math.min(panel/box.w,h/box.h);
        ctx.fillStyle='#14110d';ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.fillStyle='#ead9bb';ctx.font='500 17px system-ui';ctx.textBaseline='middle';ctx.textAlign='center';
        renderers.forEach((r,i)=>{
          r.render(10+t);
          ctx.drawImage(r.canvas,box.x-x0,box.y-y0,box.w,box.h,i*panel+(panel-box.w*scale)/2,header+(h-box.h*scale)/2,box.w*scale,box.h*scale);
          ctx.fillText(labels[i],panel*(i+.5),header/2);
        });
        ctx.fillText(shot===0?'Ниже моста / Нижче мосту':'Выше моста / Вище мосту',canvas.width/2,header+h+footer/2);
        if(t<duration)requestAnimationFrame(draw);else{rec.stop();for(const track of stream.getTracks())track.stop();}
      }
      draw();return finished;
    },labels);
    const dest=path.join(output,'woodland-bends.'+video.ext);await writeFile(dest,Buffer.from(video.data,'base64'));console.log(dest);
  }
}finally{await browser.close();}
