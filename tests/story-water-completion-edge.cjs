const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({headless:true, executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
  try {
    const p = await browser.newPage({viewport:{width:1440,height:900}}), errors=[];
    p.on('pageerror', e=>errors.push(e.message));
    await p.route('http://127.0.0.1:17349/**', r=>r.abort());
    await p.goto('file://'+path.resolve('index.html'));
    await p.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
    const data=JSON.parse(fs.readFileSync(process.argv[2]||'story-content/esteros/episode-1-food-search-v1.json')).episode;
    await p.evaluate(e=>{
      e.intro={enabled:false}; e.startSceneId=e.activeSceneId='scene-mvctoydb';
      e.scene=e.scenes.find(s=>s.id===e.activeSceneId).scene;
      e.scene.story.firstVisitDialogueId=''; e.testLocation=true; e.testDialogueId='food-water';
      e.nodes.forEach(n=>{n.textAnimation='none';n.textSpeed=999;});
      window.fixture=e; window.fades=0;
      const run=ZargotaStoryBlink.run;
      ZargotaStoryBlink.run=function(...args){fades++;return run(...args);};
      ZargotaStoryPlayer.startTest(e);
    },data);
    await p.waitForFunction(()=>ZargotaStoryPlayer.getState().nodeId==='food-water');
    for(let i=0;i<15 && !await p.locator('.zg-secret-found').count();i++) {
      await p.keyboard.press('s'); await p.waitForTimeout(150);
    }
    await p.locator('.zg-secret-found button').click();
    await p.waitForFunction(()=>ZargotaStoryPlayer.getState().completedDialogues?.['food-water'],{},{timeout:4000});
    const state=await p.evaluate(()=>ZargotaStoryPlayer.getState());
    assert(state.completedDialogues['food-water']); assert(state.flags['food-water-filled']);
    assert.equal(await p.locator('[data-token-id="food-point-water"] .zg-story-interaction').count(),0);
    assert.equal(state.character.inventoryItems.filter(i=>i.itemId==='esteros-water-jug').length,1);
    // Water completion intentionally opens the mother's map and its first-open monologue.
    for(let i=0;i<35 && await p.evaluate(()=>!!ZargotaStoryPlayer.getState().nodeId);i++){
      await p.keyboard.press('s'); await p.waitForTimeout(150);
    }
    assert.equal(await p.evaluate(()=>ZargotaStoryPlayer.getState().nodeId),null);
    await p.evaluate(()=>ZargotaStoryTravelMap.close());
    await p.waitForTimeout(400);
    // Actual map click near the hero, then observe movement rather than only dialogue flags.
    const target=await p.evaluate(()=>{
      const st=ZargotaStoryPlayer.getState(), pos=st.position, sc=fixture.scene;
      const to=[{x:pos.x+10,y:pos.y},{x:pos.x-10,y:pos.y},{x:pos.x,y:pos.y-12}].find(t=>ZargotaStoryRules.pathAllowed(pos,t,sc.story.walkable));
      const rect=document.querySelector('[data-play-world]').getBoundingClientRect();
      window.beforeMove=pos; return {x:rect.left+to.x/100*rect.width,y:rect.top+to.y/100*rect.height};
    });
    await p.mouse.click(target.x,target.y);
    await p.waitForFunction(()=>{const pos=ZargotaStoryPlayer.getState().position;return Math.hypot(pos.x-beforeMove.x,pos.y-beforeMove.y)>.1;},{},{timeout:3000});
    await p.locator('.zg-story-bag-button').click();
    await p.locator('.zg-story-bag-slot[title="Кувшин с водой"]').click();
    await p.getByRole('button',{name:'Осмотреть',exact:true}).click();
    await p.locator('.zg-story-item-inspection').waitFor();
    await p.getByRole('button',{name:'Закрыть осмотр',exact:true}).click();
    await p.locator('.zg-story-item-inspection').waitFor({state:'detached'});
    assert.equal(await p.evaluate(()=>fades),0,'No screen fade for water dialogue, item reward or inventory inspection');
    assert.deepEqual(errors,[]);
    console.log('PASS: first water completion clears marker, awards once, unlocks walking; item inspection closes without screen fade.');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
