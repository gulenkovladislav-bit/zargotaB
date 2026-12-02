const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',args:['--autoplay-policy=no-user-gesture-required']});try{
 const p=await b.newPage({viewport:{width:1600,height:1100}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('http://127.0.0.1:17349/**',r=>r.abort());await p.goto('file://'+path.resolve('index.html'));await p.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
 const ep=JSON.parse(fs.readFileSync('story-content/esteros/episode-1-food-search-v1.json')).episode;
 await p.evaluate(e=>{window.baseEpisode=e;window.fixture={id:'surface-test',nodes:e.nodes,speakers:e.speakers,scene:structuredClone(e.scenes.find(s=>s.id==='scene-esteros-food-roots').scene)};fixture.scene.story.zones=[];fixture.scene.story.decorations=[];window.saveSurface=(fn,opts)=>{fn(fixture);if(!opts?.quiet)ZargotaStoryStageEditor.open(fixture,saveSurface,[]);};ZargotaStoryStageEditor.open(fixture,saveSurface,[]);zgStoryEditorOpen('surface-editor-test');const root=document.getElementById('zg-story-editor');root.dataset.workspace='scene';const panel=document.getElementById('zg-story-stage-settings');panel.classList.add('zg-story-embedded');root.querySelector('.zg-story-workspace-pane').append(panel);},ep);
 const original={id:'resize-test',kind:'ripples',name:'Resize test',x:50,y:50,size:240,height:180,count:3,opacity:.48,duration:12,enabled:true};
 await p.evaluate(o=>{fixture.scene.story.decorations=[o];ZargotaStoryStageEditor.open(fixture,saveSurface,[]);},original);
 await p.locator('.zg-stage-pin[title*="Resize test"]').click();
 const area=()=>p.locator('.zg-stage-water-area.selected');
 const current=()=>p.evaluate(()=>structuredClone(fixture.scene.story.decorations[0]));
 const scale=()=>p.locator('.zg-stage-minimap').evaluate(e=>e.getBoundingClientRect().width/e.offsetWidth);
 const near=(a,b)=>assert(Math.abs(a-b)<2,`${a} ~= ${b}`);
 async function stretch(edge,dx,dy,cancel=false){const h=area().locator(`[data-resize-edge="${edge}"]`),r=await h.boundingBox(),k=await scale();await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.down();await p.mouse.move(r.x+r.width/2+dx*k,r.y+r.height/2+dy*k,{steps:8});if(cancel)await p.keyboard.press('Escape');await p.mouse.up();}
 assert.equal(await area().locator('.zg-effect-resize-handle').count(),8);
 await stretch('e',100,0);let n=await current();near(n.size,340);near(n.height,180);near(n.x*1536/100-n.size/2,50*1536/100-120);
 assert.equal(Number(await p.locator('input[data-effect-property=size]').inputValue()),Number(n.size.toFixed(4)));
 await stretch('nw',-40,-30);let n2=await current();near(n2.size,n.size+40);near(n2.height,210);near(n2.x*1536/100+n2.size/2,n.x*1536/100+n.size/2);
 const beforeCancel=await current();await stretch('s',0,60,true);assert.deepEqual(await current(),beforeCancel);
 // Editor magnification changes mouse-to-scene conversion, not the amount resized.
 await p.getByRole('slider',{name:'Масштаб редактора',exact:true}).fill('150');
 const beforeZoom=await current();await stretch('s',0,50);n=await current();near(n.height,beforeZoom.height+50);
 // Rotated area: local east points down at 90 degrees; opposite edge stays fixed.
 await p.evaluate(()=>{fixture.scene.story.decorations[0].rotation=90;ZargotaStoryStageEditor.open(fixture,saveSurface,[]);});
 const beforeRot=await current();await stretch('e',0,60);n=await current();near(n.size,beforeRot.size+60);near(n.x,beforeRot.x);near(n.y*1024/100-n.size/2,beforeRot.y*1024/100-beforeRot.size/2);
 // Standard moving by the center pin still works.
 const pin=p.locator('.zg-stage-pin.selected'),r=await pin.boundingBox(),k=await scale(),beforeMove=await current();await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.down();await p.mouse.move(r.x+r.width/2+30*k,r.y+r.height/2+20*k,{steps:5});await p.mouse.up();n=await current();near(n.x*1536/100,beforeMove.x*1536/100+30);near(n.size,beforeMove.size);
 // Actual water and flies use the same handles and keep non-size parameters.
 for(const kind of ['water','flies']){await p.evaluate(kind=>{Object.assign(fixture.scene.story.decorations[0],{kind,rotation:0,size:240,height:180});ZargotaStoryStageEditor.open(fixture,saveSurface,[]);},kind);const prev=await current();await stretch('se',40,25);n=await current();near(n.size,280);near(n.height,205);assert.equal(n.opacity,prev.opacity);}
 await p.getByRole('slider',{name:'Масштаб редактора',exact:true}).fill('100');
 await p.evaluate(()=>{Object.assign(fixture.scene.story.decorations[0],{kind:'swampMist',x:40,y:40,rotation:0,size:400,height:180,count:3,particleSize:100});ZargotaStoryStageEditor.open(fixture,saveSurface,[]);});
 const cloud=()=>p.locator('.is-swampMist .zg-nature-particle').first();
 const dimensions=()=>cloud().evaluate(e=>({w:parseFloat(getComputedStyle(e).width),h:parseFloat(getComputedStyle(e).height)}));
 const initial=await dimensions(),handle=await area().locator('[data-resize-edge=e]').boundingBox(),factor=await scale();
 await p.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);await p.mouse.down();await p.mouse.move(handle.x+handle.width/2+200*factor,handle.y+handle.height/2,{steps:20});
 const during=await dimensions();near(during.w/initial.w,1.5);assert(Math.abs(during.w/initial.w-1.5)<.01,'cloud resizes during drag, not just its frame');near(during.h,initial.h);
 await p.mouse.up();const committed=await dimensions();near(committed.w,during.w);near(committed.h,during.h);
 await stretch('s',0,90);const taller=await dimensions();assert(Math.abs(taller.h/initial.h-1.5)<.01);
 const fog=await p.locator('.is-swampMist').evaluate(e=>({mask:getComputedStyle(e).maskImage,filter:getComputedStyle(e.querySelector('i')).filter,bodyAnimation:getComputedStyle(e.querySelector('i')).animationName,count:e.children.length}));
 assert.deepEqual(fog,{mask:'none',filter:'none',bodyAnimation:'none',count:3});
 const saved=await current();await stretch('se',-80,-40,true);assert.deepEqual(await current(),saved);
 await p.locator('input[data-effect-property=size]').fill('800');await p.locator('input[data-effect-property=size]').press('Tab');assert.equal((await current()).size,800);assert(Math.abs((await dimensions()).w/initial.w-2)<.01);
 fs.mkdirSync('output/swamp-mist-performance',{recursive:true});await p.screenshot({path:'output/swamp-mist-performance/editor-resize.png'});
 console.log('PASS mist: live scaling, matching release size, independent height, cancel, typed size, no mask/blur/pulsation');
 fs.mkdirSync('output/effect-resize-review',{recursive:true});await p.screenshot({path:'output/effect-resize-review/handles.png'});
 assert.deepEqual(errors,[]);console.log('PASS Edge: side/corner resize, fixed opposite edge, zoom, 90-degree rotation, exact fields, Escape rollback, pin movement, water/flies/ripples.');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
