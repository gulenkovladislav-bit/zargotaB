// Two browser clients use the same loopback service as the native editor and TV.
// BATTLEMAP_TEST_PROFILE optionally supplies a read-only source of real scenes.
import assert from 'node:assert/strict';
import {cp, mkdir, mkdtemp, rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = fileURLToPath(new URL('../',import.meta.url));
const staticDir = process.env.BATTLEMAP_STATIC_DIR || root;
const fromApp = file => import(pathToFileURL(path.join(staticDir,file)));
const {createService} = await fromApp('desktop/service.mjs');
const {loadStarterLibrary} = await fromApp('desktop/starter-library.mjs');
const {createLayer} = await fromApp('src/model.mjs');
const {makeBundle} = await fromApp('desktop/assets.mjs');
const {computeViewTransform,imageToScreenPoint} = await fromApp('src/renderer.mjs');
const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ||
  '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');

const profile = await mkdtemp(path.join(tmpdir(),'battlemap-play-console-'));
let browser, service;

async function request(route,body,expected=200) {
  const res=await fetch(service.baseUrl+'/api/'+route,{method:'POST',
    headers:{Authorization:'Bearer '+service.token,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const result=await res.json();
  assert.equal(res.status,expected,result.error?.message);
  return result;
}

// Compare the same physical patch of the illustration in each canvas. An icon
// changing colour in the master's controls cannot affect these samples.
async function firePatch(page,selector,project,uv) {
  const canvas=page.locator(selector);
  const box=await canvas.boundingBox();
  const transform=computeViewTransform(project.asset.width,project.asset.height,box.width,box.height,project.view);
  const position=imageToScreenPoint(transform,...uv);
  const radius=Math.max(3,Math.floor(transform.scale*project.asset.width*.012));
  const png=await canvas.screenshot();
  return page.evaluate(async ({data,x,y,radius})=>{
    const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
    const sample=document.createElement('canvas');sample.width=sample.height=radius*2;
    const ctx=sample.getContext('2d');ctx.drawImage(img,Math.round(radius-x),Math.round(radius-y));
    return Array.from(ctx.getImageData(0,0,sample.width,sample.height).data);
  },{data:png.toString('base64'),...position,radius});
}

function difference(a,b) {
  assert.equal(a.length,b.length);
  let sum=0;
  for(let i=0;i<a.length;i++)if(i%4!==3)sum+=Math.abs(a[i]-b[i]);
  return sum/(a.length*.75);
}

try {
  const copied=process.env.BATTLEMAP_TEST_PROFILE;
  if(copied)for(const name of ['library','media']){
    await cp(path.join(copied,name),path.join(profile,name),{recursive:true});
  }
  service=await createService({dataDir:profile,staticDir});
  await loadStarterLibrary(service,staticDir);
  const demo=(await request('demo',{expectedRevision:0})).project;
  if(!copied){
    // The fire sits at the original ford campfire. A second masked material
    // tests explicit opt-in, while the legacy fire exercises compatibility.
    const fire=createLayer('fire','ford-campfire');
    fire.name='Костёр у брода';fire.nameUk='Багаття біля броду';fire.enabled=false;
    fire.mask.strokes=[{mode:'add',points:[[.451767,.234019]],radius:.0299,softness:.5,order:0}];
    const smoke=createLayer('smoke','signal-smoke');smoke.interactive=true;smoke.enabled=false;
    smoke.mask=structuredClone(fire.mask);
    const emptyFire=createLayer('fire','unused-fire');
    const bundle=await makeBundle({...demo,layers:[...demo.layers.map(l=>({...l,enabled:false})),fire,smoke,emptyFire]},service.assets);
    await service.libraryAction({op:'map.create',expectedRevision:service.readLibrary().revision,bundle,
      name:'Лесной брод',nameUk:'Лісовий брід',variantName:'Ручей',variantNameUk:'Струмок'});
  }
  const catalog=service.readLibrary();
  const coast=catalog.maps.find(m=>m.name.includes('Штормовая коса'));
  const night=coast.variants.find(v=>v.name==='Ночь');
  const ford=catalog.maps.find(m=>m.name==='Лесной брод');
  const stream=ford.variants.find(v=>v.name==='Ручей');
  await service.execute([{type:'project.rename',name:'Черновик ведущего',nameUk:'Чернетка ведучого'}]);
  const draft=service.read().project, history=service.read().history;

  browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH ||
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
  const editor=await browser.newPage({viewport:{width:1060,height:700},locale:'ru-RU'});
  const player=await browser.newPage({viewport:{width:960,height:540},locale:'ru-RU'});
  const errors=[];
  for(const page of [editor,player])page.on('pageerror',error=>errors.push(error.message));
  await Promise.all([editor.goto(service.url()),player.goto(service.url('player'))]);
  const consoleView=editor.locator('#live-show');
  async function ready() {
    const seq=service.read().sequence;
    await Promise.all([editor,player].map(page=>page.waitForFunction(seq=>{
      const ui=window.ZargotaBattlemapUI, drawn=ui?.getRenderedState();
      return drawn?.ready && drawn.sequence>=seq;
    },seq)));
  }
  async function show(card,variant) {
    await editor.locator('#show-library').click();
    const library=editor.locator('#map-library');
    await library.locator('[data-library-map="'+card.id+'"]').click();
    assert.equal(await library.locator('[data-library-action="open"]:visible,[data-library-action="replace"]:visible,[data-library-action="create"]:visible').count(),0);
    await library.locator('[data-library-present="'+variant.id+'"]').click();
    await player.waitForFunction(id=>window.ZargotaBattlemapUI.getState().presentation.librarySource?.variantId===id,variant.id);
    await library.waitFor({state:'hidden'});
    await ready();
  }
  await ready();
  await editor.locator('[data-mode="play"]').click();
  await editor.waitForSelector('#live-show[data-state="standby"]');
  assert.equal(service.read().presentation.project,null);
  assert.equal(await consoleView.locator('[data-action="start-show"]').isVisible(),true);
  assert.equal(await editor.locator('[data-material]:visible,[data-vegetation]:visible,[data-tool]:visible,'+
    '[data-control]:visible,[data-remove-layer]:visible,[data-action="library-save"]:visible,[data-action="import"]:visible').count(),0);
  await show(coast,night);
  assert.equal(await consoleView.getAttribute('data-state'),'live');
  assert.equal(await consoleView.locator('button.fog-zone').count(),3);
  const nightSwitches=service.read().presentation.project.layers.some(l=>l.id==='spit-night-clouds'&&l.interactive)
    ?['spit-night-clouds']:[];
  assert.deepEqual(await consoleView.locator('[data-live-effect]').evaluateAll(buttons=>buttons.map(b=>b.dataset.liveEffect)),nightSwitches);
  if(process.env.PLAY_CONSOLE_SHOT){
    await editor.setViewportSize({width:1360,height:820});
    await editor.evaluate(()=>document.fonts.ready);
    await mkdir(path.dirname(process.env.PLAY_CONSOLE_SHOT),{recursive:true});
    await editor.screenshot({path:process.env.PLAY_CONSOLE_SHOT,animations:'disabled'});
    await editor.setViewportSize({width:1060,height:700});
  }
  const zone=consoleView.locator('button.fog-zone[data-fog-zone="night-fog-beach"]');
  await zone.click();
  await player.waitForFunction(()=>window.ZargotaBattlemapUI.getState().presentation.fog?.revision===1);
  assert.equal(service.read().presentation.project.layers.find(l=>l.id==='night-fog-beach').enabled,false);
  assert.equal(service.read().presentation.project.layers.find(l=>l.id==='night-fog-tower').enabled,true);
  async function changeLanguage(locale) {
    await editor.locator('[data-mode="prepare"]').click();
    await editor.locator('[data-locale="'+locale+'"]').click();
    await editor.locator('[data-mode="play"]').click();
  }
  await changeLanguage('uk');assert.match(await zone.innerText(),/Човен/);
  await changeLanguage('ru');

  await show(ford,stream);
  const shown=service.read().presentation;
  const fire=shown.project.layers.find(l=>l.type==='fire'&&l.mask.strokes.length);
  assert.equal(await consoleView.locator('[data-live-effect]').count(),copied?1:2);
  assert.equal(await consoleView.locator('button.fog-zone').count(),0);
  const toggle=consoleView.locator('[data-live-effect="'+fire.id+'"]');
  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  const measure=()=>Promise.all([[player,'#player-canvas'],[editor,'#tv-canvas']].map(
    ([page,selector])=>firePatch(page,selector,shown.project,fire.mask.strokes[0].points[0])));
  const before=await measure();
  await toggle.click();
  await player.waitForFunction(()=>window.ZargotaBattlemapUI.getState().presentation.effects?.revision===1);
  await ready();assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  const lit=await measure();
  if(process.env.PLAY_CONSOLE_SHOT){
    await editor.screenshot({path:path.join(path.dirname(process.env.PLAY_CONSOLE_SHOT),'ford.png'),animations:'disabled'});
  }
  const stale={presentationId:shown.effects.id,snapshotId:stream.snapshotId,expectedRevision:0,layerId:fire.id,enabled:false};
  await request('live-effect',stale,409);
  assert.equal(service.read().presentation.project.layers.find(l=>l.id===fire.id).enabled,true);
  const blackout=consoleView.locator('[data-action="blackout"]');
  await blackout.click();
  await editor.waitForSelector('#live-show[data-state="blackout"]');
  assert.equal(await toggle.isDisabled(),true);
  await player.locator('#player-blackout').waitFor({state:'visible'});
  await request('live-effect',{...stale,expectedRevision:1},409);
  await blackout.click();
  await player.locator('#player-blackout').waitFor({state:'hidden'});
  await toggle.click();
  await player.waitForFunction(()=>window.ZargotaBattlemapUI.getState().presentation.effects?.revision===2);
  await ready();const off=await measure();
  const excursion=lit.map((frame,i)=>difference(frame,before[i]));
  const residual=off.map((frame,i)=>difference(frame,before[i]));
  for(let i=0;i<2;i++)assert.ok(excursion[i]>2&&residual[i]<excursion[i]*.5,
    'Fire pixels did not light and return on '+['TV','monitor'][i]+': '+JSON.stringify({excursion,residual}));
  const monitor=await editor.locator('#tv-canvas').boundingBox();
  assert.ok(monitor.width>320&&monitor.height>150,'GM should see the map at laptop size');
  await editor.mouse.move(monitor.x+monitor.width/2,monitor.y+monitor.height/2);
  await editor.mouse.down();await editor.mouse.move(monitor.x+monitor.width*.6,monitor.y+monitor.height*.6,{steps:4});await editor.mouse.up();
  await editor.mouse.wheel(0,-300);
  for(const key of ['b','f','r','e','BracketRight','Control+z','Control+s'])await editor.keyboard.press(key);
  await editor.waitForTimeout(250); // Let debounced zoom/gesture transactions settle.
  assert.equal(await consoleView.isVisible(),true);assert.equal(await editor.locator('dialog[open]').count(),0);
  assert.deepEqual(service.read().project,draft);assert.deepEqual(service.read().history,history);
  assert.deepEqual(service.readLibrary(),catalog);
  const emptyMap=copied?catalog.maps.find(m=>m.name.includes('пнём')):coast;
  await show(emptyMap,emptyMap.variants[0]);
  assert.equal(await consoleView.locator('[data-live-effect],button.fog-zone').count(),0);
  await request('live-effect',{...stale,expectedRevision:2,enabled:true},409);
  assert.equal(await player.locator('button:visible,[data-live-effect],[data-fog-zone]').count(),0);
  await editor.locator('[data-mode="prepare"]').click();
  assert.equal(await editor.locator('[data-vegetation="canopy"]').isVisible(),true);
  assert.deepEqual(service.read().project,draft);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({stage:stream.name,firePixels:{changed:excursion,restored:residual},draftPreserved:true,errors}));
} finally {
  try { await browser?.close(); } finally { await service?.close();await rm(profile,{recursive:true,force:true}); }
}
