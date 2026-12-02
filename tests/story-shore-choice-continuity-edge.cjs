const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
// EPISODE_FILE runs the untouched live exchange snapshot, including intro, quests and scene hooks.
(async()=>{const b=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});try{
 const p=await b.newPage({viewport:{width:1600,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('http://127.0.0.1:17349/**',r=>r.abort());await p.goto('file://'+path.resolve('index.html'));
 await p.waitForFunction(()=>window.ZargotaStoryPlayer);await p.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
 const episode=JSON.parse(fs.readFileSync(process.env.EPISODE_FILE||'story-content/esteros/episode-1-food-search-v1.json')).episode;
 const fragment=JSON.parse(fs.readFileSync('story-content/esteros/shore-choice-continuation-v1.json'));
 if(!process.env.EPISODE_FILE){
  for(const n of fragment.nodes){const at=episode.nodes.findIndex(x=>x.id===n.id);if(at<0)episode.nodes.push(n);else episode.nodes[at]=n;}
  const opening=episode.nodes.find(n=>n.id==='dialog-1');opening.branchShared=true;opening.links=[{id:'test-continue',to:fragment.choiceId}];
  episode.intro={...episode.intro,enabled:true,dialogueId:opening.id};
 }
 const choice=episode.nodes.find(n=>n.id===fragment.choiceId);assert.equal(choice.links.length,2);
 for(const index of [0,1]){
  await p.evaluate(e=>{window.backgroundObserver?.disconnect();ZargotaStoryPlayer.stop();ZargotaStoryPlayer.start(e);},episode);
  await p.waitForFunction(()=>ZargotaStoryPlayer.getState()?.nodeId==='dialog-1',null,{timeout:35000});
  await p.waitForTimeout(1000);
  await p.evaluate(()=>{window.backgroundMutations=[];window.backdrop=document.querySelector('.zg-story-inspection');window.initialContext=backdrop.dataset.context;
   window.backgroundObserver=new MutationObserver(ms=>{for(const m of ms)backgroundMutations.push([m.attributeName,m.oldValue,backdrop.getAttribute(m.attributeName)]);});
   backgroundObserver.observe(backdrop,{attributes:true,attributeOldValue:true,attributeFilter:['hidden','class','data-context']});
  });
  for(let n=0;n<30;n++){if(await p.evaluate(()=>ZargotaStoryPlayer.getState().nodeId!=='dialog-1'))break;await p.keyboard.press('Space');await p.waitForTimeout(120);}
  await p.waitForFunction(id=>ZargotaStoryPlayer.getState().nodeId===id,choice.id);
  assert.deepEqual(await p.evaluate(()=>backgroundMutations),[],'river backdrop is not hidden, rebuilt or reanimated before choice');
  await p.locator('#zg-story-player .zg-story-answers button').nth(index).click();
  await p.locator('.zg-esteros-resolve').waitFor();
  assert.equal(await p.evaluate(()=>ZargotaStoryPlayer.getState().nodeId),choice.id,'follow-up waits for real effect');
  assert.equal(await p.locator('#zg-story-player .zg-story-dialogue').isVisible(),false);
  assert.equal(await p.evaluate(()=>ZargotaStoryPlayer.getState().esterosResolve.hope),index===0?2:4);
  await p.waitForFunction(id=>ZargotaStoryPlayer.getState().nodeId===id,choice.links[index].to,{timeout:25000});
  assert.equal(await p.locator('.zg-esteros-resolve').count(),0);
  assert.deepEqual(await p.evaluate(()=>backgroundMutations),[],'river stays continuous through reward and follow-up');
  assert.equal(await p.evaluate(()=>getComputedStyle(backdrop).opacity),'1');
 }
 assert.deepEqual(errors,[]);console.log('PASS Edge: full opening → choice → both real effects → follow-up; continuous river, no map flash, correct balance, no page errors.');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
