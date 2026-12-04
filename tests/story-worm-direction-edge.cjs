const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  await page.goto('file://'+path.resolve('output/esteros-dig-swing-v3/harness.html'));await page.clock.install();
  await page.evaluate(()=>ZargotaWormDig.open({outcome:'found'},false,()=>{}));await page.waitForFunction(()=>!document.querySelector('.zg-worm-ground').disabled);
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+100));await page.clock.runFor(32);
  const r=await page.locator('.zg-worm-ground').boundingBox(),dialog=page.locator('.zg-worm-dig');
  const move=(x,y)=>page.mouse.move(r.x+x*r.width,r.y+y*r.height);
  const hits=async()=>Number(await dialog.getAttribute('data-hits')||0);
  const tip=()=>page.locator('.zg-worm-stick').evaluate(e=>({x:parseFloat(e.style.left)/100,y:parseFloat(e.style.top)/100-parseFloat(e.style.getPropertyValue('--dig-lift'))/e.parentElement.getBoundingClientRect().height}));
  async function trace(from,to,ms,steps=8){for(let i=1;i<=steps;i++){await page.clock.runFor(ms/steps);await move(from[0]+(to[0]-from[0])*i/steps,from[1]+(to[1]-from[1])*i/steps);}}
  await move(.5,.8);await page.mouse.click(r.x+r.width*.5,r.y+r.height*.8);await page.clock.runFor(32);
  assert(await dialog.evaluate(e=>e.classList.contains('is-digging')),'click and mouseup keep tool grabbed');
  assert.equal(await page.locator('.zg-worm-tool-cursor').count(),0,'no replacement cursor');assert.equal(await page.locator('.zg-worm-ground').evaluate(e=>getComputedStyle(e).cursor),'none');
  await trace([.5,.8],[.5,.3],200);assert.equal(await hits(),0,'lift with no button pressed never digs');
  await trace([.5,.3],[.5,.8],80);assert.equal(await hits(),1,'free mouse downstroke digs once');
  await page.clock.runFor(70);const bounced=await tip(),distance=(.8-bounced.y)*r.height;assert(distance>39&&distance<=91,'30% stronger recoil opposes downward impact: '+distance);console.log('Recoil distance:',distance);
  await page.screenshot({path:'output/esteros-dig-click-grip-review/recoil.png'});
  await trace([.5,.8],[.6,.3],120);assert.equal(await hits(),1,'backswing during recoil is never a hit');
  const tracked=await tip();assert(Math.abs(tracked.x-.6)*r.width<12&&Math.abs(tracked.y-.3)*r.height<75,'recoil follows the moving hand');
  await trace([.6,.3],[.5,.8],100);assert.equal(await hits(),2,'next stroke is accepted while previous recoil settles');
  await page.clock.runFor(800);assert.equal(await hits(),2,'settling cannot repeat');
  await trace([.5,.8],[.5,.3],160);await trace([.5,.3],[.5,.8],1400);assert.equal(await hits(),2,'slow placement never digs');
  await page.mouse.click(r.x+r.width*.5,r.y+r.height*.8);assert(!await dialog.evaluate(e=>e.classList.contains('is-digging')),'second click releases');
  assert.notEqual(await page.locator('.zg-worm-ground').evaluate(e=>getComputedStyle(e).cursor),'none');
  await trace([.5,.8],[.5,.3],80);await trace([.5,.3],[.5,.8],80);assert.equal(await hits(),2,'ungrabbed movement cannot dig');
  const before=await tip(),shaft=await page.locator('.zg-worm-stick').boundingBox();await page.mouse.click(shaft.x+shaft.width*.5,shaft.y+shaft.height*.5);await page.clock.runFor(32);
  const after=await tip();assert(Math.hypot(after.x-before.x,after.y-before.y)*r.width<2,'clicking shaft preserves the grip and tip position');
  assert(await dialog.evaluate(e=>e.classList.contains('is-digging')));await page.keyboard.press('Escape');assert.equal(await page.locator('dialog').count(),0);
  await page.clock.resume();console.log('PASS click-to-grab/release, cursor absent, free mouse strokes, strong recoil, continuous control, shaft grip, no false hits, cleanup.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
