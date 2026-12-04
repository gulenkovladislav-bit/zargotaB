const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const episode=JSON.parse(fs.readFileSync('.story-exchange/working/esteros-route-branches-ready.json')).episode;
(async()=>{const b=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});try{
 const p=await b.newPage({viewport:{width:1440,height:960}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('zg-story-exchange-auto','off');HTMLMediaElement.prototype.play=function(){return Promise.resolve()}});
 await p.goto('file://'+path.resolve('index.html'));await p.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});
 async function start(sceneId,nodeId=''){
  await p.evaluate(({e,sceneId,nodeId})=>{ZargotaStoryPlayer.stop();e=structuredClone(e);e.intro={enabled:false};e.testLocation=true;e.startSceneId=e.activeSceneId=sceneId;e.scene=e.scenes.find(s=>s.id===sceneId).scene;e.scene.story.firstVisitDialogueId='';e.nodes.forEach(n=>{n.textAnimation='none';(n.slides||[]).forEach(s=>s.textAnimation='none')});ZargotaStoryPlayer.start(e);const s=ZargotaStoryPlayer.getState();ZargotaStoryPlayer.stop();s.completedDialogues={...(s.completedDialogues||{}),'esteros-map-memory':true};s.flags['food-planned']=true;s.flags['esteros-map-memory']=true;s.visited.push('esteros-map-memory');s.visitedScenes={'scene-mvctoydb':true,'scene-esteros-food-roots':true,[sceneId]:true};e.testPreparedState=s;e.testDialogueId=nodeId;ZargotaStoryPlayer.start(e);},{e:episode,sceneId,nodeId});await p.waitForTimeout(700);
 }
 async function finish(){for(let i=0;i<6&&await p.locator('.zg-story-dialogue').isVisible();i++){await p.locator('#zg-story-player').focus();await p.keyboard.press('Space');await p.waitForTimeout(250)}}
 async function map(){await p.evaluate(()=>ZargotaStoryPlayer.openTravelMap('esteros-mothers-map'));await p.locator('.zg-story-travel-map[open]').waitFor();await p.waitForTimeout(600)}
 await start('scene-esteros-food-roots');await map();
 for(const id of ['food-backwater','food-channel','route-reeds'])assert.equal(await p.locator(`[data-destination-id="${id}"]`).count(),1);
 assert.equal(await p.locator('[data-destination-id="route-quarantine"]').count(),0);
 fs.mkdirSync('output/esteros-route-branches-v1',{recursive:true});await p.locator('.zg-story-travel-map').screenshot({path:'output/esteros-route-branches-v1/three-branches.png'});
 await p.locator('[data-destination-id="food-backwater"]').click();await p.waitForTimeout(300);await p.locator('.zg-story-answers button').getByText(/Пойти туда|Піти туди/).click();
 await p.waitForFunction(()=>ZargotaStoryPlayer.getState().sceneId==='scene-esteros-food-backwater');await p.locator('.zg-story-scene-fade').waitFor({state:'detached'});await finish();await map();assert.equal(await p.locator('[data-destination-id="route-quarantine"]').count(),1);
 await start('scene-esteros-route-reeds','route-reeds-net');await finish();assert((await p.evaluate(()=>ZargotaStoryPlayer.getState())).flags['route-grove-known']);await map();
 await p.locator('[data-destination-id="danger-1"]').click();await p.waitForTimeout(300);await p.locator('#zg-story-player').focus();await p.keyboard.press('Space');await p.waitForTimeout(300);
 await p.locator('.zg-story-answers button').getByText(/Посмотреть проход|Подивитися прохід/).click();await p.waitForTimeout(300);await p.locator('.zg-story-answers button').getByText(/Всё-таки заглянуть|Усе-таки зазирнути/).click();await p.waitForFunction(()=>ZargotaStoryPlayer.getState().sceneId==='scene-esteros-route-whisper-wood');
 assert.deepEqual(errors,[]);console.log('PASS Edge: three simultaneous map branches, real travel unlocks quarantine, net inspection unlocks skull and real travel to whisper grove');
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
