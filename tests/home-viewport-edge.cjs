'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const base=process.env.ZG_TEST_URL||'http://127.0.0.1:8765',out='/tmp/zargota-home-viewport';
(async()=>{fs.mkdirSync(out,{recursive:true});const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
 try{const page=await browser.newPage();let calls=0;page.on('request',r=>{if(r.url().includes('characterAccess'))calls++;});await page.goto(base);await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
  for(const locale of ['ru','uk']){await page.evaluate(locale=>ZargotaI18n.setLocale(locale),locale);
   for(const [width,height] of [[1694,1060],[1920,1200],[2560,1440],[1694,858],[1440,900],[1366,768],[1280,720],[1024,600],[800,600],[768,1024],[1024,500],[844,390],[320,568],[390,700]]){
    await page.setViewportSize({width,height});await page.evaluate(()=>showPage('home'));await page.waitForTimeout(250);
    const geometry=await page.evaluate(()=>{const home=document.querySelector('#page-home'),header=document.querySelector('#header').getBoundingClientRect();return {top:home.getBoundingClientRect().top,bottom:home.getBoundingClientRect().bottom,header:header.bottom,scroll:home.scrollHeight-home.clientHeight,body:document.body.scrollHeight-innerHeight,width:document.documentElement.scrollWidth-innerWidth,cards:[...home.querySelectorAll('.home-card')].map(e=>({overflow:e.scrollHeight-e.clientHeight,height:e.getBoundingClientRect().height,width:e.getBoundingClientRect().width})),text:[...home.querySelectorAll('.home-title,.home-subtitle,.home-card-title,.home-card-desc,.home-footer,.home-quick-actions>button')].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return {name:e.className,top:r.top,bottom:r.bottom,left:r.left,right:r.right};})};});
    assert.ok(geometry.scroll<=1,JSON.stringify({width,height,locale,geometry}));assert.equal(geometry.body,0);assert.ok(geometry.width<=1);assert.equal(geometry.top,geometry.header);assert.ok(Math.abs(geometry.bottom-height)<=1);
    for(const e of geometry.text)assert.ok(e.top>=geometry.header&&e.bottom<=height+1&&e.left>=0&&e.right<=width+1,JSON.stringify({width,height,locale,e}));
    for(const c of geometry.cards)assert.ok(c.overflow<=2,JSON.stringify({width,height,locale,c}));
    if(width>700)for(const c of geometry.cards){assert.ok(c.height<=281,JSON.stringify({width,height,locale,c}));assert.ok(c.height<=c.width,JSON.stringify({width,height,locale,c}));}
    await page.mouse.move(width/2,height/2);await page.mouse.wheel(0,600);await page.waitForTimeout(100);assert.equal(await page.locator('#page-home').evaluate(e=>e.scrollTop),0);
    if([[1694,1060],[1920,1200],[1694,858],[1366,768],[390,700]].some(([w,h])=>w===width&&h===height))await page.screenshot({animations:'disabled',path:out+'/home-'+width+'-'+locale+'.png'});
   }
   await page.locator('.home-mobile-wordmark').click();await page.locator('#persistent-entry').click();const dialog=page.locator('#persistent-character-dialog');await dialog.waitFor();assert.ok((await dialog.textContent()).includes(locale==='ru'?'ещё не включён':'ще не ввімкнено'));assert.equal(await dialog.locator('input').count(),0);await page.screenshot({path:out+'/login-inactive-'+locale+'.png'});await dialog.locator('[data-pc-action=ordinary]').click();await dialog.waitFor({state:'detached'});
  }assert.equal(calls,0,'inactive login does not call a missing server');console.log('PASS: 28 desktop/mobile/locale sizes; proportional desktop cards; all labels fit, no home scrolling, inactive sign-in explained without server requests');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
