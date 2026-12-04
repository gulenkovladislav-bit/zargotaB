'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
let now=0,queued=null,paused=false,locked=false,damage=0,notices=0,sounds=0,point={x:52,y:44};
const element=()=>({style:{},dataset:{},classList:{add(){}},setAttribute(){},remove(){},hidden:false});
const token=element();token.dataset.tokenId='creature';
const world={querySelectorAll(){return [token];},append(){}};
const window={matchMedia:()=>({matches:false})},document={hidden:false,createElement:element};
vm.runInNewContext(fs.readFileSync('story-token-ambush.js','utf8'),{window,document,performance:{now:()=>now},requestAnimationFrame:fn=>(queued=fn,1),cancelAnimationFrame:()=>{queued=null;}});
const flags={},progress={};
const encounter=window.ZargotaTokenAmbush.create({world:()=>world,progress,flags,position:()=>point,destination:()=>null,paused:()=>paused,canOccupy:()=>true,sound:()=>sounds++,lockBag:v=>locked=v,dialogue:()=>{notices++;},damage:()=>{damage++;return true;}});
const cfg={enabled:true,mode:'road',tokenId:'creature',triggerFlag:'awake',groveScene:'grove',bank:{x:69,y:48},roadOrigin:{x:66,y:66},patrol:[{x:45,y:63},{x:57,y:63}],guardLine:{y:63,left:27,right:74},damage:1,blocked:'blocked',cueSounds:['water']};
function step(ms){for(let t=0;t<ms;t+=16){now+=16;const fn=queued;queued=null;fn?.(now);}}
encounter.mount(cfg,'reeds',{boardWidth:24,boardHeight:16,gridSize:64});step(1000);assert(!locked);assert(token.hidden);
flags.awake=true;paused=true;step(8000);assert.equal(progress.reeds.phase,'dormant');assert.equal(sounds,0);
paused=false;step(1000);assert(locked);assert(flags['route-grove-known']);assert.equal(notices,1);
point={x:progress.reeds.pos.x,y:56};step(1000);assert.equal(progress.reeds.phase,'windup');const target={...progress.reeds.target};
point={x:52,y:38};step(1100);assert.equal(damage,0,'an evaded fixed-direction lunge must miss');assert.deepEqual({...progress.reeds.returnTo},{x:57,y:63});assert.equal(target.y,56);
step(3500);point={x:progress.reeds.pos.x,y:56};step(1900);assert.equal(damage,1);step(800);assert.equal(damage,1,'one impact per lunge');
assert.equal(encounter.block({x:52,y:62.9},{x:52,y:63.1}),'blocked');
assert.equal(encounter.block({x:29,y:62.9},{x:29,y:63.1}),'blocked','left grassy verge is guarded too');
assert.equal(encounter.block({x:52,y:63},{x:52,y:40}),'','escape north is never blocked');
assert.equal(encounter.block({x:52,y:40},{x:52,y:80}),'','distant clicks do not create an invisible wall at the hero');
const before=progress.reeds.age;paused=true;step(6000);assert.equal(progress.reeds.age,before);paused=false;
encounter.depart('grove');assert(flags['route-lurker-fled-grove']);encounter.dispose();assert(!locked);assert.equal(queued,null);
encounter.mount(cfg,'reeds',{boardWidth:24,boardHeight:16,gridSize:64});assert(locked,'returning restores the same guard');assert.equal(notices,1);encounter.dispose();
console.log('PASS road ambush: pause, cues, reveal, fixed-target miss, one-hit damage, retreat, guarded crossing, return, bag cleanup');
// Advancing variant: no blind teleport past the hero, one music start per mount.
let music=0,stops=0;point={x:52,y:18};paused=false;
const advancing=window.ZargotaTokenAmbush.create({world:()=>world,progress:{},flags:{awake:true},position:()=>point,destination:()=>null,paused:()=>paused,canOccupy:()=>true,sound(){},lockBag(){},dialogue(){},music(){music++;},stopMusic(){stops++;},damage(){throw Error('distant hero must not be hit');}});
const ap={};const advanceCfg={...cfg,advance:{step:2.5,pauseSeconds:2.8,stopY:28},music:{sound:'test.wav'}};
// Observe position via the compositor transform: left/top remain fixed throughout.
advancing.mount(advanceCfg,'pressure',{boardWidth:24,boardHeight:16,gridSize:64});step(1000);
const y=()=>Number(token.style.transform.match(/translate3d\([^,]+,([^p]+)px/)[1]);let prior=y();
for(let i=0;i<5;i++){step(3400);const next=y();assert(next<prior,'each advance comes closer');assert(prior-next<50,'short step, not teleport');prior=next;}
assert.equal(music,1);assert.equal(token.style.left,'0px');assert.equal(token.style.top,'0px');paused=true;const held=y();step(6000);assert.equal(y(),held);paused=false;
step(60000);assert(y()>=28*1024/100,'do not chase through the skull exit');advancing.dispose();assert.equal(stops,1);console.log('PASS progressive approach, safe exit, compositor movement, pause and music lifecycle');

// Tuned encounter: farther initiation, a readable windup, one cue per phase.
const tunedProgress={},phases=[];let tunedHits=0;
point={x:57,y:63-200/1024*100};paused=false;
const tuned=window.ZargotaTokenAmbush.create({world:()=>world,progress:tunedProgress,flags:{awake:true},position:()=>point,destination:()=>null,paused:()=>paused,canOccupy:()=>true,sound(){},lockBag(){},dialogue(){},phase:name=>phases.push(name),damage(){tunedHits++;return true;}});
tuned.mount({...cfg,attackRadius:205,timing:{reactionSeconds:.65,windupSeconds:.55,lungeSeconds:.2,recoverSeconds:2.6}},'tuned',{boardWidth:24,boardHeight:16,gridSize:64});
step(1400);assert.equal(tunedProgress.tuned.phase,'windup','starts a lunge at 200 px, outside the old 175 px range');assert.equal(tunedHits,0);
step(400);assert.equal(tunedHits,0,'windup cannot damage');step(400);assert.equal(tunedHits,1);assert.equal(tunedProgress.tuned.phase,'recover');
assert.equal(phases.filter(p=>p==='reveal').length,1);assert.equal(phases.filter(p=>p==='lunge').length,1);step(2000);assert.equal(tunedHits,1);
tuned.dispose();console.log('PASS 205 px initiation, timed windup, contact-only damage and single phase cues');

// Faster closing pressure must not turn into a teleport or overrun the exit.
function measureClosing(advance){
 const progress={};point={x:52,y:18};paused=false;
 const mover=window.ZargotaTokenAmbush.create({world:()=>world,progress,flags:{awake:true},position:()=>point,destination:()=>null,paused:()=>paused,canOccupy:()=>true,sound(){},lockBag(){},dialogue(){},damage(){throw Error('safe exit must remain outside attacks');}});
 mover.mount({...cfg,timing:{sidestepSeconds:.38},advance},'closing',{boardWidth:24,boardHeight:16,gridSize:64});step(12000);
 const after12=progress.closing.pos.y;step(60000);assert(progress.closing.pos.y>=28);mover.dispose();return after12;
}
const oldClosing=measureClosing({step:2.5,pauseSeconds:2.35,stopY:28}),newClosing=measureClosing({step:3.5,pauseSeconds:1.65,stopY:28});
assert(newClosing<oldClosing-7,'within twelve seconds the new pacing closes noticeably more ground');console.log('PASS faster closing pressure with safe exit retained',{oldClosing,newClosing});
