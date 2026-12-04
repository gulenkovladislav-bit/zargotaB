const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const packageSource=fs.readFileSync('assets/stories/esteros/toy-finale-film-v1/audio-local.js','utf8');
const source=fs.readFileSync('story-toy-finale-film.js','utf8');
const flush=async()=>{for(let i=0;i<24;i++)await Promise.resolve();};
function harness(protocol='file:',fail=false){
 const contexts=[],requests=[],timers=new Map();let serial=0,scripts=0,imagesFail=fail;
 class Element{
  constructor(tag){this.tag=tag;this.style={};this.dataset={};this.children=[];this.classList={add(){},remove(){},toggle(){}};}
  append(...nodes){for(const n of nodes){this.children.push(n);n.parent=this;if(n.tag==='script'){scripts++;Promise.resolve().then(()=>{vm.runInContext(packageSource,context);n.onload();});}}}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
  setAttribute(){} querySelectorAll(){return [];} 
 }
 const document={head:new Element('head'),addEventListener(){},removeEventListener(){},createElement:t=>new Element(t)};
 class AudioContext{
  constructor(){this.destination={};this.currentTime=0;this.decoded=[];contexts.push(this);}
  createGain(){return {gain:{value:0,cancelScheduledValues(){},setTargetAtTime(){}},connect(){}};}
  async decodeAudioData(bytes){this.decoded.push(bytes);return {duration:1.45};}
  async resume(){this.running=true;} async close(){this.closed=true;}
  createBufferSource(){return {connect(){},start(){},stop(){}};}
 }
 const window={location:{protocol},AudioContext};
 const context={window,document,console:{warn(){}},AbortController,Uint8Array,atob,performance:{now:()=>0},Image:class{set src(v){Promise.resolve().then(()=>imagesFail?this.onerror():this.onload());}},fetch:async url=>{requests.push(url);if(protocol==='file:')throw new Error('file fetch forbidden');return {ok:true,arrayBuffer:async()=>new ArrayBuffer(1)};},setTimeout(fn){timers.set(++serial,fn);return serial;},clearTimeout(id){timers.delete(id);},cancelAnimationFrame(){}};
 vm.createContext(context);vm.runInContext(source,context);
 const panel=new Element('panel'),film=window.ZargotaToyFinaleFilm.create({panel,lang:'ru'});
 return {film,panel,contexts,requests,timers,window,get scripts(){return scripts;},allowImages(){imagesFail=false;},button(){return panel.children.find(n=>n.className==='zg-final-film-gate').children[1];}};
}
test('file preview loads identical original audio bytes without fetch, and starts the scene',async()=>{
 const h=harness(),started=h.film.start();await flush();assert.equal(await started,true);assert(!h.panel.children.some(n=>n.className==='zg-final-film-gate'));
 assert.equal(h.scripts,1);assert.equal(h.requests.length,0);assert.equal(h.timers.size,0);
 for(const [i,key,path] of [[0,'loop','assets/stories/esteros/toy-finale-film-v1/loop.wav'],[1,'release','assets/stories/audio/esteros/toy-meadow-v1/vengeance-instrumental.mp3']]){
  const bytes=Buffer.from(h.contexts[0].decoded[i]);assert(bytes.equals(fs.readFileSync(path)),key+' timing and recording must remain byte identical');
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),h.window.ZargotaToyFinaleAudioLocal.sha256[key]);
 }
 assert.equal(await started,true);assert.equal(h.panel.dataset.filmShot,'residents');h.film.stop();assert(h.contexts[0].closed);
});
test('HTTP playback uses original media requests and no local package',async()=>{
 const h=harness('http:'),started=h.film.start();await flush();assert.equal(h.scripts,0);assert.equal(h.requests.length,2);assert(await started);h.film.stop();
});
test('failed media can retry in place and closing the retry gate releases pending start',async()=>{
 const h=harness('http:',true),started=h.film.start();await flush();assert.equal(h.button().textContent,'Повторить загрузку');assert(h.contexts[0].closed);
 h.allowImages();h.button().onclick();await flush();assert(!h.panel.children.some(n=>n.className==='zg-final-film-gate'));assert.equal(h.contexts.length,2);assert(await started);h.film.stop();
 const other=harness('http:',true),waiting=other.film.start();await flush();other.film.stop();assert.equal(await waiting,false);assert.equal(other.panel.children.length,0);
});
