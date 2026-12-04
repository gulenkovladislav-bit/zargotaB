// Paint the actual masks in Prepare, then inspect the same map points on the player.
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const staticDir = process.env.BATTLEMAP_STATIC_DIR || fileURLToPath(new URL('..',import.meta.url));
const appModule = file => import(pathToFileURL(path.join(staticDir,file)));
const {createService} = await appModule('desktop/service.mjs');
const {createLayer} = await appModule('src/model.mjs');
const {computeViewTransform,imageToScreenPoint} = await appModule('src/renderer.mjs');
const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ||
  '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const dataDir = await mkdtemp(path.join(tmpdir(),'battlemap-fog-tool-'));
const service = await createService({dataDir,staticDir});
let browser;

try {
  browser = await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH ||
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
  const editor = await browser.newPage({viewport:{width:1280,height:820},locale:'ru-RU'});
  const player = await browser.newPage({viewport:{width:1024,height:640},locale:'ru-RU'});
  const errors = [];
  for (const page of [editor,player]) page.on('pageerror',error=>errors.push(error.message));
  await Promise.all([editor.goto(service.url()),player.goto(service.url('player'))]);

  // A warm background and a separate atmospheric fog patch near the top edge
  // let the test distinguish covering, revealing and accidentally painting mist.
  const artwork = await editor.evaluate(()=>{
    const c=document.createElement('canvas'); c.width=640; c.height=400;
    const ctx=c.getContext('2d'); ctx.fillStyle='#fac91a'; ctx.fillRect(0,0,c.width,c.height);
    return c.toDataURL().split(',')[1];
  });
  await editor.locator('#image-file').setInputFiles({name:'fog-field.png',mimeType:'image/png',buffer:Buffer.from(artwork,'base64')});
  await editor.waitForFunction(()=>window.ZargotaBattlemapUI?.getState().project.asset?.name==='fog-field.png');
  const mist=createLayer('fog','existing-mist');
  mist.params.profile='mist';
  mist.mask.strokes.push({points:[[.5,.13]],radius:.03,mode:'add',softness:.5,order:0});
  await service.execute([{type:'layer.add',layer:mist},{type:'grid.update',patch:{enabled:false}}]);
  await editor.locator('[data-select-layer="existing-mist"]').click();
  const zoneTool=editor.locator('[data-action="fog-tool"]');
  const newZone=editor.locator('[data-action="new-fog-zone"]');
  assert.match(await zoneTool.innerText(),/Зона тумана/);
  await zoneTool.click();

  async function selectedZone(count) {
    await editor.waitForFunction(n=>{
      const scene=window.ZargotaBattlemapUI.getState().project;
      const zones=scene.layers.filter(l=>l.params.profile==='concealment');
      const id=document.querySelector('[data-select-layer][aria-pressed="true"]')?.dataset.selectLayer;
      return zones.length===n && zones.some(l=>l.id===id);
    },count);
    return editor.locator('[data-select-layer][aria-pressed=true]').getAttribute('data-select-layer');
  }
  async function rename(id,value) {
    const name=editor.locator('[data-live-name="'+id+'"]');
    await name.fill(value);await name.press('Enter');
    await editor.waitForFunction(({id,value})=>{
      const layer=window.ZargotaBattlemapUI.getState().project.layers.find(l=>l.id===id);
      return layer.name===value || layer.nameUk===value;
    },{id,value});
  }
  async function strokeAt(id,u) {
    const box=await editor.locator('#overlay').boundingBox();
    const view=computeViewTransform(640,400,box.width,box.height,service.read().project.view);
    const point=v=>imageToScreenPoint(view,u,v), start=point(.42), end=point(.58);
    await editor.mouse.move(box.x+start.x,box.y+start.y);await editor.mouse.down();
    await editor.mouse.move(box.x+end.x,box.y+end.y,{steps:12});await editor.mouse.up();
    await waitStrokes(id,1);
  }
  async function waitStrokes(id,count) {
    await editor.waitForFunction(({id,count})=>
      window.ZargotaBattlemapUI.getState().project.layers.find(l=>l.id===id)?.mask.strokes.length===count,{id,count});
  }
  const gate=await selectedZone(1);
  const snapshot=service.read().project;
  await editor.locator('[data-select-layer="existing-mist"]').click();
  await zoneTool.click();
  assert.equal(await selectedZone(1),gate);
  assert.deepEqual(service.read().project,snapshot);
  await rename(gate,'Ворота');await strokeAt(gate,.27);
  await editor.locator('[data-action="undo"]').click();await waitStrokes(gate,0);
  await editor.locator('[data-action="redo"]').click();await waitStrokes(gate,1);
  await newZone.click();
  const tower=await selectedZone(2);
  assert.notEqual(tower,gate);
  await rename(tower,'Маяк');await strokeAt(tower,.73);
  await editor.locator('[data-locale="uk"]').click();
  assert.match(await zoneTool.innerText(),/Зона туману/);
  await rename(tower,'Вежа');
  await newZone.click();await selectedZone(3); // Empty shapes must stay off the public controls.
  const prepared=service.read().project;
  assert.deepEqual(prepared.layers.find(layer=>layer.id===mist.id),mist);
  assert.equal(prepared.layers.find(layer=>layer.id===tower).name,'Маяк');
  assert.equal(prepared.layers.find(layer=>layer.id===tower).nameUk,'Вежа');

  await editor.locator('[data-mode=play]').click();
  assert.equal(await zoneTool.isVisible(),false);
  const consoleView=editor.locator('#live-show');

  const control=id=>consoleView.locator('.fog-zone[data-fog-zone="'+id+'"]');
  await control(tower).waitFor({state:'visible'});
  assert.equal(await control(tower).innerText(),'Вежа');
  assert.equal(await consoleView.locator('button.fog-zone').count(),2);
  assert.equal(await player.locator('[data-fog-zone],[data-action="fog-tool"]').count(),0);

  async function verifyPicture(revision,expectedOpen,preview=false) {
    const page=preview?editor:player;
    await page.waitForFunction(({revision,preview})=>{
      const ui=window.ZargotaBattlemapUI, state=ui.getState(), frame=ui.getRenderedState();
      return (preview?state.rehearsal:state.presentation)?.fog?.revision===revision && frame.ready && frame.sequence>=state.sequence;
    },{revision,preview});
    // Revealing fades the bank over 620 ms. Sample rendered pixels until the
    // frame matches, so an SSE update alone cannot make this assertion pass.
    let colours=[];
    const canvas=page.locator(preview?'#tv-canvas':'#player-canvas');
    const deadline=Date.now()+6000;
    while(Date.now()<deadline) {
      const output=await canvas.screenshot();
      colours=await page.evaluate(async data=>{
        const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
        const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
        const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
        const width=Math.min(c.width,c.height*1.6);
        return [.27,.5,.73].map(u=>{
          const patch=ctx.getImageData(Math.round(c.width/2+(u-.5)*width)-2,Math.round(c.height/2)-2,5,5).data;
          let warmth=0;for(let i=0;i<patch.length;i+=4)warmth+=patch[i]-patch[i+2];
          return warmth/25;
        });
      },output.toString('base64'));
      if(colours.every((value,i)=>expectedOpen[i]?value>150:value<35))return;
    }
    assert.fail('Player red minus blue at gate, gap, tower: '+JSON.stringify({colours,expectedOpen}));
  }
  await verifyPicture(0,[false,true,false],true);
  assert.equal(service.read().presentation.project,null);
  await consoleView.locator('.fog-map-details summary').click();
  const pins=consoleView.locator('.fog-map-pin');
  assert.equal(await pins.count(),2);
  const gatePin=pins.and(consoleView.locator('[data-fog-zone="'+gate+'"]'));
  assert.ok(Math.abs(await gatePin.evaluate(el=>parseFloat(el.style.left))-27)<1);
  await gatePin.click();await verifyPicture(1,[true,true,false],true);
  assert.equal(service.read().presentation.project,null);
  assert.deepEqual(service.read().project,prepared);
  await consoleView.locator('[data-action=start-show]').click();
  await verifyPicture(0,[true,true,false]);
  await control(tower).click();await verifyPicture(1,[true,true,true]);
  await control(gate).click();await verifyPicture(2,[false,true,true]);
  assert.deepEqual(service.read().project,prepared);
  assert.deepEqual(errors,[]);
  console.log('Verified independent painted fog zones, opt-in tool, undo/redo, bilingual names and player pixels.');
} finally {
  try { await browser?.close(); } finally { await service.close();await rm(dataDir,{recursive:true,force:true}); }
}
