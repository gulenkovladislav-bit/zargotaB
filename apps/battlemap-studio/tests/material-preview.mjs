// Compare two synchronized crops from a real player window. The still frame
// is captured with materials disabled. The right frame is the live output.
// Run "node tests/material-preview.mjs [path/to/Zargota Battlemap.app]".
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { _electron } = require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'test-results', 'material-preview');
await mkdir(output, {recursive:true});
const dataDir = await mkdtemp(path.join(os.tmpdir(),'zg-texture-'));
const appPath = process.argv[2];
const env = {...process.env,ZARGOTA_BATTLEMAP_DATA:dataDir};
delete env.ELECTRON_RUN_AS_NODE;
const app = await _electron.launch({executablePath:appPath ? path.resolve(appPath,'Contents/MacOS/Electron'):require('electron'),args:appPath?[]:[root],env});
const toggle = (id,enabled) => ({type:'layer.update',id,patch:{enabled}});
const layer = (id,params) => ({type:'layer.update',id,patch:{enabled:true,params}});
const water='demo-water', grass='demo-grass';

try {
  const editor=await app.firstWindow();
  await editor.waitForFunction(()=>window.ZargotaBattlemapUI?.getRenderedState().ready);
  const conn=JSON.parse(await readFile(path.join(dataDir,'connection.json'),'utf8'));
  async function api(route,body) {
    const response=await fetch(conn.baseUrl+'/api/'+route,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+conn.token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    const value=await response.json(); assert.ok(response.ok,JSON.stringify(value.error));return value;
  }
  const demo=await api('demo',{expectedRevision:0});
  const primary=demo.displays.find(d=>d.primary);
  assert.ok(primary,'Use only the laptop preview');
  let player;
  async function show(commands) {
    const {project}=await api('state');
    const candidate=await api('preview',{expectedRevision:project.revision,commands,visible:false});
    const {state}=await api('apply',{previewId:candidate.previewId,expectedRevision:project.revision});
    await api('present',{displayId:primary.id});
    player??=app.windows().find(win=>win!==editor);
    await player.waitForFunction(rev=>{const rendered=window.ZargotaBattlemapUI?.getRenderedState();return rendered?.ready&&rendered.revision===rev;},state.project.revision);
    assert.equal(await player.locator('button').count(),0);
    await player.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  }
  const camera=(zoom,x,y)=>({type:'view.update',patch:{zoom,panX:(.5-x)*zoom,panY:(.5-y)*zoom}});
  await show([toggle(water,false),toggle(grass,false),toggle('demo-rain',false),toggle('demo-snow',false),{type:'grid.update',patch:{enabled:false}},camera(3.5,.665,.722)]);
  await player.evaluate(()=>{
    const source=document.getElementById('player-canvas');
    const size=584,edge=12,gap=5,header=55,footer=13;
    const canvas=document.createElement('canvas');
    canvas.width=size*2+edge*2+gap+1;
    canvas.height=size+header+footer;
    const ctx=canvas.getContext('2d',{alpha:false});
    const still=document.createElement('canvas');
    still.width=still.height=size;
    const graphic=still.getContext('2d',{alpha:false});
    const region=()=>{const side=Math.min(source.width,source.height);return [(source.width-side)/2,(source.height-side)/2,side,side];};
    const cacheStill=()=>graphic.drawImage(source,...region(),0,0,size,size);
    cacheStill();
    let title='',frame;
    function draw(){
      ctx.fillStyle='#120f0a';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='#e2cd9a';ctx.font='500 21px system-ui';ctx.textBaseline='middle';
      ctx.fillText('Исходник / Оригінал',edge,header/2);
      ctx.fillText(title,edge+size+gap,header/2);
      ctx.drawImage(still,edge,header,size,size);
      ctx.drawImage(source,...region(),edge+size+gap,header,size,size);
      frame=requestAnimationFrame(draw);
    }
    const mime=['video/mp4;codecs=avc1.42001E','video/mp4','video/webm;codecs=vp9'].find(m=>MediaRecorder.isTypeSupported(m));
    const stream=canvas.captureStream(30),recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:5200000});
    const chunks=[];
    recorder.ondataavailable=e=>chunks.push(e.data);
    window.review={
      title:t=>{title=t;},cacheStill,snapshot:()=>canvas.toDataURL('image/jpeg',.9).split(',')[1],
      start(){draw();recorder.start(500);},
      suspend(){if(recorder.state==='recording')recorder.pause();},
      resume(){if(recorder.state==='paused')recorder.resume();},
      stop(){return new Promise((resolve,reject)=>{
        recorder.onstop=()=>{
          cancelAnimationFrame(frame);stream.getTracks().forEach(t=>t.stop());
          const reader=new FileReader();reader.onload=()=>resolve({mime,data:reader.result.split(',')[1]});reader.onerror=()=>reject(reader.error);
          reader.readAsDataURL(new Blob(chunks,{type:mime}));
        };
        recorder.stop();
      });},
    };
  });

  // Match the luminance in two river patches on either side of the bend. The
  // third patch measures an exposed rock on the opposite bank as a control.
  async function observeRiver(){
    return player.evaluate(async()=>{
      const ui=window.ZargotaBattlemapUI, input=document.getElementById('player-canvas');
      const size=51,pad=12,half=(size-1)/2;
      const metrics=[
        {name:'upper bend',point:[.661,.606],dir:[-.66,.75]},
        {name:'below cascade',point:[.670,.794],dir:[.67,.74]},
        {name:'east bank',point:[.728,.633],dir:[0,1]},
      ];
      const sample=document.createElement('canvas');sample.width=size*metrics.length;sample.height=size;
      const ctx=sample.getContext('2d',{willReadFrequently:true});
      function patches(){
        const t=ui.getRenderer().transform;
        metrics.forEach(({point},i)=>{
          const cx=t.centerX+(point[0]-.5)*t.imageWidth*t.scale, cy=t.centerY+(point[1]-.5)*t.imageHeight*t.scale;
          const dx=input.width/t.width,dy=input.height/t.height;
          ctx.drawImage(input,(cx-half)*dx,(cy-half)*dy,size*dx,size*dy,i*size,0,size,size);
        });
        return metrics.map((_,i)=>{const bytes=ctx.getImageData(i*size,0,size,size).data;const plane=new Uint8Array(size*size);for(let j=0;j<plane.length;j++)plane[j]=(bytes[j*4]*.21+bytes[j*4+1]*.72+bytes[j*4+2]*.07);return plane;});
      }
      function match(a,b,dir) {
        let cost=Infinity,dx=0,dy=0,base;
        for(let y=-pad;y<=pad;y++)for(let x=-pad;x<=pad;x++){
          let error=0;
          for(let j=pad;j<size-pad;j+=2)for(let i=pad;i<size-pad;i+=2){
            const off=i+j*size;
            error+=Math.abs(a[off]-b[off+x+y*size]);
          }
          if(!x&&!y)base=error;
          if(error<cost){cost=error;dx=x;dy=y;}
        }
        return {dx,dy,projected:dx*dir[0]+dy*dir[1],improvement:base?(base-cost)/base:0,base};
      }
      const records=metrics.map(()=>[]);
      let previous=patches();
      for(let pair=0;pair<26;pair++){
        const start=performance.now();await new Promise(done=>{function wait(t){if(t-start>=115)done();else requestAnimationFrame(wait);}requestAnimationFrame(wait);});
        const next=patches();
        metrics.forEach(({dir},i)=>records[i].push(match(previous[i],next[i],dir)));previous=next;
      }
      const median=values=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)];
      return metrics.map(({name},i)=>({name,medianTravel:median(records[i].map(r=>r.projected)),medianImprovement:median(records[i].map(r=>r.improvement)),maxBaselineDifference:Math.max(...records[i].map(r=>r.base)),pairs:records[i].length}));
    });
  }

  const waterParams={strength:.72,speed:.6,scale:.95,foam:0,surfaceDetail:0};
  await show([layer(water,waterParams)]);
  await player.evaluate(()=>{window.review.title('Течение / Течія');window.review.start();});
  const downstream=await observeRiver();
  await writeFile(path.join(output,'river-preview.jpg'),Buffer.from(await player.evaluate(()=>window.review.snapshot()),'base64'));
  await player.evaluate(()=>window.review.suspend());
  await show([{type:'flow.reverseLast',layerId:water}]);
  await player.evaluate(()=>{window.review.title('Обратно / У зворотний бік');window.review.resume();});
  const upstream=await observeRiver();
  await player.evaluate(()=>window.review.suspend());
  await show([{type:'flow.reverseLast',layerId:water},layer(water,{...waterParams,foam:.20,surfaceDetail:.21})]);
  await player.evaluate(()=>{window.review.title('С пеной / З піною');window.review.resume();});
  await new Promise(r=>setTimeout(r,2400));
  await player.evaluate(()=>window.review.suspend());

  const reedCamera = await player.evaluate(() => {
    const { width, height, imageWidth, imageHeight } = window.ZargotaBattlemapUI.getRenderer().transform;
    const zoom = 5.5;
    const scale = Math.min(width / imageWidth, height / imageHeight) * zoom;
    return { type:'view.update', patch:{ zoom, panX:(imageWidth / 2 - 1197) * scale / width, panY:(imageHeight / 2 - 254) * scale / height } };
  });
  await show([toggle(water,false),reedCamera]);
  await player.evaluate(()=>window.review.cacheStill());
  await show([layer(grass,{speed:.55,strength:.8,scale:.95,gust:.6,direction:25})]);
  await player.evaluate(()=>{window.review.title('Трава на ветру / Трава на вітрі');window.review.resume();});
  const grassMotion = await player.evaluate(async () => {
    const input = document.getElementById('player-canvas');
    const transform = window.ZargotaBattlemapUI.getRenderer().transform;
    const canvas = document.createElement('canvas');
    const patchSize = 13;
    canvas.width = canvas.height = patchSize;
    const ctx = canvas.getContext('2d', { willReadFrequently:true });
    const markers = [
      { name:'reed blades', x:1190, y:241 },
      { name:'reed root', x:1202, y:287 },
      { name:'adjacent stone', x:1240, y:302 },
    ];
    function sample({x, y}) {
      const cx = transform.centerX + (x - transform.imageWidth / 2) * transform.scale;
      const cy = transform.centerY + (y - transform.imageHeight / 2) * transform.scale;
      const cssSize = 4 * transform.scale;
      const dx = input.width / transform.width, dy = input.height / transform.height;
      ctx.drawImage(input, (cx - cssSize / 2) * dx, (cy - cssSize / 2) * dy, cssSize * dx, cssSize * dy, 0, 0, patchSize, patchSize);
      return ctx.getImageData(0, 0, patchSize, patchSize).data;
    }
    const initial = markers.map(sample);
    const peak = markers.map(() => 0);
    for (let i = 0; i < 31; i++) {
      await new Promise(resolve => setTimeout(resolve, 125));
      markers.forEach((marker, index) => {
        const now = sample(marker), reference = initial[index];
        let total = 0;
        for (let pixel = 0; pixel < now.length; pixel += 4) {
          total += Math.abs(now[pixel] - reference[pixel]) + Math.abs(now[pixel+1] - reference[pixel+1]) + Math.abs(now[pixel+2] - reference[pixel+2]);
        }
        peak[index] = Math.max(peak[index], total / (patchSize * patchSize * 3));
      });
    }
    return markers.map(({name,x,y}, i) => ({name, x, y, peakMeanChannelDelta:peak[i]}));
  });
  await writeFile(path.join(output,'grass-preview.jpg'),Buffer.from(await player.evaluate(()=>window.review.snapshot()),'base64'));
  const clip=await player.evaluate(()=>window.review.stop());
  const dest=path.join(output,'woodland-materials.'+(clip.mime.includes('mp4')?'mp4':'webm'));
  const bytes=Buffer.from(clip.data,'base64');assert.ok(bytes.length>90000);
  await writeFile(dest,bytes);
  const observations={packaged:Boolean(appPath),variant:'river tracking with foam and surface detail off, original art on both sides',appVersion:await app.evaluate(({app})=>app.getVersion()),downstream,upstream,grassMotion};
  await writeFile(path.join(output,'observations.json'),JSON.stringify(observations,null,2));
  console.log(JSON.stringify({video:dest,...observations},null,2));
  for(const samples of [downstream,upstream]){
    assert.equal(samples[2].maxBaselineDifference,0,'Static bank remains bit-identical');
  }
  for(const i of [0,1]) {
    assert.ok(downstream[i].medianTravel>0.5,'Original river details travel downstream in '+downstream[i].name);
    assert.ok(upstream[i].medianTravel<-0.5,'Original river details travel upstream in '+upstream[i].name);
  }
  assert.ok(grassMotion[0].peakMeanChannelDelta > 2, 'The illustrated reeds visibly bend');
  assert.ok(grassMotion[1].peakMeanChannelDelta < .5, 'The reed root stays pinned');
  assert.equal(grassMotion[2].peakMeanChannelDelta, 0, 'The neighboring rock is static');
} finally {
  await app.close();
  await rm(dataDir, {recursive:true, force:true});
}
