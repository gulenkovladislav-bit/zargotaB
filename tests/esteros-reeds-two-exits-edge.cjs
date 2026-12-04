const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {chromium}=require('playwright');
const out=path.resolve('output/reeds-two-exits-review');
const episode=JSON.parse(fs.readFileSync(process.argv[2]||out+'/after.exchange.json')).episode;
const REEDS='scene-esteros-route-reeds',GROVE='scene-esteros-route-whisper-wood',VILLAGE='scene-esteros-route-village-path';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',args:['--mute-audio']});
 try{
  const page=await browser.newPage({viewport:{width:1500,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('http://127.0.0.1:17349/**',r=>r.abort());
  await page.addInitScript(()=>localStorage.setItem('zargota_ui_locale_v1','uk'));
  await page.goto('file://'+path.resolve('index.html'));
  await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});
  await page.clock.install();await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+100));
  const tick=ms=>page.clock.runFor(ms),state=()=>page.evaluate(()=>ZargotaStoryPlayer.getState());
  async function start(pos,awake=false){
   await page.evaluate(({episode,pos,awake,REEDS})=>{
    ZargotaStoryPlayer.stop();const e=structuredClone(episode);e.intro={enabled:false};e.testLocation=true;e.testDialogueId='';
    e.startSceneId=e.activeSceneId=REEDS;e.scene=e.scenes.find(s=>s.id===REEDS).scene;
    Object.assign(e.scene.story,{spawnX:pos.x,spawnY:pos.y});e.testPreparedState=ZargotaStoryRules.createState(e);
    e.testPreparedState.character.hp=10;if(awake)e.testPreparedState.flags['route-lurker-awake']=true;
    ZargotaStoryPlayer.start(e);
   },{episode,pos,awake,REEDS});await tick(1600);
  }
  async function finish(){for(let i=0;i<12&&(await state()).nodeId;i++){await tick(2200);await page.keyboard.press('Space');await tick(100);}assert(!(await state()).nodeId);}
  async function walk(x,y,ms=5000){const b=await page.locator('[data-play-world]').boundingBox();await page.mouse.click(b.x+b.width*x/100,b.y+b.height*y/100);await tick(ms);}
  const leftId='route-reeds-grove-left-passage',northId='route-reeds-grove-passage';
  await start({x:42,y:45});
  await walk(34,36);await walk(28,31);
  assert.equal((await state()).nodeId,'route-reeds-passage-notice','left branch gives the original warning before discovery');
  await finish();assert((await state()).flags['route-grove-known']);assert((await state()).flags['route-grove-noticed']);
  assert(await page.locator('[data-zone-id="'+leftId+'"]').isVisible());
  assert(await page.locator('[data-zone-id="'+northId+'"]').isVisible());
  await page.screenshot({path:out+'/01-two-paths.png'});
  await page.locator('[data-zone-id="'+leftId+'"]').click();await tick(14000);
  assert.equal((await state()).sceneId,GROVE,'left marker follows the bend into the same grove');
  assert.equal((await state()).nodeId,'route-grove-arrive');await finish();
  console.log('PASS quiet left discovery, shared warning, both markers and left passage');
  const results=[];
  for(const direction of ['left','north']){
   await start({x:55,y:50},true);assert.equal((await state()).nodeId,'route-reeds-road-blocked');await finish();
   assert(await page.locator('.zg-story-bag-button').isDisabled());
   if(direction==='left'){
    await walk(43,46);await walk(34,36);await finish();
    await page.locator('[data-zone-id="'+leftId+'"]').click();
   }else{
    await walk(52,30);await finish();await page.locator('[data-zone-id="'+northId+'"]').click();
   }
   await tick(16000);if((await state()).sceneId===REEDS&&(await state()).nodeId){await finish();await page.locator('[data-zone-id="'+(direction==='left'?leftId:northId)+'"]').click();await tick(14000);}
   const arrived=await state();assert.equal(arrived.sceneId,GROVE,direction+' escape');assert(!arrived.dead);assert(arrived.flags['route-lurker-fled-grove']);
   assert.equal(arrived.nodeId,'route-lurker-risk');assert(await page.locator('.zg-story-bag-button').isEnabled());
   assert.equal(await page.locator('.is-ambush-creature,.zg-reeds-token-injury,.zg-snake-bite-vignette').count(),0);
   await finish();await page.screenshot({path:out+'/02-grove-'+direction+'.png'});
   // Returning along the visible retreat now continues to the road, never the ambush.
   await page.locator('[data-zone-id="route-grove-reeds-passage"]').click();await tick(6500);
   const onward=await state();assert.equal(onward.sceneId,VILLAGE);assert.equal(onward.nodeId,'route-village-martyuk-arrival');
   assert.equal(onward.character.hp,arrived.character.hp);assert(!onward.dead);
   assert.equal(await page.locator('.zg-dread-world-creature,.zg-dread-look,.zg-dread-vignette,.zg-ambush-shadow').count(),0);
   assert(await page.locator('.zg-story-bag-button').isEnabled());await page.screenshot({path:out+'/03-martyuk-'+direction+'.png'});
   results.push({direction,hp:onward.character.hp,destination:onward.sceneId,node:onward.nodeId});
   console.log('PASS ambush escape and onward Martyuk arrival:',direction);
  }
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/validation.json',JSON.stringify({passed:true,results,errors},null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
