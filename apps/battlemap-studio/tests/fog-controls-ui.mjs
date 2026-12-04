// Run the real editor and player against one isolated service. The flat warm
// artwork makes a frame-level leak distinguishable from the cool animated fog.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createService} from '../desktop/service.mjs';
import {createLayer} from '../src/model.mjs';

const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const dataDir = await mkdtemp(path.join(tmpdir(),'zargota-live-fog-'));
const staticDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const service = await createService({dataDir,staticDir});
let browser;
try {
  browser = await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
  const context = await browser.newContext({viewport:{width:1440,height:900},locale:'ru-RU'});
  const editor = await context.newPage(), player = await context.newPage();
  const errors = [];
  for (const page of [editor,player]) page.on('pageerror',error=>errors.push(error.message));
  await Promise.all([editor.goto(service.url()),player.goto(service.url('player'))]);
  const png = await editor.evaluate(() => {
    const c = document.createElement('canvas'); c.width=640; c.height=400;
    const ctx=c.getContext('2d'); ctx.fillStyle='#fac91a'; ctx.fillRect(0,0,c.width,c.height);
    return c.toDataURL().split(',')[1];
  });
  await editor.locator('#image-file').setInputFiles({name:'fog-test.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await editor.waitForFunction(()=>window.ZargotaBattlemapUI?.getState().project.asset?.name==='fog-test.png');
  const draft = service.read().project;
  const bundle = await (await fetch(service.baseUrl+'/api/bundle',{headers:{Authorization:'Bearer '+service.token}})).json();
  bundle.project.grid.enabled=false;
  bundle.project.layers=['gate','grove'].map((id,i)=>{
    const layer=createLayer('fog',id);
    layer.name=['Ворота','Роща'][i];layer.nameUk=['Ворота','Гай'][i];
    layer.params.profile='concealment';layer.params.zoneAnchor=[.25+.5*i,.5];
    layer.mask.polygons.push({mode:'add',feather:0,order:0,points:[[i*.5,0],[(i+1)*.5,0],[(i+1)*.5,1],[i*.5,1]]});
    return layer;
  });
  const first = await service.libraryAction({op:'map.create',expectedRevision:0,bundle});
  const other = await service.libraryAction({op:'map.create',expectedRevision:1,expectedDraftRevision:draft.revision});
  await editor.locator('[data-action="library"]').click();
  const library=editor.locator('#map-library');
  await library.locator('[data-library-map="'+first.mapId+'"]').click();
  await library.locator('[data-library-present="'+first.variantId+'"]').click();
  async function rendered(revision) {
    for(const page of [player,editor]) await page.waitForFunction(rev=>{
      const ui=window.ZargotaBattlemapUI, state=ui.getState(), output=ui.getRenderedState();
      return state.presentation.fog?.revision===rev && output.ready && output.sequence>=state.sequence;
    },revision);
  }
  // The square in each sample is far from the feathered edge and the viewport bars.
  async function colours(page,id) {
    const pixels=await page.locator(id).screenshot();
    return page.evaluate(async ({data,id})=>{
      const img=new Image(); img.src='data:image/png;base64,'+data; await img.decode();
      const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
      const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
      const width=Math.min(c.width,c.height*1.6);
      return [-.25,.25].map(offset=>{
        const block=ctx.getImageData(Math.round(c.width*.5+width*offset)-3,Math.round(c.height*.5)-3,7,7).data;
        let red=0,blue=0;
        for(let i=0;i<block.length;i+=4){red+=block[i];blue+=block[i+2];}
        return Math.round((red-blue)/49);
      });
    },{data:pixels.toString('base64'),id});
  }
  await rendered(0);
  assert.ok((await colours(player,'#player-canvas')).every(c=>c<35));
  const panel=library.locator('.fog-controls');
  await panel.locator('.fog-map-details summary').click();
  await panel.locator('.fog-map-pin[data-fog-zone="grove"]').click();
  await rendered(1);
  assert.equal(await panel.locator('details').evaluate(d=>d.open),true);
  await library.locator('[data-library-map="'+other.mapId+'"]').click();
  assert.equal(await panel.locator('.fog-zone[data-fog-zone="grove"]').getAttribute('aria-pressed'),'true');
  assert.deepEqual(service.read().project,draft);
  assert.equal(service.read().presentation.librarySource.mapId,first.mapId);
  await library.locator('[data-library-action="close"]').click();
  await editor.locator('[data-locale="uk"]').click();
  const normal=editor.locator('#tv-fog-controls');
  assert.equal(await normal.locator('.fog-zone[data-fog-zone="grove"]').textContent(),'Гай');
  await normal.locator('summary').click();
  await player.waitForTimeout(800);
  for(const [page,id] of [[player,'#player-canvas'],[editor,'#tv-canvas']]) {
    const [covered,open]=await colours(page,id);
    assert.ok(covered<35 && open>140,id+' '+JSON.stringify([covered,open]));
  }
  assert.equal(await player.locator('.fog-controls').count(),0);
  await normal.locator('[data-fog-zone=""]').click();
  await rendered(2);
  assert.equal(await normal.locator('details').evaluate(d=>d.open),true);
  assert.ok((await colours(player,'#player-canvas')).every(c=>c<35));
  assert.ok((await colours(editor,'#tv-canvas')).every(c=>c<35));
  assert.deepEqual(service.read().project,draft);
  assert.deepEqual(errors,[]);
  console.log('Passed: library, interactive zone map, GM controls, independent player/monitor pixels, Russian/Ukrainian, draft preservation.');
} finally {
  try { await browser?.close(); } finally { await service.close(); await rm(dataDir,{recursive:true,force:true}); }
}
