const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',args:['--autoplay-policy=no-user-gesture-required']});try{
 const p=await b.newPage({viewport:{width:1600,height:1100}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('http://127.0.0.1:17349/**',r=>r.abort());await p.goto('file://'+path.resolve('index.html'));await p.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
 const ep=JSON.parse(fs.readFileSync('story-content/esteros/episode-1-food-search-v1.json')).episode;
 await p.evaluate(e=>{window.baseEpisode=e;window.fixture={id:'surface-test',nodes:e.nodes,speakers:e.speakers,scene:structuredClone(e.scenes.find(s=>s.id==='scene-esteros-food-roots').scene)};fixture.scene.story.zones=[];fixture.scene.story.decorations=[];window.saveSurface=(fn,opts)=>{fn(fixture);if(!opts?.quiet)ZargotaStoryStageEditor.open(fixture,saveSurface,[]);};ZargotaStoryStageEditor.open(fixture,saveSurface,[]);zgStoryEditorOpen('surface-editor-test');const root=document.getElementById('zg-story-editor');root.dataset.workspace='scene';const panel=document.getElementById('zg-story-stage-settings');panel.classList.add('zg-story-embedded');root.querySelector('.zg-story-workspace-pane').append(panel);},ep);


 const original={id:'ripple-source',kind:'ripples',name:'Ripple source',nameUk:'Кола',x:50,y:50,size:250,height:130,count:4,opacity:.42,duration:13,enabled:true};
 await p.evaluate(o=>{fixture.scene.story.decorations=[o];ZargotaStoryStageEditor.open(fixture,saveSurface,[]);},original);
 await p.locator('.zg-stage-pin[title="Ripple source"]').click();
 await p.keyboard.press('Control+c');await p.locator('.zg-stage-clipboard').waitFor({state:'visible'});
 assert.match(await p.locator('.zg-stage-clipboard').innerText(),/скопирован|скопійовано/);
 const r=await p.locator('.zg-stage-minimap').boundingBox();await p.mouse.move(r.x+r.width*.35,r.y+r.height*.45);await p.keyboard.press('Control+v');
 await p.waitForFunction(()=>fixture.scene.story.decorations.length===2);
 const copy=await p.evaluate(()=>fixture.scene.story.decorations[1]);assert.notEqual(copy.id,original.id);assert(Math.abs(copy.x-35)<.2);assert(Math.abs(copy.y-45)<.2);
 for(const key of Object.keys(original).filter(k=>!['id','x','y'].includes(k)))assert.deepEqual(copy[key],original[key]);
 assert.deepEqual(await p.evaluate(()=>fixture.scene.story.decorations[0]),original);
 assert.match(await p.locator('.zg-stage-clipboard').innerText(),/вставлен|вставлено/);
 // Copy survives a location switch; Ctrl/Cmd on fields must not duplicate anything.
 await p.evaluate(()=>{fixture.id='second-location';fixture.scene.story.decorations=[];ZargotaStoryStageEditor.open(fixture,saveSurface,[]);});
 await p.keyboard.press('Meta+v');await p.waitForFunction(()=>fixture.scene.story.decorations.length===1);
 const field=p.locator('.zg-stage-fields input[type=text]').first();await field.focus();await p.keyboard.press('Control+c');await p.keyboard.press('Control+v');assert.equal(await p.evaluate(()=>fixture.scene.story.decorations.length),1);
 await p.locator('.zg-stage-clipboard').getByRole('button',{name:/^Вставить$|^Вставити$/}).click();assert.equal(await p.evaluate(()=>fixture.scene.story.decorations.length),2);
 const ids=await p.evaluate(()=>fixture.scene.story.decorations.map(d=>d.id));assert.equal(new Set(ids).size,2);
 fs.mkdirSync('output/surface-zones-review',{recursive:true});
 for(const width of [1600,1100,850]){await p.setViewportSize({width,height:1000});const fits=await p.locator('.zg-stage-clipboard').evaluate(el=>{const r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();return r.width<300&&r.height<45&&r.left>=p.left&&r.right<=p.right+1;});assert(fits,'compact clipboard at '+width);}
 await p.screenshot({path:'output/surface-zones-review/clipboard.png'});
 await p.getByRole('button',{name:/Очистить буфер эффектов|Очистити буфер ефектів/}).click();assert(await p.locator('.zg-stage-clipboard').isHidden());await p.keyboard.press('Control+v');assert.equal(await p.evaluate(()=>fixture.scene.story.decorations.length),2);
 await p.locator('.zg-stage-pin.selected').click();await p.keyboard.press('Meta+c');assert(await p.locator('.zg-stage-clipboard').isVisible());await p.evaluate(()=>ZargotaStoryStageEditor.close());await p.keyboard.press('Control+v');assert.equal(await p.evaluate(()=>fixture.scene.story.decorations.length),2);
 assert.deepEqual(errors,[]);console.log('PASS Edge: Ctrl/Cmd copy/paste, cursor placement, preserved effect settings, cross-location buffer, unique IDs, text input protection, compact status, clear, closed-editor protection.');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
