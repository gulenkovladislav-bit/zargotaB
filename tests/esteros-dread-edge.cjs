const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const episode=JSON.parse(fs.readFileSync('.story-exchange/working/esteros-dread-ready.json')).episode;
(async()=>{const b=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',args:['--autoplay-policy=no-user-gesture-required']});try{
const p=await b.newPage({viewport:{width:1440,height:960}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>localStorage.setItem('zg-story-exchange-auto','off'));await p.goto('file://'+path.resolve('index.html'));await p.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});
await p.evaluate(()=>{window.testMedia=[];const Native=Audio;window.Audio=function(...args){const a=new Native(...args);testMedia.push(a);return a;};});
async function start(key,fast=false){await p.evaluate(({e,key,fast})=>{ZargotaStoryPlayer.stop();e=structuredClone(e);e.intro={enabled:false};e.testLocation=true;e.startSceneId=e.activeSceneId='scene-esteros-route-'+key;e.scene=e.scenes.find(s=>s.id===e.activeSceneId).scene;e.scene.story.movementSpeed=3;if(fast){e.scene.story.dreadEncounter.appearSeconds=.1;e.scene.story.dreadEncounter.riseSeconds=1;}e.scene.story.firstVisitDialogueId='';ZargotaStoryPlayer.start(e);},{e:episode,key,fast});await p.waitForTimeout(700);}
async function move(x,y){const r=await p.locator('[data-play-world]').boundingBox();await p.mouse.click(r.x+r.width*x/100,r.y+r.height*y/100);}
await start('whisper-wood',true);
await p.waitForFunction(()=>Number(document.querySelector('.zg-dread-vignette').style.opacity)>.5);
assert.equal(await p.locator('[data-token-id="route-point-trunk"] .zg-story-interaction').count(),0);
await p.waitForTimeout(1700);
const sound=await p.evaluate(()=>testMedia.filter(a=>a.src.includes('whispers.wav')&&!a.paused).map(a=>a.volume));assert.equal(sound.length,1);assert(sound[0]>0&&sound[0]<.2);
// Exercise the real approach-to-hotspot path, not direct module opening.
await p.locator('[data-token-id="route-point-trunk"]').click({force:true});
await p.locator('.zg-dread-look[open]').waitFor({timeout:25000});
await p.waitForFunction(()=>Array.from(document.querySelectorAll('.zg-dread-look img')).every(i=>i.complete&&i.naturalWidth));
fs.mkdirSync('output/esteros-route-v2/checks',{recursive:true});await p.screenshot({path:'output/esteros-route-v2/checks/gap.png'});
await p.keyboard.press('Escape');assert.equal(await p.locator('.zg-dread-look').count(),0);assert(await p.locator('#zg-story-player.open').count());
let old=await p.evaluate(()=>ZargotaStoryPlayer.getState().position.y);await move(49,60);await p.waitForFunction(y=>Math.abs(ZargotaStoryPlayer.getState().position.y-y)>1,old);
await start('reeds');await move(51,60);await p.waitForFunction(()=>ZargotaStoryPlayer.getState().position.y<62);await move(59,48);await p.locator('.zg-dread-burst[open]').waitFor({timeout:20000});await p.waitForTimeout(900);await p.screenshot({path:'output/esteros-route-v2/checks/lurker.png'});assert.equal(await p.locator('.zg-story-answers button:visible').count(),0);await p.keyboard.press('Escape');assert(await p.locator('#zg-story-player.open').count());assert.equal(await p.locator('.zg-dread-burst').count(),0);
const result=await p.evaluate(e=>{const m=e.storyItems.find(i=>i.travelMap).travelMap,flags={'food-planned':true},visited={'scene-mvctoydb':true},api=ZargotaStoryTravelMap;let a=api.destinations(m,e.scenes,flags,{visitedScenes:visited,currentSceneId:'scene-mvctoydb'});const next=a.filter(d=>d.progressiveRoute&&!visited[d.sceneId]);visited[next[0].sceneId]=true;let b=api.destinations(m,e.scenes,flags,{visitedScenes:visited,currentSceneId:next[0].sceneId});return {first:next.map(d=>d.id),second:b.filter(d=>d.progressiveRoute&&!visited[d.sceneId]).map(d=>d.id),hiddenGrove:!a.some(d=>d.id==='danger-1'),retained:b.some(d=>d.id===next[0].id)};},episode);assert.equal(result.first.length,1);assert.equal(result.second.length,1);assert.notDeepEqual(result.first,result.second);assert(result.hiddenGrove&&result.retained);
await p.evaluate(()=>ZargotaStoryPlayer.stop());assert.equal(await p.locator('.zg-dread-vignette,.zg-dread-world-creature,.zg-dread-look,.zg-dread-burst').count(),0);assert.deepEqual(errors,[]);console.log('PASS: approach, look/Escape, movement, whisper audio routing, burst, progressive map, cleanup',result);
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
