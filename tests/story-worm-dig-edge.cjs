const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const episode=JSON.parse(fs.readFileSync(process.argv[2]||'output/esteros-worm-dig-v1/episode.json')).episode;
const out='output/esteros-worm-dig-v1/checks';
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',args:['--autoplay-policy=no-user-gesture-required']});try{
 const p=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>localStorage.setItem('zg-story-exchange-auto','off'));
 await p.goto('file://'+path.resolve('index.html'));await p.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});
 await p.evaluate(()=>{window.testMedia=[];const Native=window.Audio;window.Audio=function(...args){const a=new Native(...args),record={src:args[0],played:false,error:null,volume:0};testMedia.push(record);a.addEventListener('playing',()=>{record.played=true;record.volume=a.volume;});a.addEventListener('error',()=>record.error=a.error?.code);return a;};});
 fs.mkdirSync(out,{recursive:true});
 const state=()=>p.evaluate(()=>ZargotaStoryPlayer.getState());
 const start=async(nodeId,flags={},tool=true,sceneId='scene-mvctoydb')=>{await p.evaluate(({e,nodeId,flags,tool,sceneId})=>{ZargotaStoryPlayer.stop();e=structuredClone(e);e.intro={enabled:false};e.testLocation=true;e.startSceneId=e.activeSceneId=sceneId;e.scene=e.scenes.find(s=>s.id===sceneId).scene;e.scene.story.movementSpeed=3;e.nodes.forEach(n=>{n.textAnimation='none';(n.slides||[]).forEach(s=>s.textAnimation='none');});ZargotaStoryPlayer.start(e);const s=ZargotaStoryPlayer.getState();ZargotaStoryPlayer.stop();Object.assign(s.flags,flags);if(tool)s.character.inventoryItems.push({itemId:'esteros-digging-stick',qty:1});e.testPreparedState=s;e.testDialogueId=nodeId||'';ZargotaStoryPlayer.start(e);},{e:episode,nodeId,flags,tool,sceneId});await p.waitForTimeout(500);};
 const next=async()=>{await p.locator('#zg-story-player').focus();await p.keyboard.press('Space');await p.waitForTimeout(300);};
 const finishDialogue=async()=>{for(let i=0;i<8;i++){if(!await p.locator('.zg-story-dialogue').isVisible())break;await next();}};
 const pickup=async()=>{await p.locator('.zg-secret-found button').click();await p.waitForTimeout(700);};
 const move=async(x,y)=>{const r=await p.locator('[data-play-world]').boundingBox();await p.mouse.click(r.x+r.width*x/100,r.y+r.height*y/100);};
 const dig=async()=>{const r=await p.locator('.zg-worm-ground').boundingBox();
 for(let i=0;i<30&&await p.locator('.zg-worm-dig:not(.is-complete)').count();i++){
 await p.mouse.move(r.x+r.width*.5,r.y+r.height*.55);await p.mouse.down();await p.waitForTimeout(60);
 await p.mouse.move(r.x+r.width*.5,r.y+r.height*.16);await p.waitForTimeout(240);
 await p.mouse.move(r.x+r.width*.5,r.y+r.height*.55);await p.waitForTimeout(150);await p.mouse.up();await p.waitForTimeout(220);
 }if(await p.locator('.zg-worm-dig.has-worms').count())await p.locator('.zg-worm-find').click();};
 // Native pickup, inventory inspection and returning movement.
 await start('worm-stick',{},false);await finishDialogue();await p.locator('.zg-secret-found').waitFor();await p.screenshot({path:out+'/stick-pickup.png'});await pickup();assert((await state()).character.inventoryItems.some(i=>i.itemId==='esteros-digging-stick'));
 assert((await state()).flags['worm-stick-taken']);assert.equal(await p.locator('[data-token-id="worm-point-stick"] .zg-story-interaction').count(),0);
 let old=(await state()).position;await move(old.x,old.y-8);await p.waitForFunction(y=>ZargotaStoryPlayer.getState().position.y<y-1,old.y);
 const spot=episode.minigames.wormDig.encounters[0],roll=spot.doneFlag+'-found-roll';
 await start(spot.startNodeId,{},false);assert.equal((await state()).nodeId,'worm-no-tool');assert.equal(await p.locator('.zg-worm-dig').count(),0);
 // Cancel retains the rolled outcome, the point and movement.
 await start(spot.startNodeId,{[roll]:false});await p.locator('.zg-worm-exit').click();await finishDialogue();assert.equal((await state()).flags[roll],false);assert(!(await state()).flags[spot.doneFlag]);assert.equal(await p.locator('[data-token-id="worm-point-mvctoydb-1"] .zg-story-interaction').count(),1);
 old=(await state()).position;await move(old.x,old.y-8);await p.waitForFunction(y=>ZargotaStoryPlayer.getState().position.y<y-1,old.y);
 // Real held mouse motion produces dirt cues and a native food reward.
 await start(spot.startNodeId,{[roll]:true});await p.waitForFunction(()=>Array.from(document.querySelectorAll('.zg-worm-dig img')).every(i=>i.complete&&i.naturalWidth>0));await p.screenshot({path:out+'/digging-before.png'});await dig();await p.screenshot({path:out+'/digging-found.png'});await p.waitForFunction(id=>ZargotaStoryPlayer.getState().nodeId===id,spot.foundNodeId);await finishDialogue();await p.locator('.zg-secret-found').waitFor();await p.screenshot({path:out+'/worms-pickup.png'});await pickup();
 let s=await state();assert(s.flags[spot.doneFlag]);assert.equal(s.character.inventoryItems.find(i=>i.itemId==='esteros-food-worms').qty,1);assert(s.visited.includes(spot.foundNodeId));assert.equal(await p.locator('[data-token-id="worm-point-mvctoydb-1"] .zg-story-interaction').count(),0);
 const media=await p.evaluate(()=>testMedia.filter(a=>a.src?.includes('/surfaces/recorded-v1/')));assert(media.some(a=>a.played));assert(media.every(a=>!a.error&&a.volume<=.25));
 old=s.position;await move(old.x,old.y-8);await p.waitForFunction(y=>ZargotaStoryPlayer.getState().position.y<y-1,old.y);
 // Native inventory inspection retains the image, thought and close behavior.
 await p.locator('.zg-story-bag-button').click();await p.locator('.zg-story-bag-slot[title="Земляные черви"]').click();await p.locator('.zg-story-bag-detail').getByRole('button',{name:'Осмотреть',exact:true}).click();await p.locator('.zg-story-item-inspection').waitFor();assert((await p.locator('.zg-story-item-thought').innerText()).includes('Шевелятся'));await p.screenshot({path:out+'/worms-inspection.png'});await p.keyboard.press('Escape');await p.locator('.zg-story-item-inspection').waitFor({state:'detached'});
 // Keyboard alternative, empty outcome and already-used guard.
 await start(spot.startNodeId,{[roll]:false});await p.keyboard.down('Space');for(let i=0;i<45&&await p.locator('.zg-worm-dig:not(.is-complete)').count();i++){await p.keyboard.press(i%2?'ArrowRight':'ArrowLeft');await p.waitForTimeout(280);}await p.keyboard.up('Space');await p.waitForFunction(id=>ZargotaStoryPlayer.getState().nodeId===id,spot.emptyNodeId);await finishDialogue();assert((await state()).flags[spot.doneFlag]);assert(!(await state()).character.inventoryItems.some(i=>i.itemId==='esteros-food-worms'));
 await start(spot.startNodeId,{[spot.doneFlag]:true});assert.equal((await state()).nodeId,'worm-dug');assert.equal(await p.locator('.zg-worm-dig').count(),0);
 // Mobile rendering and pointer cancellation do not leave dragging stuck.
 await p.setViewportSize({width:390,height:844});await start(spot.startNodeId,{[roll]:true});await p.screenshot({path:out+'/mobile.png'});assert.equal(await p.locator('.zg-worm-dig').evaluate(d=>d.scrollWidth>d.clientWidth),false);await p.keyboard.press('Escape');await finishDialogue();
 assert.deepEqual(errors,[]);console.log('PASS Edge: tool pickup, inventory, no-tool gate, cancel, fixed roll, mouse and keyboard digging, audio decoding/level, food reward, marker removal, resumed movement, mobile layout.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
