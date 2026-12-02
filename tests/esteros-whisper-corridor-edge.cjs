const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const out=path.resolve('output/whisper-corridor-review'),ep=JSON.parse(fs.readFileSync(out+'/after.exchange.json')).episode,SID='scene-esteros-route-whisper-wood';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',args:['--autoplay-policy=no-user-gesture-required']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('http://127.0.0.1:17349/**',r=>r.abort());await page.goto('file://'+path.resolve('index.html'));await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});await page.clock.install();
  const tick=n=>page.clock.runFor(n),state=()=>page.evaluate(()=>ZargotaStoryPlayer.getState()),progress=async()=>(await state()).dreadProgress[SID];
  async function start(saved){await page.evaluate(({ep,SID,saved})=>{ZargotaStoryPlayer.stop();const e=structuredClone(ep);e.intro={enabled:false};e.testLocation=true;e.testDialogueId='';e.startSceneId=e.activeSceneId=SID;e.scene=e.scenes.find(s=>s.id===SID).scene;e.testPreparedState=ZargotaStoryRules.createState(e);if(saved)e.testPreparedState.dreadProgress={[SID]:saved};ZargotaStoryPlayer.start(e);},{ep,SID,saved});await tick(1000);}
  async function finish(){for(let i=0;i<8&&(await state()).nodeId;i++){await page.keyboard.press('s');await tick(300);}assert(!(await state()).nodeId);}
  await start({mode:'contact',stage:3,met:true,pendingDeath:true,age:100,dead:false});
  assert((await progress()).seconds<2);assert(!(await progress()).pendingDeath);assert(!(await state()).dead);
  assert.equal(await page.locator('.zg-dread-fog-part').count(),6);assert.equal(await page.locator('button.zg-dread-fog').count(),0);
  await tick(17000);assert(!(await state()).nodeId,'no automatic answer dialogue');assert.equal((await progress()).warnings,1);
  await page.screenshot({path:out+'/01-world-warning.png'});
  console.log('PASS migration, fog layers, automatic world approach and first warning without answers');

  await start();await page.locator('[data-token-id=route-point-cloth]').click();await tick(18000);assert.equal((await state()).nodeId,'route-grove-cloth');
  const paused=(await progress()).seconds;await tick(60000);assert.equal((await progress()).seconds,paused);assert(!(await state()).dead);await finish();
  console.log('PASS authored inspection and safe reading');

  await start();await page.locator('[data-token-id=route-point-trunk]').click({force:true});await tick(28000);assert(await page.locator('.zg-dread-look[open]').isVisible());
  assert.equal(await page.locator('.zg-dread-look .zg-dread-fog-part').count(),6);await page.screenshot({path:out+'/02-corridor.png'});
  await tick(24000);assert.equal((await progress()).warnings,2);assert(!(await state()).dead);await page.screenshot({path:out+'/03-last-warning.png'});
  const beforeClose=(await progress()).seconds;await page.keyboard.press('Escape');assert.equal(await page.locator('.zg-dread-look').count(),0);const afterClose=(await progress()).seconds;assert(afterClose>=beforeClose&&afterClose-beforeClose<.15,'closing the view preserves the shared clock');
  await page.locator('[data-zone-id=route-grove-reeds-passage]').click();await tick(24000);assert.equal((await state()).sceneId,'scene-esteros-route-reeds');assert(!(await state()).dead);assert.equal(await page.locator('.has-corridor-dread,.zg-dread-world-creature').count(),0);
  console.log('PASS shared corridor/world clock; retreat from deep grove after second warning at authored movement speed');

  await start();await tick(74000);assert((await state()).dead);assert.equal((await state()).character.hp,0);assert.equal((await progress()).warnings,2);
  const cursor=await page.locator('.zg-dread-death').evaluate(el=>({dialog:getComputedStyle(el).cursor,button:getComputedStyle(el.querySelector('button')).cursor}));assert.notEqual(cursor.dialog,'none');assert.equal(cursor.button,'pointer');await page.screenshot({path:out+'/04-death.png'});
  await page.locator('.zg-dread-death button').click();assert.equal(await page.locator('.zg-story-player.open').count(),0);console.log('PASS death after both warnings, visible cursor styles and exit');

  await page.setViewportSize({width:390,height:844});await start();await page.locator('[data-token-id=route-point-trunk]').click({force:true});await tick(28000);assert(await page.locator('.zg-dread-look[open]').isVisible());
  const exitBox=await page.locator('.zg-dread-look button').boundingBox();assert(exitBox.x>=0&&exitBox.x+exitBox.width<=390&&exitBox.y+exitBox.height<=844);await page.screenshot({path:out+'/05-mobile-corridor.png'});
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.zg-dread-fog-part').evaluateAll(es=>es.flatMap(e=>e.getAnimations()).length),0);
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/validation.json',JSON.stringify({passed:true,oldSaveMigration:true,sharedClock:true,readingPaused:true,escapeAfterSecondWarning:true,cursor,mobile:true,errors},null,2));console.log('PASS mobile corridor, reduced motion, no runtime errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
