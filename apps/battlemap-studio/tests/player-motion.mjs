// Record the actual native player. Capture a fixed water-only shot, then show
// rain and snow using the same scene, camera and presentation API as a GM.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { _electron } = require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const dataDir = await mkdtemp(path.join(os.tmpdir(), 'zg-player-weather-'));
const output = path.join(root, 'test-results', 'player-motion');
await mkdir(output, { recursive: true });
const appPath = process.argv[2];
const env = { ...process.env, ZARGOTA_BATTLEMAP_DATA: dataDir };
delete env.ELECTRON_RUN_AS_NODE;
const app = await _electron.launch({ executablePath: appPath ? path.resolve(appPath, 'Contents/MacOS/Electron') : require('electron'), args: appPath ? [] : [root], env });
try {
  const editor = await app.firstWindow();
  await editor.waitForFunction(() => window.ZargotaBattlemapUI?.getRenderedState().ready);
  const connection = JSON.parse(await readFile(path.join(dataDir,'connection.json'),'utf8'));
  async function api(route, body) {
    const res = await fetch(connection.baseUrl + '/api/' + route, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + connection.token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const value = await res.json();
    assert.ok(res.ok, value.error?.message);
    return value;
  }
  const demo = await api('demo', { expectedRevision: 0 });
  const displayId = demo.displays[0].id;
  async function change(commands) {
    const {project} = await api('state');
    const preview = await api('preview', {expectedRevision: project.revision, commands, visible: false});
    return (await api('apply', {previewId: preview.previewId, expectedRevision: project.revision})).state.project;
  }
  const toggle = (id,enabled) => ({type:'layer.update',id,patch:{enabled}});
  const camera = await change([
    toggle('demo-rain',false), {type:'grid.update',patch:{enabled:false}},
    {type:'view.update',patch:{zoom:2.3,panX:-.46,panY:-.44}}
  ]);
  await api('present', {displayId});
  const player = app.windows().find(page => page !== editor);
  assert.ok(player);
  async function ready(revision) {
    await player.waitForFunction(revision => {
      const state=window.ZargotaBattlemapUI?.getRenderedState();
      return state?.ready && state.revision===revision;
    }, revision);
  }
  await ready(camera.revision);
  assert.equal(await player.locator('button').count(),0);
  await player.evaluate(() => {
    const canvas=document.getElementById('player-canvas');
    const stream=canvas.captureStream(30);
    const type=['video/mp4;codecs=avc1.42001E','video/mp4','video/webm;codecs=vp9'].find(type=>MediaRecorder.isTypeSupported(type));
    const recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:8500000});
    const chunks=[];
    recorder.ondataavailable = event => chunks.push(event.data);
    window.finishRecording = () => new Promise((resolve,reject)=>{
      recorder.onerror=error=>reject(error.message);
      recorder.onstop = async () => {
        stream.getTracks().forEach(track=>track.stop());
        const blob=new Blob(chunks,{type:recorder.mimeType});
        const reader=new FileReader();
        reader.onload=()=>resolve({data:reader.result.split(',')[1],type:recorder.mimeType});
        reader.onerror=()=>reject(reader.error);
        reader.readAsDataURL(blob);
      };
      recorder.stop();
    });
    recorder.start(300);
  });
  const observations=[];
  for(const mode of ['river','rain','snow']){
    if(mode!=='river'){
      const updated=await change([toggle('demo-rain',mode==='rain'),toggle('demo-snow',mode==='snow')]);
      await api('present',{displayId});
      await ready(updated.revision);
    }
    const result=await player.evaluate(async()=>{
      const times=[];
      const start=performance.now(), get=()=>window.ZargotaBattlemapUI.getRenderer();
      const first=get();
      await new Promise(resolve=>{
        function frame(now){
          times.push(now);
          if(now-start>=3400)resolve();else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
      const last=get(), intervals=times.slice(1).map((x,i)=>x-times[i]).sort((a,b)=>a-b);
      return {backend:last.backend,frames:last.frames-first.frames,p95Ms:Math.round(10*intervals[Math.floor(intervals.length*.95)])/10,elapsedMs:Math.round(performance.now()-start)};
    });
    assert.equal(result.backend,'webgl2');
    assert.ok(result.frames>10,mode+' should animate in player');
    observations.push({mode,...result});
    await player.screenshot({path:path.join(output,mode+'.png')});
  }
  const clip=await player.evaluate(()=>window.finishRecording());
  const dest=path.join(output,'river-rain-snow.'+(clip.type.includes('mp4')?'mp4':'webm'));
  const video=Buffer.from(clip.data,'base64');
  assert.ok(video.length>100000);
  await writeFile(dest,video);
  await writeFile(path.join(output,'performance.json'),JSON.stringify(observations,null,2));
  console.log(JSON.stringify({video:dest,observations},null,2));
} finally {await app.close();}
