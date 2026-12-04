const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});try{
 fs.mkdirSync('output/esteros-dig-tip-v5',{recursive:true});
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('http://dig.test/**',async route=>{const file=path.resolve('.'+new URL(route.request().url()).pathname);if(!file.startsWith(process.cwd()+'/'))return route.abort();try{await route.fulfill({body:fs.readFileSync(file),contentType:({'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png'})[path.extname(file)]||'application/octet-stream'});}catch{await route.fulfill({status:404,body:''})}});
 await page.goto('http://dig.test/output/esteros-dig-swing-v3/harness.html');
 const open=async outcome=>{await page.evaluate(outcome=>{window.result=null;ZargotaWormDig.open({outcome},false,r=>result=r)},outcome);await page.waitForFunction(()=>!document.querySelector('.zg-worm-ground').disabled);await page.waitForTimeout(80);};
 await open('found');let r=await page.locator('.zg-worm-ground').boundingBox();
 const go=async(x,y)=>page.mouse.move(r.x+r.width*x,r.y+r.height*y);
 const click=async(x,y)=>page.mouse.click(r.x+r.width*x,r.y+r.height*y);
 const hits=async()=>Number(await page.locator('.zg-worm-dig').getAttribute('data-hits')||0);
 await click(.4,.75);await page.waitForTimeout(350);
 assert.equal(await page.locator('.zg-worm-ground').evaluate(e=>getComputedStyle(e).cursor),'none');
 assert.equal(await page.locator('.zg-worm-tool-cursor').count(),0);
 await click(.4,.75);assert.notEqual(await page.locator('.zg-worm-ground').evaluate(e=>getComputedStyle(e).cursor),'none');
 assert.equal(await hits(),0,'take and release do not dig');
 await click(.5,.75);await go(.5,.2);await page.waitForTimeout(300);
 for(let i=1;i<=35;i++){await go(.5,.2+.55*i/35);await page.waitForTimeout(55);}
 assert.equal(await hits(),0,'slow placement does not dig');
 async function swing(){await go(.5,.75);await page.waitForTimeout(60);await go(.5,.16);await page.waitForTimeout(240);await go(.5,.75);await page.waitForTimeout(320);}
 await swing();assert.equal(await hits(),1,'free mouse reversal strikes');
 const depth=Number(await page.locator('.zg-worm-dig').getAttribute('data-depth'));assert(depth>0&&depth<1);
 await page.waitForTimeout(550);assert.equal(await hits(),1,'settling cannot repeat');
 await go(.5,.15);await page.waitForTimeout(700);assert.equal(await hits(),1,'backswing cannot strike');
 assert(await page.evaluate(()=>document.querySelector('canvas').getContext('2d').getImageData(5,5,1,1).data[3]===0));
 await page.screenshot({path:'output/esteros-dig-tip-v5/partial.png'});
 // Finish the current backswing, then keep going without a single held mouse button.
 await go(.5,.75);await page.waitForTimeout(550);
 for(let i=0;i<20&&!await page.locator('.zg-worm-dig').evaluate(d=>d.classList.contains('is-complete'));i++)await swing();
 assert(await page.locator('.zg-worm-dig').evaluate(d=>d.classList.contains('has-worms')),'completed hole');
 assert.equal(await page.evaluate(()=>result),null,'explicit pickup remains');
 await page.screenshot({path:'output/esteros-dig-tip-v5/complete.png'});await page.locator('.zg-worm-find').click();assert.equal(await page.evaluate(()=>result),'found');
 await open('empty');await page.locator('.zg-worm-ground').focus();await page.keyboard.down('Space');
 for(let i=0;i<20&&await page.locator('.zg-worm-dig:not(.is-complete)').count();i++){await page.keyboard.press(i%2?'ArrowLeft':'ArrowRight');await page.waitForTimeout(460);}
 await page.keyboard.up('Space');await page.waitForFunction(()=>result==='empty');
 await open('found');r=await page.locator('.zg-worm-ground').boundingBox();await click(.5,.75);await go(.5,.1);await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>result),'aborted');await page.waitForTimeout(400);assert.equal(await page.locator('dialog').count(),0);
 await page.setViewportSize({width:390,height:844});await open('found');await page.screenshot({path:'output/esteros-dig-tip-v5/mobile.png'});assert(await page.locator('.zg-worm-dig').evaluate(d=>d.scrollWidth===d.clientWidth));await page.keyboard.press('Escape');assert.deepEqual(errors,[]);
 console.log('PASS Edge: click grip, cursor hidden, free mouse excavation, no click/slow/hold false hits, completion, pickup, keyboard empty outcome, abort cleanup, mobile layout');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
