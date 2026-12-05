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
if(process.argv.includes('--shop-orders'))Object.assign(heroes.find(c=>c.campaignKey==='esteros'),{inventory:'',equipItems:[],arenaEquipSlots:{}});
heroes.find(c=>c.campaignKey==='esteros').coins={copper:100,silver:0,gold:0,platinum:process.argv.includes('--shop-orders')?3:0};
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
   if(account.role==='admin')localStorage.setItem('zg-gm-ability-templates-v1:'+account.uid,JSON.stringify([{key:'document:fixture-letter',_special:'document',label:'Письмо для проверки',ability:{name:'Письмо для проверки'},document:{kind:'letter',title:'Письмо для проверки',text:'Текст для проверки чтения.'}}]));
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
  if(role==='admin'&&!process.argv.includes('--atlas')&&!process.argv.includes('--gear'))await p.evaluate(()=>{window.loadShopItems=()=>[
   {id:'test-item-potion',cat:'weapon',rarity:'rare',name:'Тестовое зелье',nameUk:'Тестове зілля',desc:'Описание тестового предмета.',descUk:'Опис тестового предмета.',effect:'Восстанавливает 1d4 здоровья.',effectUk:'Відновлює 1d4 здоров’я.',range:'1 клетка',image:'images/shop/road-guard-spear.png',stackable:true},
   {id:'shp_currency_copper',cat:'other',category:'currency',name:'Медная монета',nameUk:'',desc:'Монеты',image:'images/shop/zargota-coin-copper.webp'},
   {id:'test-item-sword',cat:'weapon',name:'Тестовый меч',nameUk:'Тестовий меч',desc:'Описание меча.',descUk:'Опис меча.',stackable:false}
  ];});await p.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});
  await p.waitForFunction(n=>Object.values(ZargotaPersistentCharacters.status().records).filter(e=>e.base).length===n,role==='admin'?6:1);
  await p.evaluate(()=>{window.__itemSounds=[];for(const key of ['itemReward','coinChange'])ZargotaSound[key]=()=>__itemSounds.push(key);});
  console.log('Loaded',role);return {p,context};
 }
 try{
 const {p:gm}=await openClient('admin');
 await gm.evaluate(()=>{zgIrlSessionStart();showPage('gm-table');});
 if(process.argv.includes('--shop-orders')){
  const {p:player}=await openClient('player');
  await require('./live-shop-orders-edge.cjs')(gm,player,out);
  assert.deepEqual(errors,[]);return;
 }
 if(process.argv.includes('--gear')){
  await require('./gm-creature-gear-edge.cjs')(gm,out);
  const {p:player}=await openClient('player');
  await player.waitForFunction(()=>characters.some(c=>c.inventoryItems?.some(i=>i.definitionId==='shp_featured_02' && i.qty===1)));
  assert.deepEqual(errors,[]);
  console.log('Verified creature equipment, selection, saved table loot and delivery to player.');return;
 }
 if(process.argv.includes('--atlas')){
  await require('./gm-atlas-handoff.cjs')(gm,process.env.ZG_ATLAS_SCREENSHOTS);
  const {p:player}=await openClient('player');
  await player.waitForFunction(()=>characters.some(c=>c.inventoryItems?.some(i=>i.definitionId==='morelesye-grub-watch' && i.qty===1 && i.image?.endsWith('grub-watch.webp'))));
  const receiptKey='document:morelesye-hall-book-receipt';
  const granted=await player.evaluate(()=>characters.find(c=>c.campaignKey==='esteros').journalEntries.filter(e=>e.grantTemplateId?.startsWith('document:morelesye-hall-')));
  assert.deepEqual(granted.map(entry=>entry.grantTemplateId),[receiptKey]);
  const handout=await gm.evaluate(key=>ZargotaGmStatusLibrary.lookup('documents',key).document,receiptKey);
  for(const field of ['title','titleUk','text','textUk'])assert.equal(granted[0][field],handout[field]);
  const contactKey='person:morelesye-kazemir';
  await player.waitForFunction(key=>characters.find(c=>c.campaignKey==='esteros')?.contacts?.some(p=>p.grantTemplateId===key),contactKey);
  const contacts=await player.evaluate(key=>characters.find(c=>c.campaignKey==='esteros').contacts.filter(p=>p.grantTemplateId===key),contactKey);
  assert.equal(contacts.length,1);
  const contact=contacts[0];
  const spoilers=/тенр[іи]л|на[её]мник|найман|разведчик|розвідник|ч[еёо]рн.{0,32}вх[оі]д|щепотк[аи] ночи|щіпк[аи] ночі|"(?:secret|source|combat|knows|goal|gmNotes|dossierId|dossiers)"/i;
  assert.doesNotMatch(JSON.stringify(contact),spoilers,'The granted player record only contains the public contact');
  assert.ok(contact.portrait?.includes('kazemir'));
  assert.match(contact.name,/Каземир Северинович/);
  assert.match(contact.nameUk,/Каземір Северинович/);
  assert.match(contact.relation,/Слуга Берегозора/);
  assert.match(contact.relationUk,/Слуга Берегозора/);
  assert.match(contact.knownInfo,/дворф/);
  assert.match(contact.knownInfoUk,/дворф/);
  await player.evaluate(()=>{
    window._charSheetTab='lore';showPage('characters');
    openCharSheet(characters.find(c=>c.campaignKey==='esteros').id);
  });
  // This character also received the clock in the Grub scene. Set its notice aside.
  await player.locator('#character-item-arrival [data-arrival-close]').tap();
  await player.locator('[data-zgml=tab][data-tab=people]').tap();
  await player.locator('[data-zgml-search]').fill('Казем');
  await player.locator('.zgml-person[data-key="'+contact.id+'"]').tap();
  const card=player.locator('dialog#zgml-dialog[open]');
  for(const [locale,suffix] of [['ru',''],['uk','Uk']]){
    await player.evaluate(locale=>ZargotaI18n.setLocale(locale),locale);
    assert.equal(await card.locator('#zgml-dialog-title').innerText(),contact['name'+suffix]);
    assert.equal(await card.locator('.zgml-person-relation').innerText(),contact['relation'+suffix]);
    assert.equal(await card.locator('.zgml-person-known p').innerText(),contact['knownInfo'+suffix]);
    assert.ok((await card.locator('.zgml-person-location').innerText()).includes(contact['lastKnownPlace'+suffix]));
    assert.doesNotMatch(await card.innerText(),spoilers);
  }
  await card.locator('[data-zgml=close]').first().tap();
  const openedByPlayer=await player.evaluate(()=>{zgIrlSessionStart();showPage('gm-table');return ZargotaGmIslandAtlas.open();});
  assert.equal(openedByPlayer,false);
  assert.deepEqual(await player.evaluate(()=>['gang-roster','morelesye-tenril'].map(id=>[
    zgIrlPrepOpen.available(id),zgIrlPrepOpen(id)
  ])),[[false,false],[false,false]],'Player cannot open a master dossier directly');
  assert.equal(await player.locator('dialog#irl-prep-panel[open],.gmap-dossiers').count(),0);
  assert.equal(await player.evaluate(()=>ZargotaEnemyDock.inspectCreature('1778219958329')),false);
  assert.equal(await player.locator('.ed-reference,[data-map-quest-note],[data-floor-detail],[data-floor-destination],[data-floor-token]').count(),0);
  assert.equal(await player.locator('.gm-atlas-surface').count(),0);
  assert.deepEqual(errors,[]);
  return;
 }
 // This drag-and-drop scenario uses the three-item fixture catalog and an empty counter.
 await gm.evaluate(()=>{
  const api=ZargotaGmStatusLibrary, def=api.preparedMap('document:ebg-map-v1');
  const tavern=def.document.map.pins.find(pin=>pin.id==='tavern');
  tavern.items=[];tavern.documents=[];
  api.saveMap(def.key,def.document.map);
 });
 await gm.locator('.gms-launcher').click();await gm.locator('[data-gms-kind=people]').click();assert.ok(await gm.locator('[data-gms-drag="person:ebg-pluviy"]').isVisible());assert.ok(await gm.evaluate(()=>ZargotaMapPreparation.catalog('people').some(p=>p.key==='person:morelesye-koram')));
 await gm.locator('[data-gms-kind=maps]').click();await gm.locator('[data-gms-drag="document:ebg-map-v1"]').click();await gm.locator('[data-map-open]').click();assert.equal(await gm.locator('[data-pin]').count(),8);
 assert.match(await gm.locator('.gmap-side').innerText(),/Плувий/);await gm.waitForFunction(()=>Array.from(document.querySelectorAll('.gmap-stage>img,.gmap-people img')).every(i=>i.complete&&i.naturalWidth));await gm.waitForTimeout(300);assert.ok(await gm.locator('.gmap-scroll').evaluate(n=>n.scrollHeight<=n.clientHeight+1),'map fits vertically on open');const geo=await gm.locator('[data-pin=tavern]').evaluate(n=>{const r=n.getBoundingClientRect(),s=n.parentElement.getBoundingClientRect();return Math.abs((r.left+r.width/2-s.left)/s.width-.42);});assert.ok(geo<.003,'marker stays at stored coordinate');assert.ok(await gm.locator('.gmap-side h3').isVisible());await gm.evaluate(()=>ZargotaGmStatusLibrary.close());await gm.screenshot({path:out+'/map-tavern.png'});
 await gm.locator('[data-map-edit]').click();const pin=gm.locator('[data-pin=tavern]'),before=await pin.boundingBox();await gm.mouse.move(before.x+14,before.y+14);await gm.mouse.down();await gm.mouse.move(before.x+44,before.y+34,{steps:10});await gm.mouse.up();const moved=await gm.evaluate(()=>ZargotaGmStatusLibrary.lookup('maps','document:ebg-map-v1').document.map.pins.find(p=>p.id==='tavern'));assert.ok(moved.x>.42);
 await gm.locator('[data-edit-place]').click();await gm.locator('.gmap-form [name=description]').fill('Описание для проверки.');await gm.locator('.gmap-form [type=submit]').click();await gm.locator('[data-map-edit]').click();
 const target=gm.locator('[data-gm-key]').filter({hasText:'Эстерос'}).first(),rect=await target.boundingBox(),person=await gm.locator('[data-map-person]').boundingBox();await gm.mouse.move(person.x+20,person.y+20);await gm.mouse.down();await gm.mouse.move(rect.x+60,rect.y+45,{steps:20});await gm.mouse.up();await gm.waitForFunction(()=>characters.find(c=>c.campaignKey==='esteros').contacts?.some(p=>p.grantTemplateId==='person:ebg-pluviy'));
 const {p:phone}=await openClient('player');await phone.waitForFunction(()=>characters.some(c=>c.contacts?.some(p=>p.grantTemplateId==='person:ebg-pluviy')));
 // Section focus uses the whole sidebar and toggles back without moving the map.
 const mapBounds=await gm.locator('.gmap-scroll').boundingBox();
 for(const section of ['people','items','documents']){
  await gm.locator('[data-map-section='+section+']').click();
  await gm.waitForTimeout(300);
  assert.equal(await gm.locator('.gmap-section').count(),1);
  assert.equal(await gm.locator('[data-map-section='+section+']').getAttribute('aria-expanded'),'true');
  assert.ok(await gm.locator('.gmap-side').evaluate(n=>n.scrollHeight<=n.clientHeight+1));
  assert.deepEqual(await gm.locator('.gmap-scroll').boundingBox(),mapBounds);
  await gm.locator('[data-map-section='+section+']').click();
  assert.equal(await gm.locator('.gmap-section').count(),3);
 }
 async function dragTo(source,target){
  const from=await source.boundingBox();await gm.mouse.move(from.x+Math.min(20,from.width/2),from.y+20);await gm.mouse.down();
  await gm.mouse.move(from.x+35,from.y+30,{steps:3});
  const to=await target.boundingBox();await gm.mouse.move(to.x+Math.min(60,to.width/2),to.y+Math.min(35,to.height/2),{steps:20});await gm.mouse.up();
 }
 // Real library -> location drops stay local; outgoing drops use the existing transaction.
 await gm.locator('[data-map-storage]').click();await gm.locator('[data-gms-kind=items]').click();
 await gm.locator('[data-gms-qty]').fill('3');const writes=calls.length;
 await dragTo(gm.locator('[data-gms-drag="test-item-potion"]'),gm.locator('[data-group=items]'));
 assert.equal(calls.length,writes,'preparation must not grant to a player');
 assert.equal(await gm.locator('[data-map-resource="test-item-potion"]').count(),1);
 await dragTo(gm.locator('[data-gms-drag="test-item-potion"]'),gm.locator('[data-group=items]'));
 assert.equal(await gm.locator('[data-map-resource="test-item-potion"]').count(),1,'duplicate drop keeps one catalog reference');
 await dragTo(gm.locator('[data-map-resource="test-item-potion"]'),target);
 await phone.waitForFunction(()=>characters.some(c=>c.inventoryItems?.some(i=>i.definitionId==='test-item-potion'&&i.qty===3)));
 assert.equal(await gm.locator('#gmt-reader').count(),0,'drag must not open the item reader');
 await gm.locator('[data-map-resource="test-item-potion"]').click({button:'right'});
 await gm.locator('.gmap-form [name=qty]').fill('2');await gm.locator('.gmap-form [name=price]').fill('8');await gm.locator('.gmap-form [type=submit]').click();
 assert.match(await gm.locator('[data-map-resource="test-item-potion"]').innerText(),/8 зл/);
 await gm.locator('[data-gms-kind=documents]').click();
 await dragTo(gm.locator('[data-gms-drag="document:fixture-letter"]'),gm.locator('[data-group=documents]'));
 const letterIcon=gm.locator('[data-map-resource="document:fixture-letter"] img');
 assert.ok(await letterIcon.evaluate(async img=>{if(!img.getAttribute('src'))return false;await img.decode();return img.naturalWidth>0;}),'A legacy letter without an icon uses a readable envelope image');
 await dragTo(gm.locator('[data-map-resource="document:fixture-letter"]'),target);
 await phone.waitForFunction(()=>characters.some(c=>c.journalEntries?.some(d=>d.grantTemplateId==='document:fixture-letter')));
 await gm.evaluate(()=>ZargotaGmStatusLibrary.close());
 await gm.locator('[data-map-resource="test-item-potion"]').click();assert.ok(await gm.locator('#gmt-reader').isVisible());await gm.locator('[data-reader-close]').click();
 await gm.screenshot({path:out+'/map-prepared.png'});
 // Many items are paginated instead of shrinking cards or forcing overview scrolling.
 await gm.evaluate(()=>{
  var base=loadShopItems(),extra=Array.from({length:35},(_,i)=>({...base[0],id:'map-fixture-'+i,name:'Предмет '+(i+1),nameUk:'Предмет '+(i+1)}));
  window.loadShopItems=()=>base.concat(extra);
  var d=ZargotaGmStatusLibrary.lookup('maps','document:ebg-map-v1');
  d.document.map.pins.find(p=>p.id==='tavern').items.push(...extra.map(i=>({key:i.id,options:{qty:1},price:{zl:8}})));
  ZargotaGmStatusLibrary.saveMap(d.key,d.document.map);ZargotaMapWorkspace.close();ZargotaMapWorkspace.open(d);
 });
 await gm.locator('[data-map-section=items]').click();await gm.waitForTimeout(300);
 const firstItems=await gm.locator('[data-map-resource]').evaluateAll(nodes=>nodes.map(n=>n.dataset.mapResource));
 assert.ok(firstItems.length<36&&firstItems.length>=4);assert.ok(await gm.locator('[data-map-next]').isEnabled());
 assert.ok(await gm.locator('.gmap-resource-area').evaluate(n=>n.scrollHeight<=n.clientHeight+1));
 await gm.screenshot({path:out+'/map-items-expanded.png'});
 await gm.locator('[data-map-next]').click();assert.notDeepEqual(await gm.locator('[data-map-resource]').evaluateAll(nodes=>nodes.map(n=>n.dataset.mapResource)),firstItems);
 await gm.locator('[data-map-section=items]').click();assert.equal(await gm.locator('.gmap-section').count(),3);
 // Failed local save must retain the prepared entry, not claim success.
 await gm.locator('[data-map-resource="test-item-potion"]').click({button:'right'});
 await gm.evaluate(()=>{window.__saveMap=ZargotaGmStatusLibrary.saveMap;ZargotaGmStatusLibrary.saveMap=()=>{throw Error('quota-test');};});
 await gm.locator('[data-remove-resource]').click();assert.match(await gm.locator('.gmap-status').innerText(),/Не удалось/);
 await gm.evaluate(()=>{ZargotaGmStatusLibrary.saveMap=window.__saveMap;});await gm.locator('[data-cancel-place]').click();assert.ok(await gm.locator('[data-map-resource="test-item-potion"]').isVisible());
 // Compact desktop and mobile fallback keep the active section usable.
 await gm.setViewportSize({width:1280,height:720});await gm.locator('[data-map-close]').click();
 await gm.evaluate(()=>ZargotaMapWorkspace.open(ZargotaGmStatusLibrary.lookup('maps','document:ebg-map-v1')));
 await gm.locator('[data-map-section=items]').click();await gm.waitForTimeout(300);
 assert.ok(await gm.locator('.gmap-resource-area').evaluate(n=>n.scrollHeight<=n.clientHeight+1));
 await gm.setViewportSize({width:390,height:844});await gm.waitForTimeout(300);
 assert.ok(await gm.locator('.gmap-window').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
 await gm.setViewportSize({width:1600,height:1000});
 await gm.reload();await gm.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});await gm.evaluate(()=>{zgIrlSessionStart();showPage('gm-table');});await gm.locator('.gms-launcher').click();await gm.locator('[data-gms-kind=maps]').click();await gm.locator('[data-gms-drag="document:ebg-map-v1"]').click();await gm.locator('[data-map-open]').click();const after=await gm.evaluate(()=>ZargotaGmStatusLibrary.lookup('maps','document:ebg-map-v1').document.map.pins.find(p=>p.id==='tavern'));assert.equal(after.x,moved.x);assert.equal(after.description,'Описание для проверки.');await gm.locator('[data-pin=shop]').click();await gm.evaluate(()=>ZargotaI18n.setLocale('uk'));assert.match(await gm.locator('.gmap-side').innerText(),/Фурій/);await gm.waitForTimeout(400);await gm.screenshot({path:out+'/map-shop-uk.png'});assert.deepEqual(errors,[]);
 // Screenshots use actual catalog artwork in this isolated GM preparation.
 await gm.evaluate(()=>{
  ZargotaI18n.setLocale('ru');var d=ZargotaGmStatusLibrary.lookup('maps','document:ebg-map-v1'),p=d.document.map.pins.find(p=>p.id==='tavern');
  p.description='Хозяин — Плувий Бекряш.';p.descriptionUk='Господар — Плувій Бекряш.';p.shortName='Таверна';p.shortNameUk='Таверна';p.x=.42;p.y=.515;
  p.items=(loadShopItems()||[]).filter(i=>i.image||i.imageThumb).slice(0,18).map(i=>({key:String(i.id),options:{qty:1}}));
  ZargotaMapWorkspace.close();ZargotaMapWorkspace.open(d);
 });
 await gm.waitForFunction(()=>Array.from(document.querySelectorAll('.gmap-window img')).every(i=>i.complete&&i.naturalWidth));await gm.waitForTimeout(450);
 await gm.screenshot({path:out+'/map-result.png'});
 await gm.locator('[data-map-section=items]').click();await gm.waitForTimeout(300);
 await gm.waitForFunction(()=>Array.from(document.querySelectorAll('.gmap-window img')).every(i=>i.complete&&i.naturalWidth));
 await gm.screenshot({path:out+'/map-result-items.png'});
 assert.deepEqual(errors,[]);
 // Programmatic map preparation: no UI field entry and no player mutations.
 const beforePreparationWrites=calls.length;
 const batch=await gm.evaluate(async()=>{
  const api=ZargotaMapPreparation,old=api.read('document:ebg-map-v1');
  const existing=ZargotaGmStatusLibrary.lookup('maps','document:ebg-map-v1');existing.document.map.pins[0].description='Concurrent edit';ZargotaGmStatusLibrary.saveMap(existing.key,existing.document.map);
  let conflict='';try{await api.apply(old.snapshotId,{format:'zargota-gm-map-patch',version:1,mapKey:old.mapKey,places:[]});}catch(e){conflict=e.message;}
  const snapshot=api.read('document:code-fixture'),item=api.catalog('items')[0];
  const packet={format:'zargota-gm-map-patch',version:1,mapKey:snapshot.mapKey,map:{title:'Пакетная карта',titleUk:'Пакетна мапа',image:'images/maps/ebatyetogdensk-painted-v1.webp'},people:[{key:'person:code-fixture',name:'Тестовый контакт',nameUk:'Тестовий контакт',image:'images/npcs/pluviy-berkyash.jpg'}],documents:[{key:'document:code-fixture-note',kind:'note',title:'Записка',titleUk:'Записка',text:'Тест',textUk:'Тест'}],places:[{id:'inn',name:'Место',nameUk:'Місце',x:.4,y:.5,people:[{key:'person:code-fixture'}],items:[{key:item.key,qty:2}],documents:[{key:'document:code-fixture-note'}]}]};
  const before=JSON.stringify(ZargotaGmStatusLibrary.preparationState());await api.preview(snapshot.snapshotId,packet);const previewDidNotWrite=before===JSON.stringify(ZargotaGmStatusLibrary.preparationState());
  // Missing artwork is rejected before creating even the new contact/document.
  let missing='';try{await api.apply(snapshot.snapshotId,{...packet,map:{...packet.map,image:'images/maps/missing-authoring-test.png'}});}catch(e){missing=e.message;}
  const missingDidNotWrite=before===JSON.stringify(ZargotaGmStatusLibrary.preparationState());
  const originalSet=Storage.prototype.setItem;let backupFailure='';try{Storage.prototype.setItem=function(k,v){if(k.endsWith(':before-code-apply'))throw Error('quota-test');return originalSet.call(this,k,v);};await api.apply(snapshot.snapshotId,packet);}catch(e){backupFailure=e.message;}finally{Storage.prototype.setItem=originalSet;}
  const failureDidNotWrite=before===JSON.stringify(ZargotaGmStatusLibrary.preparationState());
  const applied=await api.apply(snapshot.snapshotId,packet);
  const repeated=await api.apply(applied.snapshot.snapshotId,packet);
  ZargotaMapWorkspace.close();ZargotaMapWorkspace.open(ZargotaGmStatusLibrary.lookup('maps',packet.mapKey));
  return {conflict,previewDidNotWrite,missing,missingDidNotWrite,backupFailure,failureDidNotWrite,changed:applied.report.changed,repeated:repeated.report.changed,count:repeated.snapshot.map.document.map.pins.length};
 });
 assert.match(batch.conflict,/preparation-changed/);assert.ok(batch.previewDidNotWrite);assert.match(batch.missing,/image-unavailable/);assert.ok(batch.missingDidNotWrite);assert.match(batch.backupFailure,/quota-test/);assert.ok(batch.failureDidNotWrite);assert.ok(batch.changed);assert.equal(batch.repeated,false);assert.equal(batch.count,1);assert.equal(calls.length,beforePreparationWrites);
 assert.equal(await gm.locator('[data-pin]').count(),1);assert.equal(await gm.locator('[data-map-resource]').count(),3);
 await gm.reload();await gm.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});
 assert.equal(await gm.evaluate(()=>ZargotaMapPreparation.read('document:code-fixture').map.document.map.pins[0].items[0].options.qty),2);
 assert.deepEqual(errors,[]);
 console.log('PASS map UI and two-client delivery; code packet preview/apply/readback, persistence, conflict, missing-image/backup failure, no player writes and idempotence');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
