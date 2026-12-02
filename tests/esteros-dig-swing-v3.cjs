const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});try{
const p=await b.newPage({viewport:{width:1440,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('http://dig.test/**',async route=>{const file=path.resolve('.'+new URL(route.request().url()).pathname);if(!file.startsWith(process.cwd()+'/'))return route.abort();try{await route.fulfill({body:fs.readFileSync(file),contentType:({'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png'})[path.extname(file)]||'application/octet-stream'});}catch{await route.fulfill({status:404,body:''})}});await p.goto('http://dig.test/output/esteros-dig-swing-v3/harness.html');
await p.evaluate(()=>{window.result=null;ZargotaShellCrack.open({},false,r=>result=r)});await p.waitForFunction(()=>!document.querySelector('.zg-shell-hammer').disabled);
let box=await p.locator('.zg-shell-hammer').boundingBox();await p.mouse.click(box.x+box.width/2,box.y+box.height/2);assert.equal(await p.locator('.zg-shell-crack').getAttribute('data-impact'),null,'pickup click is not a strike');
await p.screenshot({path:'output/esteros-dig-swing-v3/shell.png'});
// Slow placement and release never count as a powered swing.
{
 const h=await p.locator('.zg-shell-hammer').boundingBox(),stage=await p.locator('.zg-shell-stage').boundingBox(),mark=await p.locator('.zg-shell-cross').boundingBox();
 await p.mouse.move(h.x+h.width*.22,h.y+h.height*.70);await p.mouse.down();
 const from={x:stage.x+stage.width*1.25,y:stage.y+stage.height*.15},to={x:mark.x+mark.width/2,y:mark.y+mark.height/2};
 await p.mouse.move(from.x,from.y,{steps:5});await p.waitForTimeout(100);
 for(let i=1;i<=50;i++){await p.waitForTimeout(70);await p.mouse.move(from.x+(to.x-from.x)*i/50,from.y+(to.y-from.y)*i/50);}
 await p.mouse.up();assert.equal(await p.locator('.zg-shell-crack').getAttribute('data-impact'),null,'slow placement and release do not hit');
}
async function hit(){
const h=await p.locator('.zg-shell-hammer').boundingBox(),s=await p.locator('.zg-shell-stage').boundingBox(),c=await p.locator('.zg-shell-cross').boundingBox();
await p.mouse.move(h.x+h.width*.22,h.y+h.height*.70);await p.mouse.down();
await p.mouse.move(s.x+s.width*1.25,s.y+s.height*.15,{steps:5});await p.waitForTimeout(100);
await p.mouse.move(c.x+c.width/2,c.y+c.height/2,{steps:3});
}
await hit();assert.equal(await p.locator('.zg-shell-crack').getAttribute('data-impact'),'1','hit happens while held, before release');await p.waitForTimeout(400);assert.equal(await p.locator('.zg-shell-crack').getAttribute('data-impact'),'1','holding cannot repeat');await p.mouse.up();await hit();await p.mouse.up();await p.waitForTimeout(350);await hit();await p.mouse.up();await p.waitForFunction(()=>result==='success');
await p.evaluate(()=>ZargotaShellCrack.open({},false,r=>result=r));await p.waitForFunction(()=>!document.querySelector('.zg-shell-hammer').disabled);box=await p.locator('.zg-shell-hammer').boundingBox();await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.keyboard.press('Escape');await p.mouse.up();assert.equal(await p.evaluate(()=>result),'aborted');
await p.evaluate(()=>{result=null;ZargotaWormDig.open({outcome:'found'},false,r=>result=r)});await p.waitForFunction(()=>!document.querySelector('.zg-worm-ground').disabled);
await p.screenshot({path:'output/esteros-dig-swing-v3/before.png'});const r=await p.locator('.zg-worm-ground').boundingBox();
async function scrape(){
 await p.mouse.move(r.x+r.width*.5,r.y+r.height*.55);await p.mouse.down();await p.waitForTimeout(60);
 await p.mouse.move(r.x+r.width*.5,r.y+r.height*.16);await p.waitForTimeout(240);
 await p.mouse.move(r.x+r.width*.5,r.y+r.height*.55);await p.waitForTimeout(150);
 await p.mouse.up();await p.waitForTimeout(220);
}
await scrape();const depth=Number(await p.locator('.zg-worm-dig').getAttribute('data-depth'));assert(depth>0&&depth<1,'first strokes only partially uncover first layer');await p.screenshot({path:'output/esteros-dig-swing-v3/partial.png'});
// Local paint retains alpha=0 in untouched corner, despite digging in the middle.
assert(await p.evaluate(()=>{const c=document.querySelector('.zg-worm-area canvas');return c.getContext('2d').getImageData(5,5,1,1).data[3]===0}));
for(let i=0;i<15&&!await p.locator('.zg-worm-dig').evaluate(d=>d.classList.contains('is-complete'));i++)await scrape();await p.mouse.up();
assert(await p.locator('.zg-worm-dig').evaluate(d=>d.classList.contains('has-worms')));assert.equal(await p.evaluate(()=>result),null,'explicit pickup');await p.screenshot({path:'output/esteros-dig-swing-v3/deep.png'});await p.locator('.zg-worm-find').click();assert.equal(await p.evaluate(()=>result),'found');assert.equal(await p.locator('dialog').count(),0);assert.deepEqual(errors,[]);console.log('PASS held swing/contact, no click/hold repeats, abort; local depth, intact surroundings, layered completion, explicit pickup, cleanup');
await p.setViewportSize({width:390,height:844});await p.evaluate(()=>ZargotaWormDig.open({outcome:'empty'},false,()=>{}));await p.waitForFunction(()=>!document.querySelector('.zg-worm-ground').disabled);await p.screenshot({path:'output/esteros-dig-swing-v3/mobile.png'});await p.keyboard.press('Escape');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
