const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const out=path.resolve('output/reeds-token-review');
const episode=JSON.parse(fs.readFileSync(path.join(out,'after.exchange.json'))).episode;
const reeds='scene-esteros-route-reeds',grove='scene-esteros-route-whisper-wood';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
 try {
  const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
  await page.route('http://127.0.0.1:17349/**',r=>r.abort());
  await page.addInitScript(()=>localStorage.setItem('zargota_ui_locale_v1','uk'));
  await page.goto('file://'+path.resolve('index.html'));
  await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});
  await page.clock.install();
  const advance=ms=>page.clock.runFor(ms);
  const state=()=>page.evaluate(()=>ZargotaStoryPlayer.getState());
  const line=()=>page.locator('.zg-story-line').innerText();
  async function start(pos={x:51,y:62},flags={},sceneId=reeds){
   await page.evaluate(({episode,pos,flags,sceneId})=>{
    ZargotaStoryPlayer.stop();const e=structuredClone(episode);
    e.intro={enabled:false};e.testLocation=true;e.startSceneId=e.activeSceneId=sceneId;
    e.scene=e.scenes.find(s=>s.id===sceneId).scene;e.scene.story.spawnX=pos.x;e.scene.story.spawnY=pos.y;
    ZargotaStoryPlayer.start(e);const s=ZargotaStoryPlayer.getState();ZargotaStoryPlayer.stop();
    Object.assign(s.flags,flags);e.testPreparedState=s;ZargotaStoryPlayer.start(e);
   },{episode,pos,flags,sceneId});await advance(5000);
  }
  async function next(){await page.keyboard.press('Space');await advance(5000);}
  async function choice(text){await page.locator('.zg-story-answers button').filter({hasText:text}).click();await advance(5000);}
  async function walk(x,y){const b=await page.locator('[data-play-world]').boundingBox();await page.mouse.click(b.x+b.width*x/100,b.y+b.height*y/100);await advance(5000);}
  async function gate(id){const b=await page.locator('[data-zone-id="'+id+'"]').boundingBox();assert(b);await page.mouse.click(b.x+b.width/2,b.y+b.height/2);await advance(5000);}
  const progress=async()=>(await state()).tokenAmbushProgress[reeds];
  async function waitPhase(phase){for(let i=0;i<100;i++){if((await progress()).phase===phase)return;await advance(100);}throw Error('No phase '+phase+': '+JSON.stringify(await progress()));}
  if(!process.env.RETURN_ONLY){
  await start({x:50,y:89});
  assert.equal(await page.locator('.zg-ambush-location').count(),0);
  assert.equal((await progress()).phase,'dormant');
  await page.screenshot({path:path.join(out,'01-entry.png')});
  await start({x:65,y:56},{'route-grove-known':true,'route-grove-noticed':true});
  assert.equal((await state()).nodeId,'route-reeds-noise');
  assert.equal(await page.locator('.zg-story-answers .is-choice').count(),0);
  await advance(10000);assert.equal((await progress()).phase,'dormant','reading must pause the reveal');
  await next();await waitPhase('crouch');
  assert.equal((await state()).nodeId,null);
  assert(await page.locator('[data-token-id=route-lurker-token]').isVisible());
  assert.equal(await page.locator('.zg-story-inspection:not([hidden])').count(),0);
  const first=await progress();await page.screenshot({path:path.join(out,'02-crouch.png')});
  await waitPhase('jump');const fixed=(await progress()).target;await advance(250);
  const jumping=await progress();assert.deepEqual(jumping.target,fixed);
  assert.notDeepEqual(jumping.pos,first.pos,'token moves across the board');
  await page.screenshot({path:path.join(out,'03-jump.png')});
  await advance(7000);const later=await progress();assert(later.hops>=2,JSON.stringify(later));
  assert.equal((await state()).character.hp,10);
  console.log('PASS native scene token, multiple hops, fixed landing, no modal choice or damage');

  // A body actually blocks a crossing, but movement away from contact stays possible.
  assert(await page.evaluate(()=>ZargotaTokenAmbush.crosses({x:40,y:50},{x:60,y:50},{x:50,y:50},84,1536,1024)));
  assert.equal(await page.evaluate(()=>ZargotaTokenAmbush.crosses({x:51,y:50},{x:60,y:50},{x:50,y:50},84,1536,1024)),false);
  await start({x:53,y:60},{'route-grove-known':true,'route-grove-noticed':true,'route-lurker-awake':true});
  await waitPhase('crouch');
  await page.locator('.zg-play-settings summary').click();const beforePause=await progress();await advance(9000);
  assert.deepEqual(await progress(),beforePause);await page.locator('.zg-play-settings summary').click();
  await advance(1000);assert.notDeepEqual(await progress(),beforePause);
  // Straight south is an authored, open retreat; the token cannot seal the whole map.
  await walk(50,82);await advance(3500);
  assert((await state()).position.y>76,JSON.stringify(await state()));
  assert((await state()).flags['route-lurker-retreated']);assert.equal((await progress()).phase,'guard');
  assert(await page.locator('[data-token-id=route-lurker-token]').isVisible());
  await page.screenshot({path:path.join(out,'04-retreat.png')});
  console.log('PASS pause, retreat by actual movement, persistent creature at bank');

  }
  await start({x:49,y:14},{'route-grove-known':true,'route-grove-noticed':true,'route-lurker-met':true});
  await gate('route-reeds-grove-passage');assert.equal((await state()).sceneId,grove);
  assert.equal(await page.locator('.zg-ambush-location,.zg-ambush-shadow,.zg-ambush-landing').count(),0);
  await next();await next();await gate('route-grove-reeds-passage');
  assert.equal((await state()).sceneId,reeds);assert.equal((await state()).nodeId,'route-reeds-return-after');
  assert(await page.locator('[data-token-id=route-lurker-token]').isVisible());
  await next();await walk(52,45);await advance(5000);assert((await progress()).hops>0,'return to the bank remains dangerous');
  console.log('PASS scene cleanup, return keeps the same creature, renewed interception');

  await page.setViewportSize({width:390,height:844});
  await start({x:57,y:62},{'route-grove-known':true,'route-grove-noticed':true,'route-lurker-awake':true});
  await waitPhase('crouch');await page.screenshot({path:path.join(out,'05-mobile.png')});
  assert.equal(await page.locator('.zg-ambush-location').count(),0);
  assert.equal(await page.locator('.zg-story-answers .is-choice').count(),0);assert.deepEqual(errors,[]);
  await page.keyboard.press('Escape');await advance(500);
  assert.equal(await page.locator('.zg-ambush-location,.zg-ambush-shadow').count(),0);
  fs.writeFileSync(path.join(out,'validation.json'),JSON.stringify({passed:true,errors},null,2));
  console.log('PASS mobile, Escape cleanup, no runtime errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
