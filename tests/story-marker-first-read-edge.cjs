const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});try{
 const p=await b.newPage({viewport:{width:1440,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('http://127.0.0.1:17349/**',r=>r.abort());await p.goto('file://'+path.resolve('index.html'));await p.waitForFunction(()=>window.ZargotaStoryPlayer);await p.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
 const e=JSON.parse(fs.readFileSync('story-content/esteros/episode-1-food-search-v1.json')).episode;
 await p.evaluate(e=>{
  e.intro={enabled:false};e.walkable=null;e.quests=[];e.storyItems=[];e.minigames={};e.heroTokenId='hero';e.startSceneId=e.activeSceneId='shore';e.testLocation=true;e.testDialogueId='travel';
  const base={boardWidth:24,boardHeight:16,gridSize:64,story:{},tokens:[{id:'hero',x:50,y:50,size:64}]};
  const roots=structuredClone(base);roots.tokens.push({id:'direct',type:'note',entryId:'empty',name:'Direct',x:53,y:50,size:32},{id:'mapped',type:'note',name:'Mapped',x:47,y:50,size:32},{id:'guarded',type:'note',entryId:'guard',markerUntilFlag:'collected',name:'Guarded',x:50,y:55,size:32});
  e.scene=base;e.scenes=[{id:'shore',scene:base},{id:'roots',scene:roots}];e.interactions={mapped:{entryId:'rotten'}};
  const node=(id,extra)=>({id,text:id,textUk:id,textAnimation:'none',typingSound:'off',links:[],...extra});
  e.nodes=[node('travel',{links:[{id:'go',sceneId:'roots',label:'Go',labelUk:'Go',delayMs:0}]}),node('empty'),node('rotten',{slides:[{text:'Last',textUk:'Last'}]}),node('guard')];
  ZargotaStoryPlayer.startTest(e,()=>{});
 },e);
 const root=p.locator('#zg-story-player');await root.locator('.zg-story-answers button').click();
 await p.waitForFunction(()=>ZargotaStoryPlayer.getState().sceneId==='roots'&&!document.querySelector('.zg-story-scene-fade'));
 async function read(id,node,pages=1){await root.locator(`[data-token-id="${id}"]`).click();await p.waitForFunction(id=>ZargotaStoryPlayer.getState().nodeId===id,node);for(let i=0;i<pages;i++){await p.keyboard.press('Space');await p.waitForTimeout(100);}await p.waitForFunction(()=>ZargotaStoryPlayer.getState().nodeId===null);}
 await read('direct','empty');
 assert.equal(await root.locator('[data-token-id=direct] .zg-story-interaction').count(),0,'first read after travel immediately removes marker');
 assert.equal(await p.evaluate(()=>ZargotaStoryPlayer.getState().completedDialogues.empty),true);
 assert.equal(await root.locator('[data-token-id=mapped] .zg-story-interaction').count(),1,'unread place remains marked');
 await read('mapped','rotten',2);assert.equal(await root.locator('[data-token-id=mapped] .zg-story-interaction').count(),0,'mapped multi-page dialogue also hides after first reading');
 await read('guarded','guard');assert.equal(await root.locator('[data-token-id=guarded] .zg-story-interaction').count(),1,'explicit unfinished-task marker remains');
 await p.evaluate(()=>new Promise(resolve=>ZargotaStoryPlayer.travel('shore',resolve)));await p.evaluate(()=>new Promise(resolve=>ZargotaStoryPlayer.travel('roots',resolve)));
 assert.equal(await root.locator('[data-token-id=direct] .zg-story-interaction').count(),0,'marker stays hidden after returning');
 assert.equal(await root.locator('[data-token-id=mapped] .zg-story-interaction').count(),0);
 await read('direct','empty');assert.equal(await root.locator('[data-token-id=direct]').isVisible(),true,'rereading remains possible');
 assert.deepEqual(errors,[]);console.log('PASS Edge: first read after scene transition, direct/mapped/multi-page markers, unread and conditional markers, return and reread.');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
