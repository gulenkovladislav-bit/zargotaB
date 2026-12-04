'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const {provisionTestAdmin}=require('./persistent-admin-fixture.cjs');
const base=process.env.ZG_TEST_URL||'http://127.0.0.1:8765/?firebase_emulator=1',out='/tmp/zargota-account-review';
async function load(page){await page.goto(base);await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});await page.evaluate(()=>zgCharacterLoadPromise);}
async function login(page,code){await page.locator('#persistent-entry').click();await page.locator('#persistent-login-code').fill(code);await page.locator('[data-pc-action=login]').click();}
(async()=>{
 fs.mkdirSync(out,{recursive:true});const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
 try{
  const gmContext=await browser.newContext({viewport:{width:1280,height:900},permissions:['clipboard-read','clipboard-write']}),playerContext=await browser.newContext({viewport:{width:390,height:750},isMobile:true,hasTouch:true});
  for(const ctx of [gmContext,playerContext])await ctx.route(/https:\/\/.*(firebaseio.com|identitytoolkit.googleapis.com|firebasedatabase.app).*/,r=>r.abort());
  const gm=await gmContext.newPage(),player=await playerContext.newPage(),errors=[];[gm,player].forEach(p=>p.on('pageerror',e=>errors.push(e.message)));
  await Promise.all([load(gm),load(player)]);
  await gm.evaluate(()=>ZargotaPersistentCharacters.settings());assert.equal(await gm.locator('[data-pc-action=account-add]').count(),0,'anonymous visitor has no admin controls');
  const admin=provisionTestAdmin();await gm.locator('#persistent-login-code').fill(admin.code);await gm.locator('[data-pc-action=login]').click();
  await gm.locator('.pc-account-admin').waitFor();assert.ok((await gm.locator('.pc-account-admin').textContent()).includes('Администратор'));
  const heroes=await gm.evaluate(()=>characters.filter(c=>c.type==='hero').slice(0,2).map(c=>({id:c.id,name:c.name,portrait:c.portrait})));
  assert.equal(heroes.length,2);const codes=[];
  for(const hero of heroes){
   await gm.locator('[data-pc-action=account-add]').click();await gm.locator('[data-pc-action=account-create][data-character="'+hero.id+'"]').click();
   const issued=gm.locator('#persistent-issued-code');await issued.waitFor();assert.equal(await issued.getAttribute('type'),'password');codes.push(await issued.inputValue());
   await gm.locator('[data-pc-action=reveal-code]').click();assert.equal(await issued.getAttribute('type'),'text');
   await gm.locator('[data-pc-action=copy]').click();assert.equal(await gm.evaluate(()=>navigator.clipboard.readText()),codes.at(-1));
   await gm.locator('#persistent-character-dialog [data-pc-action=settings]').click();
  }
  await gm.waitForFunction(()=>document.querySelectorAll('#pc-account-list .pc-account-card').length===2);
  await gm.locator('[data-pc-action=master-code]').click();assert.equal(await gm.locator('#persistent-issued-code').inputValue(),admin.code);await gm.locator('#persistent-character-dialog [data-pc-action=settings]').click();
  await login(player,codes[0]);await player.locator('#persistent-sheet-status').waitFor();await player.locator('#persistent-entry').click();
  await player.locator('.pc-account-card').waitFor();assert.equal(await player.locator('.pc-account-card').count(),1);assert.equal(await player.locator('[data-pc-action=master-code],[data-pc-action=account-add],[data-pc-action=account-code]').count(),0);
  assert.ok((await player.locator('#persistent-character-dialog').innerText()).includes(heroes[0].name));
  assert.ok((await player.locator('.pc-account-card .pc-avatar img').getAttribute('src')).includes(encodeURI(heroes[0].portrait).split('/').pop()));
  await gm.locator('#pc-account-list .pc-online.is-online').first().waitFor();
  await gm.locator('#persistent-online .pc-online-avatar').waitFor();assert.equal(await player.locator('#persistent-online').isVisible(),false,'player cannot see admin presence bar');
  await gm.screenshot({animations:'disabled',path:out+'/accounts-desktop-ru.png'});await player.screenshot({animations:'disabled',path:out+'/player-account-ru.png'});
  await player.keyboard.press('Escape');await player.evaluate(async portrait=>{characters.find(c=>c.id===viewingCharId).portrait=portrait;await saveChars();},heroes[1].portrait);
  await gm.waitForFunction(portrait=>document.querySelector('#pc-account-list .pc-avatar img').src.includes(portrait.split('/').pop()),heroes[1].portrait);
  await player.evaluate(async portrait=>{characters.find(c=>c.id===viewingCharId).portrait=portrait;await saveChars();},heroes[0].portrait);
  await gm.waitForFunction(portrait=>document.querySelector('#pc-account-list .pc-avatar img').src.includes(portrait.split('/').pop()),heroes[0].portrait);
  await gm.locator('#persistent-entry.pc-has-updates').waitFor();await gm.locator('#pc-account-list .pc-unread').waitFor();
  await gm.setViewportSize({width:390,height:750});await gm.screenshot({animations:'disabled',path:out+'/accounts-mobile-ru.png'});
  const rect=await gm.locator('#persistent-character-dialog').evaluate(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:innerWidth,scroll:el.scrollWidth,client:el.clientWidth};});assert.ok(rect.left>=0&&rect.right<=rect.width+1&&rect.scroll<=rect.client+1,'mobile account panel fits');
  const extraContext=await browser.newContext({viewport:{width:390,height:750}});await extraContext.route(/https:\/\/.*(firebaseio.com|identitytoolkit.googleapis.com|firebasedatabase.app).*/,r=>r.abort());
  const extra=await extraContext.newPage();await load(extra);await login(extra,codes[1]);await extra.locator('#persistent-sheet-status').waitFor();
  await gm.keyboard.press('Escape');await gm.setViewportSize({width:320,height:650});await gm.locator('#persistent-online .pc-online-more').waitFor();
  assert.equal(await gm.locator('#persistent-online .pc-online-more').textContent(),'+1');
  await gm.locator('#persistent-online .pc-online-avatar').click();assert.equal(await gm.evaluate(()=>viewingCharId),heroes[0].id);
  assert.equal(await gm.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'two connected players fit the 320px header');
  await gm.screenshot({animations:'disabled',path:out+'/online-header-320.png'});
  await gm.setViewportSize({width:390,height:750});await gm.screenshot({animations:'disabled',path:out+'/online-header-mobile.png'});await extraContext.close();
  await gm.reload();await gm.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});await gm.waitForFunction(()=>ZargotaPersistentCharacters.status().account.role==='admin');
  await gm.locator('#persistent-entry').click();await gm.locator('#pc-account-list .pc-account-card').first().waitFor();assert.equal(await gm.locator('#pc-account-list .pc-account-card').count(),2,'admin identity and roster survive reload');
  await gm.locator('#pc-account-list .pc-unread').waitFor();
  await gm.locator('#pc-account-list [data-pc-action=history]').first().click();await gm.waitForFunction(()=>!document.querySelector('#persistent-entry.pc-has-updates'));
  await gm.keyboard.press('Escape');await gm.reload();await gm.waitForFunction(()=>ZargotaPersistentCharacters.status().account.role==='admin');
  await gm.locator('#persistent-entry').click();await gm.locator('#pc-account-list .pc-account-card').first().waitFor();assert.equal(await gm.locator('#pc-account-list .pc-unread').count(),0,'reviewed activity stays read after reload');
  const secondTab=await playerContext.newPage();await load(secondTab);await secondTab.waitForFunction(()=>Object.values(ZargotaPersistentCharacters.status().records).some(e=>e.presence&&Object.values(e.presence).some(v=>Object.keys(v).length>=2)));
  await player.close();await gm.locator('#pc-account-list .pc-online.is-online').waitFor();
  await playerContext.close();await gm.waitForFunction(()=>!document.querySelector('#pc-account-list .pc-online.is-online'));
  await gm.locator('#pc-account-list .pc-last-seen').first().waitFor();assert.equal(await gm.locator('#pc-account-list .pc-last-seen').count(),2);assert.equal(await gm.locator('#persistent-online').isVisible(),false);
  await gm.screenshot({animations:'disabled',path:out+'/accounts-offline-last-seen.png'});
  await gm.keyboard.press('Escape');await gm.setViewportSize({width:320,height:650});await gm.evaluate(()=>ZargotaI18n.setLocale('uk'));await gm.locator('#persistent-entry').click();assert.ok((await gm.locator('#persistent-character-dialog').textContent()).includes('Адміністратор'));
  await gm.screenshot({animations:'disabled',path:out+'/accounts-mobile-uk.png'});assert.equal(await gm.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  assert.deepEqual(errors,[]);console.log('PASS: admin/player accounts, live header portraits, unread review persistence, multi-tab presence, disconnect last-seen, desktop/390/320 RU/UK');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
