const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const out=path.resolve('output/reeds-play-review');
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
  async function reveal(){await choice('Подивитися на воду');assert.equal((await state()).nodeId,'route-lurker');assert(await page.locator('.zg-story-inspection').isVisible());
   assert.equal(await page.locator('.zg-story-answers .is-choice').count(),0);await next();await next();assert.equal(await page.locator('.zg-story-answers .is-choice').count(),2);}

  if(!process.env.MOBILE_ONLY){
  await start();assert.equal((await state()).nodeId,'route-reeds-passage-notice');
  const initial=await line(),hp=(await state()).character.hp;
  await advance(20000);assert.equal(await line(),initial);assert.equal((await state()).character.hp,hp);
  await page.screenshot({path:path.join(out,'01-discovery.png')});await next();await next();
  assert((await state()).flags['route-grove-noticed']);assert(await page.locator('[data-zone-id="route-reeds-grove-passage"]').isVisible());
  await walk(58,52);assert.equal((await state()).nodeId,null,'the dry junction must not trigger the creature');await walk(65,56);assert.equal((await state()).nodeId,'route-reeds-noise');await advance(20000);assert.equal((await state()).nodeId,'route-reeds-noise');
  await page.screenshot({path:path.join(out,'02-noise.png')});await reveal();
  await page.screenshot({path:path.join(out,'03-choice.png')});
  await page.keyboard.press('ArrowLeft');await advance(5000);assert.equal(await page.locator('.zg-story-answers .is-choice').count(),0);await next();
  await choice('Відступити стежкою');
  assert.equal((await state()).nodeId,'route-lurker-back');assert.equal((await state()).sceneId,reeds);
  assert.deepEqual((await state()).position,{x:51,y:72});assert.equal((await state()).character.hp,hp);
  await next();await next();await walk(58,52);await advance(10000);assert.equal((await state()).nodeId,null);
  console.log('PASS shore-only encounter and normal dialogue, manual reading, back navigation, retreat, no repeated ambush or damage');

  await start({x:65,y:56},{'route-grove-known':true,'route-grove-noticed':true});await reveal();
  await choice('Бігти до гаю');assert.equal((await state()).sceneId,grove);assert.equal((await state()).nodeId,'route-lurker-risk');
  assert.deepEqual((await state()).position,{x:50,y:86});
  const seconds=(await state()).dreadProgress[grove].seconds;await advance(20000);assert.equal((await state()).dreadProgress[grove].seconds,seconds);
  await page.screenshot({path:path.join(out,'04-grove.png')});await next();await next();await next();
  assert((await state()).dreadProgress[grove].seconds>seconds,'normal grove timing resumes after reading without a special delay');
  assert.equal(await page.locator('[data-zone-id=route-grove-reeds-passage] img').getAttribute('src'),'images/vtt-actions/cursors/story-travel-gold-v1.png');await gate('route-grove-reeds-passage');assert.equal((await state()).sceneId,reeds);assert.equal((await state()).nodeId,'route-reeds-return-after');
  await page.screenshot({path:path.join(out,'05-return.png')});await next();await next();
  assert.equal(await page.locator('.zg-reeds-thought,.zg-reeds-beast,.zg-dread-burst').count(),0);
  assert.equal((await state()).character.hp,hp);console.log('PASS flee, grove reading pauses existing threat, return explains absence');

  await start({x:49,y:14},{'route-grove-known':true,'route-grove-noticed':true});await gate('route-reeds-grove-passage');
  assert.equal((await state()).nodeId,'route-grove-arrive');assert(!(await state()).flags['route-lurker-met']);await next();await next();
  assert.equal(await page.locator('[data-zone-id=route-grove-reeds-passage] img').getAttribute('src'),'images/vtt-actions/cursors/story-travel-gold-v1.png');await gate('route-grove-reeds-passage');assert.equal((await state()).nodeId,'route-reeds-return');
  assert(!(await state()).flags['route-lurker-met']);console.log('PASS peaceful grove visit has no invented chase or monster recollection');

  }
  await start({x:58,y:62},{'route-grove-known':true,'route-grove-noticed':true});
  await page.locator('[data-token-id="route-point-pool"]').click();await advance(5000);
  assert.equal((await state()).nodeId,'route-reeds-noise');assert(!(await state()).visited.includes('route-reeds-water'));
  console.log('PASS clicking water starts one encounter without the obsolete quiet-water conversation');
  await page.setViewportSize({width:390,height:844});await start({x:65,y:56},{'route-grove-known':true,'route-grove-noticed':true});await reveal();
  await page.screenshot({path:path.join(out,'06-mobile.png')});
  for(const b of await page.locator('.zg-story-answers .is-choice').all()){const r=await b.boundingBox();assert(r.x>=0&&r.x+r.width<=391&&r.y>=0&&r.y+r.height<=845);}
  assert.equal(await page.locator('.zg-grass-response').count(),0);assert.deepEqual(errors,[]);
  await page.evaluate(()=>ZargotaStoryPlayer.stop());
  fs.writeFileSync(path.join(out,process.env.MOBILE_ONLY?'mobile-validation.json':'validation.json'),JSON.stringify({passed:true,errors},null,2));
  console.log('PASS mobile choices, no reactive grass, no runtime errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
