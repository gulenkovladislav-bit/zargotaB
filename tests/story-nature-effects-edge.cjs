const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
 try {
  const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await page.route('http://127.0.0.1:17349/**',r=>r.abort());
  await page.goto('file://'+path.resolve('index.html'));await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
  const episode=JSON.parse(fs.readFileSync('story-content/esteros/episode-1-food-search-v1.json')).episode;
  await page.evaluate(e=>{
   window.natureEpisode=e;window.fixture={id:'nature-test',nodes:e.nodes,speakers:e.speakers,scene:structuredClone(e.scenes.find(s=>s.id==='scene-esteros-food-backwater').scene)};
   fixture.scene.story.decorations=[];
   window.saveNature=(fn,opts)=>{fn(fixture);if(!opts?.quiet)ZargotaStoryStageEditor.open(fixture,saveNature,[]);};
   ZargotaStoryStageEditor.open(fixture,saveNature,[]);zgStoryEditorOpen('nature-editor-test');const root=document.getElementById('zg-story-editor');root.dataset.workspace='scene';const panel=document.getElementById('zg-story-stage-settings');panel.classList.add('zg-story-embedded');root.querySelector('.zg-story-workspace-pane').append(panel);
  },episode);
  const kinds=['fallingLeaves','groundLeaves','swampMist','worms','beetles','reedFluff','waterBubbles','gnats','roofDrips','hearthSmoke'];
  for(const kind of kinds){
   const menu=page.locator('.zg-stage-effects-menu').filter({has:page.locator('summary').filter({hasText:/Анимации и эффекты|Анімації та ефекти/})});await menu.locator(':scope > summary').scrollIntoViewIfNeeded();await page.waitForTimeout(200);if(!await menu.evaluate(e=>e.open))await menu.locator(':scope > summary').click();await page.waitForTimeout(150);
   const group=page.locator('.zg-stage-effect-group').filter({has:page.locator('[data-nature-kind='+kind+']')});if(!await group.evaluate(e=>e.open))await group.locator(':scope > summary').click();
   await page.locator('[data-nature-kind='+kind+']').click({timeout:5000});
   const effect=page.locator('.zg-stage-minimap .is-'+kind);assert.equal(await effect.count(),1);
   assert.equal(await effect.evaluate(e=>getComputedStyle(e).pointerEvents),'none');
   const particleSize=page.locator('[data-effect-property=particleSize]');
   const limits=await page.evaluate(k=>ZargotaStoryEnvironment.natureLimits(k),kind);
   assert.equal(Number(await particleSize.getAttribute('min')),limits.particleMin);
   assert.equal(Number(await particleSize.getAttribute('max')),limits.particleMax);
   if(kind==='hearthSmoke')assert.equal(Number(await particleSize.inputValue()),48,'smoke default not clamped to old 32px particle limit');
   const count=page.getByLabel(/^Количество$|^Кількість$/);await count.fill('6');await count.dispatchEvent('change');
   assert.equal(await effect.locator('.zg-nature-particle').count(),6);
   const height=page.getByRole('spinbutton',{name:/Высота области|Висота ділянки/});await height.fill('240');await height.press('Tab');await page.waitForTimeout(100);
   assert.equal(await effect.evaluate(e=>e.style.height),'240px');
   assert.equal(await page.locator('.zg-stage-water-area.selected .zg-effect-resize-handle').count(),8);
   const moving=effect.locator(kind==='waterBubbles'||kind==='roofDrips'?'.zg-nature-body':'.zg-nature-particle').first();
   await moving.evaluate((e,kind)=>{const a=e.getAnimations()[0],phase=kind==='waterBubbles'?.11:kind==='roofDrips'?.06:.25;a.currentTime=Number(a.effect.getTiming().duration)*(1+phase)+Number(a.effect.getTiming().delay);},kind);
   const before=await moving.evaluate(e=>getComputedStyle(e).offsetDistance+' '+getComputedStyle(e).transform);
   await page.waitForTimeout(220);
   const after=await moving.evaluate(e=>getComputedStyle(e).offsetDistance+' '+getComputedStyle(e).transform);
   assert.notEqual(after,before,kind+' animates');
  }
  // Resize a nature area through the same direct manipulation handles.
  const handle=page.locator('.zg-stage-water-area.selected [data-resize-edge=e]');await handle.scrollIntoViewIfNeeded();
  const rect=await handle.boundingBox(),scale=await page.locator('.zg-stage-minimap').evaluate(e=>e.getBoundingClientRect().width/e.offsetWidth);
  const oldWidth=await page.evaluate(()=>fixture.scene.story.decorations.at(-1).size);
  await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await page.mouse.down();await page.mouse.move(rect.x+rect.width/2+40*scale,rect.y+rect.height/2,{steps:8});await page.mouse.up();
  assert(Math.abs(await page.evaluate(()=>fixture.scene.story.decorations.at(-1).size)-oldWidth-40)<2);
  const saved=await page.evaluate(()=>JSON.stringify(fixture));
  await page.evaluate(s=>{fixture=JSON.parse(s);ZargotaStoryStageEditor.open(fixture,saveNature,[]);},saved);
  assert.equal(await page.locator('.zg-stage-minimap .zg-nature-area').count(),10);
  await page.getByRole('button',{name:/Дублировать эффект|Дублювати ефект/}).click();
  assert.equal(await page.locator('.zg-stage-minimap .is-hearthSmoke').count(),2);
  await page.getByRole('button',{name:/Удалить выбранное|Видалити вибране/}).click();
  assert.equal(await page.locator('.zg-stage-minimap .is-hearthSmoke').count(),1);
  await page.locator('.zg-stage-minimap').scrollIntoViewIfNeeded();await page.waitForTimeout(200);
  fs.mkdirSync('output/nature-effects-review',{recursive:true});await page.screenshot({path:'output/nature-effects-review/editor.png'});
  await page.evaluate(()=>{
   ZargotaStoryStageEditor.close();const e=structuredClone(natureEpisode);e.intro={enabled:false};e.nodes=[];e.quests=[];e.testLocation=true;
   e.startSceneId=e.activeSceneId='scene-esteros-food-backwater';e.scene=e.scenes.find(s=>s.id===e.activeSceneId).scene;
   e.scene.story.decorations=ZargotaStoryEnvironment.naturePresets.map((p,i)=>({...p,id:'nature-'+i,x:[20,57,33,60,68,40,37,52,77,81][i],y:[30,67,45,78,65,23,52,48,35,25][i]}));
   e.scene.story.zones=[];e.scene.story.ambience='';ZargotaStoryPlayer.start(e);
  });
  await page.waitForFunction(()=>document.querySelectorAll('#zg-story-player .zg-nature-area').length===10);
  await page.waitForTimeout(1200);await page.screenshot({path:'output/nature-effects-review/player.png'});
  assert(await page.locator('#zg-story-player .zg-nature-area').first().evaluate(e=>e.getAnimations({subtree:true}).length)>0);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.locator('#zg-story-player .zg-nature-area').evaluateAll(areas=>areas.flatMap(area=>area.getAnimations({subtree:true})).length),0,'all nature motion stops under reduced motion');
  await page.evaluate(()=>ZargotaStoryPlayer.stop());assert.equal(await page.locator('#zg-story-player .zg-nature-area').count(),0);
  // Seed/layout round-trip and defensive bounds are tested through the real renderer.
  const checks=await page.evaluate(()=>{
   const world=document.createElement('div');document.body.appendChild(world);
   const items=ZargotaStoryEnvironment.naturePresets.filter(p=>p.ambient).map((p,i)=>({...p,id:'seed-'+i,x:50,y:50}));
   const first=ZargotaStoryEnvironment.render({decorations:items},world).innerHTML;world.replaceChildren();
   const second=ZargotaStoryEnvironment.render({decorations:JSON.parse(JSON.stringify(items))},world).innerHTML;world.replaceChildren();
   const host=ZargotaStoryEnvironment.render({decorations:items.map(p=>({...p,size:-100,height:-100,count:9999,particleSize:9999,opacity:8,speed:-10})).concat([{kind:'hearthSmoke',id:'cold-hearth',enabled:false}])},world);
   const clamped=[...host.children].map(e=>({id:e.dataset.effectId,width:e.style.width,height:e.style.height,opacity:e.style.opacity,count:e.querySelectorAll('.zg-nature-particle').length,finite:!e.innerHTML.includes('NaN')&&!e.innerHTML.includes('Infinity')}));
   const counts=items.map(p=>ZargotaStoryEnvironment.natureLimits(p.kind).countMax);world.remove();return {same:first===second,clamped,counts};
  });
  assert(checks.same,'seeded motion survives JSON round-trip');assert.equal(checks.clamped.length,5,'disabled hearth smoke is absent');
  checks.clamped.forEach((item,i)=>{assert.equal(item.count,checks.counts[i]);assert.equal(item.width,'20px');assert.equal(item.height,'20px');assert.equal(item.opacity,'1');assert(item.finite);});
  assert.deepEqual(errors,[]);console.log('PASS nature: ten presets add/edit/save/reload, resize handles, duplicate/delete, actual player, animation, reduced motion, cleanup.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
