const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {hit}=require('./story-shell-drag-helper.cjs');
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
 try{
 const p=await b.newPage({viewport:{width:1440,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('http://127.0.0.1:17349/**',r=>r.abort());
 await p.goto('file://'+path.resolve('index.html'));await p.waitForFunction(()=>window.ZargotaShellCrack);await p.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:45000});
 await p.evaluate(()=>{window.impactAudio=[];const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){const entry={src:this.src,t:performance.now(),volume:this.volume,stone:document.querySelector('.zg-shell-hammer')?.style.transform};impactAudio.push(entry);const result=play.call(this);result.then(()=>entry.played=true,()=>entry.failed=true);return result;};});
 async function open(cfg={},sound=true){await p.evaluate(({cfg,sound})=>{window.impactAudio=[];window.impactResult=null;window.closeImpact=ZargotaShellCrack.open(cfg,sound,r=>impactResult=r);},{cfg,sound});await p.waitForFunction(()=>!document.querySelector('.zg-shell-hammer').disabled);}
 async function grab(){const h=await p.locator('.zg-shell-hammer').boundingBox(),s=await p.locator('.zg-shell-stage').boundingBox();const at={x:h.x+h.width*.5,y:h.y+h.height*.5},tip={x:h.x+h.width*.22,y:h.y+h.height*.7};await p.mouse.move(at.x,at.y);await p.mouse.down();return {s,go:(x,y,steps=3)=>p.mouse.move(at.x+x-tip.x,at.y+y-tip.y,{steps})};}
 const count=()=>p.evaluate(()=>Number(document.querySelector('.zg-shell-crack')?.dataset.impact||0));
 await open();assert.equal(await p.locator('.zg-shell-power').count(),0);
 // Picking up and moving around empty PNG space must not hit or play audio.
 let g=await grab();await g.go(g.s.x+g.s.width*.94,g.s.y+g.s.height*.16);assert.equal(await count(),0);assert.equal(await p.evaluate(()=>impactAudio.length),0);
 const after=await p.locator('.zg-shell-hammer').boundingBox();assert(Math.abs(after.x+after.width*.22-(g.s.x+g.s.width*.94))<2);
 await p.screenshot({path:'output/esteros-shell-drag-v3/picked-up.png'});
 // Contact registers immediately on the downward path, without releasing the stone.
 await g.go(g.s.x+g.s.width*.7,g.s.y+g.s.height*.55);assert.equal(await count(),1);assert(await p.locator('.zg-shell-target').evaluate(e=>e.getAnimations().length>0));assert((await p.locator('.zg-shell-target img').getAttribute('src')).endsWith('whole.png'));
 assert.equal(await p.locator('.zg-shell-hammer').evaluate(e=>getComputedStyle(e).outlineStyle),'none');await p.screenshot({path:'output/esteros-shell-drag-v3/contact.png'});
 await p.waitForFunction(()=>impactAudio[0].played);let events=await p.evaluate(()=>impactAudio);assert.equal(events.length,1);assert(events[0].src.endsWith('hit-01.wav'));assert.equal(events[0].volume,.3);
 // Staying on the shell or wobbling inside it cannot count as another strike.
 await g.go(g.s.x+g.s.width*.6,g.s.y+g.s.height*.5);await p.waitForTimeout(300);assert.equal(await count(),1);
 // A second deliberate windup and contact while holding the same pointer.
 await g.go(g.s.x+g.s.width*.94,g.s.y+g.s.height*.16);await g.go(g.s.x+g.s.width*.7,g.s.y+g.s.height*.55);assert.equal(await count(),2);assert((await p.locator('.zg-shell-target img').getAttribute('src')).endsWith('whole.png'));await p.mouse.up();
 // Put it down, pick it up again: no teleport and no free hit at pickup.
 const before=await p.locator('.zg-shell-hammer').boundingBox();g=await grab();const picked=await p.locator('.zg-shell-hammer').boundingBox();assert(Math.abs(before.x-picked.x)<1,JSON.stringify({before,picked,style:await p.locator('.zg-shell-hammer').evaluate(e=>({transform:getComputedStyle(e).transform,transition:getComputedStyle(e).transition,box:e.outerHTML}))}));assert.equal(await count(),2);
 await g.go(g.s.x+g.s.width*.94,g.s.y+g.s.height*.16);await g.go(g.s.x+g.s.width*.7,g.s.y+g.s.height*.55);await p.mouse.up();assert.equal(await count(),3);assert((await p.locator('.zg-shell-target img').getAttribute('src')).endsWith('open-meat.png'));assert.equal(await p.evaluate(()=>impactAudio.filter(a=>a.src.endsWith('/open.wav')).length),1);await p.waitForFunction(()=>impactResult==='success');
 // Fast paths crossing the shell between pointer events still collide.
 await open({},false);g=await grab();await g.go(g.s.x+g.s.width*.95,g.s.y+g.s.height*.55);await g.go(g.s.x+g.s.width*.05,g.s.y+g.s.height*.55,1);assert.equal(await count(),1);await p.mouse.up();await p.keyboard.press('Escape');
 // Cancel mid-drag: no delayed impact or reward.
 await open();g=await grab();await g.go(g.s.x+g.s.width*.94,g.s.y+g.s.height*.16);await p.keyboard.press('Escape');await p.mouse.up();await p.waitForTimeout(250);assert.equal(await p.evaluate(()=>impactAudio.length),0);assert.equal(await p.evaluate(()=>impactResult),'aborted');
 // Pointer cancellation releases the stone without a strike.
 await open({},false);g=await grab();await p.locator('.zg-shell-hammer').dispatchEvent('pointercancel',{pointerId:1});await g.go(g.s.x+g.s.width*.7,g.s.y+g.s.height*.55);await p.mouse.up();assert.equal(await count(),0);await p.keyboard.press('Escape');
 await open({},false);await hit(p);assert.equal(await count(),1);assert.equal(await p.evaluate(()=>impactAudio.length),0);await p.keyboard.press('Escape');
 await open({hitSound:'assets/stories/audio/esteros/shell-crack/recorded-v2/hit-03.wav',soundVolume:.12});await hit(p);events=await p.evaluate(()=>impactAudio);assert.equal(events.length,1);assert.equal(events[0].volume,.12);assert(events[0].src.endsWith('hit-03.wav'));await p.keyboard.press('Escape');
 await p.emulateMedia({reducedMotion:'reduce'});await open({},false);await hit(p);assert.equal(await count(),1);assert.equal(await p.locator('.zg-shell-target').evaluate(e=>e.getAnimations().length),0);await p.keyboard.press('Escape');
 await p.emulateMedia({reducedMotion:'no-preference'});await p.setViewportSize({width:390,height:844});await open({},false);await p.screenshot({path:'output/esteros-shell-drag-v3/mobile.png'});await hit(p);assert.equal(await count(),1);
 const rects=await p.evaluate(()=>['.zg-shell-guide','.zg-shell-stage','.zg-shell-crack footer'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return {top:r.top,bottom:r.bottom};}));assert(rects[0].bottom<rects[1].top);assert(rects[1].bottom<rects[2].top);await p.keyboard.press('Escape');
 assert.deepEqual(errors,[]);fs.writeFileSync('output/esteros-shell-drag-v3/verification.json',JSON.stringify({passed:true,customAudio:events,mobileRects:rects},null,2));console.log('PASS: direct drag, grab offset, contact sound/recoil, repeated windups, no stationary hits, no cracked image, fast swept hit, abort/cancel, mute/custom audio, reduced motion, mobile');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
