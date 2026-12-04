import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createService } from '../desktop/service.mjs';

const require=createRequire(import.meta.url);
let chromium;
for(const location of [process.env.PLAYWRIGHT_PATH,'playwright','/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright'].filter(Boolean)) {
  try { ({chromium}=require(location));break; } catch {}
}
if(!chromium)throw new Error('Playwright is required. Set PLAYWRIGHT_PATH to its installed module.');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dataDir=await fs.mkdtemp(path.join(os.tmpdir(),'zargota-battlemap-ui-'));
const output=path.join(root,'test-results','ui');await fs.mkdir(output,{recursive:true});
const service=await createService({dataDir,staticDir:root,port:0});
const executablePath=process.env.BROWSER_PATH||['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
let browser;
const errors=[];
async function request(route,body,expected=200) {
  const response=await fetch(service.baseUrl+'/api/'+route,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${service.token}`,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  const value=await response.json();assert.equal(response.status,expected,JSON.stringify(value.error||{}));return value;
}
async function ready(page) {await page.waitForFunction(()=>window.ZargotaBattlemapUI?.getRenderedState().ready);}
async function paint(page,from,to) {
  const box=await page.locator('#overlay').boundingBox();
  const point=([x,y])=>[box.x+box.width*x,box.y+box.height*y];
  await page.mouse.move(...point(from));await page.mouse.down();
  if(to)await page.mouse.move(...point(to),{steps:8});
  await page.mouse.up();
}
try {
  browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.setDefaultTimeout(20000);page.on('pageerror',error=>errors.push(error.message));
  await page.goto(service.url());
  await page.waitForSelector('.app-shell');
  await page.screenshot({path:path.join(output,'01-empty-ru.png')});
  await page.locator('[data-action="demo"]').click();
  await page.waitForFunction(()=>window.ZargotaBattlemapUI?.getState().project.asset);
  await ready(page);
  assert.equal(await page.locator('#project-title').innerText(),'Лесной брод');
  assert.equal(await page.locator('.layer-row').count(),4);

  // A pointer gesture creates one reversible transaction, not one per sample.
  await page.locator('[data-material="water"]').click();
  let snapshot=await request('state');
  const waterId=snapshot.project.layers.find(layer=>layer.type==='water').id;
  const strokeCount=snapshot.project.layers.find(layer=>layer.id===waterId).mask.strokes.length;
  await paint(page,[.56,.55],[.58,.65]);
  await page.waitForFunction(n=>window.ZargotaBattlemapUI.getState().project.layers.find(l=>l.type==='water').mask.strokes.length===n,strokeCount+1);
  await page.locator('[data-action="undo"]').click();
  await page.waitForFunction(n=>window.ZargotaBattlemapUI.getState().project.layers.find(l=>l.type==='water').mask.strokes.length===n,strokeCount);
  await page.locator('[data-action="redo"]').click();
  await page.waitForFunction(n=>window.ZargotaBattlemapUI.getState().project.layers.find(l=>l.type==='water').mask.strokes.length===n,strokeCount+1);
  await page.locator('[data-tool="erase"]').click();await paint(page,[.56,.55]);
  await page.waitForFunction(()=>window.ZargotaBattlemapUI.getState().project.layers.find(l=>l.type==='water').mask.strokes.at(-1).mode==='erase');
  await page.locator('[data-tool="flow"]').click();
  const flowCount=(await request('state')).project.layers.find(l=>l.id===waterId).flow.length;
  await paint(page,[.61,.15],[.57,.3]);
  await page.waitForFunction(n=>window.ZargotaBattlemapUI.getState().project.layers.find(l=>l.type==='water').flow.length===n,flowCount+1);

  await page.locator('[data-control="param.speed"]').evaluate(input=>{input.value='.6';input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));});
  await page.waitForFunction(()=>window.ZargotaBattlemapUI.getState().project.layers.find(l=>l.type==='water').params.speed===.6);
  await page.locator('[data-action="lock"]').click();
  await page.waitForFunction(()=>window.ZargotaBattlemapUI.getState().project.view.locked);
  const lockedRevision=(await request('state')).project.revision;
  await page.locator('[data-action="zoom-in"]').click();
  assert.equal((await request('state')).project.revision,lockedRevision);
  await page.locator('[data-action="lock"]').click();
  await page.waitForFunction(()=>!window.ZargotaBattlemapUI.getState().project.view.locked);

  // Output is a snapshot; painting in preparation cannot move the players' field.
  await page.locator('[data-action="present"]').click();
  await page.waitForFunction(()=>window.ZargotaBattlemapUI.getState().presentation.project);
  const liveRevision=(await request('state')).presentation.project.revision;
  await page.locator('[data-tool="brush"]').click();await paint(page,[.62,.4]);
  await page.waitForFunction(revision=>window.ZargotaBattlemapUI.getState().project.revision>revision,liveRevision);
  assert.equal((await request('state')).presentation.project.revision,liveRevision);
  const player=await browser.newPage({viewport:{width:1280,height:720}});
  player.on('pageerror',error=>errors.push(error.message));
  await player.goto(service.url('player'));await ready(player);
  assert.equal(await player.locator('button').count(),0);
  await player.screenshot({path:path.join(output,'02-player.png')});
  await page.locator('[data-action="blackout"]').click();
  await player.waitForFunction(()=>!document.getElementById('player-blackout').hidden);
  await page.locator('[data-action="blackout"]').click();
  await player.waitForFunction(()=>document.getElementById('player-blackout').hidden);
  await page.locator('[data-panel="grid"]').click();
  await page.locator('[data-action="calibrate"]').click();
  await player.waitForFunction(()=>!document.getElementById('calibration-ruler').hidden);
  await page.locator('[data-control="measured"]').fill('80');
  const beforeMeasure=await request('state');
  const rulerWidth=await player.locator('#calibration-ruler').evaluate(el=>el.getBoundingClientRect().width);
  assert.equal(rulerWidth,beforeMeasure.presentation.ruler.pixels);
  await page.locator('[data-action="apply-calibration"]').click();
  await page.waitForFunction(()=>window.ZargotaBattlemapUI.getState().presentation.calibrated);
  const calibrated=await request('state');
  assert.deepEqual(calibrated.project,beforeMeasure.project);
  assert.equal(calibrated.presentation.project.grid.pixelsPerMm,rulerWidth/80);
  await player.locator('#calibration-ruler').waitFor({state:'hidden'});

  // An agent proposal is visible, remains uncommitted, and rejects stale apply.
  snapshot=await request('state');
  const originalStrength=snapshot.project.layers.find(l=>l.id===waterId).params.strength;
  const preview=await request('preview',{expectedRevision:snapshot.project.revision,commands:[{type:'layer.update',id:waterId,patch:{params:{strength:.77}}}],visible:true});
  await page.waitForSelector('#ai-banner.visible');await ready(page);
  assert.equal((await request('state')).project.layers.find(l=>l.id===waterId).params.strength,originalStrength);
  assert.equal(await page.evaluate(()=>window.ZargotaBattlemapUI.getRenderedState().previewId),preview.previewId);
  await request('apply',{previewId:preview.previewId,expectedRevision:snapshot.project.revision-1,requestId:'ui-stale-preview'},409);
  await page.screenshot({path:path.join(output,'03-agent-preview.png')});
  await page.locator('[data-action="accept-preview"]').click();
  await page.waitForFunction(()=>window.ZargotaBattlemapUI.getState().project.layers.find(l=>l.type==='water').params.strength===.77);
  assert.equal(await page.locator('#ai-banner.visible').count(),0);

  await page.locator('[data-material="grass"]').click();await ready(page);
  await page.screenshot({path:path.join(output,'04-editor-ru.png')});
  await page.locator('[data-locale="uk"]').click();
  await page.waitForFunction(()=>document.querySelector('#project-title')?.textContent==='Лісовий брід');
  assert.equal(await page.locator('[data-label="brushes"]').innerText(),'Пензлі');
  await page.setViewportSize({width:1100,height:700});
  await page.screenshot({path:path.join(output,'05-editor-uk-small.png')});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert((await page.locator('#overlay').boundingBox()).width>350);

  // Real file import is transactional and asks before discarding prepared masks.
  const png=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=canvas.height=16;const context=canvas.getContext('2d');context.fillStyle='#72935a';context.fillRect(0,0,16,16);return canvas.toDataURL().split(',')[1];});
  await page.locator('#image-file').setInputFiles({name:'imported-map.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.locator('#confirmation[open] button[value="confirm"]').click();
  await page.waitForFunction(()=>window.ZargotaBattlemapUI.getState().project.asset?.width===16);
  await ready(page);
  assert.equal((await request('state')).project.layers.length,0);
  assert.equal((await request('state')).presentation.project.revision,liveRevision);
  assert.deepEqual(errors,[]);
  console.log('UI checks passed: import, brushes, undo/redo, flow, settings, lock, output isolation, player, calibration, agent preview, RU/UK and 1100px layout.');
  console.log(`Screenshots: ${output}`);
} catch(error) {
  const message=String(error.stack||error).split(service.token).join('[session]');
  console.error(message);process.exitCode=1;
} finally {
  await browser?.close();await service.close();
  await fs.rm(dataDir,{recursive:true,force:true});
}
