'use strict';
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const out=path.resolve('output/reeds-grab-rest-review');fs.mkdirSync(out,{recursive:true});
const episode=JSON.parse(fs.readFileSync(process.argv[2]||out+'/candidate.exchange.json')).episode;
const staleGroveScene=JSON.parse(fs.readFileSync(out+'/before.exchange.json')).episode.scenes.find(s=>s.id==='scene-esteros-route-whisper-wood').scene;
const REEDS='scene-esteros-route-reeds',GROVE='scene-esteros-route-whisper-wood',VILLAGE='scene-esteros-route-village-path';
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',args:['--mute-audio','--autoplay-policy=no-user-gesture-required']});try{
 const page=await browser.newPage({viewport:{width:1500,height:950}}),errors=[];page.setDefaultTimeout(5000);page.on('pageerror',e=>errors.push(e.message));
 await page.route('http://127.0.0.1:17349/**',r=>r.abort());
 await page.addInitScript(()=>{localStorage.setItem('zargota_ui_locale_v1','uk');window.testAudio=[];const Native=window.Audio;window.Audio=class extends Native{constructor(src){super(src);testAudio.push(this);this.testPlays=0;const play=this.play;this.play=function(){this.testPlays++;return play.call(this);};}};});
 await page.goto('file://'+path.resolve('index.html'));await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});
 await page.evaluate(()=>{const create=ZargotaTokenAmbush.create;ZargotaTokenAmbush.create=ctx=>(window.testAmbush=create(ctx));});
 await page.clock.install({time:new Date('2026-11-15T12:00:00Z')});await page.clock.pauseAt(new Date('2026-11-15T12:01:00Z'));
 const tick=ms=>page.clock.runFor(ms),state=()=>page.evaluate(()=>ZargotaStoryPlayer.getState()),progress=async()=>(await state()).tokenAmbushProgress?.[REEDS];
 const until=async(predicate,label,max=300)=>{for(let i=0;i<max;i++){if(await predicate())return;await tick(100);}throw Error('Timed out: '+label+' '+JSON.stringify({p:await progress(),state:await state()}).slice(0,2200));};
 async function start({pos={x:55,y:50},awake=true,hp=10,scene=REEDS,staleGrove=false}={}){
  await page.evaluate(({episode,pos,awake,hp,scene,REEDS,GROVE,staleGrove,staleGroveScene})=>{ZargotaStoryPlayer.stop();const e=structuredClone(episode);e.intro={enabled:false};e.testLocation=true;e.testDialogueId='';e.startSceneId=e.activeSceneId=scene;e.scene=e.scenes.find(s=>s.id===scene).scene;Object.assign(e.scene.story,{spawnX:pos.x,spawnY:pos.y});e.testPreparedState=ZargotaStoryRules.createState(e);e.testPreparedState.flags['food-planned']=true;e.testPreparedState.completedDialogues={'esteros-map-memory':true};e.testPreparedState.visitedScenes={[REEDS]:true};if(awake)e.testPreparedState.flags['route-lurker-awake']=true;e.testPreparedState.character.hp=hp;if(staleGrove)e.testPreparedState.sceneSnapshots={[GROVE]:structuredClone(staleGroveScene)};ZargotaStoryPlayer.start(e);},{episode,pos,awake,hp,scene,REEDS,GROVE,staleGrove,staleGroveScene});await tick(1300);
 }
 async function finish(){for(let i=0;i<12&&(await state()).nodeId;i++){await tick(2500);await page.keyboard.press('Space');await tick(100);}assert(!(await state()).nodeId,'dialogue should end');}
 async function release(){assert.equal((await progress()).phase,'grab');for(let i=0;i<6;i++){if(i%2)await page.keyboard.press('Space');else await page.locator('.zg-ambush-struggle-button').click();await tick(160);}assert.equal(await page.locator('.zg-ambush-struggle').count(),0);assert.equal((await progress()).phase,'recover');if((await state()).nodeId){assert.equal((await state()).nodeId,'route-reeds-road-blocked');await tick(2000);const line=await page.locator('.zg-story-dialogue').textContent();assert(/Болотяний [Вв]иродок/.test(line));assert(/вперед|уперед/i.test(line),'escape reaction tells the player to run ahead');await finish();}}
 async function walk(x,y){const b=await page.locator('[data-play-world]').boundingBox();await page.mouse.click(b.x+b.width*x/100,b.y+b.height*y/100);}
 async function firstGrab(hp=10,staleGrove=false){await start({hp,staleGrove});assert(!(await state()).nodeId,'initial reveal is not interrupted by a dialogue');await until(async()=>(await progress()).phase==='grab','first-contact reveal grab');assert.equal((await progress()).contacts,1);assert.equal((await state()).character.hp,hp,'initial grip can be escaped without a wound');assert.equal(await page.evaluate(()=>testAmbush.speedFactor()),1.18,'uninjured pursuit movement is faster');}
 await firstGrab();const first=await state();assert.equal(first.character.hp,10,'grab itself is escapable without HP loss');assert.equal((await progress()).contacts,1);const original={...first.position};await tick(1000);const dragged=(await state()).position;const water=episode.scenes.find(s=>s.id===REEDS).scene.story.tokenAmbush.roadOrigin;assert(Math.hypot(dragged.x-water.x,dragged.y-water.y)<Math.hypot(original.x-water.x,original.y-water.y),'hero is dragged toward original water edge');
 await page.screenshot({path:out+'/01-grab.png'});
 await walk(49,8);await tick(200);assert.equal((await state()).sceneId,REEDS,'cannot trigger scene travel while grabbed');assert.equal((await progress()).phase,'grab');
 await release();assert.equal((await state()).character.hp,10);assert.equal(await page.evaluate(()=>testAmbush.speedFactor()),.68);await page.screenshot({path:out+'/02-release.png'});
 await tick(1200);assert.equal((await progress()).contacts,1,'grab recovery leaves a real retreat window');assert.equal((await state()).character.hp,10);
 await until(async()=>(await progress()).contacts>=2,'second contact');assert.equal((await progress()).phase,'grab');assert.equal((await state()).character.hp,10);await release();
 await until(async()=>(await progress()).contacts>=3,'third contact');assert.equal((await progress()).phase,'grab');assert.equal((await state()).character.hp,10);await release();
 console.log('PASS: opening reveal catch, physical click/Space escape, safe recovery, second and third hits both grab');
 await firstGrab(1);await until(async()=>(await state()).dead,'failed grab death',100);assert.equal((await state()).character.hp,0);assert.equal(await page.locator('.zg-ambush-struggle,.zg-ambush-grip').count(),0);await tick(1500);assert(await page.locator('.zg-dread-death').isVisible());await page.evaluate(()=>ZargotaStoryPlayer.stop());assert.equal(await page.locator('.zg-dread-death,.zg-ambush-struggle').count(),0);
 console.log('PASS: failed grab damage, death and cleanup');
 // A failed or late-successful escape cannot leave the hero inside blocked water.
 for(const outcome of ['failure','late-success']){
  await firstGrab();
  if(outcome==='failure')await until(async()=>(await progress()).phase==='recover','failed grab recovery',100);
  else{await tick(5000);await release();}
  if((await state()).nodeId)await finish();const shore=await state();assert.equal(shore.character.hp,outcome==='failure'?9:10);
  assert.equal(await page.evaluate(({episode,REEDS,p})=>{const sc=episode.scenes.find(s=>s.id===REEDS).scene;return !!ZargotaStoryEnvironment.blockedZone(sc.story.zones,p,p,{});},{episode,REEDS,p:shore.position}),false,outcome+' release stays on navigable shore');
  await walk(55,50);await tick(1400);const retreat=(await state()).position;
  assert(Math.hypot(retreat.x-55,retreat.y-50)<Math.hypot(shore.position.x-55,shore.position.y-50)-1,outcome+' release lets hero retreat from water');
 }
 console.log('PASS: failed-grab survivor and late successful escape both move away from the shore');
 const escapes=[];
 for(const direction of ['north','left']){
  await firstGrab(10,direction==='north');await release();
  const exit='route-reeds-grove-'+(direction==='left'?'left-':'')+'passage';
  let attempts=0;
  while((await state()).sceneId===REEDS&&attempts++<7){
   if((await progress()).phase==='grab')await release();
   if(direction==='north'){
    const y=(await state()).position.y;if(y>31){await walk(52,30);await tick(1800);if((await progress()).phase==='grab')continue;}
   }
   await page.locator('[data-zone-id="'+exit+'"]').click({force:true});
   for(let i=0;i<100&&(await state()).sceneId===REEDS&&(await progress()).phase!=='grab';i++)await tick(100);
   if((await state()).nodeId&&((await state()).sceneId===REEDS))await finish();
  }
  assert.equal((await state()).sceneId,GROVE,direction+' exit must reach grove');await tick(1600);assert.equal((await state()).nodeId,'route-lurker-risk');assert(!(await state()).dead);
  assert.equal(await page.locator('.zg-ambush-struggle,.is-ambush-creature,.zg-dread-world-creature,.zg-dread-vignette').count(),0);
  await page.screenshot({path:out+'/03-grove-'+direction+'.png'});await finish();const p0=(await state()).dreadProgress[GROVE];assert.equal(p0.mode,'rest-only');
  assert.equal(await page.locator('.zg-story-play-token.is-hotspot:visible').count(),0,'discarded food/inspection hotspots stay hidden');
  await tick(18000);assert.equal((await state()).nodeId,null,'rest must precede strange-place line');
  await until(async()=>(await state()).nodeId==='route-grove-strange','late quiet observation',40);await finish();await tick(200);assert((await state()).dreadProgress[GROVE].respite.unlocked);assert(!(await state()).flags['route-whisper-survived']);
  assert.equal(await page.locator('.zg-dread-world-creature,.zg-dread-look,.zg-dread-vignette').count(),0);
  escapes.push({direction,hp:(await state()).character.hp,attempts});
 }
 // The mother's map still offers the approved onward route once rest is complete.
 await page.locator('.zg-story-bag-button').click();await tick(100);await page.locator('#zg-story-actors').getByRole('button',{name:/Мамина мапа Мещери/}).click();await page.getByRole('button',{name:'Відкрити мапу',exact:true}).click();await tick(200);await page.locator('[data-destination-id="route-village-path"]').click();await tick(2500);assert.equal((await state()).nodeId,'route-map-village-path');await page.keyboard.press('Space');await tick(200);await page.locator('.zg-story-answers button').filter({hasText:'Піти туди'}).click();await tick(10000);assert.equal((await state()).sceneId,VILLAGE);assert((await state()).flags['route-grove-left']);assert(!(await state()).flags['route-whisper-survived']);
 assert.equal(await page.evaluate(()=>testAudio.filter(a=>/whispers|stray-step|grove-respite/.test(a.getAttribute('src')||'')&&a.testPlays>0).length),0,'quiet rest never starts discarded ghost audio');
 assert.deepEqual(errors,[]);fs.writeFileSync(out+'/integration-validation.json',JSON.stringify({passed:true,escapes,errors},null,2));console.log('PASS: both retreat routes, ordinary arrival dialogue, quiet timed rest, no phantom/foraging, onward map departure',escapes);
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
