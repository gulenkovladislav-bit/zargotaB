const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const out=path.resolve('output/whisper-contact-review'),ep=JSON.parse(fs.readFileSync(out+'/after.exchange.json')).episode,SID='scene-esteros-route-whisper-wood';
const cfg=ep.scenes.find(s=>s.id===SID).scene.story.dreadEncounter;
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',args:['--autoplay-policy=no-user-gesture-required']});
 try{
  // Accelerated model checks use the real controller, including pause and cleanup.
  const unit=await browser.newPage();await unit.setContent('<div id="root"><div data-play-world></div></div>');await unit.addScriptTag({path:'story-whisper-contact.js'});
  const model=await unit.evaluate(cfg=>{
   let callback,paused=false,point={x:50,y:90},dead=false,now=performance.now(),opens=0;
   window.requestAnimationFrame=f=>(callback=f,1);window.cancelAnimationFrame=()=>callback=null;
   const root=document.querySelector('#root'),progress={},ctx={root,world:()=>root.firstElementChild,progress,position:()=>point,paused:()=>paused,moving:()=>false,dialogue:()=>{opens++;return true;},warning:()=>({text:'warning'}),lock:()=>{},music:()=>{},gain:()=>{},duck:()=>{},zoom:()=>{},defeat:()=>dead=true};
   const api=ZargotaWhisperContact.create(ctx,cfg,'test'),tick=n=>{for(let i=0;i<n*10;i++){now+=100;callback?.(now);}},s=()=>structuredClone(progress.test);
   tick(600);const idle=s();api.act('answer');tick(2);paused=true;tick(600);const reading=s();paused=false;
   root.firstElementChild.click();point={x:50,y:65};tick(20);const firstMove=s();point={x:49,y:29};tick(30);const sameMove=s();
   point={x:50,y:80};tick(3);const retreat=s();api.act('answer');api.act('answer');api.act('answer');tick(600);const lastStageIdle=s();
   api.act('yield');paused=true;tick(100);const pending=s();paused=false;tick(4);const died=s();api.dispose();
   return {idle,reading,firstMove,sameMove,retreat,lastStageIdle,pending,died,dead,opens,clean:root.querySelectorAll('.zg-dread-fog,.zg-dread-death,.zg-dread-vignette').length===0&&!root.classList.contains('has-whisper-contact')};
  },cfg);
  assert.equal(model.idle.stage,0);assert(!model.idle.dead);assert.equal(model.opens,1);assert.equal(model.reading.stage,1);
  assert.equal(model.firstMove.stage,2);assert.equal(model.sameMove.stage,2,'one movement must not skip warnings');assert.equal(model.retreat.stage,0);
  assert.equal(model.lastStageIdle.stage,3);assert(!model.lastStageIdle.dead);assert(!model.pending.dead);assert(model.dead&&model.died.dead&&model.clean);
  await unit.close();console.log('PASS model: ten-minute idle and reading safe; one inward intent = one stage; retreat; final reply; cleanup');

  const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('http://127.0.0.1:17349/**',r=>r.abort());await page.goto('file://'+path.resolve('index.html'));await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});await page.clock.install();
  const tick=n=>page.clock.runFor(n),state=()=>page.evaluate(()=>ZargotaStoryPlayer.getState()),contact=async()=>((await state()).dreadProgress||{})[SID];
  async function start(saved=null,pos={x:50,y:90}){await page.evaluate(({ep,SID,saved,pos})=>{ZargotaStoryPlayer.stop();const e=structuredClone(ep);e.intro={enabled:false};e.testLocation=true;e.startSceneId=e.activeSceneId=SID;e.scene=e.scenes.find(s=>s.id===SID).scene;Object.assign(e.scene.story,{spawnX:pos.x,spawnY:pos.y});e.testPreparedState=ZargotaStoryRules.createState(e);if(saved)e.testPreparedState.dreadProgress={[SID]:saved};ZargotaStoryPlayer.start(e);},{ep,SID,saved,pos});await tick(1000);}
  async function choice(text){await page.keyboard.press('s');await tick(80);const b=page.locator('.zg-story-answers button').filter({hasText:text});assert.equal(await b.count(),1,'choice '+text);await b.click();await tick(3200);}
  async function finish(){for(let i=0;i<8&&(await state()).nodeId;i++){await page.keyboard.press('s');await tick(300);}assert(!(await state()).nodeId,'dialogue finished');}
  await start();await tick(17000);assert.equal((await state()).nodeId,'whisper-contact-first');await page.screenshot({path:out+'/01-first-voice.png'});
  await choice('Кто здесь');assert.equal((await contact()).stage,1);await page.screenshot({path:out+'/02-first-answer.png'});await finish();
  const fixedBefore=await page.locator('.zg-dread-fog').boundingBox();await page.locator('.zg-dread-fog').hover();const fixedAfter=await page.locator('.zg-dread-fog').boundingBox();assert(Math.abs(fixedBefore.y-fixedAfter.y)<1&&Math.abs(fixedBefore.x-fixedAfter.x)<1,'hover must not move the creature');
  await page.locator('.zg-dread-fog').click();await tick(100);assert.equal((await state()).nodeId,'whisper-contact-second');await choice('Промолчать');await finish();
  await page.locator('[data-zone-id=route-grove-reeds-passage]').click();await tick(14000);assert.equal((await state()).sceneId,'scene-esteros-route-reeds');assert(!(await state()).dead);assert.equal(await page.locator('.zg-dread-fog,.has-whisper-contact').count(),0);console.log('PASS player: automatic invitation, first reply, silence, real exit');

  await start();await tick(17000);
  for(const [label,stage] of [['Кто здесь',1],['Что тебе нужно',2],['Я тебя слышу',3]]){await choice(label);assert.equal((await contact()).stage,stage);await finish();await page.locator('.zg-dread-fog').click();await tick(100);}
  await page.screenshot({path:out+'/03-last-choice.png'});await choice('Всё-таки ответить');assert((await contact()).pendingDeath);assert(!(await state()).dead);await finish();await tick(4000);
  assert((await state()).dead);assert.equal((await state()).character.hp,0);assert(await page.locator('.zg-dread-death[open]').isVisible());
  const cursors=await page.locator('.zg-dread-death').evaluate(el=>({dialog:getComputedStyle(el).cursor,title:getComputedStyle(el.querySelector('p')).cursor,button:getComputedStyle(el.querySelector('button')).cursor}));assert.notEqual(cursors.dialog,'none');assert.notEqual(cursors.title,'none');assert.equal(cursors.button,'pointer');
  await page.screenshot({path:out+'/04-death.png'});await page.locator('.zg-dread-death button').click();assert.equal(await page.locator('.zg-story-player.open').count(),0);console.log('PASS player: all replies, explicit final commitment, death HP, visible modal cursor and exit');

  await start({mode:'contact',stage:1,met:true,quiet:false,age:20,dead:false});await page.locator('[data-token-id=route-point-trunk]').click();await tick(28000);assert.equal((await contact()).stage,2,'one long approach escalates once');assert.equal((await state()).nodeId,'whisper-contact-third');await choice('Промолчать');await finish();
  await page.locator('[data-zone-id=route-grove-reeds-passage]').click();await tick(20000);assert.equal((await state()).sceneId,'scene-esteros-route-reeds');console.log('PASS player: long approach cannot jump stages; escape from deep grove');

  for(const [token,node] of [['route-point-cloth','route-grove-cloth'],['route-point-board','route-grove-board'],['route-point-trap','route-grove-trap']]){await start({mode:'contact',stage:0,met:true,quiet:true,age:20,dead:false});await page.locator('[data-token-id='+token+']').click();await tick(18000);assert.equal((await state()).nodeId,node);assert.equal((await contact()).stage,0);await finish();}console.log('PASS original inspections retained and safe');
  await page.setViewportSize({width:390,height:844});await start({mode:'contact',stage:3,met:true,quiet:false,age:20,dead:false});await page.locator('.zg-dread-fog').click();await tick(200);await page.keyboard.press('s');await tick(200);await page.screenshot({path:out+'/05-mobile-last-choice.png'});
  const buttons=await page.locator('.zg-story-answers button').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom};}));assert(buttons.length===2);assert(buttons.every(r=>r.x>=0&&r.right<=390&&r.y>=0&&r.bottom<=844));
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.zg-dread-fog-part').evaluateAll(es=>es.flatMap(e=>e.getAnimations()).length),0);
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/validation.json',JSON.stringify({passed:true,model,cursors,originalInspections:3,mobile:true,errors},null,2));console.log('PASS mobile choices, reduced motion, no runtime errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
