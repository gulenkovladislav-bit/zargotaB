const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const prefix='meshchera-atmosphere-';
(async()=>{
 const input=process.argv[2]||'output/village-atmosphere/episode-prepared.json';
 const episode=JSON.parse(fs.readFileSync(input)).episode;
 const scenes=episode.scenes.filter(s=>(s.scene.story?.decorations||[]).some(d=>d.id.startsWith(prefix)));
 assert.equal(scenes.length,15,'all fifteen locations receive atmosphere');
 const out='output/village-atmosphere/edge';fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[],report={input,scenes:[],portraits:[],stove:null};
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('http://127.0.0.1:17349/**',r=>r.abort());
  await page.goto('file://'+path.resolve('index.html'));
  await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
  async function origins(name){
   const marks=await page.locator('#zg-story-player .is-roofDrips, #zg-story-player .is-hearthSmoke').evaluateAll(areas=>areas.map(area=>{
    const r=area.getBoundingClientRect();
    const sources=[...area.querySelectorAll('.zg-ambient-particle')].map(p=>({x:r.left+r.width*parseFloat(p.style.left)/100,y:r.top+r.height*parseFloat(p.style.top)/100}));
    for(const p of sources){const mark=document.createElement('b');mark.className='test-atmosphere-origin';mark.style.cssText='position:fixed;z-index:999999;pointer-events:none;width:8px;height:8px;border:1px solid cyan;border-radius:50%;transform:translate(-50%,-50%);left:'+p.x+'px;top:'+p.y+'px';document.body.appendChild(mark);}
    return{id:area.dataset.effectId,sources};
   }));
   if(marks.length)await page.screenshot({path:path.join(out,name+'-origins.png')});
   await page.locator('.test-atmosphere-origin').evaluateAll(els=>els.forEach(e=>e.remove()));return marks;
  }
  async function start(id,approach){
   await page.evaluate(({e,id,p})=>{
    ZargotaStoryPlayer.stop();e.intro={enabled:false};e.testLocation=true;e.quests=[];e.initialQuestId='';
    for(const n of e.nodes){n.textAnimation='none';for(const s of n.slides||[])s.textAnimation='none';}
    e.startSceneId=e.activeSceneId=id;const s=e.scenes.find(s=>s.id===id).scene;
    if(p){s.story.spawnX=p.x;s.story.spawnY=p.y;}e.scene=s;ZargotaStoryPlayer.start(e);
   },{e:episode,id,p:approach});
   await page.waitForFunction(id=>ZargotaStoryPlayer.getState()?.sceneId===id,id);
   await page.waitForTimeout(450);
  }
  for(const scene of scenes){
   await start(scene.id);
   const expected=scene.scene.story.decorations.filter(d=>d.id.startsWith(prefix)&&d.enabled!==false);
   const actual=await page.locator('#zg-story-player [data-effect-id^="'+prefix+'"]').evaluateAll(els=>els.map(el=>({
    id:el.dataset.effectId,kind:el.className,particles:el.querySelectorAll('.zg-nature-particle').length,
    animations:el.getAnimations({subtree:true}).length,pointerEvents:getComputedStyle(el).pointerEvents,
    width:parseFloat(el.style.width),height:parseFloat(el.style.height),opacity:parseFloat(el.style.opacity),
    bounds:!el.innerHTML.includes('NaN')&&!el.innerHTML.includes('Infinity'),
   })));
   assert.deepEqual(actual.map(a=>a.id).sort(),expected.map(d=>d.id).sort(),scene.id+' rendered enabled effects');
   for(const d of expected){const a=actual.find(a=>a.id===d.id);assert(a.kind.includes('is-'+d.kind));assert.equal(a.particles,d.count);assert(a.animations>0,d.id+' animates');assert.equal(a.pointerEvents,'none');assert.equal(a.width,d.size);assert.equal(a.height,d.height);assert.equal(a.opacity,d.opacity);assert(a.bounds);}
   await page.screenshot({path:path.join(out,scene.id+'.png')});
   report.scenes.push({id:scene.id,effects:actual,origins:await origins(scene.id)});console.log('PASS scene',scene.id,actual.length);
  }
  const voices=[['village-mora-cough','old-voice'],['village-mora-scrape','weak-voice'],['village-mora-blows','rough-voice'],['village-mora-counting-house','woman-voice']];
  // Use reachable points outside the houses and normal marker clicks, so the
  // test covers speaker resolution rather than displaying a standalone PNG.
  const approaches=await page.evaluate(({e,ids})=>ids.map(id=>{
   const s=e.scenes.find(s=>s.scene.tokens.some(t=>t.id===id)),t=s.scene.tokens.find(t=>t.id===id),env=ZargotaStoryEnvironment,zones=s.scene.story.zones||[];
   const p={x:s.scene.story.spawnX,y:s.scene.story.spawnY},queue=[p],seen=new Set([p.x+','+p.y]);
   for(let i=0;i<queue.length;i++)for(const [dx,dy] of [[2,0],[-2,0],[0,2],[0,-2]]){
    const from=queue[i],q={x:from.x+dx,y:from.y+dy},key=q.x+','+q.y;
    if(q.x<1||q.x>99||q.y<1||q.y>99||seen.has(key)||zones.some(z=>z.blocked&&!z.occlusion&&env.contains(z,q))||env.blockedZone(zones,from,q,{}))continue;
    seen.add(key);queue.push(q);
   }
   const r=8*(t.interactionRadiusScale||1),distance=p=>Math.hypot(p.x-t.x,p.y-t.y);
   const point=queue.filter(p=>distance(p)<r-1&&(t.type==='note'||!env.blockedZone(zones,p,t,{}))).sort((a,b)=>distance(a)-distance(b))[0];
   return{id,scene:s.id,point};
  }),{e:episode,ids:voices.map(v=>v[0])});
  for(const [id,voice] of voices){
   const route=approaches.find(a=>a.id===id);assert(route.point,id+' reachable listening point');
   await start(route.scene,route.point);await page.locator('[data-token-id="'+id+'"]').click();
   await page.waitForFunction(id=>ZargotaStoryPlayer.getState()?.nodeId===id,id);
   await page.keyboard.press('ArrowRight');
   await page.waitForFunction(voice=>{const img=document.querySelector('.zg-story-speaker-portrait');return img?.getAttribute('src')?.includes('/'+voice+'.png')&&img.complete&&img.naturalWidth>0;},voice,{timeout:5000});
   const img=await page.locator('.zg-story-speaker-portrait').evaluate(e=>({src:e.getAttribute('src'),width:e.naturalWidth,height:e.naturalHeight,visible:getComputedStyle(e).display!=='none'&&e.getBoundingClientRect().width>0}));
   assert(img.visible,id+' portrait visible');await page.screenshot({path:path.join(out,voice+'-dialogue.png')});report.portraits.push({id,voice,...img});console.log('PASS dialogue portrait',id);
  }
  const hut='scene-esteros-family-hut',smoke=prefix+'hut-smoke';
  await start(hut,{x:24,y:40});
  assert.equal(await page.locator('[data-effect-id="home-fire"]').count(),0,'cold stove has no flame');
  assert.equal(await page.locator('[data-effect-id="'+smoke+'"]').count(),0,'cold stove has no smoke');
  await page.evaluate(smoke=>{
   window.atmosphereRevealLog=[];
   window.atmosphereObserver=new MutationObserver(()=>{
    const fire=!!document.querySelector('#zg-story-player [data-effect-id="home-fire"]'),smokeVisible=!!document.querySelector('#zg-story-player [data-effect-id="'+smoke+'"]');
    const last=atmosphereRevealLog.at(-1);if(!last||last.fire!==fire||last.smoke!==smokeVisible)atmosphereRevealLog.push({fire,smoke:smokeVisible});
   });atmosphereObserver.observe(document.querySelector('#zg-story-player'),{childList:true,subtree:true});
  },smoke);
  await page.locator('[data-token-id="home-light-stove"]').click();
  await page.waitForFunction(()=>ZargotaStoryPlayer.getState()?.nodeId==='home-light-stove',null,{timeout:7000});
  await page.waitForFunction(smoke=>document.querySelector('#zg-story-player [data-effect-id="home-fire"]')&&document.querySelector('#zg-story-player [data-effect-id="'+smoke+'"]'),smoke,{timeout:7000});
  const sequence=await page.evaluate(()=>{atmosphereObserver.disconnect();return atmosphereRevealLog;});
  assert(sequence.every(s=>!s.smoke||s.fire),'smoke never precedes fire');
  assert.equal(await page.locator('[data-effect-id="'+smoke+'"] .zg-nature-particle').count(),3);
  await page.screenshot({path:path.join(out,'hut-lit-dialogue.png')});
  // Let the actual dialogue complete and verify the effect survives its exit.
  for(let i=0;i<8&&await page.locator('.zg-story-dialogue').isVisible();i++){await page.keyboard.press('ArrowRight');await page.waitForTimeout(180);}
  assert(!await page.locator('.zg-story-dialogue').isVisible(),'stove dialogue completed');
  await page.waitForTimeout(900);assert.equal(await page.locator('[data-effect-id="'+smoke+'"]').count(),1);
  await page.screenshot({path:path.join(out,'hut-lit.png')});report.stove={sequence,smokeAfterDialogue:true,origins:await origins('hut-lit')};console.log('PASS cold-to-lit stove and persistent smoke');
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.locator('[data-effect-id="'+smoke+'"]').evaluate(e=>e.getAnimations({subtree:true}).length),0);
  await page.evaluate(()=>ZargotaStoryPlayer.stop());assert.equal(await page.locator('#zg-story-player [data-effect-id]').count(),0);
  assert.deepEqual(errors,[]);report.passed=true;report.errors=errors;fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(report,null,2));
  console.log('PASS all 15 scenes, 4 in-dialogue portraits, stove smoke reveal, reduced motion and cleanup');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
