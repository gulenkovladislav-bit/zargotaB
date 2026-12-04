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
  fs.mkdirSync('output/effects-brush-review',{recursive:true});
  const menu=page.locator('.zg-stage-effects-menu').filter({has:page.locator('summary').filter({hasText:/Анимации и эффекты|Анімації та ефекти/})});
  await menu.locator(':scope > summary').click();await menu.locator('[data-effect-group=water] > summary').click();
  for(const label of [/^＋ Вода$/, /^＋ Мухи$/, /PNG/])assert.equal(await menu.getByRole('button',{name:label,includeHidden:true}).count(),1,'all effects live in dropdown');
  assert.equal(await page.locator('.zg-stage-toolbar > button').filter({hasText:/^(＋ )?(Вода|Мухи|Хмара PNG|Облако PNG)$/}).count(),0);
  await page.screenshot({path:'output/effects-brush-review/menu.png'});
  await page.locator('[data-surf-brush]').click();
  const brush=page.locator('.zg-stage-minimap > canvas');
  await brush.scrollIntoViewIfNeeded();
  let r=await brush.boundingBox();
  await page.mouse.move(r.x+r.width*.25,r.y+r.height*.36);await page.mouse.down();
  await page.mouse.move(r.x+r.width*.4,r.y+r.height*.4,{steps:10});
  await page.mouse.move(r.x+r.width*.65,r.y+r.height*.45,{steps:14});await page.mouse.up();
  await page.getByRole('button',{name:/Сохранить маску|Зберегти маску/}).click();
  const painted=await page.evaluate(()=>fixture.scene.story.decorations[0]);
  assert.equal(painted.kind,'water');assert.equal(painted.waterMode,'surf');assert(painted.waterMask.data.length>100);assert(Math.abs(painted.x-45)<1.5&&Math.abs(painted.y-40.5)<1.5,'brush bounds use scene coordinates');
  assert(painted.size<await page.evaluate(()=>fixture.scene.boardWidth*fixture.scene.gridSize),'cropped mask, not full scene');
  const water=page.locator('.zg-stage-minimap .has-water-mask');assert.equal(await water.count(),1);
  assert.match(await water.evaluate(e=>getComputedStyle(e).maskImage),/data:image/);
  assert.equal(await water.locator('span.zg-story-effect-texture').count(),0,'no tiled horizontal texture');await page.waitForFunction(()=>document.querySelector('.zg-stage-minimap .zg-surf-foam')?.dataset.ready==='true');assert.equal(await water.locator('canvas.zg-surf-foam').count(),1,'contour foam canvas');
  await page.waitForTimeout(2000);await page.screenshot({path:'output/effects-brush-review/painted.png'});
  await water.screenshot({path:'output/effects-brush-review/foam-detail.png'});
  await page.getByRole('button',{name:/Рисовать прибой кистью|Малювати прибій пензлем/}).click();
  await page.waitForFunction(()=>!Array.from(document.querySelectorAll('.zg-occlusion-brush-tools button')).find(e=>/Сохранить маску|Зберегти маску/.test(e.textContent)).disabled);
  await page.getByRole('button',{name:/Сохранить маску|Зберегти маску/}).click();
  const roundtrip=await page.evaluate(()=>fixture.scene.story.decorations[0]);
  assert(Math.abs(roundtrip.x-painted.x)<.1&&Math.abs(roundtrip.y-painted.y)<.1&&Math.abs(roundtrip.size-painted.size)<2,'editing mask preserves position and size');
  await page.getByRole('button',{name:/Рисовать прибой кистью|Малювати прибій пензлем/}).click();
  await page.locator('.zg-occlusion-brush-tools').getByRole('button',{name:/Отмена|Скасувати/}).click();
  assert.equal(await brush.count(),0);assert.deepEqual(await page.evaluate(()=>fixture.scene.story.decorations[0]),roundtrip,'cancel leaves stored mask intact');
  // The shared renderer must apply the same mask outside the editor too.
  await page.evaluate(()=>{const host=document.createElement('div');host.id='mask-player-check';document.body.append(host);ZargotaStoryEnvironment.render(fixture.scene.story,host);});
  assert.equal(await page.locator('#mask-player-check .has-water-mask').count(),1);
  await page.evaluate(()=>document.getElementById('mask-player-check').remove());
  assert.deepEqual(errors,[]);console.log('PASS Edge: one effects dropdown, cloud/water/flies, painted curved surf mask, roundtrip and cancel, shared player rendering');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
