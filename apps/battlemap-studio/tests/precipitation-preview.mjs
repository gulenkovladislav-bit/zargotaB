// Record the real native player at two camera scales on a temporary copy of the demo.
// Optional argument selects a packaged .app. No connection to the live editor is used.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp,mkdir,readFile,writeFile,rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';

const require=createRequire(import.meta.url);
const {_electron}=require(process.env.PLAYWRIGHT_PATH||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=fileURLToPath(new URL('../',import.meta.url)),out=path.join(root,'test-results','precipitation');
const dataDir=await mkdtemp(path.join(os.tmpdir(),'zargota-precipitation-'));
const packaged=process.argv[2],env={...process.env,ZARGOTA_BATTLEMAP_DATA:dataDir};
delete env.ELECTRON_RUN_AS_NODE;
let app;
try {
  await mkdir(out,{recursive:true});
  app=await _electron.launch({executablePath:packaged?path.resolve(packaged,'Contents/MacOS/Electron'):require('electron'),args:packaged?[]:[root],env});
  const editor=await app.firstWindow();await editor.waitForFunction(()=>window.ZargotaBattlemapUI?.getRenderedState().ready);
  const conn=JSON.parse(await readFile(path.join(dataDir,'connection.json'),'utf8'));
  async function api(route,body){
    const res=await fetch(conn.baseUrl+'/api/'+route,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+conn.token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    const value=await res.json();assert.ok(res.ok,JSON.stringify(value.error));return value;
  }
  let {project,displays}=await api('demo',{expectedRevision:0}),player;
  const camera=(z,x,y)=>({type:'view.update',patch:{zoom:z,panX:(.5-x)*z,panY:(.5-y)*z,rotation:0}});
  const mode=(type,enabled,params={})=>({type:'layer.update',id:'demo-'+type,patch:{enabled,params}});
  async function show(commands){
    const preview=await api('preview',{expectedRevision:project.revision,commands,visible:false});
    ({project}= (await api('apply',{expectedRevision:project.revision,previewId:preview.previewId})).state);
    await api('present',{displayId:displays.find(d=>d.primary).id});
    player??=app.windows().find(win=>win!==editor);
    await player.waitForFunction(revision=>{const data=window.ZargotaBattlemapUI?.getRenderedState();return data?.ready&&data.revision===revision;},project.revision);
    await player.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  }
  await show([camera(1.18,.55,.5),mode('rain',true,{speed:.62,strength:.69,impact:.9}),mode('snow',false),{type:'grid.update',patch:{enabled:false}}]);
  assert.equal(await player.locator('button').count(),0);
  await player.evaluate(()=>{
    const source=document.getElementById('player-canvas'),canvas=document.createElement('canvas');
    canvas.width=1152;canvas.height=704;const ctx=canvas.getContext('2d',{alpha:false});
    const stream=canvas.captureStream(30),mime=['video/mp4;codecs=avc1.42001E','video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
    const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:6250000}),chunks=[];
    let title='',raf;
    function draw(){
      ctx.fillStyle='#15110d';ctx.fillRect(0,0,canvas.width,canvas.height);
      const scale=Math.min(1152/source.width,656/source.height),w=source.width*scale,h=source.height*scale;
      ctx.drawImage(source,(1152-w)/2,48+(656-h)/2,w,h);
      ctx.fillStyle='#e8d5a4';ctx.font='500 19px system-ui';ctx.textBaseline='middle';ctx.fillText(title,20,24);
      raf=requestAnimationFrame(draw);
    }
    rec.ondataavailable=e=>chunks.push(e.data);
    window.weatherClip={
      start(label){title=label;draw();rec.start(400);},pause(){rec.pause();},
      resume(label){title=label;rec.resume();},
      stop:()=>new Promise(resolve=>{rec.onstop=()=>{cancelAnimationFrame(raf);stream.getTracks().forEach(t=>t.stop());const file=new FileReader();file.onload=()=>resolve({data:file.result.split(',')[1],mime});file.readAsDataURL(new Blob(chunks,{type:mime}));};rec.stop();})
    };
  });
  const shots=[
    {label:'Дождь над бродом / Дощ над бродом',ms:3100},
    {label:'Дождь на земле и воде / Дощ на землі й воді',ms:5000,commands:[camera(2.9,.661,.47),mode('rain',true,{speed:.48,strength:.73,scale:.92,impact:1})]},
    {label:'Снег на берегу / Сніг на березі',ms:5000,commands:[mode('rain',false),mode('snow',true,{speed:.59,strength:.75,scale:.96,impact:1})]}
  ];
  for(const shot of shots){
    if(shot.commands){
      await player.evaluate(()=>window.weatherClip.pause());
      await show(shot.commands);
      await player.evaluate(title=>window.weatherClip.resume(title),shot.label);
    }else await player.evaluate(title=>window.weatherClip.start(title),shot.label);
    await new Promise(done=>setTimeout(done,shot.ms));
  }
  const clip=await player.evaluate(()=>window.weatherClip.stop());const bytes=Buffer.from(clip.data,'base64');
  const file=path.join(out,'woodland-weather.'+(clip.mime.includes('mp4')?'mp4':'webm'));
  assert.ok(bytes.length>150000);await writeFile(file,bytes);
  console.log(JSON.stringify({file,bytes:bytes.length,version:await app.evaluate(({app})=>app.getVersion()),packaged:!!packaged}));
}finally{await app?.close();await rm(dataDir,{recursive:true,force:true});}
