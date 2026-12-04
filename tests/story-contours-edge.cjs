const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});try{const page=await browser.newPage({viewport:{width:1600,height:1100}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('http://127.0.0.1:17349/**',r=>r.abort());await page.goto('file://'+path.resolve('index.html'));await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
 const episode=JSON.parse(fs.readFileSync('story-content/esteros/episode-1-food-search-v1.json')).episode;
 await page.evaluate(e=>{window.rippleEpisode=e;window.rippleFixture={id:'ripple-test',activeSceneId:'backwater',nodes:e.nodes,speakers:e.speakers,scene:structuredClone(e.scenes.find(s=>s.id==='scene-esteros-food-roots').scene)};rippleFixture.scene.story.decorations=[];window.saveRipple=(fn,opts)=>{fn(rippleFixture);if(!opts?.quiet)ZargotaStoryStageEditor.open(rippleFixture,saveRipple,[{id:'backwater',scene:rippleFixture.scene}]);};ZargotaStoryStageEditor.open(rippleFixture,saveRipple,[{id:'backwater',scene:rippleFixture.scene}]);zgStoryEditorOpen('ripple-editor-test');const root=document.getElementById('zg-story-editor');root.dataset.workspace='scene';const panel=document.getElementById('zg-story-stage-settings');panel.classList.add('zg-story-embedded');root.querySelector('.zg-story-workspace-pane').append(panel);},episode);

const original=await page.evaluate(()=>JSON.stringify(rippleFixture));
assert.equal(await page.locator('[data-walkable],.zg-stage-contours').count(),0,'no separate boundary UI');
assert.equal(await page.locator('.zg-object-overlay polygon').count(),2);
const zone=page.locator('.zg-object-overlay polygon').first();
await zone.dispatchEvent('click');
assert.equal(await page.locator('.zg-object-overlay polygon.selected').count(),1);
assert(await page.getByRole('button',{name:/^Перерисовать контур$|^Перемалювати контур$/}).isVisible());
assert.equal(await page.locator('.zg-object-overlay polygon.selected').evaluate(e=>getComputedStyle(e).stroke),'rgb(245, 214, 123)');
await page.getByRole('button',{name:/^Перерисовать контур$|^Перемалювати контур$/}).click();await page.getByRole('button',{name:/^Отмена$|^Скасувати$/}).click();
assert.equal(await page.evaluate(()=>JSON.stringify(rippleFixture)),original,'select and cancel preserve data');
fs.mkdirSync('output/esteros-boundary-zones',{recursive:true});await page.screenshot({path:'output/esteros-boundary-zones/editor.png'});
// Use the existing zone redraw tool with zoom enabled.
await page.evaluate(()=>{document.querySelector('.zg-stage-minimap').style.zoom='1.2';});
await page.getByRole('button',{name:/^Перерисовать контур$|^Перемалювати контур$/}).click();const map=page.locator('.zg-stage-minimap');await map.scrollIntoViewIfNeeded();const rect=await map.boundingBox();for(const [x,y] of [[35,30],[55,30],[55,40],[35,40]])await page.mouse.click(rect.x+rect.width*x/100,rect.y+rect.height*y/100);await page.getByRole('button',{name:/^✓ Завершить контур|^✓ Завершити контур/}).click();
const changed=await page.evaluate(()=>rippleFixture.scene.story.zones.filter(z=>z.blocked)[0]);assert.equal(changed.points.length,4);assert(Math.abs(changed.points[0][0]-35)<.2);assert.equal(changed.blocked,true);assert.equal(await page.evaluate(()=>rippleFixture.scene.story.walkable),undefined);
await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=canvas.height=16;const c=canvas.getContext('2d');c.fillStyle='white';c.fillRect(4,4,8,8);rippleFixture.scene.story.zones.push({id:'test-cover',name:'Test cover',nameUk:'Test cover',x:25,y:10,points:[[20,5],[30,5],[30,15],[20,15]],occlusion:true},{id:'test-mask',name:'Test mask',nameUk:'Test mask',x:50,y:50,occlusion:true,occlusionBitmap:{format:'png',data:canvas.toDataURL().split(',')[1]}});ZargotaStoryStageEditor.open(rippleFixture,saveRipple,[{id:'backwater',scene:rippleFixture.scene}]);});
assert.equal(await page.locator('.zg-object-mask-preview').count(),1);
await page.locator('[data-zone-id="test-cover"]').dispatchEvent('click');assert.equal(await page.locator('.zg-object-overlay .is-occlusion.selected').count(),1);
// Long contours must survive drawing, save and reload for both tools.
for(const [label,isCover] of [[/Преграда|Перешкода/,false],[/Перекрытие|Перекриття/,true]]){
 await page.locator('.zg-stage-zones-menu summary').click();await page.locator('.zg-zone-menu-row').filter({hasText:label}).getByRole('button',{name:'Контур',exact:true}).click();
 const finish=page.getByRole('button',{name:/^✓ Завершить контур|^✓ Завершити контур/});
 assert(await finish.isDisabled());
 await page.evaluate(()=>{const map=document.querySelector('.zg-stage-minimap'),r=map.getBoundingClientRect();for(let i=0;i<2049;i++){const a=2*Math.PI*i/2048;map.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.left+r.width*(.5+.2*Math.cos(a)),clientY:r.top+r.height*(.5+.2*Math.sin(a))}));}});
 assert.match(await finish.textContent(),/2048\/2048/);assert(await finish.isEnabled());assert(await finish.getAttribute('title'));
 await finish.click();
 const long=await page.evaluate(()=>JSON.parse(JSON.stringify(rippleFixture.scene.story.zones.at(-1))));
 assert.equal(long.points.length,2048);assert.equal(long.occlusion,isCover);assert.equal(long.blocked,!isCover);
 await page.evaluate(()=>{window.rippleFixture=JSON.parse(JSON.stringify(rippleFixture));ZargotaStoryStageEditor.open(rippleFixture,saveRipple,[{id:'backwater',scene:rippleFixture.scene}]);});
 assert.equal((await page.locator('[data-zone-id="'+long.id+'"]').getAttribute('points')).split(' ').length,2048);
 const valid=await page.evaluate(id=>{const z=rippleFixture.scene.story.zones.find(z=>z.id===id);return {inside:ZargotaStoryEnvironment.contains(z,{x:50,y:50}),outside:ZargotaStoryEnvironment.contains(z,{x:90,y:90})};},long.id);
 assert(valid.inside);assert.equal(valid.outside,false);
}
assert.deepEqual(errors,[]);console.log('PASS Edge: existing zone inspector, no duplicate boundary panel, standard filled polygons, redraw at zoom, preserved cancel, occlusion and bitmap preview.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
