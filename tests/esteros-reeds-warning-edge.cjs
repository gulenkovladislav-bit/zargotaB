const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'output/reeds-warning-review');
const episode=JSON.parse(fs.readFileSync(path.join(out,process.env.BASELINE?'before.exchange.json':'after.exchange.json'))).episode;
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',args:['--mute-audio']});try{
const page=await browser.newPage({viewport:{width:1500,height:950}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('http://127.0.0.1:17349/**',r=>r.abort());
await page.addInitScript(()=>localStorage.setItem('zargota_ui_locale_v1','uk'));
await page.goto('file://'+path.join(root,'index.html'));await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});await page.clock.install();
async function start(pos={x:50,y:89},flags={}){await page.evaluate(({episode,pos,flags})=>{ZargotaStoryPlayer.stop();const e=structuredClone(episode);e.intro={enabled:false};e.testLocation=true;e.startSceneId=e.activeSceneId='scene-esteros-route-reeds';e.scene=e.scenes.find(s=>s.id===e.activeSceneId).scene;e.scene.story.spawnX=pos.x;e.scene.story.spawnY=pos.y;ZargotaStoryPlayer.start(e);const s=ZargotaStoryPlayer.getState();ZargotaStoryPlayer.stop();Object.assign(s.flags,flags);e.testPreparedState=s;ZargotaStoryPlayer.start(e);},{episode,pos,flags});await page.clock.runFor(2000);}
const state=()=>page.evaluate(()=>ZargotaStoryPlayer.getState());
await start();await page.screenshot({path:path.join(out,process.env.BASELINE?'01-before.png':'02-arrival.png')});
if(process.env.BASELINE){console.log('baseline saved');return;}
assert.equal(await page.locator('.zg-ambush-location').count(),0);assert.equal((await state()).nodeId,null);
const marker=page.locator('[data-zone-id="route-reeds-notice-zone"]');assert(await marker.isVisible());assert.equal((await marker.innerText()).trim(),'☠');
await start({x:51,y:62});assert.equal((await state()).nodeId,null,'old large region must not launch warning');
await marker.click();await page.clock.runFor(16000);assert.equal((await state()).nodeId,'route-reeds-passage-notice','click reaches warning through existing dialogue');
await page.screenshot({path:path.join(out,'03-click-warning.png')});
for(let i=0;i<4&&(await state()).nodeId;i++){await page.keyboard.press('Space');await page.clock.runFor(5000);}
assert((await state()).flags['route-grove-noticed']);assert(!(await marker.isVisible()));assert(await page.locator('[data-zone-id="route-reeds-grove-passage"]').isVisible());
await start({x:52,y:42});assert.equal((await state()).nodeId,'route-reeds-passage-notice','approaching area launches warning');
await start({x:52,y:42},{'route-grove-noticed':true,'route-grove-known':true});assert.equal((await state()).nodeId,null,'no auto-repeat');assert(!(await marker.isVisible()));
await page.setViewportSize({width:390,height:844});await start();assert(await marker.isVisible());await page.screenshot({path:path.join(out,'04-mobile.png')});
assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'validation.json'),JSON.stringify({passed:true,errors,checks:['no banner','skull visible at arrival','old region silent','click warns','approach warns','no repeat','existing passage unlocked','mobile marker visible']},null,2));console.log('PASS',errors);
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
