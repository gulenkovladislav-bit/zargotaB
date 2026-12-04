const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
function setup(){
 const timers=new Map(),events={},images=[];let n=0,now=5000;
 const document={hidden:false,baseURI:'https://game.test/',readyState:'loading',addEventListener:(k,f)=>events[k]=f};
 const navigator={onLine:true,connection:{saveData:false,effectiveType:'4g',addEventListener(){}}};
 class Image{constructor(){images.push(this)}set src(s){this.url=s}removeAttribute(){this.url=''}}
 const window={addEventListener(){},requestIdleCallback:f=>f(),ZargotaMobileInventory:{preloadImages:c=>c.icons||[]},ZargotaMobileSkills:{preloadImages:()=>[]}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../character-image-warmup.js'),'utf8'),{window,document,navigator,location:{origin:'https://game.test'},URL,Image,performance:{now:()=>now},setTimeout:(f,ms)=>{timers.set(++n,{f,ms});return n},clearTimeout:id=>timers.delete(id)});
 return {window,document,navigator,images,events,advance:()=>now+=2000,step(){const entry=[...timers].find(([,t])=>t.ms===800);if(entry){timers.delete(entry[0]);entry[1].f()}},finish(){images.at(-1).onload?.()}};
}
test('one low-priority image at a time, duplicate and external URLs skipped',()=>{
 const h=setup();h.window.ZargotaCharacterImages.warm({id:1,portrait:'portrait.webp',icons:['portrait.webp','icon.webp','https://other.test/private.webp']});h.step();assert.equal(h.images.length,1);assert.equal(h.images[0].fetchPriority,'low');h.step();assert.equal(h.images.length,1);h.finish();h.step();assert.equal(h.images[1].url,'https://game.test/icon.webp');
});
test('hidden tabs, data saving and interaction defer loading',()=>{
 const h=setup();h.window.ZargotaCharacterImages.warm({id:1,portrait:'portrait.webp'});h.document.hidden=true;h.step();assert.equal(h.images.length,0);h.document.hidden=false;h.events.visibilitychange();h.navigator.connection.saveData=true;h.step();assert.equal(h.images.length,0);h.navigator.connection.saveData=false;h.events.visibilitychange();h.events.pointerdown();h.step();assert.equal(h.images.length,0);h.advance();h.step();assert.equal(h.images.length,1);
});
test('logout discards queued work',()=>{
 const h=setup();h.window.ZargotaCharacterImages.warm({id:1,portrait:'portrait.webp',icons:['secret.webp']});h.step();h.window.ZargotaCharacterImages.warm(null);h.finish();h.step();assert.equal(h.images.length,1);
});
