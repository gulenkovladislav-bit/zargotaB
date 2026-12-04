const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',args:['--autoplay-policy=no-user-gesture-required']});try{
 const p=await b.newPage({viewport:{width:1600,height:1100}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('http://127.0.0.1:17349/**',r=>r.abort());await p.goto('file://'+path.resolve('index.html'));await p.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
 const ep=JSON.parse(fs.readFileSync('story-content/esteros/episode-1-food-search-v1.json')).episode;
 await p.evaluate(e=>{window.baseEpisode=e;window.fixture={id:'surface-test',nodes:e.nodes,speakers:e.speakers,scene:structuredClone(e.scenes.find(s=>s.id==='scene-esteros-food-roots').scene)};fixture.scene.story.zones=[];fixture.scene.story.decorations=[];window.saveSurface=(fn,opts)=>{fn(fixture);if(!opts?.quiet)ZargotaStoryStageEditor.open(fixture,saveSurface,[]);};ZargotaStoryStageEditor.open(fixture,saveSurface,[]);zgStoryEditorOpen('surface-editor-test');const root=document.getElementById('zg-story-editor');root.dataset.workspace='scene';const panel=document.getElementById('zg-story-stage-settings');panel.classList.add('zg-story-embedded');root.querySelector('.zg-story-workspace-pane').append(panel);},ep);
 const original={id:'ripple-source',kind:'ripples',name:'Ripple source',nameUk:'Кола',x:46.57333333333333,y:12.329999999999998,size:160,height:180,count:3,opacity:.48,duration:12,enabled:true};
 await p.evaluate(o=>{fixture.scene.story.decorations=[o];ZargotaStoryStageEditor.open(fixture,saveSurface,[]);},original);
 await p.locator('.zg-stage-pin[title="Ripple source"]').click();
 const controls=p.locator('.zg-stage-selection .zg-number-control');
 await controls.first().waitFor();
 assert.deepEqual(await p.evaluate(()=>fixture.scene.story.decorations[0]),original,'opening inspector does not quantize saved values');
 const field=(rx)=>controls.filter({has:p.locator('.zg-number-caption').filter({hasText:rx})}).first();
 const y=field(/^Y/);assert((await y.locator('input[type=number]').inputValue()).length<10,'trim floating point noise');
 const height=field(/Высота области|Висота ділянки/);await height.locator('input[type=number]').fill('245');await height.locator('input[type=number]').press('Tab');assert.equal(await p.evaluate(()=>fixture.scene.story.decorations[0].height),245);
 await height.locator('input[type=range]').fill('310');await height.locator('input[type=range]').dispatchEvent('change');assert.equal(await p.evaluate(()=>fixture.scene.story.decorations[0].height),310);assert.equal(await height.locator('input[type=number]').inputValue(),'310');
 const opacity=field(/Непрозрачность|Непрозорість/);await opacity.locator('input[type=number]').fill('0.65');await opacity.locator('input[type=number]').press('Tab');assert.equal(await p.evaluate(()=>fixture.scene.story.decorations[0].opacity),.65);
 await opacity.locator('input[type=range]').focus();await p.keyboard.press('ArrowLeft');assert.equal(await p.evaluate(()=>fixture.scene.story.decorations[0].opacity),.6);
 // Existing native range also gets exact entry and remains connected to its original setter.
 const camera=p.locator('.zg-number-control').filter({has:p.locator('.zg-number-caption').filter({hasText:/Вид игрока|Вигляд гравця/})}).first();
 await p.locator('.zg-stage-tabs button[data-mode=scene]').click();
 if(await camera.count()){await camera.locator('input[type=number]').fill('1.7');await camera.locator('input[type=number]').press('Tab');assert.equal(await camera.locator('input[type=range]').inputValue(),'1.7');assert.equal(await p.evaluate(()=>fixture.scene.story.cameraZoom),1.7);}
 await p.locator('.zg-stage-tabs button[data-mode=object]').click();
 fs.mkdirSync('output/number-controls-review',{recursive:true});
 for(const width of [1600,1100,850]){await p.setViewportSize({width,height:1100});await height.scrollIntoViewIfNeeded();const box=await height.evaluate(el=>{const r=el.getBoundingClientRect();return {height:r.height,width:r.width,scroll:el.scrollWidth,client:el.clientWidth};});assert(box.height<65,'compact height at '+width+JSON.stringify(box));assert(box.scroll<=box.client+1,'no control overflow at '+width);}
 await p.setViewportSize({width:1600,height:1100});await controls.first().scrollIntoViewIfNeeded();await p.screenshot({path:'output/number-controls-review/ru.png'});
 await p.evaluate(()=>{ZargotaI18n.setLocale('uk');ZargotaStoryStageEditor.open(fixture,saveSurface,[]);});await p.locator('.zg-stage-pin[data-stage-id="ripple-source"]').click();await p.locator('.zg-stage-selection .zg-number-control').first().waitFor();assert.match(await p.locator('.zg-stage-selection').innerText(),/Висота ділянки/);await p.screenshot({path:'output/number-controls-review/uk.png'});
 assert.deepEqual(errors,[]);console.log('PASS Edge: saved precision preserved on open; numeric and slider edits; keyboard; compact layout at 1600/1100/850; RU/UK.');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
