import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import os from 'node:os';
const require=createRequire(import.meta.url),run=promisify(execFile);
const {_electron}=require(process.env.PLAYWRIGHT_PATH||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dataDir=await mkdtemp(path.join(os.tmpdir(),'zg-battlemap-native-'));
const resultDir=path.join(root,'test-results','desktop');await mkdir(resultDir,{recursive:true});
const packaged=process.argv[2],executablePath=packaged?path.join(path.resolve(packaged),'Contents/MacOS/Electron'):require('../node_modules/electron');
const env={...process.env,ZARGOTA_BATTLEMAP_DATA:dataDir};delete env.ELECTRON_RUN_AS_NODE;
const application=await _electron.launch({executablePath,args:packaged?[]:[root],env,timeout:30000});
const errors=[];
try{
  const page=await application.firstWindow();page.on('pageerror',error=>errors.push(error.message));
  await page.waitForFunction(()=>window.ZargotaBattlemapUI?.getRenderedState()?.ready,{timeout:30000});
  const conn=JSON.parse(await readFile(path.join(dataDir,'connection.json'),'utf8'));
  async function request(route,body){const response=await fetch(`${conn.baseUrl}/api/${route}`,{method:body===undefined?'GET':'POST',headers:{Authorization:`Bearer ${conn.token}`,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});const value=await response.json();assert.ok(response.ok,JSON.stringify(value));return value;}
  async function cli(...args){const result=await run(process.execPath,[path.join(root,'scripts/battlemap.mjs'),...args,'--connection',path.join(dataDir,'connection.json')],{maxBuffer:20*1024*1024});return JSON.parse(result.stdout);}
  assert.equal((await cli('status')).project.asset,null);
  const demo=await request('demo',{expectedRevision:0});assert.deepEqual(demo.project.layers.map(l=>l.type),['water','grass','rain','snow']);
  await page.waitForFunction(rev=>window.ZargotaBattlemapUI.getRenderedState().ready&&window.ZargotaBattlemapUI.getRenderedState().revision===rev,demo.project.revision);
  assert.equal(await page.evaluate(()=>window.ZargotaBattlemapUI.getRenderer().backend),'webgl2');
  await page.locator('[data-view="effect"]').click();
  const packet={expectedRevision:demo.project.revision,commands:[
    {type:'layer.update',id:'demo-water',patch:{params:{speed:.42}}},
    {type:'mask.polygon',layerId:'demo-water',polygon:{mode:'erase',feather:.001,points:[[.682,.33],[.686,.33],[.686,.336],[.682,.336]]}}
  ]};
  const packetFile=path.join(dataDir,'packet.json');await writeFile(packetFile,JSON.stringify(packet));
  const preview=await cli('preview',packetFile);
  // No arbitrary delay here: capture must itself wait for this exact preview.
  const previewShot=path.join(resultDir,'ai-preview.png');
  await cli('capture','--target','editor','--out',previewShot,'--force');
  assert.ok((await stat(previewShot)).size>50000);
  assert.equal((await page.evaluate(()=>window.ZargotaBattlemapUI.getRenderedState())).previewId,preview.previewId);
  assert.equal((await cli('read')).project.layers[0].params.speed,demo.project.layers[0].params.speed);
  const applied=await cli('apply',preview.previewId,'--revision',String(preview.baseRevision),'--request-id','desktop-test-transaction');
  assert.equal(applied.state.project.layers[0].params.speed,.42);
  const replayed=await cli('apply',preview.previewId,'--revision',String(preview.baseRevision),'--request-id','desktop-test-transaction');assert.equal(replayed.replayed,true);
  const status=await cli('status');await cli('show',status.displays[0].id);
  await page.waitForFunction(()=>!!window.ZargotaBattlemapUI.getState().presentation.project);
  const windows=application.windows();assert.equal(windows.length,2);
  const player=windows.find(win=>win!==page);player.on('pageerror',error=>errors.push(error.message));
  await player.waitForFunction(()=>window.ZargotaBattlemapUI?.getRenderedState()?.ready);
  assert.equal(await player.locator('button').count(),0);
  assert.equal(await player.locator('aside').count(),0);
  const live=(await cli('read')).presentation.project;
  const p2=await request('preview',{expectedRevision:applied.appliedRevision,visible:false,commands:[{type:'project.rename',name:'Проверка ИИ',nameUk:'Перевірка ШІ'}]});
  await request('apply',{previewId:p2.previewId,expectedRevision:p2.baseRevision,requestId:'desktop-rename'});
  assert.deepEqual((await cli('read')).presentation.project,live);
  const originalPlayer=await player.evaluateHandle(()=>document.getElementById('player-canvas'));
  await cli('show',status.displays[0].id);
  await player.waitForFunction(()=>window.ZargotaBattlemapUI.getState().presentation.project.name==='Проверка ИИ');
  assert.ok(await originalPlayer.evaluate(canvas=>canvas.isConnected && canvas===document.getElementById('player-canvas')));
  assert.equal(application.windows().length,2);
  await cli('capture','--target','player','--out',path.join(resultDir,'player.png'),'--force');
  await cli('blackout','on');await player.locator('#player-blackout').waitFor({state:'visible'});
  await cli('blackout','off');await player.locator('#player-blackout').waitFor({state:'hidden'});
  const bundleFile=path.join(resultDir,'roundtrip.zargotamap');await cli('export',bundleFile,'--force');
  const bundle=JSON.parse(await readFile(bundleFile,'utf8'));assert.ok(bundle.assets[0].data.length>100000);
  await cli('open',bundleFile);assert.equal((await cli('read')).project.name,'Проверка ИИ');
  await page.locator('[data-locale="uk"]').click();
  await page.waitForFunction(()=>document.documentElement.lang==='uk');
  await player.waitForFunction(()=>document.documentElement.lang==='uk');
  const nativeMenu=await application.evaluate(({Menu})=>{
    const item=Menu.getApplicationMenu().getMenuItemById('library');
    item.click();
    return {label:item.label,accelerator:item.accelerator};
  });
  assert.deepEqual(nativeMenu,{label:'Бібліотека мап',accelerator:'CmdOrCtrl+L'});
  await page.locator('#map-library[open]').waitFor();
  assert.equal(await player.locator('dialog[open]').count(),0);
  await page.keyboard.press('Escape');
  await page.locator('#map-library').waitFor({state:'hidden'});
  await cli('capture','--target','editor','--out',path.join(resultDir,'editor-uk.png'),'--force');
  await page.locator('[data-locale="ru"]').click();
  await cli('capture','--target','editor','--out',path.join(resultDir,'editor-ru.png'),'--force');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({ok:true,packaged:!!packaged,backend:'webgl2',windows:2,verified:['native WebP decode','real CLI preview/apply/readback','capture readiness','idempotent retry','independent player','blackout','portable export/import','RU/UK'],screenshots:resultDir},null,2));
}finally{await application.close();}
