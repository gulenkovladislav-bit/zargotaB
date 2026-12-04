const {chromium}=require(process.env.PLAYWRIGHT_PATH||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
 try{
 const context=await browser.newContext({viewport:{width:390,height:780},reducedMotion:'reduce'});
 const heroes=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../data/campaign-heroes.v1.json'),'utf8')).heroes;
 await context.addInitScript(heroes=>localStorage.setItem('grimoire_chars',JSON.stringify(heroes)),heroes);
 await context.route(/https:\/\/.*(firebase|googleapis|gstatic).*/,r=>r.abort());
 const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(process.env.ZG_TEST_URL||'http://127.0.0.1:18824');await p.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});
 await p.evaluate(async()=>{await window.zgCharacterLoadPromise;const c=characters[0];window.fameTestId=c.id;c.fameLevel=7;window._charSheetTab='lore';showPage('characters');openCharSheet(c.id)});
 await p.waitForFunction(()=>document.querySelector('[data-fame-rendered="9.000"]'));
 const before=await p.evaluate(()=>JSON.stringify(characters.find(c=>c.id===fameTestId)));
 await p.locator('[data-zgml=fame]').click();await p.locator('[data-zgml=fame-plus]').click();await p.locator('#zgml-dialog [data-zgml=close]').click();
 assert.equal(await p.evaluate(()=>JSON.stringify(characters.find(c=>c.id===fameTestId))),before,'cancel preserves character');
 await p.locator('[data-zgml=fame]').click();await p.locator('[data-zgml=fame-plus]').click();
 await p.evaluate(()=>{window.originalSave=saveChars;window.saveChars=async()=>({ok:false})});
 await p.locator('[data-zgml=fame-save]').click();await p.locator('.zgml-save-error').filter({hasText:'Не удалось'}).waitFor();
 assert.equal(await p.evaluate(()=>characters.find(c=>c.id===fameTestId).fameLevel),7);
 await p.evaluate(()=>window.saveChars=originalSave);await p.locator('[data-zgml=fame-save]').click();await p.locator('#zgml-dialog').waitFor({state:'detached'});
 await p.waitForFunction(()=>document.querySelector('[data-fame-rendered="10.000"]'));
 assert.equal(await p.evaluate(()=>characters.find(c=>c.id===fameTestId).fameLevel),8);
 for(const size of [[320,568],[390,780],[430,932]]){await p.setViewportSize({width:size[0],height:size[1]});await p.waitForTimeout(80);const overflow=await p.locator('.zgml-content').evaluate(e=>({x:e.scrollWidth-e.clientWidth,y:e.scrollHeight-e.clientHeight}));assert.ok(overflow.x<2&&overflow.y<2,JSON.stringify({size,overflow}));}
 await p.setViewportSize({width:390,height:780});await p.waitForTimeout(200);
 const layout=await p.evaluate(()=>{const map=document.querySelector('.zgml-renown-map canvas').getBoundingClientRect(),story=document.querySelector('.zgml-chronicle').getBoundingClientRect(),nav=document.querySelector('.zgmo-nav').getBoundingClientRect();return {mapWidth:Math.min(map.width,map.height*1586/992),availableWidth:map.width,storyBottom:story.bottom,navTop:nav.top,storyHeight:story.height}});
 assert.ok(layout.mapWidth>layout.availableWidth*.65,'map must not become a tiny centered thumbnail');
 assert.ok(layout.storyBottom<=layout.navTop+1,'story must stay above navigation');
 assert.ok(layout.storyHeight<=61,'history stays compact');
 const edgeStyle=await p.locator('.zgml-renown-map canvas').evaluate(e=>({fit:getComputedStyle(e).objectFit,mask:getComputedStyle(e).maskImage}));
 assert.equal(edgeStyle.fit,'cover','map fills the panel without side bars');
 assert.notEqual(edgeStyle.mask,'none','map edges fade into the sheet');
 await p.screenshot({path:'/private/tmp/fame-phone.png'});
 await p.evaluate(()=>ZargotaI18n.setLocale('uk'));await p.locator('.zgml-renown-map h2').filter({hasText:'У піснях'}).waitFor();
 await p.evaluate(()=>{window.savedPersistent=ZargotaPersistentCharacters;window.ZargotaPersistentCharacters={usesCharacter:()=>true,status:()=>({account:{role:'player'}})};ZargotaMobileLore.refresh()});
 assert.equal(await p.locator('[data-zgml=fame]').count(),0,'player cannot edit');
 await p.evaluate(()=>window.ZargotaPersistentCharacters=savedPersistent);
 await p.setViewportSize({width:1600,height:1000});await p.evaluate(()=>{zgIrlSessionStart();showPage('gm-table')});await p.locator('[data-gm-open="melissa"]').click();await p.locator('.zgmo-nav button').nth(3).click();
 await p.locator('.zg-gm-sheet-host .zgml-renown-map canvas').waitFor();await p.screenshot({path:'/private/tmp/fame-gm.png'});
 assert.deepEqual(errors,[],'no script errors, including file:// canvas security errors');
 console.log(JSON.stringify({errors,passed:['map','cancel','failed save rollback','save','phone sizes','locale','player permissions','GM host']}));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
