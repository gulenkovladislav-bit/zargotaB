'use strict';
// Isolated Edge walkthrough. It never connects to the live editor exchange.
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const out=path.resolve('output/grove-watch-review');fs.mkdirSync(out,{recursive:true});
const episode=JSON.parse(fs.readFileSync(process.argv[2]||out+'/candidate.exchange.json')).episode;
const oldEpisode=JSON.parse(fs.readFileSync('output/reeds-grab-rest-review/immediate-readback.exchange.json')).episode;
const REEDS='scene-esteros-route-reeds',GROVE='scene-esteros-route-whisper-wood',VILLAGE='scene-esteros-route-village-path';
const grove=episode.scenes.find(s=>s.id===GROVE).scene;
const whisperSound=grove.story.dreadEncounter.sound;
const oldGrove=oldEpisode.scenes.find(s=>s.id===GROVE).scene;

(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',args:['--mute-audio','--autoplay-policy=no-user-gesture-required']});
 try{
  const page=await browser.newPage({viewport:{width:1500,height:950}}),errors=[];
  page.setDefaultTimeout(6000);page.on('pageerror',e=>errors.push(e.message));
  await page.route('http://127.0.0.1:17349/**',r=>r.abort());
  await page.addInitScript(()=>{
   localStorage.setItem('zargota_ui_locale_v1','uk');window.testAudio=[];
   const Native=window.Audio;window.Audio=class extends Native{constructor(src){super(src);testAudio.push(this);this.testPlays=0;this.testSource=src;const play=this.play;this.play=function(){this.testPlays++;return play.call(this);};}};
  });
  await page.goto('file://'+path.resolve('index.html'));
  await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});
  await page.clock.install({time:new Date('2026-11-15T12:00:00Z')});await page.clock.pauseAt(new Date('2026-11-15T12:01:00Z'));
  const tick=ms=>page.clock.runFor(ms),state=()=>page.evaluate(()=>ZargotaStoryPlayer.getState());
  const progress=async()=>(await state()).tokenAmbushProgress?.[REEDS];
  const until=async(predicate,label,max=300)=>{for(let i=0;i<max;i++){if(await predicate())return;await tick(100);}throw Error('Timed out: '+label+' '+JSON.stringify(await state()).slice(0,1800));};
  async function start(scene=REEDS,stale=false){
   await page.evaluate(({episode,oldGrove,scene,REEDS,GROVE,stale})=>{
    ZargotaStoryPlayer.stop();const e=structuredClone(episode);e.intro={enabled:false};e.testLocation=true;e.testDialogueId='';e.startSceneId=e.activeSceneId=scene;e.scene=e.scenes.find(s=>s.id===scene).scene;
    if(scene===REEDS)Object.assign(e.scene.story,{spawnX:55,spawnY:50});
    e.testPreparedState=ZargotaStoryRules.createState(e);e.testPreparedState.flags['food-planned']=true;e.testPreparedState.completedDialogues={'esteros-map-memory':true};e.testPreparedState.visitedScenes={[REEDS]:true};
    if(scene===REEDS)e.testPreparedState.flags['route-lurker-awake']=true;e.testPreparedState.character.hp=10;
    if(stale)e.testPreparedState.sceneSnapshots={[GROVE]:structuredClone(oldGrove)};
    ZargotaStoryPlayer.start(e);
   },{episode,oldGrove,scene,REEDS,GROVE,stale});await tick(1300);
  }
  async function finish(){for(let i=0;i<12&&(await state()).nodeId;i++){await tick(2200);await page.keyboard.press('Space');await tick(100);}assert(!(await state()).nodeId,'ordinary dialogue ends');}
  async function release(){assert.equal((await progress()).phase,'grab');for(let i=0;i<6;i++){if(i%2)await page.keyboard.press('Space');else await page.locator('.zg-ambush-struggle-button').click();await tick(160);}assert.equal(await page.locator('.zg-ambush-struggle').count(),0);if((await state()).nodeId)await finish();}
  async function walk(x,y){const b=await page.locator('[data-play-world]').boundingBox();await page.mouse.click(b.x+b.width*x/100,b.y+b.height*y/100);}
  async function escape(){
   await until(async()=>(await progress()).phase==='grab','opening grab');await release();let attempts=0;
   while((await state()).sceneId===REEDS&&attempts++<7){
    if((await progress()).phase==='grab')await release();
    await page.locator('[data-zone-id="route-reeds-grove-left-passage"]').click({force:true});
    for(let i=0;i<100&&(await state()).sceneId===REEDS&&(await progress()).phase!=='grab';i++)await tick(100);
    if((await state()).nodeId&&(await state()).sceneId===REEDS)await finish();
   }
   assert.equal((await state()).sceneId,GROVE,'physical escape reaches grove');return attempts;
  }
  const audioState=()=>page.evaluate(()=>testAudio.map((a,index)=>({index,src:a.testSource,plays:a.testPlays,paused:a.paused,loop:a.loop,volume:a.volume,time:a.currentTime,duration:a.duration,ready:a.readyState,rate:a.playbackRate})));
  const heartbeat=async()=>(await audioState()).filter(a=>/heartbeat/.test(a.src||'')&&a.plays>0);
  const whispers=async()=>(await audioState()).filter(a=>a.src===whisperSound&&a.plays>0);
  async function earlyLook(){
   await start(GROVE);await finish();
   await page.locator('[data-play-world] [data-token-id="route-point-trunk"]').click();
   await until(async()=>await page.locator('.zg-dread-look.is-grove-watch').count()===1,'early passage view',220);
   assert((await state()).dreadProgress[GROVE].age<22,'early view opens during quiet');
   await tick(32000);
   assert((await whispers()).some(a=>!a.paused&&a.volume>0),'whisper arrives while observing');
   await page.locator('.zg-dread-look.is-grove-watch').getByRole('button',{name:'Відійти',exact:true}).click();await tick(200);
   assert.equal((await state()).nodeId,'route-grove-listen','after hearing whispers the reaction does not falsely describe silence');
   const during=(await whispers()).at(-1);assert(during&&!during.paused&&during.volume>0,'reading does not abruptly mute the heard whisper');
   await new Promise(r=>setTimeout(r,400));const played=(await whispers()).at(-1);
   assert(played.ready>=2&&Number.isFinite(played.duration)&&Math.abs(played.time-during.time)>.01,'whisper file is decoded and actually playing during the reaction');
   await finish();await page.evaluate(()=>ZargotaStoryPlayer.stop());
   assert.equal((await whispers()).filter(a=>!a.paused).length,0);
   console.log('PASS early look, delayed whisper and causal reaction after closing');
  }
  if(process.env.GROVE_EARLY_ONLY==='1'){
   await earlyLook();assert.deepEqual(errors,[]);fs.writeFileSync(out+'/early-look-validation.json',JSON.stringify({passed:true,errors},null,2));return;
  }
  if(process.env.GROVE_POI_ONLY==='1'||process.env.GROVE_WIDE_ONLY==='1'){
   const notes=grove.tokens.filter(t=>t.type==='note'&&t.visible!==false&&t.enabled!==false&&t.markerVisible!==false&&!t.unmarkedLook&&!t.image);
   assert.equal(notes.length,9,'nine authored observation points plus a separate hidden passage');
   const passage=grove.tokens.find(t=>t.id==='route-point-trunk');
   const hiddenPassage=page.locator('[data-play-world] [data-token-id="route-point-trunk"]');
   const questionCount=()=>page.locator('[data-play-world] .zg-story-play-token:not([hidden]) .zg-story-interaction:visible').filter({hasText:'?'}).count();
   const visibleNotes=()=>page.locator('[data-play-world] .zg-story-play-token.is-hotspot:not([hidden])').count();
   async function openPoint(token,look=false){
    const locator=page.locator('[data-play-world] [data-token-id="'+token.id+'"]');
    if((await state()).nodeId)await finish();
    await locator.click();
    for(let i=0;i<400;i++){
     if(look&&await page.locator('.zg-dread-look.is-grove-watch').count())return;
     const s=await state();if(!look&&s.nodeId===token.entryId)return;
     if(s.nodeId){await finish();await locator.click();}
     await tick(100);
    }
    throw Error('Point cannot be approached: '+token.id+' '+JSON.stringify((await state()).position));
   }
   async function widePassage(){
    await page.setViewportSize({width:3420,height:1750});await start(GROVE);await finish();
    assert.equal(await questionCount(),9,'fresh wide-screen preview still exposes nine observations');
    const spawnBox=await hiddenPassage.boundingBox();
    await page.screenshot({path:out+'/06-wide-spawn.png'});
    await openPoint(notes.find(t=>t.id==='route-point-board'));await finish();
    const afterWalkBox=await hiddenPassage.boundingBox();
    // Existing cover framing is intentionally unchanged. W pans toward the upper passage.
    await page.keyboard.down('w');await tick(1200);await page.keyboard.up('w');await tick(400);
    if((await state()).nodeId)await finish();
    const pannedBox=await hiddenPassage.boundingBox();
    assert(pannedBox&&pannedBox.x+pannedBox.width>0&&pannedBox.x<3420&&pannedBox.y+pannedBox.height>0&&pannedBox.y<1750,'existing camera pan reveals the tunnel '+JSON.stringify(pannedBox));
    await hiddenPassage.hover();await page.screenshot({path:out+'/07-wide-hidden-passage-hover.png'});
    assert.equal(await hiddenPassage.locator('.zg-story-interaction').count(),0,'hovering the wide-screen passage adds no question marker');
    await openPoint(passage,true);
    assert.equal(await page.locator('.zg-dread-look.is-grove-watch').count(),1,'wide-screen passage opens through an ordinary click after camera pan');
    await page.evaluate(()=>ZargotaStoryPlayer.stop());
    return {spawnBox,afterWalkBox,pannedBox};
   }
   if(process.env.GROVE_WIDE_ONLY==='1'){
    const wide=await widePassage();assert.deepEqual(errors,[]);
    fs.writeFileSync(out+'/wide-passage-validation.json',JSON.stringify({passed:true,wide,errors},null,2));
    console.log('PASS wide-screen approach, existing W camera pan and hidden passage click');return;
   }
   // Enter through the actual reeds escape with the old disabled landmark snapshot.
   await start(REEDS,true);const attempts=await escape();
   await until(async()=>(await state()).nodeId==='route-lurker-risk','arrival dialogue before landmark walkthrough',40);await finish();await tick(500);
   assert.equal(await questionCount(),9,'old saved grove receives all nine visible questions');
   assert.equal(await visibleNotes(),10,'hidden passage stays an interactive note');
   assert(await hiddenPassage.isVisible(),'invisible passage retains a real click region');
   assert.equal(await hiddenPassage.locator('.zg-story-interaction').count(),0,'passage has no question mark');
   assert.equal(await hiddenPassage.evaluate(el=>getComputedStyle(el).borderTopWidth),'0px','passage has no visible frame');
   assert.equal(await page.locator('[data-token-id^="worm-point-route-whisper-wood"]:visible').count(),0,'rejected digging remains disabled');
   await page.screenshot({path:out+'/04-nine-observations.png'});
   const observations=[];
   // Visit ground points before climbing toward the tunnel, then loop to the banks.
   const order=['route-point-grove-stone','route-point-grove-leaves','route-point-grove-fallen-root','route-point-cloth','route-point-board','route-point-grove-roots','route-point-grove-reeds','route-point-trap','route-point-grove-water'];
   for(let i=0;i<order.length;i++){
    const token=notes.find(t=>t.id===order[i]);assert(token,'expected point '+order[i]);
    const before=(await state()).position;
    await openPoint(token);
    assert.equal(await questionCount(),9-i,'question remains while its observation is being read');
    const at=(await state()).position;
    await finish();await tick(200);
    assert((await state()).completedDialogues[token.entryId],'ordinary conversation completes '+token.id);
    assert.equal(await questionCount(),8-i,'completed question disappears '+token.id);
    assert.equal(await page.locator('[data-play-world] [data-token-id="'+token.id+'"] .zg-story-interaction').count(),0,'completed point loses its question child');
    observations.push({id:token.id,before,at,questions:8-i});
    console.log('PASS observation '+token.id+' and question removal');
   }
   await page.screenshot({path:out+'/05-observations-complete.png'});
   await openPoint(passage,true);await tick(1200);
   const firstWatch=(await state()).dreadProgress[GROVE].watched;
   await page.locator('.zg-dread-look.is-grove-watch').getByRole('button',{name:'Відійти',exact:true}).click();await tick(200);if((await state()).nodeId)await finish();
   await openPoint(passage,true);
   assert((await state()).dreadProgress[GROVE].watched>=firstWatch,'unmarked passage reopens without resetting the approach');
   await page.locator('.zg-dread-look.is-grove-watch').getByRole('button',{name:'Відійти',exact:true}).click();await tick(200);if((await state()).nodeId)await finish();
   assert.equal(await questionCount(),0,'redraws do not restore completed markers');
   const completedState=await state();
   await page.evaluate(({episode,completedState,GROVE})=>{
    ZargotaStoryPlayer.stop();const e=structuredClone(episode);e.intro={enabled:false};e.testLocation=true;e.testDialogueId='';e.startSceneId=e.activeSceneId=GROVE;e.scene=e.scenes.find(s=>s.id===GROVE).scene;e.testPreparedState=completedState;ZargotaStoryPlayer.start(e);
   },{episode,completedState,GROVE});await tick(1500);
   assert.equal(await questionCount(),0,'saved completion keeps questions absent after a player restart');
   // User's wider screen must keep the hidden tunnel clickable without changing the camera.
   const wide=await widePassage();
   assert.deepEqual(errors,[]);
   fs.writeFileSync(out+'/poi-validation.json',JSON.stringify({passed:true,attempts,observations,wide,errors},null,2));
   console.log('PASS nine observations, completion markers, hidden repeatable passage, stale-scene migration, saved completion and wide-screen click');return;
  }

  // Scenario assertions are kept below the actual interaction helpers.
  await start(REEDS,true);
  await until(async()=>(await progress()).phase==='grab','first grab');
  const sourceBeat=(await heartbeat()).at(-1);assert(sourceBeat&&!sourceBeat.paused&&sourceBeat.loop);
  const attempts=await escape();
  const arrivalBeat=(await heartbeat()).filter(a=>!a.paused);
  assert.equal(arrivalBeat.length,1,'exactly one heartbeat survives the transition');
  assert.equal(arrivalBeat[0].index,sourceBeat.index,'same heartbeat Audio object crosses locations');
  assert.equal(arrivalBeat[0].plays,1,'transition never restarts the pulse');
  assert(await page.locator('.zg-reeds-injury-vignette').isVisible(),'red edges survive arrival');
  assert.equal((await whispers()).length,0,'grove arrival has no whisper');
  await until(async()=>(await state()).nodeId==='route-lurker-risk','arrival dialogue after scene fade',40);
  await page.screenshot({path:out+'/01-injury-arrival.png'});
  const beforeAudio=arrivalBeat[0].time;await new Promise(r=>setTimeout(r,400));
  const decoded=(await heartbeat()).find(a=>a.index===sourceBeat.index);
  assert(decoded.ready>=2&&Number.isFinite(decoded.duration)&&decoded.duration>0,'heartbeat media is decoded');
  assert(Math.abs(decoded.time-beforeAudio)>.01,'heartbeat is really playing (including loop wrap), not just a play counter');
  await finish();
  console.log('PASS same heartbeat survives actual escape, decoded audio advances, red edges stay at grove arrival');

  const watchState=async()=>(await state()).dreadProgress[GROVE];
  const vignetteOpacity=()=>page.locator('.zg-reeds-injury-vignette').evaluate(el=>Number(getComputedStyle(el).opacity));
  const arrivalOpacity=await vignetteOpacity();
  await tick(4000);
  assert(await vignetteOpacity()<arrivalOpacity,'injury red edges fade gradually in the grove');
  assert.equal((await whispers()).length,0,'whisper does not replace the initial quiet pause');
  await until(async()=>await page.locator('.zg-reeds-injury-vignette').count()===0,'injury fade completion',170);
  assert.equal((await heartbeat()).filter(a=>!a.paused).length,0,'carried heartbeat finishes rather than looping through the encounter');
  await until(async()=>(await state()).nodeId==='route-grove-strange','quiet place observation',240);
  await finish();
  assert.equal((await watchState()).mode,'whisper-watch');
  assert.equal(await page.locator('[data-token-id^="worm-point-route-whisper-wood"]:visible').count(),0,'discarded digging is still disabled');
  await tick(6000);
  const whisperLow=(await whispers()).at(-1);assert(whisperLow&&!whisperLow.paused&&whisperLow.volume>0,'a quiet whisper starts after the rest');
  await tick(12000);
  const whisperFull=(await whispers()).at(-1);
  assert(whisperFull.volume>whisperLow.volume&&whisperFull.volume<=.15,'whisper grows gradually and stays subdued');
  assert.equal((await whispers()).length,1,'ordinary dialogue redraw did not duplicate the whisper loop');
  const worldImage=page.locator('.zg-grove-watch-world');
  assert.equal(await worldImage.count(),1,'only one source sprite is mounted in the scene');
  assert(await worldImage.evaluate(el=>Number(getComputedStyle(el).opacity))<=.13,'world figure remains barely visible');
  const trunk=page.locator('[data-play-world] [data-token-id="route-point-trunk"]');
  assert(await trunk.isVisible(),'passage marker is restored even from the old scene snapshot');
  const markBox=await trunk.boundingBox();assert(markBox.y>=0&&markBox.x>=0&&markBox.x+markBox.width<=1500&&markBox.y+markBox.height<=950,'passage marker is inside the actual view');
  await trunk.click();
  await until(async()=>await page.locator('.zg-dread-look.is-grove-watch').count()===1,'physical approach opens the passage view',200);
  const modal=page.locator('.zg-dread-look.is-grove-watch'),figure=modal.locator('.zg-grove-watch-figure');
  assert.equal(await figure.count(),1,'look view uses one transparent figure');
  const initialLook={box:await figure.boundingBox(),state:await watchState(),transform:await worldImage.evaluate(el=>el.style.transform)};
  await page.screenshot({path:out+'/02-passage-first-look.png'});
  await tick(20000);
  const nearerLook={box:await figure.boundingBox(),state:await watchState(),opacity:await figure.evaluate(el=>Number(getComputedStyle(el).opacity)),transform:await worldImage.evaluate(el=>el.style.transform)};
  assert(nearerLook.state.watched>initialLook.state.watched+19,'observing advances the approach');
  assert(nearerLook.box.height>initialLook.box.height+5&&nearerLook.box.y+nearerLook.box.height>initialLook.box.y+initialLook.box.height,'figure slowly grows and advances out of the passage');
  assert(nearerLook.opacity>0&&nearerLook.opacity<=.13,'approaching does not turn the ghost opaque');
  assert.notEqual(nearerLook.transform,initialLook.transform,'world and look views share the same approach');
  assert(nearerLook.state.unlocked,'observing the presence opens onward departure');
  await page.screenshot({path:out+'/03-passage-nearer.png'});
  await modal.getByRole('button',{name:'Відійти',exact:true}).click();
  const stoppedWatch=(await watchState()).watched;await tick(10000);
  assert.equal((await watchState()).watched,stoppedWatch,'figure does not creep forward while the player is not looking');
  await trunk.click();await until(async()=>await page.locator('.zg-dread-look.is-grove-watch').count()===1,'reopen passage');
  assert((await watchState()).watched>=stoppedWatch,'reopening preserves the gained approach');
  await page.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,value:true}));
  const hiddenWatch=(await watchState()).watched;await tick(3000);assert.equal((await watchState()).watched,hiddenWatch,'background tab does not advance the encounter');
  await page.evaluate(()=>delete document.hidden);await tick(200);
  await page.locator('.zg-dread-look.is-grove-watch').getByRole('button',{name:'Відійти',exact:true}).click();
  // A remaining existing observation is reachable and uses the normal dialogue.
  const board=page.locator('[data-play-world] [data-token-id="route-point-board"]');
  assert(await board.isVisible());await board.click();await until(async()=>(await state()).nodeId==='route-grove-board','ordinary board observation',150);await finish();
  assert.equal((await whispers()).length,1,'inspection does not restart the soundtrack');
  await tick(100000);assert(!(await state()).dead,'waiting is not a new death countdown');
  await page.locator('.zg-story-bag-button').click();await tick(100);
  await page.locator('#zg-story-actors').getByRole('button',{name:/Мамина мапа Мещери/}).click();
  await page.getByRole('button',{name:'Відкрити мапу',exact:true}).click();await tick(200);
  await page.locator('[data-destination-id="route-village-path"]').click();await tick(2300);assert.equal((await state()).nodeId,'route-map-village-path');
  await page.keyboard.press('Space');await tick(200);await page.locator('.zg-story-answers button').filter({hasText:'Піти туди'}).click();await tick(8000);
  assert.equal((await state()).sceneId,VILLAGE);assert((await state()).flags['route-grove-left']);assert(!(await state()).flags['route-whisper-survived']);
  assert.equal(await page.locator('.zg-grove-watch-world,.is-grove-watch,.zg-reeds-injury-vignette').count(),0,'departing cleans the scene effects');
  assert.equal((await whispers()).filter(a=>!a.paused).length,0,'departing stops the whisper');
  // Starting the grove directly in the editor must never fabricate a prior wound.
  await start(GROVE);assert.equal(await page.locator('.zg-reeds-injury-vignette').count(),0);assert.equal((await heartbeat()).filter(a=>!a.paused).length,0);await finish();
  await tick(10000);assert.equal((await whispers()).filter(a=>!a.paused).length,0,'direct fresh grove also starts in silence');
  await page.evaluate(()=>ZargotaStoryPlayer.stop());
  await earlyLook();
  assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/integration-validation.json',JSON.stringify({passed:true,attempts,decoded,whisperLow,whisperFull,initialLook,nearerLook,errors},null,2));
  console.log('PASS injury carryover, live audio decoding, quiet start, delayed whisper, passage approach, interactive observation, persistent watch, safe departure and fresh-grove cleanup');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
