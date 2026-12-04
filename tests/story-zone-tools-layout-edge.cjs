const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',args:['--autoplay-policy=no-user-gesture-required']});try{
 const p=await b.newPage({viewport:{width:1600,height:1100}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('http://127.0.0.1:17349/**',r=>r.abort());await p.goto('file://'+path.resolve('index.html'));await p.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
 const ep=JSON.parse(fs.readFileSync('story-content/esteros/episode-1-food-search-v1.json')).episode;
 await p.evaluate(e=>{window.baseEpisode=e;window.fixture={id:'surface-test',nodes:e.nodes,speakers:e.speakers,scene:structuredClone(e.scenes.find(s=>s.id==='scene-esteros-food-roots').scene)};fixture.scene.story.zones=[];fixture.scene.story.decorations=[];window.saveSurface=(fn,opts)=>{fn(fixture);if(!opts?.quiet)ZargotaStoryStageEditor.open(fixture,saveSurface,[]);};ZargotaStoryStageEditor.open(fixture,saveSurface,[]);zgStoryEditorOpen('surface-editor-test');const root=document.getElementById('zg-story-editor');root.dataset.workspace='scene';const panel=document.getElementById('zg-story-stage-settings');panel.classList.add('zg-story-embedded');root.querySelector('.zg-story-workspace-pane').append(panel);},ep);

 fs.mkdirSync('output/surface-zones-review',{recursive:true});
 for(const width of [1600,1100,850]){
  await p.setViewportSize({width,height:1000});
  await p.evaluate(()=>{const menu=document.querySelector('.zg-stage-zones-menu'),clip=menu.closest('.zg-stage-canvas');menu.style.transform='';const a=menu.getBoundingClientRect(),b=clip.getBoundingClientRect();menu.style.transform='translateX('+(b.right-a.right-8)+'px)';});
  await p.locator('.zg-stage-zones-menu summary').click();
  await p.waitForFunction(()=>document.querySelector('.zg-stage-zones-menu>div').matches(':popover-open'));
  const state=await p.locator('.zg-stage-zones-menu>div').evaluate(panel=>{const r=panel.getBoundingClientRect();return {fits:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,buttons:[...panel.querySelectorAll('button')].map(b=>{const q=b.getBoundingClientRect();return [q.left+4,q.right-4].every(x=>b.contains(document.elementFromPoint(x,q.top+q.height/2)));})};});
  assert(state.fits,JSON.stringify({width,state}));assert(state.buttons.every(Boolean),'all menu buttons must be reachable above inspector at '+width);
  if(width===1100)await p.screenshot({path:'output/surface-zones-review/menu-fixed.png'});
  await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('.zg-stage-zones-menu').open);
  await p.evaluate(()=>document.querySelector('.zg-stage-zones-menu').style.transform='');
  await p.locator('.zg-stage-zones-menu summary').click();await p.waitForFunction(()=>document.querySelector('.zg-stage-zones-menu>div').matches(':popover-open'));await p.locator('.zg-stage-zones-menu summary').click();await p.waitForFunction(()=>!document.querySelector('.zg-stage-zones-menu').open);
  await p.locator('.zg-stage-zones-menu summary').click();await p.locator('.zg-zone-menu-row').filter({hasText:/Звук и эффект|Звук та ефект/}).getByRole('button',{name:/Кисть|Пензель/}).click();
  const brush=await p.locator('.zg-occlusion-brush-tools').evaluate(el=>{const r=el.getBoundingClientRect(),parent=el.parentElement.getBoundingClientRect();return {fits:r.left>=parent.left&&r.right<=parent.right+1,slider:el.querySelector('input').getBoundingClientRect().width,buttons:[...el.parentElement.children].filter(x=>x.tagName==='BUTTON').map(x=>x.getBoundingClientRect().height),overflow:el.scrollWidth>el.clientWidth+1};});
  assert(brush.fits&&!brush.overflow,JSON.stringify({width,brush}));assert(brush.slider<=200);assert(brush.buttons.every(h=>h<60),JSON.stringify(brush));
  if(width===1100)await p.screenshot({path:'output/surface-zones-review/brush-fixed.png'});
  await p.locator('.zg-occlusion-brush-tools').getByRole('button',{name:/Отмена|Скасувати/}).click();
 }
 assert.deepEqual(errors,[]);console.log('PASS Edge: Zones menu escapes clipping and every button is reachable; Escape closes it; brush row stays compact at 1600, 1100 and 850 pixels.');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
