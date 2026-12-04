const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});try{
 const page=await browser.newPage();await page.goto('file://'+require('node:path').resolve('toy-stage-test.html'));await page.addScriptTag({path:'story-storage-codec.js'});
 const fixture=JSON.parse(fs.readFileSync('output/reeds-pressure-review/apply.exchange.json')).episode;
 const result=await page.evaluate(value=>{const c=ZargotaStoryStorageCodec,all={a:value,b:value},raw=JSON.stringify(all),start=performance.now(),packed=c.compact(all),encodedAt=performance.now();localStorage.setItem('compact-check',packed);const decoded=c.unpack(JSON.parse(localStorage.getItem('compact-check')));return {same:JSON.stringify(decoded)===raw,packed:packed.length,raw:raw.length,encodeMs:encodedAt-start,decodeMs:performance.now()-encodedAt};},fixture);
 assert.ok(result.same);assert.ok(result.packed<result.raw/2);await page.reload();await page.addScriptTag({path:'story-storage-codec.js'});assert.equal(await page.evaluate(()=>ZargotaStoryStorageCodec.unpack(JSON.parse(localStorage.getItem('compact-check'))).a.title),fixture.title);console.log(JSON.stringify(result));
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
