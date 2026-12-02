// Compare resources and actual player pixels across the four registered coast views.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {readStarterCollection} from '../desktop/starter-library.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const browser = await chromium.launch({headless:true, executablePath:process.env.BROWSER_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});

try {
  const {stages} = await readStarterCollection(root);
  const projects = stages.map(stage => stage.bundle.project);
  const expectedAssets = new Set(stages.flatMap(stage => stage.bundle.assets.map(asset => asset.name)));
  const loadedAssets = new Set();
  let baselineLayers = null;
  if (process.env.BASELINE_APP_ROOT) {
    const baselineScene = path.join(process.env.BASELINE_APP_ROOT, 'assets/storm-spit/scene.json');
    // A renderer-only checkout can run the comparison on today's vector masks.
    let candidates = projects[0].layers;
    try { candidates = JSON.parse(await readFile(baselineScene, 'utf8')).layers; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    const legacy = candidates.filter(layer => !layer.mask.raster && ['water','grass'].includes(layer.type));
    baselineLayers = legacy.length ? legacy : projects[0].layers.filter(layer => layer.type==='water' && !layer.mask.raster);
    assert.ok(baselineLayers.length, 'expected a comparable legacy vector mask');
  }
  const page = await browser.newPage();
  const prefix = 'https://stages.test';
  await page.route(prefix + '/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/') return route.fulfill({contentType:'text/html', body:'<canvas></canvas>'});
    if (!/^\/(?:prior\/)?src\/[\w-]+\.mjs$|^\/assets\/storm-spit\/[\w.-]+$/.test(pathname)) return route.abort();
    const prior = pathname.startsWith('/prior/');
    const filename = path.join(prior ? process.env.BASELINE_APP_ROOT : root, pathname.slice(prior ? 7 : 1));
    const contentType = {'.mjs':'text/javascript','.webp':'image/webp','.png':'image/png'}[path.extname(filename)];
    const body = await readFile(filename);
    if (pathname.startsWith('/assets/storm-spit/')) loadedAssets.add(path.basename(filename));
    return route.fulfill({contentType, body});
  });
  await page.goto(prefix);
  const report = await page.evaluate(async ({projects,baselineLayers}) => {
    const {BattlemapRenderer} = await import('/src/renderer.mjs');
    const base = '/assets/storm-spit/';
    function make(Renderer, opts = {}) {
      const renderer = new Renderer(document.createElement('canvas'), {resolveAsset:a => base + a.name, ...opts});
      renderer.resize(480,270,1);
      if (!renderer.gl) throw new Error('The stages regression requires a WebGL2 context');
      return renderer;
    }
    function readPixels(renderer) {
      const {gl,canvas} = renderer;
      renderer.dirty = true;
      renderer.render(4.75);
      const bytes = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      return bytes;
    }
    function checkRasterMasks(renderer, scene) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 192;
      const ctx = canvas.getContext('2d', {willReadFrequently:true});
      for (const layer of scene.layers.filter(layer => layer.mask.raster)) {
        const preview = renderer.getMaskPreview(layer.id);
        if (preview?.assetId !== scene.asset.id || preview.mask.raster?.id !== layer.mask.raster.id) throw new Error('Stale mask for ' + layer.id);
        ctx.clearRect(0,0,192,192);
        ctx.drawImage(preview.canvas,0,0,192,192);
        const pixels = ctx.getImageData(0,0,192,192).data;
        let painted=0, transparent=0;
        for(let i=3;i<pixels.length;i+=4){
          if(pixels[i]>=8)painted++;
          if(pixels[i]===0)transparent++;
        }
        if(!painted || !transparent)throw new Error('Missing painted or protected area in '+layer.mask.raster.name);
      }
    }
    function checkNightBanks(renderer,scene) {
      const zones=scene.layers.filter(layer=>layer.type==='fog' && layer.enabled);
      if(zones.length!==3 || zones.some(layer=>layer.params.profile!=='concealment'))
        throw new Error('Expected just three controllable fog banks on the night map');
      const size=192, canvas=document.createElement('canvas');
      canvas.width=canvas.height=size;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      const offset=([x,y])=>4*(Math.floor(y*size)*size+Math.floor(x*size))+3;
      const union=new Uint8Array(size*size);
      const clearLandmarks=[[.5,.935],[.474,.748],[.437,.548],[.193,.028],[.764,.081]];
      for(const zone of zones) {
        ctx.clearRect(0,0,size,size);
        ctx.drawImage(renderer.getMaskPreview(zone.id).canvas,0,0,size,size);
        const pixels=ctx.getImageData(0,0,size,size).data;
        if(pixels[offset(zone.params.zoneAnchor)]<248)throw new Error('Uncovered landmark in '+zone.id);
        if(clearLandmarks.some(point=>pixels[offset(point)]>0))throw new Error('Fog spilled onto the route, lens or horizon in '+zone.id);
        for(let i=0;i<union.length;i++)union[i]|=Number(pixels[4*i+3]>0);
      }
      if(union.reduce((sum,hit)=>sum+hit,0)>union.length*.20)throw new Error('The night fog spreads beyond the coastal landmarks');
    }
    function checkNightSurf(renderer,scene) {
      const mask = renderer.getMaskPreview('tide').canvas;
      const ctx = mask.getContext('2d');
      const alphaAt = ([x,y]) => ctx.getImageData(
        Math.floor(x * mask.width / scene.asset.width),
        Math.floor(y * mask.height / scene.asset.height), 1, 1
      ).data[3];
      // Artwork coordinates on the sheltered sides of three isolated rocks.
      const wet = [[320,1706],[202,1797],[378,1124],[300,1179],[2547,845],[2614,898]];
      const dry = [[202,1706],[300,1124],[2614,845],[600,886]];
      if (wet.some(point => alphaAt(point) < 180)) throw new Error('Missing water around a sheltered rock edge');
      if (dry.some(point => alphaAt(point) !== 0)) throw new Error('Surf mask spills onto the rocks or boat');
    }
    async function run(Renderer, scenes, compareCold) {
      const warm = make(Renderer);
      const cold = compareCold ? make(Renderer) : null;
      const observations = [];
      for (const scene of scenes) {
        const start = warm.getDiagnostics();
        const t = performance.now();
        await warm.setProject(scene, {deferRender:true});
        const elapsedMs = Math.round(performance.now() - t);
        const d = warm.getDiagnostics();
        let maxDelta = 0;
        if (cold) {
          checkRasterMasks(warm, scene);
          if(scene.id==='scene-storm-spit-night') {
            checkNightBanks(warm,scene);
            checkNightSurf(warm,scene);
          }
          await cold.setProject(null);
          await cold.setProject(structuredClone(scene), {deferRender:true});
          const actual = readPixels(warm), expected = readPixels(cold);
          for (let i = 0; i < actual.length; i++) maxDelta = Math.max(maxDelta, Math.abs(actual[i]-expected[i]));
        }
        observations.push({stage:scene.name, maskBuilds:d.maskBuilds-start.maskBuilds, flowBuilds:d.flowBuilds-start.flowBuilds,
          uploads:d.textureUploads-start.textureUploads, elapsedMs, maxDelta});
      }
      if (warm.gl.getError()) throw new Error('WebGL resource error');
      warm.destroy();
      cold?.destroy();
      return observations;
    }
    const current = await run(BattlemapRenderer,projects,true);
    // Independent snapshots with identical geometry: changing only the art
    // must reuse masks and fields when the output raster size is unchanged.
    const shareLayers = layers => projects.map(project => ({...project,layers:structuredClone(layers)}));
    const reuse = await run(BattlemapRenderer,shareLayers(projects[0].layers),false);
    let prior = null;
    let coastMaskMaxDelta = null;
    if (baselineLayers) {
      const module = await import('/prior/src/renderer.mjs');
      prior = await run(module.BattlemapRenderer,shareLayers(baselineLayers),false);
      const baselineMasks = await import('/prior/src/masks.mjs');
      const currentMasks = await import('/src/masks.mjs');
      coastMaskMaxDelta = 0;
      for (const size of [1248,1536]) for (const {mask} of baselineLayers) {
        const getAlpha = async mod => (await mod.rasterizeMask(mask,size,size)).getContext('2d').getImageData(0,0,size,size).data;
        const before = await getAlpha(baselineMasks), after = await getAlpha(currentMasks);
        for (let i = 3; i < after.length; i += 4) coastMaskMaxDelta = Math.max(coastMaskMaxDelta, Math.abs(after[i]-before[i]));
      }
    }

    // The same color seed selects different footprints when the illustration
    // changes. Raster dimensions alone must not authorize reuse of this mask.
    const {createLayer,createProject} = await import('/src/model.mjs');
    const filled = createLayer('water','selection');
    filled.mask.fills = [{mode:'add',seed:[.1,.5],tolerance:.02}];
    const renderer = make(BattlemapRenderer, {resolveAsset:asset => asset.src});
    const selected = [];
    for (const [id,fraction] of [['narrow',.25],['wide',.75]]) {
      const canvas = document.createElement('canvas');
      canvas.width = 120;canvas.height = 80;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#b64030';ctx.fillRect(0,0,120,80);
      ctx.fillStyle = '#24488c';ctx.fillRect(0,0,120*fraction,80);
      const project = {...createProject(), asset:{id,name:id,src:canvas.toDataURL(),width:120,height:80}, layers:[structuredClone(filled)]};
      await renderer.setProject(project);
      selected.push(renderer.getMaskPreview('selection').canvas.getContext('2d').getImageData(60,40,1,1).data[3]);
    }
    renderer.destroy();
    return {current,reuse,prior,selected,coastMaskMaxDelta};
  }, {projects,baselineLayers});
  console.log(JSON.stringify(report));
  assert.deepEqual(report.selected, [0,255]);
  assert.equal(report.current.length,4);
  assert.ok(expectedAssets.size>0);
  assert.deepEqual(loadedAssets,expectedAssets,'all packaged masks and map images must load through the artwork resolver');
  if (report.prior) assert.equal(report.coastMaskMaxDelta, 0, 'legacy vector masks stay aligned');
  assert.equal(Math.max(...report.current.map(s => s.maxDelta)), 0, 'cached and freshly calculated player pixels');
  for (const index of [1,3]) {
    const {maskBuilds,flowBuilds,uploads} = report.reuse[index];
    assert.deepEqual({maskBuilds,flowBuilds,uploads}, {maskBuilds:0,flowBuilds:0,uploads:1}, 'only the changed artwork needs uploading');
  }
  assert.ok(report.reuse[2].maskBuilds > 0, 'wider mask raster must be rebuilt');
} finally {
  await browser.close();
}
