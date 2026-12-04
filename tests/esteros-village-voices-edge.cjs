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
  assert.equal(routes.length,19);assert(routes.every(r=>r.approach),JSON.stringify(routes,null,2));
  async function start(id,approach){await page.evaluate(({e,id,p})=>{
   e.intro={enabled:false};e.testLocation=true;e.quests=[];for(const n of e.nodes){n.textAnimation='none';for(const s of n.slides||[])s.textAnimation='none';}e.startSceneId=e.activeSceneId=id;
   const s=e.scenes.find(s=>s.id===id).scene;if(p){s.story.spawnX=p.x;s.story.spawnY=p.y;}
   e.scene=s;ZargotaStoryPlayer.start(e);
  },{e:episode,id,p:approach});await page.waitForTimeout(350);}
  async function finish(){for(let n=0;n<45;n++){if(!await page.locator('.zg-story-dialogue').isVisible())return;await page.keyboard.press('ArrowRight');await page.waitForTimeout(110);}throw Error('Dialogue did not finish');}
  fs.mkdirSync('output/village-voices',{recursive:true});
  for(const scene of [...new Set(routes.map(r=>r.scene))]){await start(scene);await page.screenshot({path:'output/village-voices/'+scene+'.png'});}
  for(const r of routes){
   await start(r.scene,r.approach);
   await page.locator('[data-token-id="'+r.id+'"]').click();
   await page.waitForFunction(id=>ZargotaStoryPlayer.getState()?.nodeId===id,r.id,{timeout:4000});
   if(r.id==='village-mora-mourner'){
    await page.waitForFunction(()=>document.querySelector('.zg-story-speaker-portrait')?.getAttribute('src')?.includes('mourner.png'));
    await page.screenshot({path:'output/village-voices/mourner-dialogue.png'});
   }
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
  const transitions=await page.evaluate(e=>e.scenes.filter(s=>['scene-esteros-route-village-path','scene-esteros-gnilushino','scene-esteros-village-well','scene-esteros-village-outskirts'].includes(s.id)).flatMap(s=>s.scene.story.zones.filter(z=>z.sceneId).map(z=>{
   const env=ZargotaStoryEnvironment,zones=s.scene.story.zones,to={x:z.x,y:z.y};
   const candidates=[{x:z.x,y:z.y+7},{x:z.x,y:z.y-7},{x:z.x+7,y:z.y},{x:z.x-7,y:z.y}];
   const from=candidates.find(p=>p.x>0&&p.x<100&&p.y>0&&p.y<100&&!env.contains(z,p)&&!zones.some(b=>b.blocked&&!b.occlusion&&env.contains(b,p))&&!env.blockedZone(zones,p,to,{'route-martyuk-rested':true}));
   return {scene:s.id,id:z.id,destination:z.sceneId,to,from};
  })),episode);
  for(const tr of transitions){
   assert(tr.from,'No walkable transition approach: '+tr.id);
   await page.evaluate(({e,tr})=>{
    e.intro={enabled:false};e.testLocation=true;e.quests=[];e.initialQuestId='';e.startSceneId=e.activeSceneId=tr.scene;
    const s=e.scenes.find(s=>s.id===tr.scene).scene;s.story.spawnX=tr.from.x;s.story.spawnY=tr.from.y;e.scene=s;
    e.testPreparedState=ZargotaStoryRules.createState(e);
    e.testPreparedState.flags={'route-martyuk-rested':true,'route-martyuk-met':true,'route-martyuk-berries-received':true};
    for(const n of e.nodes){if(n.afterEffect)e.testPreparedState.flags[n.afterEffect]=true;}
    e.testPreparedState.visitedScenes=Object.fromEntries(e.scenes.map(s=>[s.id,true]));
    e.testPreparedState.completedDialogues=Object.fromEntries(e.nodes.map(n=>[n.id,true]));
    ZargotaStoryPlayer.startTest(e);
   },{e:episode,tr});
   await page.waitForTimeout(400);
   const pt=await page.evaluate(to=>{
    document.querySelectorAll('[data-zone-id],[data-token-id]').forEach(el=>el.style.pointerEvents='none');
    const b=document.querySelector('[data-play-world]').getBoundingClientRect();return{x:b.left+b.width*to.x/100,y:b.top+b.height*to.y/100};
   },tr.to);
   await page.mouse.click(pt.x,pt.y);
   await page.waitForFunction(id=>ZargotaStoryPlayer.getState()?.sceneId===id,tr.destination,{timeout:7000}).catch(async err=>{
    await page.screenshot({path:'output/village-voices/transition-failure.png'});
    console.log('FAILED',tr,pt,await page.evaluate(()=>({state:ZargotaStoryPlayer.getState(),hint:document.querySelector('[data-play-hint]')?.textContent})));throw err;
   });
   await page.waitForTimeout(900);
   assert.equal((await page.evaluate(()=>ZargotaStoryPlayer.getState())).sceneId,tr.destination,'Arrival bounced: '+tr.id);
   console.log('PASS walk into',tr.id);
  }
  assert.deepEqual(errors,[]);
  fs.writeFileSync('output/village-voices/verification.json',JSON.stringify({passed:true,routes,audio,transitions},null,2));
  console.log('PASS all 19 interactions, reachable approaches, first-read completion, NPC revisits and audio loads');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
