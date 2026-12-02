// Real mouse-driven authoring and independent player output, using isolated data.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createService } from '../desktop/service.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const executablePath=process.env.BROWSER_PATH||['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const dataDir=await mkdtemp(path.join(os.tmpdir(),'zargota-weather-ui-'));
const output=path.join(root,'test-results/weather-ui');
await mkdir(output,{recursive:true});
const service=await createService({dataDir,staticDir:root});
let browser;
const errors=[];
try {
  browser=await chromium.launch({headless:true,executablePath});
  const editor=await browser.newPage({viewport:{width:1100,height:700}});
  editor.on('pageerror',e=>errors.push(e.message));
  const action=name=>editor.locator(`[data-action="${name}"]`);
  const state=()=>editor.evaluate(()=>window.ZargotaBattlemapUI.getState());
  async function waitForSave(revision) {
    await editor.waitForFunction(rev=>{
      const ui=window.ZargotaBattlemapUI;
      return ui?.getState().project.revision>rev && ui.getRenderedState().ready && !ui.getInteractionState().pending;
    },revision);
    return (await state()).project;
  }
  async function press(name) {
    const revision=(await state()).project.revision;
    await action(name).click();
    return waitForSave(revision);
  }
  async function stroke(from,to) {
    const box=await editor.locator('#overlay').boundingBox();
    const pos=([x,y])=>[box.x+x*box.width,box.y+y*box.height];
    const revision=(await state()).project.revision;
    await editor.mouse.move(...pos(from));await editor.mouse.down();
    await editor.mouse.move(...pos(to),{steps:6});await editor.mouse.up();
    return waitForSave(revision);
  }

  await editor.goto(service.url());
  await editor.waitForSelector('.app-shell');
  await editor.locator('#image-file').setInputFiles(path.join(root,'assets/woodland.webp'));
  await editor.waitForFunction(()=>window.ZargotaBattlemapUI?.getState().project.asset && window.ZargotaBattlemapUI.getRenderedState().ready);
  // Flow is available on the first imported image, before any material exists.
  await editor.locator('[data-tool="flow"]').click();
  await editor.waitForFunction(()=>window.ZargotaBattlemapUI.getState().project.layers.some(l=>l.type==='water') && document.querySelector('[data-tool=flow]').classList.contains('active'));
  let p=await stroke([.662,.14],[.605,.32]);
  assert.equal(p.layers[0].mask.strokes.length,1);
  assert.equal(p.layers[0].flow.length,1);
  assert.equal(await editor.locator('[data-view="effect"]').getAttribute('aria-pressed'),'true');
  const mask=p.layers[0].mask,waterId=p.layers[0].id,direction=p.layers[0].flow[0].points;
  p=await press('reverse-flow');
  assert.deepEqual(p.layers[0].flow[0].points,[...direction].reverse());
  assert.deepEqual(p.layers[0].mask,mask);
  p=await press('undo');assert.deepEqual(p.layers[0].flow[0].points,direction);

  for(const [param,label] of [['surfaceDetail','Блики и рябь'],['foam','Пена']]){
    const control=editor.getByRole('slider',{name:label,exact:true});
    const before=(await state()).project;
    await control.focus();
    await control.press('Home');
    p=await waitForSave(before.revision);
    assert.equal(p.layers[0].params[param],0);
    assert.equal(p.layers[0].params.strength,before.layers[0].params.strength);
    assert.deepEqual(p.layers[0].flow,before.layers[0].flow);
  }
  assert.equal((await state()).project.layers[0].params.surfaceDetail,0);

  // A later guide outside an authored river leaves its banks intact.
  await editor.keyboard.press('KeyF');
  p=await stroke([.25,.67],[.3,.72]);
  assert.deepEqual(p.layers[0].mask,mask);
  assert.equal(p.layers[0].flow.length,2);
  await editor.waitForFunction(()=>document.querySelector('#toast').textContent.includes('за пределами воды'));
  await editor.locator('[data-tool="protect"]').click();
  p=await stroke([.634,.225],[.63,.24]);
  const protectedMask=p.layers[0].mask;
  assert.equal(protectedMask.strokes.at(-1).mode,'erase');
  await editor.locator('[data-tool="flow"]').click();
  p=await stroke([.66,.145],[.61,.3]);
  assert.deepEqual(p.layers[0].mask,protectedMask);
  assert.equal(p.layers[0].flow.length,3);

  for(const type of ['rain','snow']){
    assert.equal(await action('weather-'+type).evaluate(button=>{
      const r=button.getBoundingClientRect();
      return r.top>=0 && r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth && button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),true,'Weather toggle accessible in small desktop layout');
    p=await press('weather-'+type);
    const layer=p.layers.find(l=>l.type===type);
    assert.equal(layer.enabled,true);assert.equal(layer.mask.polygons.length,1);
    assert.equal(await action('weather-'+type).getAttribute('aria-pressed'),'true');
    assert.equal(await editor.locator('[data-view="effect"]').getAttribute('aria-pressed'),'true');
  }
  p=await press('weather-rain');
  assert.equal(p.layers.find(l=>l.type==='rain').enabled,false);
  assert.equal(p.layers.find(l=>l.type==='snow').enabled,true);
  assert.deepEqual(p.layers.find(l=>l.id===waterId).mask,protectedMask);

  await action('present').click();
  await editor.waitForFunction(()=>!!window.ZargotaBattlemapUI.getState().presentation.project);
  const player=await browser.newPage({viewport:{width:1280,height:720}});
  player.on('pageerror',e=>errors.push(e.message));
  await player.goto(service.url('player'));
  await player.waitForFunction(()=>window.ZargotaBattlemapUI?.getRenderedState().ready);
  assert.equal(await player.locator('button').count(),0);
  const sent=(await state()).presentation.project;
  p=await press('weather-snow');
  assert.equal((await state()).presentation.project.revision,sent.revision);
  p=await press('weather-rain');
  await action('present').click();
  await player.waitForFunction(rev=>window.ZargotaBattlemapUI.getState().presentation.project.revision===rev && window.ZargotaBattlemapUI.getRenderedState().ready,p.revision);
  assert.equal(await player.evaluate(()=>window.ZargotaBattlemapUI.getState().presentation.project.layers.find(l=>l.type==='rain').enabled),true);
  await editor.locator('[data-locale="uk"]').click();
  assert.equal(await action('weather-rain').innerText(),'Дощ');assert.equal(await action('weather-snow').innerText(),'Сніг');
  await editor.screenshot({path:path.join(output,'weather-uk-1100.png')});
  await player.screenshot({path:path.join(output,'rain-player.png')});
  assert.deepEqual(errors,[]);
  console.log('Passed: guide on blank water, protected banks, reverse & undo, off-mask feedback, one-click weather, compact layout, RU/UK, independent player update.');
} catch(error) {
  console.error(String(error.stack||error).split(service.token).join('[session]')); process.exitCode=1;
} finally {
  await browser?.close();await service.close();await rm(dataDir,{recursive:true,force:true});
}
