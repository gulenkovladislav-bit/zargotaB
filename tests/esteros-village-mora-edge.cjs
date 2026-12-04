const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const episode=JSON.parse(fs.readFileSync(process.argv[2])).episode;
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
 try {
  const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('http://127.0.0.1:17349/**',r=>r.abort());
  await page.addInitScript(()=>{const NativeAudio=window.Audio;window.testAudio=[];window.Audio=function(...args){const a=new NativeAudio(...args),record={src:String(args[0]||''),loaded:false,error:null};testAudio.push(record);a.addEventListener('loadedmetadata',()=>{record.loaded=true;record.duration=a.duration;});a.addEventListener('error',()=>{record.error=a.error?.code;});return a;};});
  await page.goto('file://'+path.resolve('index.html'));
  await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
  // Find dry approach points connected to the actual spawn, using the runtime's
  // collision implementation. A house marker may be on a blocked facade;
  // its listening point must be reachable outside, not inside the building.
  const routes=await page.evaluate(e=>e.scenes.filter(s=>s.scene.tokens.some(t=>t.id.startsWith('village-mora-'))).flatMap(s=>{
   const zones=s.scene.story.zones,env=ZargotaStoryEnvironment;
   const free=p=>!zones.some(z=>z.blocked&&!z.occlusion&&env.contains(z,p));
   const start={x:s.scene.story.spawnX,y:s.scene.story.spawnY};
   const key=p=>p.x+','+p.y,seen=new Map([[key(start),start]]),queue=[start];
   for(let i=0;i<queue.length;i++){const p=queue[i];for(const [dx,dy] of [[2,0],[-2,0],[0,2],[0,-2]]){
    const q={x:p.x+dx,y:p.y+dy};if(q.x<1||q.x>99||q.y<1||q.y>99||seen.has(key(q))||!free(q)||env.blockedZone(zones,p,q,{}))continue;
    seen.set(key(q),q);queue.push(q);
   }}
   return s.scene.tokens.filter(t=>t.id.startsWith('village-mora-')).map(t=>{
    const r=8*(t.interactionRadiusScale||1),distance=p=>Math.hypot(p.x-t.x,p.y-t.y);
    const candidates=queue.filter(p=>distance(p)<r-1&&(t.type==='note'||!env.blockedZone(zones,p,t,{}))).sort((a,b)=>distance(a)-distance(b));
    return {scene:s.id,id:t.id,type:t.type,approach:candidates[0],nearest:candidates[0]&&distance(candidates[0])};
   });
  }),episode);
  assert.equal(routes.length,15);assert(routes.every(r=>r.approach),JSON.stringify(routes,null,2));
  async function start(id,approach){await page.evaluate(({e,id,p})=>{
   e.intro={enabled:false};e.testLocation=true;e.quests=[];e.startSceneId=e.activeSceneId=id;
   const s=e.scenes.find(s=>s.id===id).scene;if(p){s.story.spawnX=p.x;s.story.spawnY=p.y;}
   e.scene=s;ZargotaStoryPlayer.start(e);
  },{e:episode,id,p:approach});await page.waitForTimeout(350);}
  async function finish(){for(let n=0;n<45;n++){if(!await page.locator('.zg-story-dialogue').isVisible())return;await page.keyboard.press('ArrowRight');await page.waitForTimeout(110);}throw Error('Dialogue did not finish');}
  fs.mkdirSync('output/village-mora',{recursive:true});
  for(const scene of [...new Set(routes.map(r=>r.scene))]){await start(scene);await page.screenshot({path:'output/village-mora/'+scene+'.png'});}
  for(const r of routes){
   await start(r.scene,r.approach);
   await page.locator('[data-token-id="'+r.id+'"]').click();
   await page.waitForFunction(id=>ZargotaStoryPlayer.getState()?.nodeId===id,r.id,{timeout:4000});
   await finish();
   assert((await page.evaluate(()=>ZargotaStoryPlayer.getState())).flags[r.id+'-read'],r.id+' completion');
   if(r.type==='note')await page.locator('[data-token-id="'+r.id+'"]').waitFor({state:'hidden',timeout:2000});
   else {
    await page.locator('[data-token-id="'+r.id+'"]').click();
    await page.waitForFunction(id=>ZargotaStoryPlayer.getState()?.nodeId===id+'-repeat',r.id,{timeout:3000});await finish();
   }
   console.log('PASS',r.id);
  }
  const worker=routes.find(r=>r.id==='village-mora-worker');
  const counting=routes.find(r=>r.id==='village-mora-counting-house');
  await start(counting.scene,counting.approach);
  await page.locator('[data-token-id="village-mora-counting-house"]').click();
  await page.waitForFunction(()=>ZargotaStoryPlayer.getState()?.nodeId==='village-mora-counting-house');
  await finish();
  await page.locator('[data-token-id="village-mora-worker"]').click();
  await page.waitForFunction(()=>ZargotaStoryPlayer.getState()?.nodeId==='village-mora-worker-report');
  await finish();
  assert((await page.evaluate(()=>ZargotaStoryPlayer.getState())).flags['village-mora-counting-house-reported']);
  const audio=await page.evaluate(()=>testAudio.filter(a=>a.src.includes('village-mora')));
  assert(audio.length&&audio.every(a=>!a.error&&a.loaded&&a.duration>0),JSON.stringify(audio));
  assert.deepEqual(errors,[]);
  fs.writeFileSync('output/village-mora/verification.json',JSON.stringify({passed:true,routes,audio},null,2));
  console.log('PASS all 15 interactions, reachable approaches, first-read completion, NPC revisits and audio loads');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
