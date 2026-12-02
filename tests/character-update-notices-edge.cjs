'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const output='/tmp/zargota-update-notices';
const base=process.env.ZG_TEST_URL||'http://127.0.0.1:8765';
(async()=>{
 fs.mkdirSync(output,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
 try{
  for(const [width,height,locale] of [[390,750,'ru'],[320,650,'uk'],[1280,900,'ru']]){
   const context=await browser.newContext({viewport:{width,height},hasTouch:width<1000,isMobile:width<1000});
   // A controlled transport exercises the real cloud receiver without touching Firebase.
   await context.route(/character-cloud-store\.js/,route=>route.fulfill({contentType:'text/javascript',body:`window.ZargotaCharacterCloudStore={create:function(){return {list:function(){return Promise.resolve(['fixture']);},watch:function(id,cb){window.cloudEmit=cb;return function(){};}};}};`}));
   await context.route(/https:\/\/.*(firebaseio.com|identitytoolkit.googleapis.com|firebasedatabase.app).*/,route=>route.abort());
   const page=await context.newPage();let errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base);await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
   await page.evaluate(async(locale)=>{
    ZargotaI18n.setLocale(locale);showPage('characters');
    var hero=JSON.parse(JSON.stringify(characters[0]));hero.id=911221;hero.name='Тест обновлений';hero.hpCur=14;hero.hpMax=14;hero.baseHpMax=14;hero.stats.str.cur=1;hero.stats.str.base=1;hero.inventoryItems=[];hero.equipItems=[];hero.arenaEquipSlots={};
    characters.push(hero);await ZargotaCharacterStore.saveCharacter(hero.id,hero,characters,{replace:true});
    localStorage.setItem('zargota_character_cloud_v1',JSON.stringify({records:{fixture:{characterId:hero.id,base:hero}},pending:[]}));
   },locale);
   await page.reload();await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
   await page.evaluate(()=>{showPage('characters');openCharSheet(911221);window.noticeBase=JSON.parse(JSON.stringify(characters.find(c=>c.id===911221)));cloudEmit('approved',{revision:1,data:noticeBase},{master:false,uid:'player'});});
   await page.waitForTimeout(200);
   assert.equal(await page.locator('.character-update-notice').count(),0,'first equal snapshot has no fake update');
   await page.evaluate(()=>{var next=JSON.parse(JSON.stringify(noticeBase));next.stats.str.cur=3;next.stats.str.base=3;next.hpCur=10;next.inventoryItems=[{itemId:'key',name:'Ключ',qty:1}];window.noticeRemote=next;cloudEmit('approved',{revision:2,data:next},{master:false,uid:'player'});});
   await page.locator('.character-update-notice').waitFor();
   await page.waitForTimeout(200);
   assert.equal(await page.evaluate(()=>characters.find(c=>c.id===911221).stats.str.cur),3);
   assert.equal(await page.locator('.character-update-marker').count(),1);
   assert.equal(await page.locator('.character-update-marker').evaluate(el=>{var card=el.closest('.stat-block')||el.parentElement,a=el.getBoundingClientRect(),b=card.getBoundingClientRect();return a.right<=b.right+1&&a.left>=b.left;}),true,'update marker fits its stat card');
   assert.ok((await page.locator('.character-update-notice').innerText()).includes(locale==='uk'?'Майстер оновив':'Мастер обновил'));
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);assert.equal(overflow,false);
   await page.screenshot({path:output+'/'+width+'-'+locale+'-sheet.png'});
   await page.locator('.character-update-marker').click();
   assert.ok((await page.locator('#character-update-dialog').innerText()).includes('1 → 3'));
   await page.keyboard.press('Escape');await page.locator('#character-update-dialog').waitFor({state:'detached'});assert.equal(await page.locator('#character-update-dialog').count(),0);
   await page.locator('.character-update-notice button').click();
   let dialogText=await page.locator('#character-update-dialog').innerText();assert.ok(dialogText.includes('14 → 10'));assert.ok(dialogText.includes('Ключ'));
   await page.screenshot({path:output+'/'+width+'-'+locale+'-details.png'});
   await page.locator('[data-update-read]').click();await page.waitForTimeout(100);assert.equal(await page.locator('.character-update-notice').count(),0);
   await page.evaluate(()=>cloudEmit('approved',{revision:2,data:noticeRemote},{master:false,uid:'player'}));await page.waitForTimeout(100);
   assert.equal(await page.locator('.character-update-notice').count(),0,'duplicate snapshots do not reopen read notices');
   await page.locator('#character-update-help').click();assert.ok((await page.locator('#character-update-dialog').innerText()).includes('↻'));await page.keyboard.press('Escape');await page.locator('#character-update-dialog').waitFor({state:'detached'});
   // Real focused input must stay mounted while a cloud update is deferred.
   const input=page.locator('input[onchange*="updateStatField"][onchange*="str"]').first();
   await input.focus();await input.fill('4');
   await input.evaluate(el=>{window.focusedStatInput=el;});
   await page.evaluate(()=>{var next=JSON.parse(JSON.stringify(noticeRemote));next.hpCur=8;window.noticeRemote=next;cloudEmit('approved',{revision:3,data:next},{master:false,uid:'player'});});
   await page.waitForTimeout(150);
   assert.equal(await input.inputValue(),'4');
   assert.equal(await input.evaluate(el=>el===window.focusedStatInput&&el===document.activeElement),true,'incoming notice does not replace or blur the input');
   assert.ok((await page.locator('.character-update-notice').innerText()).includes(locale==='uk'?'Є оновлення':'Есть обновление'));
   // Blur commits the local stat; applying cloud HP preserves that local stat.
   await input.blur();await page.waitForTimeout(200);
   await page.evaluate(()=>cloudEmit('approved',{revision:3,data:noticeRemote},{master:false,uid:'player'}));await page.waitForTimeout(250);
   assert.equal(await page.evaluate(()=>characters.find(c=>c.id===911221).stats.str.cur),4);
   assert.equal(await page.evaluate(()=>characters.find(c=>c.id===911221).hpCur),8);
   assert.ok(!(await page.locator('.character-update-notice').innerText()).includes(locale==='uk'?'Є оновлення':'Есть обновление'));
   // Same-field conflict is accurately shown as review, never as applied.
   await page.evaluate(()=>{var next=JSON.parse(JSON.stringify(noticeRemote));next.stats.str.cur=7;next.stats.str.base=7;cloudEmit('approved',{revision:4,data:next},{master:false,uid:'player'});});await page.waitForTimeout(180);
   assert.equal(await page.evaluate(()=>characters.find(c=>c.id===911221).stats.str.cur),4);
   assert.ok((await page.locator('.character-update-notice').innerText()).includes(locale==='uk'?'потребує уваги':'требует внимания'));
   // A failed local save must not claim an update was applied.
   await page.evaluate(()=>{window.originalCharacterSave=ZargotaCharacterStore.saveCharacter;ZargotaCharacterStore.saveCharacter=()=>Promise.resolve({ok:false});var next=JSON.parse(JSON.stringify(noticeRemote));next.hpCur=6;cloudEmit('approved',{revision:5,data:next},{master:false,uid:'player'});});await page.waitForTimeout(180);
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('zargota_character_updates_v1'))['911221'].some(e=>e.token==='cloud:fixture:5')),false);
   await page.evaluate(()=>ZargotaCharacterStore.saveCharacter=originalCharacterSave);
   // Exercise the real room-to-local save path, including deferred input and self echoes.
   await page.evaluate(async()=>{
    var hero=JSON.parse(JSON.stringify(characters.find(c=>c.id===911221)));hero.id=911222;hero.campaignKey='notice-room-fixture';hero.hpCur=12;hero.stats.str.base=hero.stats.str.cur=2;
    characters.push(hero);await ZargotaCharacterStore.saveCharacter(hero.id,hero,characters,{replace:true});openCharSheet(hero.id);
    var remote=JSON.parse(JSON.stringify(hero));remote.hpCur=9;remote.revision=Number(hero.revision||0)+1;remote.updatedBy='gm';
    window.roomNoticeState={session:{code:'notice-test',uid:'player',role:'player'},room:{masterUid:'gm',members:{player:{characterId:hero.id,character:remote}}}};
    ZargotaRooms.getSnapshot=()=>roomNoticeState;ZargotaRooms.canApplyIncomingCharacter=()=>!_zgUnsyncedCharacterIds['911222'];ZargotaRooms.recordIncomingCharacter=()=>{};
    delete _zgUnsyncedCharacterIds['911222'];
    await zgApplySessionCharacterToLocal(remote,roomNoticeState.room.members.player);
   });await page.waitForTimeout(180);
   assert.ok((await page.locator('.character-update-notice').innerText()).includes(locale==='uk'?'Майстер оновив':'Мастер обновил'));
   await page.locator('.character-update-notice button').click();assert.ok((await page.locator('#character-update-dialog').innerText()).includes('12 → 9'));
   await page.locator('[data-update-read]').click();await page.waitForTimeout(100);
   const roomInput=page.locator('input[onchange*="updateStatField"][onchange*="str"]').first();await roomInput.focus();
   await page.evaluate(async()=>{var remote=roomNoticeState.room.members.player.character;remote.hpCur=7;remote.revision++;await zgApplySessionCharacterToLocal(remote,roomNoticeState.room.members.player);});await page.waitForTimeout(100);
   assert.equal(await roomInput.evaluate(el=>el===document.activeElement),true);
   assert.equal(await page.evaluate(()=>characters.find(c=>c.id===911222).hpCur),9,'active input defers the room snapshot');
   assert.ok((await page.locator('.character-update-notice').innerText()).includes(locale==='uk'?'Є оновлення':'Есть обновление'));
   await roomInput.blur();await page.waitForTimeout(200);
   assert.equal(await page.evaluate(()=>characters.find(c=>c.id===911222).hpCur),7,'unmodified input can receive the deferred update after blur');
   await page.locator('.character-update-notice button').click();await page.locator('[data-update-read]').click();await page.waitForTimeout(100);
   await page.evaluate(async()=>{var remote=roomNoticeState.room.members.player.character;remote.hpCur=6;remote.revision++;remote.updatedBy='player';await zgApplySessionCharacterToLocal(remote,roomNoticeState.room.members.player);});await page.waitForTimeout(100);
   assert.equal(await page.locator('.character-update-notice').count(),0,'own room echo is silent');
   assert.equal(errors.length,0,errors.join('\n'));
   console.log(width+' '+locale+': cloud and room receivers, notices, history, typing, conflict, failed-save, self echoes and mobile width passed');
   await context.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
