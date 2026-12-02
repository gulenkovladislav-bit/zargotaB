'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=name=>fs.readFileSync(path.resolve(__dirname,'..',name),'utf8');
const scope={window:{}};vm.runInNewContext(source('story-grove-respite.js'),scope);
const cfg={direction:'rest-only',calmSeconds:20,lateNodeId:'strange',blockedNodeId:'rest',readyFlag:'ready',leftFlag:'left',survivedFlag:'old-survived'};
function fixture(saved){
 const done={},flags={},calls=[],cues=[];let accepts=true,exists=true;
 const ctx={completed:()=>done,flags:()=>flags,flag:id=>flags[id]=true,dialogue:(id,replace)=>{calls.push({id,replace});return accepts;},hasDialogue:()=>exists,cue:(...args)=>cues.push(args)};
 const api=scope.window.ZargotaGroveRespite.create(cfg,saved,ctx);
 return {api,ctx,done,flags,calls,cues,tick:(dt=1,view={})=>api.tick(dt,view),accept:v=>accepts=v,exists:v=>exists=v};
}
const tests=[];const test=(name,fn)=>tests.push({name,fn});
test('rest has no inspections, manifestations, cues or darkness',()=>{
 const f=fixture();f.tick(19);assert.equal(f.api.unlocked(),false);assert.equal(f.api.visible(),false);
 assert.deepEqual(JSON.parse(JSON.stringify(f.api.mix())),{whisper:0,background:1,darkness:0});
 assert.equal(f.calls.length,0);assert.equal(f.cues.length,0);
 f.tick();assert.deepEqual(f.calls,[{id:'strange',replace:undefined}]);
 f.tick(90);assert.equal(f.calls.length,1);assert.equal(f.api.unlocked(),false);assert.equal(f.api.visible(),false);
});
test('completion of late line unlocks departure and never awards survival of a ghost',()=>{
 const f=fixture();assert.equal(f.api.requestDeparture(),false);assert.deepEqual(f.calls,[{id:'rest',replace:true}]);
 f.tick(20);assert.equal(f.api.requestDeparture(),false);assert.equal(f.calls.length,2,'do not interrupt the accepted late line with rest');
 f.done.strange=true;f.tick();assert.equal(f.api.requestDeparture(),true);assert.equal(f.flags.ready,true);
 f.api.depart();assert.equal(f.flags.left,true);assert.equal(f.flags['old-survived'],undefined);
});
test('modal time does not count toward resting',()=>{
 const f=fixture();f.tick(12);f.tick(100,{modal:true});assert.equal(f.api.state.age,12);assert.equal(f.calls.length,0);
 f.tick(7);assert.equal(f.calls.length,0);f.tick();assert.equal(f.calls.length,1);
});
test('discarded foraging or apparition states cannot skip the new rest',()=>{
 for(const saved of [{version:1,unlocked:true,stage:3,age:99},{version:2,unlocked:true,stage:3,age:99}]){
  const f=fixture(saved);assert.equal(f.api.state.version,3);assert.equal(f.api.state.age,0);assert.equal(f.api.unlocked(),false);
  f.tick(19);assert.equal(f.calls.length,0);
 }
});
test('resume preserves rest time and retries an interrupted late line',()=>{
 const f=fixture();f.tick(13);const r=fixture(JSON.parse(JSON.stringify(f.api.state)));r.tick(7);assert.equal(r.calls.length,1);
 const unfinished=fixture(JSON.parse(JSON.stringify(r.api.state)));unfinished.tick();assert.equal(unfinished.calls.length,1);
 unfinished.done.strange=true;unfinished.tick();const complete=fixture(JSON.parse(JSON.stringify(unfinished.api.state)));
 complete.tick();assert.equal(complete.api.unlocked(),true);assert.equal(complete.calls.length,0);
});
test('busy dialogue retries; missing late node cannot trap player',()=>{
 const f=fixture();f.accept(false);f.tick(20);assert.equal(f.api.state.reactionStarted,false);
 f.accept(true);f.tick();assert.equal(f.api.state.reactionStarted,true);assert.equal(f.calls.length,2);
 const missing=fixture();missing.exists(false);missing.tick(20);assert.equal(missing.api.unlocked(),true);
});
test('runtime never mounts imagery or starts whisper/contact effects and pauses behind dialogue',()=>{
 let now=0,nextId=1,paused=false;const frames=new Map(),created=[],music=[],cues=[],datasets={},done={},flags={ready:true},progress={grove:{mode:'apparitions',dead:true,respite:{version:2,stage:3,unlocked:true}}};
 const root={dataset:datasets,classList:{remove(){},toggle(){}},style:{removeProperty(){}},append(){assert.fail('no overlay should mount');}};
 const sandbox={window:{},document:{hidden:false,createElement:tag=>{created.push(tag);throw Error('unexpected element '+tag);}},performance:{now:()=>now},requestAnimationFrame:fn=>{const id=nextId++;frames.set(id,fn);return id;},cancelAnimationFrame:id=>frames.delete(id)};
 vm.runInNewContext(source('story-grove-respite.js'),sandbox);vm.runInNewContext(source('story-dread-encounter.js'),sandbox);
 sandbox.window.ZargotaWhisperContact={create(){assert.fail('legacy contact must not mount');}};
 const api=sandbox.window.ZargotaDreadEncounter.create({root,progress,world(){assert.fail('no world sprite');},position:()=>({x:50,y:86}),paused:()=>paused,
  completed:()=>done,flags:()=>flags,flag:id=>flags[id]=true,dialogue:id=>{assert.equal(id,'strange');done.pending=id;return true;},hasDialogue:()=>true,
  music:e=>music.push(e),cue:(...a)=>cues.push(a),ambientMix(){},zoom(){},lock(){}});
 api.mount({enabled:true,respite:{...cfg,enabled:true},contact:{enabled:true},apparitions:{enabled:true,poses:[{x:49,y:19}]},sound:'old-whisper.wav'},'grove');
 assert.equal(progress.grove.mode,'rest-only');assert.equal(progress.grove.respite.unlocked,false);assert.equal(api.openLook(),false);
 const run=seconds=>{for(let i=0;i<seconds*10;i++){now+=100;const queued=[...frames.values()];frames.clear();queued.forEach(fn=>fn(now));}};
 run(12);paused=true;run(100);assert(Math.abs(progress.grove.respite.age-12)<.001);assert.equal(done.pending,undefined);
 paused=false;run(8.2);assert.equal(done.pending,'strange');done.strange=true;run(.2);assert.equal(api.requestDeparture(),true);
 assert.equal(created.length,0);assert.equal(music.length,0);assert.equal(cues.length,0);assert.equal(datasets.groveDirection,'rest-only');
 api.dispose();assert.equal(frames.size,0);assert.equal(datasets.groveDirection,undefined);
});
let failures=0;for(const {name,fn} of tests){try{fn();console.log('PASS '+name);}catch(e){failures++;console.error('FAIL '+name+'\n'+e.stack);}}
console.log(`${tests.length-failures}/${tests.length} passed`);process.exitCode=failures?1:0;
