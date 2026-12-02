const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
 try{
  const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('http://127.0.0.1:17349/**',r=>r.abort());
  await p.goto('file://'+path.resolve('index.html'));
  await p.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
  const episode=JSON.parse(fs.readFileSync(process.argv[2])).episode;
  await p.evaluate(e=>{
   window.biteMedia=[];const Native=window.Audio;window.Audio=function(...args){const a=new Native(...args);biteMedia.push(a);return a;};
   e.intro={enabled:false};e.startSceneId=e.activeSceneId='scene-esteros-food-channel';e.scene=e.scenes.find(s=>s.id===e.activeSceneId).scene;e.testLocation=true;e.testDialogueId='food-eggs-reach';window.fixture=e;ZargotaStoryPlayer.start(e);
  },episode);
  async function fail(){const b=await p.locator('.zg-snake-stage canvas').boundingBox();await p.mouse.move(b.x+470/1000*b.width,b.y+520/562*b.height);await p.mouse.down();await p.waitForTimeout(100);await p.mouse.move(b.x+800/1000*b.width,b.y+500/562*b.height);await p.mouse.up();}
  await fail();await p.locator('.zg-snake-bite-vignette').waitFor();
  await p.waitForFunction(()=>biteMedia.some(a=>a.src.includes('heartbeat-bite')&&!a.paused&&!a.muted&&a.currentTime>.05&&a.volume>0));
  await p.waitForFunction(()=>ZargotaStoryPlayer.getState().nodeId==='food-snake-fright');
  await p.waitForTimeout(900);
  const art=p.locator('.zg-story-inspection img');assert((await art.getAttribute('src')).includes('bitten-palm-v1'));
  assert(await art.evaluate(i=>i.complete&&i.naturalWidth>1000));
  const heart=()=>p.evaluate(()=>{const a=biteMedia.find(a=>a.src.includes('heartbeat-bite'));return {volume:a.volume,paused:a.paused,loop:a.loop,error:a.error?.code};});
  const before=await heart();assert.equal(before.loop,true);assert.equal(before.paused,false);assert(before.volume<=.45&&!before.error);
  fs.mkdirSync('output/esteros-bite-heartbeat-review',{recursive:true});await p.screenshot({path:'output/esteros-bite-heartbeat-review/palm.png'});
  await p.evaluate(()=>ZargotaSnakeReach.fadeBiteEffect());await p.waitForTimeout(2500);assert((await heart()).volume<before.volume);
  await p.evaluate(()=>ZargotaStoryPlayer.stop());assert.equal(await p.locator('.zg-snake-bite-vignette').count(),0);
  assert(await p.evaluate(()=>biteMedia.every(a=>!a.src.includes('heartbeat-bite')||a.paused)));
  await p.evaluate(()=>ZargotaSnakeReach.open(fixture.minigames.snakeReach,false,()=>{}));await fail();await p.locator('.zg-snake-bite-vignette').waitFor();
  assert(await p.evaluate(()=>biteMedia.every(a=>!a.src.includes('heartbeat-bite')||a.paused)),'Muted run must not play heartbeat');
  await p.waitForTimeout(1200);await p.evaluate(()=>ZargotaSnakeReach.stopBiteEffect());
  await p.evaluate(()=>ZargotaSnakeReach.open(fixture.minigames.snakeReach,true,()=>{}));await p.keyboard.press('Escape');
  assert.equal(await p.locator('.zg-snake-bite-vignette').count(),0);
  assert(await p.evaluate(()=>biteMedia.every(a=>!a.src.includes('heartbeat-bite')||a.paused)));
  assert.deepEqual(errors,[]);console.log('PASS: strike heartbeat, full-screen palm, dialogue continuity, fade, stop, muted run and abort.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
