'use strict';
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(/https:\/\/.*(firebase|googleapis|gstatic).*/,r=>r.abort());
  await page.goto(process.env.ZG_TEST_URL||'http://127.0.0.1:8957/');
  await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
  await page.evaluate(()=>{
   const c=JSON.parse(JSON.stringify(characters.find(x=>x.name==='Эстерос')||characters[0]));c.id=987654333;
   c.inventoryItems=[{itemId:'rarity-visual-fixture',name:'Рогатина зверобоя с длинным названием',nameUk:'Рогатина звіробоя з довгою назвою',qty:2,category:'weapon',definitionSnapshot:{rarity:'rare',image:'images/shop/monster-hunter-boar-spear.png',description:'Описание предмета.',descriptionUk:'Опис предмета.'}}];
   characters.push(c);window.rarityFixture=c;window._charSheetTab='inventory';showPage('characters');openCharSheet(c.id);
  });
  for(const locale of ['ru','uk']){
   await page.evaluate(l=>ZargotaI18n.setLocale(l),locale);
   for(const [width,height] of [[320,568],[390,844]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(350);
    await page.locator('[data-zgmi=item]').first().click();
    const art=page.locator('#zgmi-dialog [data-zgmi-full]');await art.evaluate(img=>img.decode());await page.waitForTimeout(600);
    assert.equal(await page.locator('.zgmi-rarity').innerText(),locale==='ru'?'Редкое':'Рідкісне');
    assert.equal(await page.locator('.zgmi-detail-page').getAttribute('data-rarity'),'rare');
    const g=await page.locator('.zgmi-detail-page').evaluate(el=>{const img=el.querySelector('[data-zgmi-full]'),heading=el.querySelector('.zgmi-detail-heading');return {mask:getComputedStyle(img).maskImage,color:el.style.getPropertyValue('--zgmi-rarity'),overlap:img.getBoundingClientRect().bottom>heading.getBoundingClientRect().top+1,overflow:el.scrollWidth>el.clientWidth+1};});
    assert.match(g.mask,/linear-gradient/);assert.match(g.mask,/radial-gradient/);assert.equal(g.color,'122,154,224');assert.equal(g.overlap,false);assert.equal(g.overflow,false);
    if(locale==='ru'&&width===390)await page.screenshot({path:'/private/tmp/inventory-rarity-review.png'});
    await page.locator('[data-zgmi=art]').click();assert.equal(await page.locator('#zgmi-art-viewer img').evaluate(img=>getComputedStyle(img).maskImage),'none','inspection retains the complete original');
    await page.locator('[data-zgmi=art-close]').click();await page.locator('#zgmi-dialog [data-zgmi=close]').click();
   }
  }
  assert.deepEqual(errors,[]);console.log('PASS inventory rarity: snapshot metadata, RU/UK, 320/390px, textured edges, no title overlap, original art inspection.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
