// Exercise the sky brush on the shipped night illustration via the actual
// preparation and player pages, with an isolated profile and a headless GPU.
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = process.env.BATTLEMAP_STATIC_DIR || fileURLToPath(new URL('..',import.meta.url));
const {createService} = await import(pathToFileURL(path.join(root,'desktop/service.mjs')));
const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ||
  '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const dir=await mkdtemp(path.join(tmpdir(),'zargota-sky-'));
const service=await createService({dataDir:dir,staticDir:root});
let browser;
try {
  const coast=path.join(root,'assets/storm-spit');
  const catalog=JSON.parse(await readFile(path.join(coast,'catalog.json')));
  const night=catalog.variants.find(stage=>stage.project.id==='scene-storm-spit-night');
  const asset=await service.assets.import(await readFile(path.join(coast,night.project.asset.name)),night.project.asset.name);
  const sky=JSON.parse(await readFile(path.join(coast,night.layersFile))).find(layer=>layer.params.profile==='sky');
  const width=850,height=420,zoom=3;
  await service.execute([{type:'map.set',asset},{type:'layer.add',layer:sky},
    {type:'grid.update',patch:{enabled:false}},
    {type:'view.update',patch:{zoom,panX:(.5-.32)*zoom*height/width,panY:(.5-.07)*zoom}}]);
  browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH ||
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
  const editor=await browser.newPage({viewport:{width:1280,height:820}});
  const player=await browser.newPage({viewport:{width,height}});
  const errors=[];
  for (const page of [editor,player]) page.on('pageerror',error=>errors.push(error.message));
  await Promise.all([editor.goto(service.url()),player.goto(service.url('player'))]);
  await editor.locator('[data-material=sky]').click();
  assert.equal(await editor.evaluate(()=>window.ZargotaBattlemapUI.getSelection()), sky.id);
  for(const key of ['speed','strength','direction','gust']){
    assert.ok(await editor.locator('[data-control="param.'+key+'"]').isVisible(),key);
  }
  assert.equal(await editor.locator('[data-control="param.surfaceDetail"]').count(),0);
  async function present(){
    const {project}=service.read();
    await service.present('preview',project.revision);
    await player.waitForFunction(rev=>window.ZargotaBattlemapUI?.getRenderedState().revision===rev&&window.ZargotaBattlemapUI.getRenderedState().ready,project.revision);
    assert.equal(await player.evaluate(()=>window.ZargotaBattlemapUI.getRenderer().backend),'webgl2');
  }
  const shot=()=>player.locator('#player-canvas').screenshot({animations:'allow'});
  const compare=async(a,b)=>player.evaluate(async pngs=>{
    const {transform}=window.ZargotaBattlemapUI.getRenderer();
    const {imageToScreenPoint}=await import('/src/renderer.mjs');
    const frames=await Promise.all(pngs.map(async data=>{
      const image=new Image();image.src='data:image/png;base64,'+data;await image.decode();
      const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
      const ctx=c.getContext('2d');ctx.drawImage(image,0,0);return ctx.getImageData(0,0,c.width,c.height);
    }));
    function region(x0,y0,x1,y1){
      const a=imageToScreenPoint(transform,x0,y0),b=imageToScreenPoint(transform,x1,y1);
      let sum=0,n=0,peak=0;
      for(let y=Math.ceil(a.y);y<b.y;y++)for(let x=Math.ceil(a.x);x<b.x;x++){
        const i=4*(y*frames[0].width+x);
        for(let c=0;c<3;c++){const diff=Math.abs(frames[0].data[i+c]-frames[1].data[i+c]);sum+=diff;peak=Math.max(diff,peak);n++;}
      }
      return {mean:sum/n,peak};
    }
    return {sky:region(.25,.013,.55,.061),lantern:region(.181,.021,.204,.044),waves:region(.46,.108,.58,.135)};
  },[a,b].map(buffer=>buffer.toString('base64')));
  await present();
  const first=await shot();await player.waitForTimeout(1800);const later=await shot();
  const moving=await compare(first,later);
  assert.ok(moving.sky.mean>.2 && moving.sky.peak>4,JSON.stringify(moving));
  assert.equal(moving.lantern.peak,0);
  assert.equal(moving.waves.peak,0);
  async function adjust(key,button,value){
    await editor.locator('[data-control="param.'+key+'"]').press(button);
    await editor.waitForFunction(({id,key,value})=>
      window.ZargotaBattlemapUI.getState().project.layers.find(layer=>layer.id===id).params[key]===value,
      {id:sky.id,key,value});
    await present();
  }
  await adjust('speed','Home',0);
  const still=await shot();await player.waitForTimeout(550);
  assert.equal((await compare(still,await shot())).sky.peak,0);
  await adjust('direction','End',180);
  const west=await shot();
  assert.ok((await compare(still,west)).sky.peak>3,'Wind bearing should change advection');
  await adjust('gust','End',1);
  assert.ok((await compare(west,await shot())).sky.peak>1,'Shear should change the cloud shape');
  await adjust('strength','Home',0);
  const zero=await shot();
  await service.execute([{type:'layer.update',id:sky.id,patch:{enabled:false}}]);await present();
  const off=await compare(zero,await shot());
  assert.equal(off.sky.peak,0);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({moving,stopped:true,zeroStrengthMatchesOriginal:true}));
} finally {await browser?.close();await service.close();await rm(dir,{recursive:true,force:true});}
