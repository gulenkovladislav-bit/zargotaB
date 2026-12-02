const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
function events(){const handlers=new Map();return {addEventListener(n,f){if(!handlers.has(n))handlers.set(n,new Set());handlers.get(n).add(f);},removeEventListener(n,f){handlers.get(n)?.delete(f);},emit(n){handlers.get(n)?.forEach(f=>f());}};}
const scripts=[],timers=new Map(),prefs=new Map(),calls=[];
let timerId=0,fail=false,retry,applied=0;
const window={...events(),location:{protocol:'file:',href:'file:///project/index.html'}};
const document={...events(),visibilityState:'visible',createElement:()=>({remove(){}}),head:{append:s=>scripts.push(s)}};
const ctx={window,document,URL,AbortSignal,localStorage:{getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v)},setTimeout(fn,ms){timers.set(++timerId,{fn,ms});return timerId;},clearTimeout:id=>timers.delete(id),setInterval:fn=>{retry=fn;return 1;},clearInterval(){},fetch:async(url)=>{calls.push(url);if(fail)throw Error('offline');return {ok:true,json:async()=>({job:null})};}};
const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
vm.runInNewContext(fs.readFileSync('story-exchange.js','utf8'),ctx);
(async()=>{
 const exchange=window.ZargotaStoryExchange;const api={apply(){applied++;}};
 exchange.autoConnect(api);
 const stuck=scripts[0];const timeout=[...timers.values()].find(t=>t.ms===10000);timeout.fn();
 window.emit('focus');assert.equal(scripts.length,2,'focus retries a timed out credential load');
 window.__zgLocalExchangeKey='a'.repeat(64);stuck.onload();assert.equal(calls.length,0,'late timed out load cannot start polling');
 scripts[1].onload();await flush();assert.equal(calls.length,1);
 window.emit('focus');window.emit('pageshow');await flush();assert.equal(calls.length,2,'wake events resume one poll loop, never parallel loops');
 document.visibilityState='hidden';document.emit('visibilitychange');await flush();assert.equal(calls.length,2);
 document.visibilityState='visible';document.emit('visibilitychange');await flush();assert.equal(calls.length,3,'visible tab polls immediately');
 fail=true;window.emit('focus');await flush();fail=false;
 window.emit('focus');assert.equal(scripts.length,3,'lost service reconnects on focus');
 window.__zgLocalExchangeKey='b'.repeat(64);scripts[2].onload();await flush();
 exchange.stop(true);const count=calls.length;window.emit('focus');document.emit('visibilitychange');retry();await flush();
 assert.equal(calls.length,count);assert.equal(scripts.length,3,'explicit opt-out survives all wake events');assert.equal(applied,0);
 console.log('PASS stalled key timeout, late load guard, wake polling, reconnect and manual opt-out');
})().catch(e=>{console.error(e);process.exitCode=1;});
