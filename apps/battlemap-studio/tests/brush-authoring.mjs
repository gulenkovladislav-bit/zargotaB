// Author the controls through their normal pointer/keyboard path on a brand-new portrait map.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp, mkdir, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createService} from '../desktop/service.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)), require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const dir=await mkdtemp(path.join(os.tmpdir(),'zg-brush-authoring-'));
const service=await createService({dataDir:dir,staticDir:root});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH||'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
try {
  const page=await browser.newPage({viewport:{width:1220,height:810}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(service.url());await page.waitForSelector('.app-shell');
  const bytes=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=360;canvas.height=520;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#8a915b';ctx.fillRect(0,0,360,520);
    ctx.fillStyle='#8e337c';ctx.fillRect(15,35,115,450);ctx.fillRect(254,100,70,150);
    ctx.fillStyle='#726040';ctx.fillRect(58,190,22,40);
    return canvas.toDataURL().split(',')[1];
  });
  await page.locator('#image-file').setInputFiles({name:'portrait.png',mimeType:'image/png',buffer:Buffer.from(bytes,'base64')});
  await page.waitForFunction(()=>window.ZargotaBattlemapUI.getState().project.asset && window.ZargotaBattlemapUI.getRenderedState().ready);
  const project=()=>page.evaluate(()=>window.ZargotaBattlemapUI.getState().project);
  async function saved(action) {
    const rev=(await project()).revision;await action();
    await page.waitForFunction(r=>{const ui=window.ZargotaBattlemapUI;return ui.getState().project.revision>r&&ui.getRenderedState().ready&&!ui.getInteractionState().pending;},rev);
    return project();
  }
  const click=selector=>page.locator(selector).click();
  const coord=async(x,y)=>{
    const [dx,dy]=await page.evaluate(([x,y])=>{
      const t=window.ZargotaBattlemapUI.getRenderer().transform,box=document.getElementById('overlay').getBoundingClientRect();
      return [box.x+t.centerX+(x-.5)*t.imageWidth*t.scale,box.y+t.centerY+(y-.5)*t.imageHeight*t.scale];
    },[x,y]);return [dx,dy];
  };
  const ink=async(a,b)=>{
    const p=await coord(...a);await page.mouse.move(...p);await page.mouse.down();
    if(b){const q=await coord(...b);await page.mouse.move(...q,{steps:9});}
    await page.mouse.up();
  };
  async function samples(index,points) {
    return page.evaluate(async({index,points})=>{
      const {rasterizeMask}=await import('/src/masks.mjs');
      const p=window.ZargotaBattlemapUI.getState().project;
      const img=new Image();img.src='data:image/png;base64,'+window.fixture;await img.decode();
      const mask=await rasterizeMask(p.layers[index].mask,p.asset.width,p.asset.height,{artwork:img});
      const ctx=mask.getContext('2d');return points.map(([x,y])=>ctx.getImageData(x,y,1,1).data[3]);
    },{index,points});
  }
  await page.evaluate(data=>window.fixture=data,bytes);
  await saved(()=>click('[data-material=water]'));
  await saved(()=>click('[data-profile=sea]'));
  await click('[data-tool=fill]');
  await saved(()=>ink([.12,.24]));
  assert.deepEqual(await samples(0,[[42,125],[69,209],[265,153],[175,162]]),[255,0,0,0]);
  await saved(()=>click('[data-action=undo]'));assert.equal((await project()).layers[0].mask.fills?.length||0,0);
  await saved(()=>click('[data-action=redo]'));
  await saved(()=>click('[data-profile=shore]'));await click('[data-action=draw-flow]');
  let p=await saved(()=>ink([.35,.16],[.35,.78]));
  assert.equal(p.layers[0].flow[0].kind,'shore');assert.equal(p.layers[0].mask.strokes.length,0);
  await saved(()=>click('[data-profile=stream]'));await click('[data-action=draw-flow]');
  p=await saved(()=>ink([.17,.16],[.17,.78]));
  assert.equal(p.layers[0].flow.length,2);
  const coast=p.layers[0].flow[0],current=p.layers[0].flow[1];
  p=await saved(()=>click('[data-action=reverse-flow]'));
  assert.deepEqual(p.layers[0].flow[0],coast);assert.deepEqual(p.layers[0].flow[1].points,current.points.slice().reverse());
  p=await saved(()=>click('[data-action=clear-flow]'));assert.deepEqual(p.layers[0].flow,[coast]);
  await saved(()=>click('[data-profile=shore]'));
  await saved(()=>click('[data-action=add-layer]'));
  await click('[data-shore-side=left]');
  p=await saved(()=>ink([.30,.32],[.65,.32]));
  assert.equal(p.layers[1].mask.strokes[0].side,'left');assert.equal(p.layers[1].flow[0].kind,'shore');
  assert.deepEqual(await samples(1,[[160,143],[160,191]]),[255,0]);
  await click('[data-shore-side=right]');
  p=await saved(()=>ink([.30,.72],[.65,.72]));
  assert.deepEqual(await samples(1,[[160,350],[160,400]]),[0,255]);
  await page.locator('[data-control="param.bankWidth"]').press('End');
  await page.waitForFunction(()=>window.ZargotaBattlemapUI.getState().project.layers[1].params.bankWidth===1);
  await saved(()=>click('[data-material=grass]'));await click('#vegetation-profiles summary');await saved(()=>click('[data-profile=reeds]'));
  await click('[data-tool=fill]');p=await saved(()=>ink([.54,.4]));
  assert.equal(p.layers[2].params.profile,'reeds');
  await click('[data-action=present]');await page.waitForFunction(()=>!!window.ZargotaBattlemapUI.getState().presentation.project);
  const player=await browser.newPage();player.on('pageerror',error=>errors.push(error.message));
  await player.goto(service.url('player'));await player.waitForFunction(()=>window.ZargotaBattlemapUI?.getRenderedState().ready);
  await saved(()=>click('[data-profile=meadow]'));
  assert.equal(await player.evaluate(()=>window.ZargotaBattlemapUI.getState().presentation.project.layers[2].params.profile),'reeds');
  await saved(()=>click('[data-profile=conifer]'));await page.keyboard.press('f');
  assert.equal(await page.locator('[data-action=draw-flow]').getAttribute('aria-pressed'),'true');
  p=await saved(()=>ink([.51,.39],[.69,.52]));
  assert.equal(p.layers[2].params.profile,'conifer');
  assert.equal(p.layers[2].flow.length,1);
  assert.ok(p.layers[2].flow[0].points[0][0]<p.layers[2].flow[0].points.at(-1)[0]);
  assert.equal(p.layers.length,3,'F draws a bough on the selected conifer layer');
  const snap=await project();await click('[data-locale=uk]');
  assert.equal(await page.locator('[data-profile=conifer]').innerText(),'Хвойні гілки');
  assert.equal(await page.locator('[data-profile=blades]').innerText(),'Об’ємні травинки');
  assert.equal(await page.locator('[data-profile=meadow]').innerText(),'Лука');
  await click('[data-select-layer="'+snap.layers[1].id+'"]');
  assert.equal(await page.locator('[data-profile=shore]').innerText(),'Прибій');
  await mkdir(path.join(root,'test-results/brushes'),{recursive:true});
  await page.screenshot({path:path.join(root,'test-results/brushes/coast-uk.png')});
  await saved(()=>click('[data-material=light]'));
  assert.equal(await page.locator('[data-profile=glow]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('[data-control="param.gust"]').count(),0);
  for(const [profile,label] of Object.entries({sunshaft:'Сонячні промені',moonlight:'Місячне світло',pollen:'Пилок',fireflies:'Світлячки'})){
    assert.equal(await page.locator('[data-profile='+profile+']').innerText(),label);
    p=await saved(()=>click('[data-profile='+profile+']'));
    assert.equal(p.layers.at(-1).params.profile,profile);
  }
  await saved(()=>ink([.54,.45],[.65,.61]));
  await page.locator('[data-control="param.gust"]').press('End');
  await page.waitForFunction(()=>window.ZargotaBattlemapUI.getState().project.layers.at(-1).params.gust===1);
  await saved(()=>click('[data-action=add-layer]'));
  p=await saved(()=>click('[data-profile=moonlight]'));
  assert.equal(p.layers.at(-2).params.profile,'fireflies');
  assert.ok(p.layers.at(-2).mask.strokes.length);
  assert.equal(p.layers.at(-1).mask.strokes.length,0);
  assert.equal(await page.locator('[data-control="param.direction"]').getAttribute('aria-label'),'Напрямок променів');
  await saved(()=>click('[data-profile=beacon]'));
  assert.equal(await page.locator('[data-profile=beacon]').innerText(),'Промінь маяка');
  const aim=async(from,to)=>{
    await page.keyboard.press('f');
    assert.equal(await page.locator('[data-action=draw-flow]').getAttribute('aria-pressed'),'true');
    const updated=await saved(()=>ink(from,to));
    const layer=updated.layers.at(-1);
    assert.equal(layer.flow.length,1);
    const points=layer.flow[0].points;
    assert.equal(points.length,2);
    for(const [i,expected] of [from,to].entries()){
      assert.ok(Math.hypot(points[i][0]-expected[0],points[i][1]-expected[1])<.01,'axis should match the two pointer endpoints');
    }
    return updated;
  };
  p=await aim([.43,.43],[.70,.46]);
  assert.equal(p.layers.at(-1).mask.strokes.length,1,'first axis on an empty layer should supply a light mask');
  await click('[data-tool=erase]');
  p=await saved(()=>ink([.55,.45]));
  const protectedMask=p.layers.at(-1).mask;
  assert.equal(protectedMask.strokes.at(-1).mode,'erase');
  p=await aim([.39,.52],[.63,.61]);
  assert.deepEqual(p.layers.at(-1).mask,protectedMask,'re-aiming should preserve the existing cutout');
  assert.equal(p.layers.at(-1).params.profile,'beacon');
  assert.equal((await player.evaluate(()=>window.ZargotaBattlemapUI.getState().presentation.project.layers)).length,3);
  const bundle=await (await fetch(service.baseUrl+'/api/bundle',{headers:{Authorization:'Bearer '+service.token}})).json();
  assert.deepEqual(bundle.project,p);assert.equal(bundle.assets.length,1);
  await saved(()=>click('[data-vegetation=canopy]'));
  p=await saved(()=>ink([.54,.36]));
  const treeId=p.layers.at(-1).id;
  assert.equal(p.layers.at(-1).params.profile,'canopy');
  assert.equal(p.layers.at(-1).nameUk,'Дерева й кущі');
  assert.equal(p.layers.at(-1).flow.length,0,'a crown works from a single dab');
  assert.equal(await page.locator('[data-view=effect]').getAttribute('aria-pressed'),'true');
  await saved(()=>click('[data-vegetation=wildgrass]'));
  p=await saved(()=>ink([.65,.78],[.82,.81]));
  const grassId=p.layers.at(-1).id;
  assert.equal(p.layers.at(-1).params.profile,'wildgrass');
  assert.equal(p.layers.length,bundle.project.layers.length+2,'one editable layer per vegetation brush');
  assert.equal(p.layers.at(-1).mask.strokes.length,1);
  await saved(()=>click('[data-action=undo]'));
  assert.equal((await project()).layers.at(-1).mask.strokes.length,0);
  await saved(()=>click('[data-action=redo]'));
  await click('[data-vegetation=canopy]');await click('[data-vegetation=wildgrass]');
  assert.equal(await page.evaluate(()=>window.ZargotaBattlemapUI.getSelection()),grassId);
  assert.equal((await project()).layers.length,p.layers.length);
  await click('[data-vegetation=canopy]');
  assert.equal(await page.evaluate(()=>window.ZargotaBattlemapUI.getSelection()),treeId);
  assert.equal((await player.evaluate(()=>window.ZargotaBattlemapUI.getState().presentation.project.layers)).length,3);
  assert.deepEqual(errors,[]);
  console.log('PASS: imported portrait, color fill, protected hole, disconnected pigment, undo/redo, layer presets, guide kinds, atmospheric light and particle brushes, bank width, both shoreline sides, native player isolation, localization and portable bundle.');
} finally {await browser.close();await service.close();await rm(dir,{recursive:true,force:true});}
