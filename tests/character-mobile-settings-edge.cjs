'use strict';
// Two isolated browser clients, real sheet controller/renderers and transactional
// domain model. The transport alone is substituted; no live accounts are touched.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const D=require('../functions/character-domain');
const clone=x=>JSON.parse(JSON.stringify(x));
const url=process.env.ZG_TEST_URL||'http://127.0.0.1:8957/';
const out=process.env.ZG_TEST_OUTPUT||'/private/tmp/zg-item-library';
const heroes=require('../data/campaign-heroes.v1.json').heroes.map(c=>({...clone(c),statuses:c.statuses||[],deathSaves:c.deathSaves||{success:0,fail:0},spellCD:c.spellCD||{},battleEcho:c.battleEcho||''}));
heroes.find(c=>c.campaignKey==='esteros').inventoryItems=[];
heroes.find(c=>c.campaignKey==='esteros').coins={copper:100,silver:0,gold:0,platinum:0};
heroes.push({...clone(heroes[0]),id:9876501,campaignKey:'custom-table-hero',name:'Другой игрок',portrait:'',inventoryItems:[]});
const server=Object.fromEntries(heroes.map(c=>['test-'+c.campaignKey,D.initial(c,'test-gm','player-'+c.campaignKey,'test-only-code',1)]));
const sid='test-esteros',playerUid='player-esteros';
const pages=[],calls=[];let rejectSheet="";
let presence={'test-gm':{desktop:{online:true}},[playerUid]:{phone:{online:true}}};
async function broadcast(sheetId){const packet=clone(server[sheetId].state);await Promise.all(pages.filter(p=>!p.isClosed()).map(p=>p.evaluate(({sheetId,packet})=>window.__testWatchers?.[sheetId]?.(packet),{sheetId,packet})));}
async function openPicker(page){
 if(await page.locator('[data-gm-add-player]').count())await page.locator('[data-gm-add-player]').click();
 else{await page.locator('[data-gm-open]').first().click({button:'right',position:{x:30,y:30}});await page.locator('[data-gmp-choose]').click();}
}
async function presenceChanged(){await Promise.all(pages.filter(p=>!p.isClosed()).map(p=>p.evaluate(value=>{window.__testPresence=value;Object.values(window.__testPresenceWatchers||{}).forEach(fn=>fn(value));},presence)));}
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
 const errors=[];
 async function openClient(role){
  const account={role,uid:role==='admin'?'test-gm':playerUid};
  const context=await browser.newContext({viewport:role==='admin'?{width:1600,height:1000}:{width:390,height:844},hasTouch:role!=='admin'});
  await context.route(/https:\/\/.*(firebase|googleapis|gstatic).*/,r=>r.abort());
  const p=await context.newPage();p.setDefaultTimeout(20000);pages.push(p);p.on('pageerror',e=>errors.push(e.message));
  await p.exposeFunction('__testServer',async req=>{
   const ids=Object.fromEntries(Object.keys(server).filter(key=>role==='admin'||key===sid).map(key=>[key,role==='admin'?'master':'player']));
   if(req.action==='boot')return {account,ids,metas:Object.fromEntries(Object.entries(server).map(([k,v])=>[k,v.meta])),packets:Object.fromEntries(Object.entries(server).map(([k,v])=>[k,v.state])),presence};
   if(req.action==='read')return clone(server[req.sheetId].state);
   assert.equal(req.action,'save');assert.ok(ids[req.sheetId]);if(req.sheetId===rejectSheet)throw Error('simulated-network-failure');
   calls.push({uid:account.uid,...clone(req)});
   server[req.sheetId]=D.commit(server[req.sheetId],account.uid,req,Date.now());
   setTimeout(()=>broadcast(req.sheetId).catch(e=>errors.push(e.message)),10);
   return {state:clone(server[req.sheetId].state)};
  });
  await p.addInitScript(({account,heroes})=>{
   if(localStorage.getItem('gm-participant-test'))return;
   localStorage.setItem('gm-participant-test','1');
   localStorage.setItem('grimoire_chars',JSON.stringify(heroes));
   localStorage.setItem('zargota_persistent_characters_v1',JSON.stringify({enabled:true,activeUid:account.uid,identities:{[account.uid]:account},accounts:{[account.uid]:{}}}));
   localStorage.setItem('zargota_ui_locale_v1','ru');
  },{account,heroes:role==='admin'?heroes:heroes.filter(h=>h.campaignKey==='esteros')});
  await p.route('**/persistent-character-transport.js*',r=>r.fulfill({contentType:'application/javascript',body:`
   window.ZargotaPersistentTransport={available:()=>true,start:async()=>{
    const d=await __testServer({action:'boot'}),noop=()=>()=>{};
    window.__testWatchers={};window.__testPresenceWatchers={};window.__testPresence=d.presence;
    return {uid:()=>d.account.uid,account:async()=>d.account,list:async()=>d.ids,meta:async id=>d.metas[id],
     watch:(id,fn)=>{__testWatchers[id]=fn;setTimeout(()=>fn(d.packets[id]),20);return()=>delete __testWatchers[id]},
     watchMeta:noop,watchLastSeen:noop,watchActivity:noop,watchMessages:noop,
     presence:(id,fn)=>{__testPresenceWatchers[id]=fn;setTimeout(()=>fn(__testPresence),25);return()=>delete __testPresenceWatchers[id]},
     read:id=>__testServer({action:'read',sheetId:id}),call:req=>navigator.onLine?__testServer(req):Promise.reject(Error('offline')),logout:async()=>{}};
   }};`}));
  await p.goto(url);
  if(role==='admin')await p.evaluate(()=>{window.loadShopItems=()=>[
   {id:'test-item-potion',cat:'potion',rarity:'rare',name:'Тестовое зелье',nameUk:'Тестове зілля',desc:'Описание тестового предмета.',descUk:'Опис тестового предмета.',effect:'Восстанавливает 1d4 здоровья.',effectUk:'Відновлює 1d4 здоров’я.',range:'1 клетка',image:'images/ui/item-icons/potion.png',stackable:true},
   {id:'shp_currency_copper',cat:'other',category:'currency',name:'Медная монета',nameUk:'',desc:'Монеты',image:'images/shop/zargota-coin-copper.webp'},
   {id:'test-item-sword',cat:'weapon',name:'Тестовый меч',nameUk:'Тестовий меч',desc:'Описание меча.',descUk:'Опис меча.',stackable:false}
  ];});await p.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});
  await p.waitForFunction(n=>Object.values(ZargotaPersistentCharacters.status().records).filter(e=>e.base).length===n,role==='admin'?6:1);
  await p.evaluate(()=>{window.__itemSounds=[];for(const key of ['itemReward','coinChange'])ZargotaSound[key]=()=>__itemSounds.push(key);});
  console.log('Loaded',role);return {p,context};
 }
 try{
  const {p:player}=await openClient('player');
  await player.evaluate(()=>{const c=characters.find(c=>c.campaignKey==='esteros');c.family=[{id:'gear-contact',name:'Gear contact',knownInfo:'Contact details'}];c.journalEntries=[{journalId:'gear-note',kind:'note',title:'Gear note',text:'Document details',updatedBy:'local'},{journalId:'locked-note',kind:'letter',title:'Master note',text:'Read only',updatedBy:'gm'}];c.skills=[{name:'Gear ability',type:'Активный',description:'Ability details',cdMax:1,cdUsed:0}];c.inventoryItems=[{id:'gear-item',name:'Gear item',qty:1,category:'other',description:'Item details'}];window._charSheetTab='lore';showPage('characters');openCharSheet(c.id);});
  await player.locator('[data-zgml=tab][data-tab=people]').click();
  await player.getByText('Gear contact',{exact:true}).click();
  assert.equal(await player.locator('[data-zgml=remove-person]').isVisible(),false);
  await player.locator('.zgml-settings summary').click();
  await player.locator('[data-zgml=remove-person]').waitFor({state:'visible'});
  await player.screenshot({path:out+'/gear-contact.png'});
  await player.keyboard.press('Escape');
  assert.equal(await player.locator('#zgml-dialog').count(),1);
  assert.equal(await player.locator('[data-zgml=remove-person]').isVisible(),false);
  await player.locator('.zgml-settings summary').click();
  await player.locator('[data-zgml=edit-person]').click();
  await player.locator('#zgml-form').waitFor();
  await player.locator('#zgml-dialog header [data-zgml=close]').click();
  await player.locator('[data-zgml=tab][data-tab=letters]').click();
  await player.getByText('Gear note',{exact:true}).click();
  await player.locator('.zgml-settings summary').click();
  assert.equal(await player.locator('[data-zgml=edit-record]').isVisible(),true);
  await player.locator('.zgml-document').click();
  assert.equal(await player.locator('[data-zgml=edit-record]').isVisible(),false);
  await player.locator('#zgml-dialog header [data-zgml=close]').click();
  await player.getByText('Master note',{exact:true}).click();
  assert.equal(await player.locator('.zgml-settings').count(),0);
  await player.locator('#zgml-dialog header [data-zgml=close]').click();
  await player.evaluate(()=>{window._charSheetTab='skills';openCharSheet(characters.find(c=>c.campaignKey==='esteros').id);});
  await player.locator('[data-zgms=group][data-group=personal]').click();
  await player.getByText('Gear ability',{exact:true}).click();
  assert.equal(await player.locator('[data-zgms=detail-menu] svg').count(),1);
  await player.locator('[data-zgms=detail-menu]').click();
  await player.locator('.zgms-menu').waitFor();
  await player.waitForTimeout(400);
  const ag=await player.locator('[data-zgms=detail-menu]').boundingBox(),ac=await player.locator('[data-zgms=close]').boundingBox();assert.ok(Math.abs(ag.y-ac.y)<2&&ag.x<ac.x);
  await player.screenshot({path:out+'/gear-ability.png'});
  await player.locator('[data-zgms=close]').click();
  await player.evaluate(()=>{window._charSheetTab='inventory';openCharSheet(characters.find(c=>c.campaignKey==='esteros').id);});
  await player.getByText('Gear item',{exact:true}).click();
  const gear=await player.locator('[data-zgmi=detail-menu]').boundingBox(),cross=await player.locator('[data-zgmi=close]').boundingBox();assert.ok(gear.x<cross.x&&cross.x-gear.x<60);
  await player.locator('[data-zgmi=detail-menu]').click();
  await player.locator('.zgmi-menu').waitFor();
  await player.waitForTimeout(400);
  await player.screenshot({path:out+'/gear-item.png'});
  assert.deepEqual(errors,[]);
  console.log('PASS gear actions: contacts, notes, player permissions, Escape/outside dismiss, edit, abilities, inventory placement.');
 }catch(e){console.error(e);for(let i=0;i<pages.length;i++)if(!pages[i].isClosed())await pages[i].screenshot({path:out+'/failure-'+i+'.png'}).catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
