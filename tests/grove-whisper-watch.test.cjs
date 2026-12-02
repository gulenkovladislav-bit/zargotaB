'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=name=>fs.readFileSync(path.resolve(__dirname,'..',name),'utf8');
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.style={setProperty(k,v){this[k]=v;},removeProperty(k){delete this[k];}};this.dataset={};this.events={};this.classList={add(){},remove(){},toggle(){}};this.isConnected=true;}
 append(...items){for(const item of items){item.parentNode=this;item.isConnected=true;this.children.push(item);}}
 remove(){this.isConnected=false;if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(e=>e!==this);}
 setAttribute(key,value){this[key]=value;}
 addEventListener(key,fn){this.events[key]=fn;}
 focus(){}
 showModal(){this.open=true;}
 close(){this.open=false;}
}
const cfg={enabled:true,sprite:'fog.png',lookImage:'dark-gap.png',sound:'whispers.wav',
 respite:{direction:'whisper-watch',calmSeconds:22,lateNodeId:'strange',lateHeardNodeId:'listen',blockedNodeId:'rest',uneaseBlockedNodeId:'listen',readyFlag:'ready',leftFlag:'left'},
 watch:{whisperFadeSeconds:18,appearDelaySeconds:8,appearFadeSeconds:18,approachSeconds:75,unlockWatchSeconds:8,fallbackSeconds:90,opacity:.12,soundVolume:.1,
 worldFrom:{x:50.5,y:11,height:65},worldTo:{x:50.5,y:20,height:128},lookFrom:{x:50,y:42,height:18},lookTo:{x:50,y:66,height:43}}};
function fixture(saved,wrapper=false,cryFiles=null){
 let now=0,next=1,paused=false,locked=false,accept=true,exists=true,reduced=false;
 const frames=new Map(),root=new Element('root'),music=[],gains=[],dialogues=[],flags={ready:true},completed={},progress={grove:saved},listeners={};
 let world=new Element('world');root.append(world);
 const window={innerWidth:1500,innerHeight:950,ZargotaI18n:{getLocale:()=>'uk'},matchMedia:()=>({matches:reduced}),addEventListener:(key,fn)=>listeners[key]=fn,removeEventListener:key=>delete listeners[key]};
 window.ZargotaGroveCloseCryFiles=cryFiles;
 const document={hidden:false,createElement:tag=>new Element(tag)};
 const sandbox={window,document,performance:{now:()=>now},requestAnimationFrame:fn=>{const id=next++;frames.set(id,fn);return id;},cancelAnimationFrame:id=>frames.delete(id)};
 vm.runInNewContext(source('story-grove-watch.js'),sandbox);
 const ctx={root,world:()=>world,progress,paused:()=>paused||locked,lock:value=>locked=value,geometry:()=>({width:24,height:16,gridSize:64}),
  completed:()=>completed,flags:()=>flags,flag:id=>flags[id]=true,hasDialogue:()=>exists,
  dialogue:(id,replace)=>{dialogues.push({id,replace});if(accept)paused=true;return accept;},
  music:event=>music.push(event),gain:value=>gains.push(value),ambientMix(){},zoom:value=>assert.equal(value,1),
  defeat:()=>flags.dead=true,exit:()=>assert.fail('watching must not force departure')};
 let api;
 if(wrapper){vm.runInNewContext(source('story-dread-encounter.js'),sandbox);api=window.ZargotaDreadEncounter.create(ctx);api.mount(cfg,'grove');}
 else api=window.ZargotaGroveWatch.create(ctx,cfg,'grove');
 const run=seconds=>{const steps=Math.round(seconds*10);for(let i=0;i<steps;i++){now+=100;const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn(now));}};
 const finish=()=>{for(const d of dialogues)completed[d.id]=true;paused=false;};
 const find=(el,cls)=>el.children.flatMap(e=>[...(e.className||'').split(' ').includes(cls)?[e]:[],...find(e,cls)]);
 return {api,ctx,root,music,gains,dialogues,flags,completed,progress,document,listeners,run,finish,find,
  paused:value=>paused=value,accept:value=>accept=value,exists:value=>exists=value,reduced:value=>reduced=value,
  replaceWorld:()=>{world.remove();world=new Element('world');root.append(world);},frames};
}

const tests=[];const test=(name,fn)=>tests.push({name,fn});
test('appearance unlocks escape while the world apparition remains inside the passage',()=>{
 const f=fixture();f.run(21.9);assert.equal(f.music.length,0);f.run(.2);f.finish();f.run(20);
 assert.equal(f.gains.at(-1),0);f.api.open();f.run(1);assert(f.gains.at(-1)>0);assert.equal(Number(f.find(f.root,'zg-grove-watch-world')[0].style.opacity),0);
 assert(f.progress.grove.unlocked);assert(f.api.requestDeparture());
});
test('approach advances continuously in the world and continues after closing passage',()=>{
 const f=fixture();f.exists(false);f.run(42);
 const before=f.progress.grove.watched;f.run(2);assert(Math.abs(f.progress.grove.watched-before-2)<.001);
 f.api.open();f.run(2);f.api.close();const after=f.progress.grove.watched;f.run(2);
 assert(Math.abs(f.progress.grove.watched-after-2)<.001);
});
test('departure is locked before visible appearance even with old ready flags',()=>{
 const f=fixture();f.accept(false);assert.equal(f.api.requestDeparture(),false);
 f.run(31);assert.equal(f.api.requestDeparture(),false);f.run(14);assert.equal(f.api.requestDeparture(),true);
});
test('remaining until contact kills and blocks departure behind full-screen death',()=>{
 const f=fixture();f.exists(false);f.run(240);
 assert.equal(f.flags.dead,true);assert.equal(f.api.requestDeparture(),false);
 assert.equal(f.find(f.root,'zg-grove-watch-death').length,1);
 const age=f.progress.grove.age;f.run(10);assert.equal(f.progress.grove.age,age);f.api.dispose();
 assert.equal(f.find(f.root,'zg-grove-watch-death').length,0);
});
test('hidden tab and dialogue pause approach without granting immunity after resume',()=>{
 const f=fixture();f.exists(false);f.run(43);const age=f.progress.grove.age;
 f.document.hidden=true;f.run(60);assert.equal(f.progress.grove.age,age);
 f.document.hidden=false;f.paused(true);f.run(10);assert.equal(f.progress.grove.age,age);
 f.paused(false);f.run(2);assert(f.progress.grove.age>age);
});
test('saved death restores the death overlay',()=>{
 const f=fixture({mode:'whisper-watch',version:1,age:60,watched:75,dead:true,unlocked:true});
 assert.equal(f.flags.dead,true);assert.equal(f.api.open(),false);
 assert.equal(f.find(f.root,'zg-grove-watch-death').length,1);f.api.dispose();
});
test('interaction lock does not pause threat when host allows its clock',()=>{
 const f=fixture();f.exists(false);f.ctx.threatPaused=()=>false;f.paused(true);
 f.run(43);assert(f.progress.grove.watched>0);
 const before=f.progress.grove.watched;f.run(2);assert(Math.abs(f.progress.grove.watched-before-2)<.001);
 f.run(200);assert.equal(f.flags.dead,true);
});
test('moving the hero does not pull the apparition; passage remains faint',()=>{
 const f=fixture();f.exists(false);f.run(45);f.api.open();
 const sprite=f.find(f.root,'zg-grove-watch-world')[0],before=sprite.style.transform;
 f.ctx.position=()=>({x:90,y:95});f.listeners.resize();
 assert.equal(sprite.style.transform,before);
 assert(Number(f.find(f.root,'zg-grove-watch-figure')[0].style.opacity)<.13);
});
test('close cries follow distance and stop on pause, departure and death',()=>{
 const f=fixture();f.exists(false);let hero={x:50.5,y:90};f.ctx.position=()=>hero;
 const cries=[];f.ctx.cue=(src,gain,options)=>{const v={src,gain,options,stopped:false};cries.push(v);return ()=>v.stopped=true;};
 f.run(120);assert.equal(cries.length,0);f.run(3.5);assert(cries.length>0);
 f.document.hidden=true;f.run(.1);assert(cries.every(v=>v.stopped));
 f.document.hidden=false;f.api.depart();const count=cries.length;f.run(1);assert.equal(cries.length,count);f.api.dispose();
 const d=fixture();d.exists(false);let stopped=false;d.ctx.cue=()=>()=>{stopped=true;};d.run(140);assert(d.flags.dead);assert(stopped);
});
test('passage finishes before world approach; no double apparition or camera tether',()=>{
 const f=fixture();f.exists(false);f.ctx.position=()=>({x:70,y:80});f.run(30);f.api.open();
 let world=f.find(f.root,'zg-grove-watch-world')[0];
 assert.equal(Number(world.style.opacity),0);
 assert(Number(f.find(f.root,'zg-grove-watch-figure')[0].dataset.approach)>0);
 f.run(89);assert.equal(Number(world.dataset.approach),0);assert.equal(f.find(f.root,'zg-grove-watch-figure').length,1);
 f.run(3);assert.equal(f.find(f.root,'zg-grove-watch-figure').length,0);assert(Number(world.dataset.approach)>0);
 assert.equal(f.api.open(),true);f.run(1);assert.equal(f.find(f.root,'zg-dread-look').length,1);assert.equal(f.find(f.root,'zg-grove-watch-figure').length,0);f.api.close();assert.equal(f.progress.grove.worldDestination.x,70);
 assert.equal(world.style.height,'260px');assert(Number(world.dataset.approach)>.04);
 f.ctx.position=()=>({x:10,y:10});f.run(1);assert.equal(f.progress.grove.worldDestination.x,70);
 const fade=Number(f.root.style['--grove-saturation']);assert(fade>.45,'colour loss should remain gradual at emergence');
 f.run(60);assert(f.flags.dead);
});
test('death follows actual contact, not the expired timeline or old hero position',()=>{
 const f=fixture();f.exists(false);let hero={x:50.5,y:90};f.ctx.position=()=>hero;f.run(121);
 for(let i=0;i<80;i++){
  const p=f.progress.grove.worldPosition;
  hero={x:p.x<50?95:5,y:p.y<50?95:5};
  const before={...p};f.run(.1);
  const moved=Math.hypot((p.x-before.x)*1536/100,(p.y-before.y)*1024/100);
  assert(moved<=p.speed*.101,'changing hero position must not teleport the ghost');f.run(.9);
  assert(!f.flags.dead,'expired timer must not kill a distant hero');
 }
 assert(f.progress.grove.watched>75);
 f.run(200);assert(f.flags.dead);
 const p=f.progress.grove.worldPosition;
 assert(Math.hypot((p.x-hero.x)*1536/100,(p.y-hero.y)*1024/100)<=24);
 assert(f.progress.grove.contactSeconds>=.45);
});
test('passage takes ninety seconds and distant motion is gentler than close motion',()=>{
 const f=fixture();f.exists(false);f.run(31);f.api.open();
 const before=f.progress.grove.motionClock;f.run(1);const far=f.progress.grove.motionClock-before;
 f.run(43);assert(!f.progress.grove.worldDestination);
 assert(Math.abs(Number(f.find(f.root,'zg-grove-watch-figure')[0].dataset.approach)-.5)<.02);
 f.run(40);const start=f.progress.grove.motionClock;f.run(1);assert(f.progress.grove.motionClock-start>far*3);
 assert(!f.progress.grove.worldDestination);f.run(5);assert(f.progress.grove.worldDestination);
});
test('early whisper is audible only in passage; later it reaches the walking scene',()=>{
 const f=fixture();f.exists(false);f.run(60);assert.equal(f.gains.at(-1),0);
 f.api.open();f.run(2);assert(f.gains.at(-1)>0);const starts=f.music.length;
 f.api.close();f.run(20);assert(f.gains.at(-1)<.001);assert.equal(f.music.length,starts);
 f.run(33);assert(f.gains.at(-1)>.005);assert(!f.progress.grove.worldPosition);
});
test('warning grants fifteen seconds after text ends, without stopping pursuit or refreshing on reload',()=>{
 const f=fixture();f.exists(false);f.ctx.warning=()=>({text:'Треба йти звідси.'});
 f.run(110);
 const state=f.progress.grove;assert(state.escapeWarningShown);
 assert(Math.abs(state.escapeProtectedUntil-state.escapeWarningUntil-15)<1e-9);
 const until=state.escapeProtectedUntil;
 f.run(until-state.age-.2);assert(!f.flags.dead);assert(state.worldPosition);assert.equal(state.contactSeconds,0);assert(f.api.requestDeparture());
 const saved=JSON.parse(JSON.stringify(state));f.api.dispose();
 const resumed=fixture(saved);resumed.exists(false);resumed.ctx.warning=()=>({text:'Треба йти звідси.'});
 resumed.run(.1);assert(!resumed.flags.dead);assert.equal(saved.escapeProtectedUntil,until);
 resumed.run(1);assert(resumed.flags.dead);
});
let failures=0;for(const {name,fn} of tests){try{fn();console.log('PASS '+name);}catch(error){failures++;console.error('FAIL '+name+'\n'+error.stack);}}
console.log(`${tests.length-failures}/${tests.length} passed`);process.exitCode=failures?1:0;
