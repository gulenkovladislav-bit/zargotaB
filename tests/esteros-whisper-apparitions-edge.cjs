const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const out=path.resolve('output/whisper-apparition-review'),ep=JSON.parse(fs.readFileSync(process.argv[2]||out+'/after.exchange.json')).episode,SID='scene-esteros-route-whisper-wood';
const cfg=ep.scenes.find(s=>s.id===SID).scene.story.dreadEncounter;
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',args:['--autoplay-policy=no-user-gesture-required']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<div id="root" tabindex="0"><div id="world"></div></div>');await page.addScriptTag({path:'story-dread-encounter.js'});
  const matrix=await page.evaluate(cfg=>{
   let callback,now=performance.now(),position={x:50,y:90},paused=false,moving=false,dead=0,warnings=0;
   const progress={grove:{seconds:60,watched:100,warnings:2,dead:true}},root=document.querySelector('#root');
   window.requestAnimationFrame=fn=>(callback=fn,1);window.cancelAnimationFrame=()=>callback=null;Math.random=()=>.87;
   const api=ZargotaDreadEncounter.create({root,world:()=>document.querySelector('#world'),progress,position:()=>position,moving:()=>moving,geometry:()=>({width:24,height:16}),paused:()=>paused,lock:on=>paused=on,dialogue:()=>{warnings++;paused=true;moving=false;return true;},music:()=>{},gain:()=>{},duck:()=>{},zoom:()=>{},defeat:()=>dead++});
   const tick=()=>{now+=101;callback?.(now);},advance=seconds=>{for(let i=0;i<seconds*10;i++)tick();};
   api.mount(cfg,'grove');const migrated=progress.grove.mode==='apparitions'&&!progress.grove.dead;
   let maxOpacity=0,jumps=0,unsafeJumps=0,visibleJumps=0,priorIndex=0,priorOpacity=0;const places=new Set();
   for(let i=0;i<3000;i++){
    tick();const el=root.querySelector('.zg-dread-world-creature'),q=progress.grove,opacity=+el.style.opacity;
    maxOpacity=Math.max(maxOpacity,opacity);places.add(q.index);
    if(q.index!==priorIndex){jumps++;if(priorOpacity!==0||opacity!==0)visibleJumps++;const p=cfg.apparitions.poses[q.index];if(Math.hypot((position.x-p.x)*.24,(position.y-p.y)*.16)<3.8)unsafeJumps++;}
    priorIndex=q.index;priorOpacity=opacity;
   }
   const idleDead=dead,idleWarnings=warnings;
   paused=true;const frozen=JSON.stringify(progress.grove);advance(60);const readingPaused=frozen===JSON.stringify(progress.grove);paused=false;
   // No relocation while the token is moving, even at the end of the gap.
   Object.assign(progress.grove,{index:0,phase:'gap',age:10});moving=true;advance(10);const waitsForStop=progress.grove.index===0;moving=false;
   // Passage view is safe and reflects this one real figure, never a duplicate.
   Object.assign(progress.grove,{index:0,phase:'hold',age:0});api.openLook();advance(120);
   const lookOpacity=+root.querySelector('.zg-dread-look-creature').style.opacity,lookSafe=dead===0;
   root.querySelector('.zg-dread-look button').click();
   Object.assign(progress.grove,{index:3,phase:'hold',age:0});api.openLook();const absentElsewhere=+root.querySelector('.zg-dread-look-creature').style.opacity===0;root.querySelector('.zg-dread-look button').click();
   // A one-cell diagonal uses board geometry, not raw percentages. Stop first.
   position={x:58,y:64};moving=true;tick();const warned=warnings===1&&paused&&dead===0;advance(60);const safeWhileReading=dead===0;paused=false;
   position={x:57,y:65};tick();const retreatSafe=dead===0;
   position={x:60,y:62};tick();const contactDead=dead===1&&progress.grove.dead;
   const noCustomThoughts=!root.querySelector('.zg-dread-thought');api.dispose();
   const cleanup=!root.querySelector('.zg-dread-world-creature,.zg-dread-look,.zg-dread-death,.zg-dread-vignette');
   // Saved pose on the new spawn is discarded before it can become visible.
   position={x:61,y:62};paused=false;progress.resume={mode:'apparitions',index:3,phase:'hold',age:0,hold:16,warned:true,dead:false};api.mount(cfg,'resume');
   const safeResume=progress.resume.phase==='gap'&&+root.querySelector('.zg-dread-world-creature').style.opacity===0;api.dispose();
   return {migrated,maxOpacity,jumps,unsafeJumps,visibleJumps,places:[...places],idleDead,idleWarnings,readingPaused,waitsForStop,lookOpacity,lookSafe,absentElsewhere,warned,safeWhileReading,retreatSafe,contactDead,noCustomThoughts,cleanup,safeResume};
  },cfg);
  assert(matrix.migrated&&matrix.readingPaused&&matrix.waitsForStop&&matrix.lookSafe&&matrix.absentElsewhere&&matrix.warned&&matrix.safeWhileReading&&matrix.retreatSafe&&matrix.contactDead&&matrix.noCustomThoughts&&matrix.cleanup&&matrix.safeResume,JSON.stringify(matrix));
  assert(matrix.maxOpacity<=.22201&&matrix.maxOpacity>0);assert.equal(matrix.lookOpacity,.12);assert.equal(matrix.idleDead,0);assert.equal(matrix.idleWarnings,0);assert.equal(matrix.visibleJumps,0);assert.equal(matrix.unsafeJumps,0);assert(matrix.jumps>8&&matrix.places.length>=4);
  console.log('PASS controller: five minutes idle, opacity cap, fully invisible safe relocations, saved-state migration, standard dialogue, proximity-only death',matrix);

  await page.route('http://127.0.0.1:17349/**',r=>r.abort());await page.goto('file://'+path.resolve('index.html'));await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});await page.clock.install();
  const tick=n=>page.clock.runFor(n),state=()=>page.evaluate(()=>ZargotaStoryPlayer.getState()),progress=async()=>(await state()).dreadProgress[SID];
  async function start(index=3){await page.evaluate(({ep,SID,index})=>{ZargotaStoryPlayer.stop();const e=structuredClone(ep);e.intro={enabled:false};e.testLocation=true;e.testDialogueId='';e.startSceneId=e.activeSceneId=SID;e.scene=e.scenes.find(s=>s.id===SID).scene;e.testPreparedState=ZargotaStoryRules.createState(e);e.testPreparedState.dreadProgress={[SID]:{mode:'apparitions',index,phase:'hold',age:0,hold:16,warned:false,dead:false}};ZargotaStoryPlayer.start(e);},{ep,SID,index});await tick(1000);}
  async function finish(){for(let i=0;i<8&&(await state()).nodeId;i++){await page.keyboard.press('s');await tick(300);}assert(!(await state()).nodeId);}
  async function walk(x,y,ms=3000){const b=await page.locator('[data-play-world]').boundingBox();await page.mouse.click(b.x+b.width*x/100,b.y+b.height*y/100);await tick(ms);}
  async function approach(){await walk(49,78);await walk(49,67);await walk(61,62);assert.equal((await state()).nodeId,'route-grove-warning-run');assert(await page.locator('.zg-story-dialogue:not([hidden])').isVisible());assert.equal(await page.locator('.zg-dread-thought').count(),0);}
  if(!process.argv.includes('--look-only')){
  await start();assert.equal(await page.locator('.zg-dread-fog-part').count(),6);await page.screenshot({path:out+'/01-faint-world.png'});await approach();
  const stopped=(await state()).position;await tick(20000);assert.deepEqual((await state()).position,stopped);assert(!(await state()).dead);await page.screenshot({path:out+'/02-standard-warning.png'});
  await finish();await walk(61,62);assert((await state()).dead);assert.equal((await state()).character.hp,0);const cursor=await page.locator('.zg-dread-death').evaluate(el=>({dialog:getComputedStyle(el).cursor,button:getComputedStyle(el.querySelector('button')).cursor}));assert.notEqual(cursor.dialog,'none');assert.equal(cursor.button,'pointer');await page.screenshot({path:out+'/03-proximity-death.png'});
  await page.locator('.zg-dread-death button').click();assert.equal(await page.locator('.zg-story-player.open').count(),0);
  console.log('PASS full player: physical waypoint clicks, standard warning stops walking/reading, renewed approach kills, cursor and exit');

  await start();await approach();await finish();await walk(49,67);await walk(49,78);await page.locator('[data-zone-id=route-grove-reeds-passage]').click();await tick(10000);assert.equal((await state()).sceneId,ep.scenes.find(s=>s.id===SID).scene.story.zones.find(z=>z.id==='route-grove-reeds-passage').sceneId);assert(!(await state()).dead);assert.equal(await page.locator('.zg-dread-world-creature').count(),0);
  console.log('PASS retreat through actual passage after warning');

  await start(0);await page.locator('[data-token-id=route-point-cloth]').click();await tick(18000);assert.equal((await state()).nodeId,'route-grove-cloth');const frozen=JSON.stringify(await progress());await tick(10000);assert.equal(JSON.stringify(await progress()),frozen);await finish();console.log('PASS original inspection retained and encounter pauses during reading');

  }
  await start(0);await page.locator('[data-token-id=route-point-trunk]').click({force:true});await tick(12000);
  if((await state()).nodeId){await finish();await page.locator('[data-token-id=route-point-trunk]').click({force:true});await tick(12000);}
  await page.screenshot({path:out+'/look-diagnostic.png'});console.log('look diagnostic',JSON.stringify({position:(await state()).position,node:(await state()).nodeId,dead:(await state()).dead}));
  assert(await page.locator('.zg-dread-look[open]').isVisible());assert.equal(await page.locator('.zg-dread-look .zg-dread-fog-part').count(),6);await page.screenshot({path:out+'/04-faint-passage.png'});await tick(10000);assert(!(await state()).dead);await page.keyboard.press('Escape');assert.equal(await page.locator('.zg-dread-look').count(),0);
  await page.setViewportSize({width:390,height:844});await page.locator('[data-token-id=route-point-trunk]').click({force:true});await tick(2000);assert(await page.locator('.zg-dread-look[open]').isVisible());const exitBox=await page.locator('.zg-dread-look button').boundingBox();assert(exitBox.x>=0&&exitBox.x+exitBox.width<=390&&exitBox.y+exitBox.height<=844);await page.screenshot({path:out+'/05-mobile-passage.png'});
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.zg-dread-fog-part').evaluateAll(es=>es.flatMap(e=>e.getAnimations()).length),0);assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/validation.json',JSON.stringify({passed:true,matrix,standardDialogue:!process.argv.includes('--look-only'),realMovementContactDeath:!process.argv.includes('--look-only'),passage:true,mobile:true,errors},null,2));console.log('PASS corridor, mobile, reduced motion and no runtime errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
