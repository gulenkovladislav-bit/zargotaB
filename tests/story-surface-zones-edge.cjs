const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',args:['--autoplay-policy=no-user-gesture-required']});try{
 const p=await b.newPage({viewport:{width:1600,height:1100}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('http://127.0.0.1:17349/**',r=>r.abort());await p.goto('file://'+path.resolve('index.html'));await p.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
 const ep=JSON.parse(fs.readFileSync('story-content/esteros/episode-1-food-search-v1.json')).episode;
 await p.evaluate(e=>{window.baseEpisode=e;window.fixture={id:'surface-test',nodes:e.nodes,speakers:e.speakers,scene:structuredClone(e.scenes.find(s=>s.id==='scene-esteros-food-roots').scene)};fixture.scene.story.zones=[];fixture.scene.story.decorations=[];window.saveSurface=(fn,opts)=>{fn(fixture);if(!opts?.quiet)ZargotaStoryStageEditor.open(fixture,saveSurface,[]);};ZargotaStoryStageEditor.open(fixture,saveSurface,[]);zgStoryEditorOpen('surface-editor-test');const root=document.getElementById('zg-story-editor');root.dataset.workspace='scene';const panel=document.getElementById('zg-story-stage-settings');panel.classList.add('zg-story-embedded');root.querySelector('.zg-story-workspace-pane').append(panel);},ep);
 async function tool(kind,brush=false){await p.locator('.zg-stage-zones-menu summary').click();await p.locator('.zg-zone-menu-row').filter({hasText:kind}).getByRole('button',{name:brush?/Кисть|Пензель/:/^Контур$/}).click();}
 await tool(/Звук и эффект|Звук та ефект/);
 const map=p.locator('.zg-stage-minimap');const r=await map.boundingBox();for(const [x,y] of [[30,35],[70,35],[70,60],[30,60]])await p.mouse.click(r.x+r.width*x/100,r.y+r.height*y/100);
 await p.getByRole('button',{name:/^✓ Завершить контур|^✓ Завершити контур/}).click();
 assert.equal(await p.locator('.zg-object-overlay .is-surface').count(),1);
 assert.equal(await p.evaluate(()=>fixture.scene.story.zones[0].surface),'water');
 await p.getByRole('combobox',{name:/^Поверхность$|^Поверхня$/}).selectOption('grass');
 await p.getByLabel(/Включить визуальный эффект|Увімкнути візуальний ефект/).uncheck();
 assert.equal(await p.evaluate(()=>fixture.scene.story.zones[0].surfaceEffects),false);
 await tool(/Звук и эффект|Звук та ефект/,true);
 const canvas=p.locator('.zg-stage-minimap>canvas'),c=await canvas.boundingBox();
 await p.getByRole('slider',{name:/Размер кисти|Розмір пензля/}).fill('100');
 await p.mouse.move(c.x+c.width*.35,c.y+c.height*.5);await p.mouse.down();await p.mouse.move(c.x+c.width*.65,c.y+c.height*.5,{steps:12});await p.mouse.up();
 await p.locator('.zg-occlusion-brush-tools').getByRole('button',{name:/^Кисть$|^Пензель$/}).click();await p.getByRole('slider',{name:/Размер кисти|Розмір пензля/}).fill('40');
 await p.mouse.click(c.x+c.width*.5,c.y+c.height*.5);
 await p.getByRole('button',{name:/Сохранить маску|Зберегти маску/}).click();
 assert.equal(await p.evaluate(()=>fixture.scene.story.zones.at(-1).surface),'water');
 assert(await p.getByRole('button',{name:/Редактировать кистью|Редагувати пензлем/}).isVisible());
 await p.evaluate(async()=>{fixture=JSON.parse(JSON.stringify(fixture));window.painted=fixture.scene.story.zones.at(-1);await ZargotaSurfaceZones.prepare(painted.areaBitmap).loaded;});
 const coverage=await p.evaluate(()=>[ZargotaSurfaceZones.contains(painted.areaBitmap,{x:40,y:50}),ZargotaSurfaceZones.contains(painted.areaBitmap,{x:50,y:50}),ZargotaSurfaceZones.contains(painted.areaBitmap,{x:20,y:50})]);assert.deepEqual(coverage,[true,false,false]);

 const beforeVisibility=await p.evaluate(()=>JSON.stringify(fixture));
 await p.locator('.zg-zone-visibility').click();
 assert(await p.locator('.zg-object-overlay [data-zone-id]').evaluateAll(nodes=>nodes.length===2&&nodes.every(n=>getComputedStyle(n).visibility==='hidden')));
 assert(await p.locator('.zg-stage-pin.selected').isVisible(),'zone pin remains selectable');
 await p.evaluate(()=>ZargotaStoryStageEditor.open(fixture,saveSurface,[]));
 assert.equal(await p.locator('.zg-zone-visibility').getAttribute('aria-pressed'),'false','visibility survives inspector rerender');
 await tool(/Звук и эффект|Звук та ефект/);
 assert.equal(await p.locator('.zg-object-overlay polygon:not([data-zone-id])').evaluate(n=>getComputedStyle(n).visibility),'visible','new contour stays visible');
 await p.getByRole('button',{name:/^Отмена$|^Скасувати$/}).click();
 assert.equal(await p.evaluate(()=>JSON.stringify(fixture)),beforeVisibility,'visibility must not alter episode');
 await p.locator('.zg-zone-visibility').click();
 assert(await p.locator('.zg-object-overlay [data-zone-id]').evaluateAll(nodes=>nodes.every(n=>getComputedStyle(n).visibility==='visible')));
 fs.mkdirSync('output/surface-zones-review',{recursive:true});await p.screenshot({path:'output/surface-zones-review/editor.png'});
 // Painted zones retain geometry when switching purpose through the same inspector.
 await p.getByRole('button',{name:/^Преграда$|^Перешкода$/}).click();
 assert.equal(await p.evaluate(()=>fixture.scene.story.zones.at(-1).blocked),true);
 assert.equal(await p.evaluate(()=>!!ZargotaStoryEnvironment.blockedZone([fixture.scene.story.zones.at(-1)],{x:20,y:50},{x:45,y:50},{})),true);
 await p.getByRole('button',{name:/^Перекрытие токенов$|^Перекриття токенів$/}).click();
 assert(await p.evaluate(()=>!!fixture.scene.story.zones.at(-1).occlusionBitmap));
 await p.getByRole('button',{name:/^Звук и эффект шагов$|^Звук та ефект кроків$/}).click();
 assert(await p.evaluate(()=>!!fixture.scene.story.zones.at(-1).areaBitmap));
 // Runtime uses actual gait, not a continuously looping sound, and respects mute/effect flags.
 const runtime=await p.evaluate(()=>{
  const world=document.createElement('div');document.body.appendChild(world);window.surfaceWorld=world;
  let count=0;const shots=[];const Native=window.Audio;window.Audio=function(src){const a=new Native(src);if(src.includes('/surfaces/')){count++;shots.push(a);}return a;};
  const env=ZargotaStoryEnvironment.create();const surface={id:'water',surface:'water',surfaceVolume:.2,points:[[0,0],[100,0],[100,100],[0,100]],surfaceEffects:true};const settings={zones:[surface],boardWidth:24,boardHeight:16};env.scene(settings,world,'test');env.setSound(true);env.position({x:40,y:50},{});
  const token=document.createElement('div');token.style.width='64px';world.appendChild(token);const scene={boardWidth:24,boardHeight:16};
  for(let t=0;t<1800;t+=16)ZargotaStoryWalk.update(token,world,scene,{x:40+t/200,y:50},t,false,false,point=>env.surfaceStep(point,world,scene,false));
  const moving=count,marks=world.querySelectorAll('.zg-surface-step.is-water').length;
  for(let t=1800;t<2800;t+=16)ZargotaStoryWalk.update(token,world,scene,{x:48.96,y:50},t,false,false,point=>env.surfaceStep(point,world,scene,false));
  const standing=count;env.setSound(false);env.surfaceStep({x:45,y:50},world,scene,false);const muted=count;
  surface.surface='grass';surface.surfaceEffects=false;env.setSound(true);const before=world.querySelectorAll('.zg-surface-step').length;env.surfaceStep({x:45,y:50},world,scene,false);const after=world.querySelectorAll('.zg-surface-step').length;
  surface.surfaceEffects=true;env.surfaceStep({x:45,y:50},world,scene,false);const grass=world.querySelectorAll('.zg-surface-step.is-grass').length;
  const volume=shots.at(-1).volume;env.dispose();return {moving,standing,muted,marks,before,after,grass,volume,stopped:shots.every(a=>a.paused)};
 });
 assert(runtime.moving>=2&&runtime.moving<=7,JSON.stringify(runtime));assert.equal(runtime.standing,runtime.moving);assert.equal(runtime.muted,runtime.moving);assert(runtime.marks>0);assert.equal(runtime.after,runtime.before);assert.equal(runtime.grass,1);assert(runtime.volume<=.12);assert(runtime.stopped);
 await p.waitForTimeout(1100);assert.equal(await p.locator('.zg-surface-step').count(),0,'effects clean themselves up');
 // Exercise the actual player movement handler, not just the gait helper.
 await p.evaluate(()=>{ZargotaStoryStageEditor.close();zgStoryEditorClose();window.playerSteps=[];const Native=window.Audio;window.Audio=function(src){const a=new Native(src);if(String(src).includes('/surfaces/'))playerSteps.push(a);return a;};
 const scene={boardWidth:24,boardHeight:16,gridSize:64,layers:[],tokens:[{id:'hero',x:40,y:50}],story:{cameraZoom:1,zones:[{id:'water',surface:'water',surfaceVolume:.2,points:[[0,0],[100,0],[100,100],[0,100]]}]}};
 ZargotaStoryPlayer.start({intro:{enabled:false},heroTokenId:'hero',activeSceneId:'s',scene,nodes:[],testLocation:true});});
 const hero=p.locator('.zg-story-player [data-token-id="hero"]');await hero.waitFor();const h=await hero.boundingBox();await p.mouse.click(h.x+h.width/2+240,h.y+h.height/2);
 await p.waitForFunction(()=>window.playerSteps.length>0);await p.waitForSelector('.zg-surface-step.is-water');
 await p.waitForFunction(()=>!document.querySelector('.zg-story-player [data-token-id="hero"]').classList.contains('is-walking'));
 const steps=await p.evaluate(()=>playerSteps.length);await p.waitForTimeout(750);assert.equal(await p.evaluate(()=>playerSteps.length),steps);
 assert(await p.evaluate(()=>playerSteps.every(a=>a.volume<=.12&&a.error===null)));await p.evaluate(()=>ZargotaStoryPlayer.stop());
 assert.deepEqual(errors,[]);console.log('PASS Edge: polygon/brush, eraser hole, persistence, purpose switching, bitmap collision, actual player movement, gait-only water/grass, mute, low volume, effect toggle and cleanup.');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
