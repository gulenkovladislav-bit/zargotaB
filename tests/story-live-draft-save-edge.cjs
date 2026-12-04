const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});try{
 const page=await browser.newPage({viewport:{width:1440,height:950}});page.setDefaultTimeout(10000);
 await page.addInitScript(()=>localStorage.setItem('zargota_ui_locale_v1','uk'));
 await page.goto('file://'+require('node:path').resolve('index.html')+'?lookout-demo=1');
 await page.waitForFunction(()=>window.zgStoryEditorOpen);
 await page.evaluate(()=>{
  ZargotaStoryPlayer.stop();const p=JSON.parse(JSON.stringify(ZargotaStoryCampaign));
  p.heroTokenId='hero';p.entryId='edit-node';p.startSceneId=p.activeSceneId='edit-scene';p.quests=[];p.initialQuestId='';p.intro={enabled:false};p.interactions={};
  p.scene={boardWidth:24,boardHeight:16,layers:[],tokens:[{id:'hero',name:'Hero',type:'hero',x:50,y:50},{id:'talk',name:'Talk',type:'note',x:52,y:50,entryId:'edit-node'}]};p.scenes=[{id:'edit-scene',name:'Test',scene:p.scene}];
  p.nodes=[{id:'edit-node',editorSceneId:'edit-scene',text:'Первая строка',textUk:'Перший рядок',textSpeed:100,links:[],slides:[{text:'Вторая строка',textUk:'Другий рядок'}]}];
  const all=JSON.parse(localStorage.getItem('zargota_story_editor_v1')||'{}');all['live-edit-test']=p;localStorage.setItem('zargota_story_editor_v1',JSON.stringify(all));zgStoryEditorOpen('live-edit-test');
 });
 await page.getByRole('button',{name:/Зайти на локац/}).click();await page.locator('dialog').getByRole('button',{name:/Зайти на локац/}).click();
 const settings=page.locator('.zg-play-settings');await settings.locator('summary').click();
 const check=page.locator('[data-edit-dialogue]');assert.equal(await check.isChecked(),false);await check.check();await settings.locator('summary').click();
 await page.locator('[data-play-world] [data-token-id="talk"]').click();
 const line=page.locator('.zg-story-line');await line.waitFor();await line.click();assert.equal(await line.getAttribute('contenteditable'),'plaintext-only');
 await line.fill('Нова репліка');await line.press('End');await line.press('Enter');await line.pressSequentially('S та пробіл');await line.press('Control+Enter');
 const saved=()=>page.evaluate(()=>zgStoryEditorProject().nodes.find(n=>n.id==='edit-node'));
 let node=await saved();assert.equal(node.textUk,'Нова репліка\nS та пробіл');assert.equal(node.text,'Первая строка');assert.equal(await line.innerText(),node.textUk);
 await page.keyboard.press('ArrowRight');await line.click();await line.fill('Змінена друга');await line.press('Control+Enter');node=await saved();assert.equal(node.slides[0].textUk,'Змінена друга');assert.equal(node.slides[0].text,'Вторая строка');
 await page.getByRole('button',{name:'+ Репліка',exact:true}).click();assert.equal(await line.evaluate(e=>e===document.activeElement),true,'new reply focuses immediately');assert.equal(await line.getAttribute('contenteditable'),'plaintext-only');const sentence='Сказав, що коли побачить мене знову біля води, то вже не дозволить повернутися додому, і я ще довго думав про його слова.';
 // Mouse activation must not depend on the browser blurring contenteditable first.
 const add=()=>page.getByRole('button',{name:'+ Репліка',exact:true});
 for(let i=0;i<4;i++){
  await line.pressSequentially(sentence+' '+i,{delay:2});
  await add().evaluate(b=>b.addEventListener('mousedown',e=>e.preventDefault(),{once:true}));
  await add().click();
  assert.equal((await saved()).slides[1+i].textUk,sentence+' '+i);
  assert.equal((await saved()).slides.length,3+i,'one click adds exactly one reply');
  assert.equal(await line.getAttribute('contenteditable'),'plaintext-only');
  assert.equal(await line.innerText(),'');
 }
 // Real storage failure must retain the draft and prevent insertion or exit.
 await page.evaluate(()=>{window.realSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='zargota_story_editor_v1')throw new DOMException('Test quota','QuotaExceededError');return realSetItem.call(this,k,v);};});
 const draft='Цей довгий текст не можна втрачати, навіть коли у сховищі закінчилося місце.';
 await page.keyboard.insertText(draft);const before=(await saved()).slides.length;
 await add().click();assert.equal(await line.innerText(),draft);assert.equal(await line.getAttribute('contenteditable'),'plaintext-only');assert.equal((await saved()).slides.length,before);
 await line.press('Control+Enter');assert.equal(await line.innerText(),draft);assert.equal(await line.getAttribute('aria-invalid'),'true');
 await page.evaluate(()=>ZargotaStoryPlayer.stop());assert(await page.locator('#zg-story-player').evaluate(e=>e.classList.contains('open')),'failed save does not close the draft');
 await page.evaluate(()=>{Storage.prototype.setItem=realSetItem;});await add().click();assert.equal((await saved()).slides[before-1].textUk,draft);assert.equal((await saved()).slides.length,before+1);
 // A genuine concurrent edit is not overwritten, and the unsaved draft is recoverable.
 const conflict='Мій незбережений варіант';await page.keyboard.insertText(conflict);
 await page.evaluate(()=>{const all=JSON.parse(localStorage.getItem('zargota_story_editor_v1'));all['live-edit-test'].nodes[0].slides.at(-1).textUk='Інша зміна';localStorage.setItem('zargota_story_editor_v1',JSON.stringify(all));});
 await add().click();assert.equal(await line.innerText(),conflict);assert.equal((await saved()).slides.at(-1).textUk,'Інша зміна');assert.equal((await saved()).slides.length,before+1);
 // Restore the fixture's expected value, then retry without retyping the lost text.
 await page.evaluate(()=>{const all=JSON.parse(localStorage.getItem('zargota_story_editor_v1'));all['live-edit-test'].nodes[0].slides.at(-1).textUk='';localStorage.setItem('zargota_story_editor_v1',JSON.stringify(all));});
 await add().click();assert.equal((await saved()).slides[before].textUk,conflict);
 await line.press('Escape');await page.evaluate(()=>{ZargotaStoryPlayer.stop();zgStoryEditorOpen('live-edit-test');});
 assert.equal((await saved()).slides[1].textUk,sentence+' 0');assert.equal((await saved()).slides[before].textUk,conflict);
 console.log('PASS: continuous typing and add, four consecutive replies, same-click saves, quota failure retains draft, blocked exit, retry, concurrent edit protection, editor persistence.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
