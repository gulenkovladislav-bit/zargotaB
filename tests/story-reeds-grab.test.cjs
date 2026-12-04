'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
function harness(overrides={}){
 let now=0,queued=null,paused=false,point={x:57,y:44},damage=0,grabEvents=[],dragged=[],dialogues=[],phases=[];
 function element(){return {style:{setProperty(k,v){this[k]=v;}},dataset:{},children:[],listeners:{},classList:{add(){},remove(){}},setAttribute(){},focus(){},animate(){},append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}},remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);},addEventListener(k,fn){this.listeners[k]=fn;},removeEventListener(k,fn){if(this.listeners[k]===fn)delete this.listeners[k];}};}
 const token=element();token.dataset.tokenId='creature';const world=element();world.querySelectorAll=()=>[token];const root=element();
 const document={hidden:false,createElement:element},window={matchMedia:()=>({matches:false})};
 vm.runInNewContext(fs.readFileSync('story-token-ambush.js','utf8'),{window,document,performance:{now:()=>now},requestAnimationFrame:fn=>(queued=fn,1),cancelAnimationFrame:()=>{queued=null;}});
 const progress={},flags={awake:true};
 const encounter=window.ZargotaTokenAmbush.create({root,world:()=>world,progress,flags,position:()=>point,destination:()=>null,paused:()=>paused,canOccupy:overrides.canOccupy||(()=>true),sound(){},dialogue(id){dialogues.push({id,time:now});if(overrides.pauseDialogue)paused=true;},phase(name){phases.push({name,time:now});},lockBag(){},onGrab(v){grabEvents.push(v);},dragTo(p){dragged.push({...p});point={...p};},damage(amount){damage+=amount;return overrides.damageResult!==false;}});
 const cfg={enabled:true,mode:'road',tokenId:'creature',triggerFlag:'awake',groveScene:'grove',bank:{x:69,y:48},roadOrigin:{x:66,y:66},patrol:[{x:45,y:63},{x:57,y:63}],guardLine:{y:63,left:27,right:74},attackRadius:220,damage:1,blocked:'blocked',timing:{reactionSeconds:.25,windupSeconds:.3,lungeSeconds:.2,recoverSeconds:.8},pursuitSpeedFactor:1.18,grab:{enabled:true,everyContacts:2,woundSlowSeconds:4.5,presses:6,durationSeconds:7,slowSeconds:3,slowFactor:.68,recoverySeconds:3.4},...overrides.cfg};
 const scene={boardWidth:24,boardHeight:16,gridSize:64};encounter.mount(cfg,'reeds',scene);
 const step=ms=>{for(let t=0;t<ms;t+=16){now+=16;const f=queued;queued=null;f?.(now);}};
 const until=(fn,label,max=15000)=>{for(let t=0;t<max;t+=16){if(fn())return;step(16);}throw Error('Timed out: '+label+' ('+progress.reeds.phase+')');};
 const ui=()=>root.children.find(n=>n.className==='zg-ambush-struggle');
 const click=()=>ui()?.children[0].listeners.click({preventDefault(){},stopPropagation(){}});
 const key=(repeat=false)=>root.listeners.keydown?.({code:'Space',repeat,preventDefault(){},stopPropagation(){}});
 return {encounter,progress,flags,root,world,token,cfg,scene,step,until,ui,click,key,get point(){return point;},set point(p){point={...p};},get paused(){return paused;},set paused(v){paused=v;},get damage(){return damage;},get now(){return now;},dragged,grabEvents,dialogues,phases};
}
const h=harness();assert.equal(h.encounter.speedFactor(),1);h.until(()=>h.progress.reeds.phase==='reveal','appearance');assert.equal(h.encounter.speedFactor(),1.18);h.until(()=>h.damage===1,'first ordinary wound');assert(!h.encounter.isGrabbing());assert.equal(h.encounter.speedFactor(),.68);h.until(()=>h.encounter.isGrabbing(),'second contact grab');
assert.equal(h.damage,1,'the second contact catches, without another free wound');assert(h.ui(),'visible control appears at the catch');
assert(h.encounter.block(h.point,{x:10,y:10}),'grab owns movement');
const start={...h.point};h.step(1200);assert(h.point.y>start.y&&h.point.x>start.x,'hero is physically pulled toward the emergence water');assert(h.dragged.length>50,'drag is continuous');
assert(h.dragged.every((p,i)=>!i||Math.hypot(p.x-h.dragged[i-1].x,p.y-h.dragged[i-1].y)<.5),'drag has no teleport');
h.click();h.click();h.key(true);assert.equal(h.progress.reeds.grab.presses,1,'same-frame clicks and a held key do not auto-win');
h.paused=true;const pausedY=h.point.y;h.step(1000);h.click();assert.equal(h.point.y,pausedY);assert.equal(h.progress.reeds.grab.presses,1);h.paused=false;
for(let i=0;i<5;i++){h.step(150);h.key();}
assert(!h.encounter.isGrabbing());assert(!h.ui());assert(!h.root.listeners.keydown);assert(h.flags['route-lurker-broke-free']);
assert.equal(h.encounter.speedFactor(),.68);assert.equal(h.encounter.block(h.point,{x:h.point.x,y:h.point.y-5}),'','northward escape is available immediately');
h.step(3050);assert.equal(h.encounter.speedFactor(),1.18,'slow expires into the pursuit speed without a new command');
h.until(()=>h.damage===2,'third contact ordinary wound');assert(!h.encounter.isGrabbing());
h.until(()=>h.encounter.isGrabbing(),'fourth contact grabs again');assert.equal(h.damage,2);
h.step(1000);h.click();const savedPresses=h.progress.reeds.grab.presses;h.encounter.dispose();assert(!h.ui());assert(!h.root.listeners.keydown);
h.encounter.mount(h.cfg,'reeds',h.scene);assert(h.encounter.isGrabbing());assert(h.ui());assert.equal(h.progress.reeds.grab.presses,savedPresses,'redraw restores the current struggle instead of silently skipping it');
h.encounter.depart('grove');h.encounter.dispose();assert(h.flags['route-lurker-fled-grove']);assert.equal(h.encounter.speedFactor(),1);assert(!h.ui());
console.log('PASS second/fourth contact grabs, continuous water drag, keyboard/click pacing, pause, pursuit/wound/release speed, redraw and departure cleanup');
const failure=harness({damageResult:false});failure.progress.reeds.contacts=1;failure.until(()=>failure.encounter.isGrabbing(),'failure catch');failure.step(7200);assert.equal(failure.damage,1);assert.equal(failure.progress.reeds.phase,'spent');assert(!failure.ui());assert(!failure.root.listeners.keydown);failure.encounter.dispose();
console.log('PASS failed struggle uses normal damage/death and removes controls');
const chase=harness({cfg:{advance:{directChase:true,stepPixels:120,zigzagPixels:75,pauseSeconds:.42,stopY:28}}});chase.point={x:20,y:18};chase.step(6000);
assert(chase.progress.reeds.pos.x<40,'pursues the left branch instead of remaining on a fixed X patrol');assert(chase.progress.reeds.hops>=4,'fast staggered closing pressure');
chase.step(30000);assert(chase.progress.reeds.pos.y>=28);assert.equal(chase.damage,0);chase.encounter.dispose();
console.log('PASS direct zigzag pursuit follows the left branch and leaves the exit clear');

// Authored water masks must never trap a survivor after either release timing.
for(const escape of [false,true]){
 const boundary=harness({canOccupy:p=>p.x<=61,cfg:{}});
 boundary.until(()=>boundary.encounter.isGrabbing(),'shore catch');boundary.step(5800);
 assert(boundary.point.x<=61,'drag stops at the last navigable shore point');
 if(escape){for(let i=0;i<6;i++){boundary.step(150);boundary.click();}}
 else boundary.step(1400);
 assert(!boundary.encounter.isGrabbing());assert(boundary.point.x<=61,'release remains on navigable land');
 assert.equal(boundary.encounter.block(boundary.point,{x:boundary.point.x-3,y:boundary.point.y-3}),'','survivor can retreat');
 assert(!boundary.root.children.some(n=>n.className==='zg-ambush-struggle-shade'),'red shade clears after release');boundary.encounter.dispose();
}
console.log('PASS water-mask safety on failed and late successful release');

const slowing=harness();slowing.until(()=>slowing.damage===1,'wound slows');slowing.point={x:25,y:18};slowing.step(4000);assert.equal(slowing.encounter.speedFactor(),.68);slowing.step(650);assert.equal(slowing.encounter.speedFactor(),1.18);slowing.encounter.dispose();
console.log('PASS ordinary wound slows for 4.5 seconds, then restores pursuit boost');

const legacySpeed=harness({cfg:{grab:{enabled:false}}});legacySpeed.until(()=>legacySpeed.progress.reeds.phase==='reveal','legacy reveal');assert.equal(legacySpeed.encounter.speedFactor(),1);legacySpeed.encounter.dispose();console.log('PASS pursuit boost only applies to opted-in grab encounter');

// The revised scene strikes out of the reveal itself, then catches on each hit.
const rapid=harness({pauseDialogue:true,cfg:{revealNodeId:'run-forward',advance:{directChase:true,stepPixels:170,zigzagPixels:60,pauseSeconds:.24,stopY:28},timing:{revealSeconds:.45,reactionSeconds:.2,windupSeconds:.22,lungeSeconds:.16,sidestepSeconds:.22,recoverSeconds:1.05},grab:{enabled:true,everyContacts:1,immediateFirstAttack:true,presses:6,durationSeconds:7,slowSeconds:3,woundSlowSeconds:4.5,slowFactor:.68,recoverySeconds:1.8}}});
rapid.until(()=>rapid.encounter.isGrabbing(),'first reveal strike grabs');
assert.equal(rapid.progress.reeds.contacts,1);assert.equal(rapid.damage,0);
assert(rapid.now<800,'opening grab follows appearance without waiting for a patrol or a dialogue');
assert.equal(rapid.dialogues.length,0,'recognition does not interrupt the initial ambush');
assert(!rapid.phases.some(p=>p.name==='sidestep'||p.name==='windup'),'opening leap connects directly to a lunge');
for(let contact=1;contact<=3;contact++){
 assert.equal(rapid.progress.reeds.contacts,contact,'each next confirmed hit grabs');
 assert(rapid.encounter.isGrabbing());
 for(let i=0;i<6;i++){rapid.click();rapid.step(150);}
 assert(!rapid.encounter.isGrabbing(),'six distinct presses break each grab');
 assert.equal(rapid.damage,0,'successful escape does not add an invisible wound');
 if(contact===1){
  assert.equal(rapid.dialogues.length,1);assert.equal(rapid.dialogues[0].id,'run-forward');
  const recoveryAge=rapid.progress.reeds.age;rapid.step(2000);
  assert.equal(rapid.progress.reeds.age,recoveryAge,'escape dialogue cannot consume the retreat window');rapid.paused=false;
 }
 rapid.step(1200);assert.equal(rapid.progress.reeds.contacts,contact,'short recovery still leaves real time to retreat');
 if(contact<3)rapid.until(()=>rapid.encounter.isGrabbing(),'next rapid grab',5000);
}
assert.equal(rapid.dialogues.length,1,'run-forward line is not repeated after every grab');
rapid.point={x:20,y:18};rapid.step(5000);assert(!rapid.encounter.isGrabbing(),'north exit remains outside repeat capture');rapid.encounter.dispose();
console.log('PASS immediate opening catch, every-hit grabs on contacts 1/2/3, one deferred dialogue and usable retreat window');
