const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const input=process.argv[2];assert(input,'Pass a patched exchange snapshot');
 const episode=JSON.parse(fs.readFileSync(input)).episode;
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('http://127.0.0.1:17349/**',r=>r.abort());
  await page.addInitScript(()=>{const NativeAudio=window.Audio;window.testAudio=[];window.Audio=function(...args){const a=new NativeAudio(...args);testAudio.push(a);return a;};});
  await page.goto('file://'+path.resolve('index.html'));
  await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
  await page.evaluate(e=>{
   window.testEpisode=e;e.intro={enabled:false};e.nodes=[];e.quests=[];e.testLocation=true;
   e.activeSceneId=e.startSceneId='scene-esteros-gnilushino';e.scene=e.scenes.find(s=>s.id===e.startSceneId).scene;
   ZargotaStoryPlayer.start(e);
  },episode);
  await page.waitForTimeout(1200);
  assert.equal(await page.locator('#zg-story-player .zg-nature-area').count(),4);
  fs.mkdirSync('output/village-nature-review',{recursive:true});
  await page.screenshot({path:'output/village-nature-review/entrance.png'});
  // Use real pointer interaction: the hero must walk the authored corridor to the exit.
  await page.locator('[data-zone-id="village-to-well"]').click();
  await page.waitForFunction(()=>ZargotaStoryPlayer.getState()?.sceneId==='scene-esteros-village-well',{},{timeout:30000});
  await page.waitForTimeout(1000);
  await page.screenshot({path:'output/village-nature-review/well.png'});
  await page.locator('[data-zone-id="well-to-outskirts"]').click();
  await page.waitForFunction(()=>ZargotaStoryPlayer.getState()?.sceneId==='scene-esteros-village-outskirts',{},{timeout:30000});
  await page.waitForTimeout(1000);
  await page.screenshot({path:'output/village-nature-review/outskirts.png'});
  await page.locator('[data-zone-id="outskirts-to-well"]').click();
  await page.waitForFunction(()=>ZargotaStoryPlayer.getState()?.sceneId==='scene-esteros-village-well',{},{timeout:30000});
  const audio=await page.evaluate(()=>testAudio.filter(a=>a.src.includes('sirens')).map(a=>({src:a.src,paused:a.paused,time:a.currentTime,error:a.error?.code,volume:a.volume})));
  assert.equal(audio.length,1,'Village music must reuse the same Audio element across transitions');
  assert(!audio[0].error);assert(audio[0].time>2);assert(!audio[0].paused);assert(audio[0].volume<=.4);
  const blocked=await page.evaluate(()=>testEpisode.scenes.filter(s=>s.id==='scene-esteros-gnilushino'||s.id.startsWith('scene-esteros-village-')).map(s=>({id:s.id,spawnBlocked:s.scene.story.zones.some(z=>z.blocked&&ZargotaStoryEnvironment.contains(z,{x:s.scene.story.spawnX,y:s.scene.story.spawnY}))})));
  assert(blocked.every(s=>!s.spawnBlocked),JSON.stringify(blocked));
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,audio,blocked},null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
