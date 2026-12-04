'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const scope={window:{}};
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../story-grove-respite.js'),'utf8'),scope);
const base={direction:'foraging',calmSeconds:18,calmFallbackSeconds:65,uneaseSeconds:13,
 activities:[{dialogue:'cloth'},{dialogue:'trap'},{dialogue:'board'},{flag:'dug-a'},{flag:'dug-b'}],
 revealNodeId:'recognition',blockedNodeId:'rest',uneaseBlockedNodeId:'listen',readyFlag:'ready',leftFlag:'left',survivedFlag:'survived',stepSound:'step.wav',scrapeSound:'scrape.wav',breathSound:'breath.wav'};
function fixture(saved,completed={},initialFlags={}){
 const done={...completed},flags={...initialFlags},calls=[],cues=[],events=[];let accepts=true,exists=true,deaths=0;
 const api=scope.window.ZargotaGroveRespite.create(base,saved,{completed:()=>done,flags:()=>flags,
  flag:id=>{flags[id]=true;events.push({flag:id});},dialogue:(id,replaceCurrent)=>{calls.push({id,replaceCurrent});return accepts;},
  hasDialogue:()=>exists,cue:(src,gain)=>cues.push({src,gain}),defeat:()=>deaths++});
 return {api,done,flags,calls,cues,events,deaths:()=>deaths,accept:v=>accepts=v,exists:v=>exists=v,
  tick:(dt=1,view={})=>api.tick(dt,{moving:false,modal:false,visible:1,...view})};
}
function run(f,seconds,view){for(let i=0;i<seconds;i++)f.tick(1,view);}
function stage2(f){run(f,65);assert.equal(f.api.state.stage,1);run(f,13);assert.equal(f.api.state.stage,2);}
function shifted(f){stage2(f);run(f,22);assert.equal(f.api.shiftRequested(),true);f.api.didShift();assert.equal(f.api.state.shifted,true);}
const tests=[];function test(name,fn){tests.push({name,fn});}
test('arrival is quiet, unthreatening, locked and without cues',()=>{
 const f=fixture();assert.equal(f.api.state.version,2);assert.equal(f.api.state.stage,0);
 assert.equal(f.api.visible(),false);assert.equal(f.api.unlocked(),false);assert.equal(f.api.shiftRequested(),false);
 assert.deepEqual(JSON.parse(JSON.stringify(f.api.mix())),{whisper:0,background:1,darkness:0});
 run(f,17);assert.equal(f.api.state.stage,0);assert.equal(f.cues.length,0);assert.equal(f.deaths(),0);
});
test('one completed work attempt advances whether food was found or the ground was empty',()=>{
 for(const outcome of ['found','empty']){
  const f=fixture();f.done['dig-'+outcome]=true;f.flags['dug-a']=true;f.tick();
  assert.equal(f.api.state.stage,1,outcome);assert.equal(f.api.state.age,0);assert.equal(f.api.visible(),false);
  run(f,2);assert.deepEqual(f.cues.map(x=>x.src),['scrape.wav']);
 }
 const aborted=fixture();aborted.done['dig-aborted']=true;run(aborted,18);assert.equal(aborted.api.state.stage,0);
});
test('two ordinary inspections still require eighteen calm active seconds',()=>{
 const f=fixture();f.done.cloth=true;run(f,18);assert.equal(f.api.state.stage,0);
 f.done.trap=true;f.tick();assert.equal(f.api.state.stage,1);
 const quick=fixture(undefined,{cloth:true,trap:true});run(quick,17);assert.equal(quick.api.state.stage,0);
 quick.tick();assert.equal(quick.api.state.stage,1);assert.equal(quick.cues.length,0);
});
test('sixty-five active seconds provide a no-tool and no-activity fallback',()=>{
 const f=fixture();run(f,64);assert.equal(f.api.state.stage,0);f.tick();assert.equal(f.api.state.stage,1);
 assert.equal(f.api.visible(),false);assert.equal(f.api.unlocked(),false);
});
test('a single cue follows stopping and first appearance waits thirteen seconds',()=>{
 const f=fixture(undefined,{}, {'dug-a':true});f.tick();f.tick(1,{moving:true});assert.equal(f.cues.length,0);
 f.tick(.5);assert.equal(f.cues.length,0);f.tick(.5);assert.equal(f.cues.length,1);assert.equal(f.api.state.stepAge,0);
 run(f,10);assert.equal(f.api.state.stage,1);f.tick();assert.equal(f.api.state.stage,2);
 assert.equal(f.api.visible(),true);assert.equal(f.api.unlocked(),false);assert.equal(f.cues.length,1);
});
test('continuous walking gets a cue at ten seconds then waits eight seconds before appearance',()=>{
 const f=fixture(undefined,{}, {'dug-a':true});f.tick(1,{moving:true});run(f,9,{moving:true});assert.equal(f.cues.length,0);
 f.tick(1,{moving:true});assert.equal(f.cues.length,1);assert.equal(f.api.state.stepAge,0);
 run(f,7,{moving:true});assert.equal(f.api.state.stage,1);f.tick(1,{moving:true});assert.equal(f.api.state.stage,2);
 assert.equal(f.cues.length,1);assert.equal(f.calls.length,0);
});
test('movement can request a second sighting only after eight seconds and four seconds walking',()=>{
 const f=fixture();stage2(f);run(f,3,{moving:true});run(f,5);assert.equal(f.api.shiftRequested(),false);
 f.tick(1,{moving:true});assert.equal(f.api.shiftRequested(),true);assert.equal(f.api.state.shifted,false);
 f.api.didShift();assert.equal(f.api.shiftRequested(),false);assert.equal(f.api.state.shifted,true);
});
test('a new inspection after first appearance requests the second sighting',()=>{
 const f=fixture();stage2(f);f.done.cloth=true;run(f,7);assert.equal(f.api.shiftRequested(),false);
 f.tick();assert.equal(f.api.shiftRequested(),true);
});
test('idle second-sighting fallback waits twenty-two seconds and never kills',()=>{
 const f=fixture();stage2(f);run(f,21);assert.equal(f.api.shiftRequested(),false);f.tick();assert.equal(f.api.shiftRequested(),true);
 run(f,300);assert.equal(f.api.unlocked(),false);assert.equal(f.calls.length,0);assert.equal(f.deaths(),0);
});
test('reaction requires an acknowledged shift and five visible nonmodal seconds',()=>{
 const f=fixture();stage2(f);run(f,22);run(f,10,{visible:1});assert.equal(f.calls.length,0,'requested is not actually shifted');
 f.api.didShift();run(f,10,{visible:.65});assert.equal(f.calls.length,0);
 run(f,10,{visible:1,modal:true});assert.equal(f.calls.length,0);assert.equal(f.api.state.shiftVisibleSeconds,0);
 run(f,4,{visible:.66});assert.equal(f.calls.length,0);f.tick(1,{visible:.66});
 assert.deepEqual(f.calls,[{id:'recognition',replaceCurrent:undefined}]);assert.equal(f.api.unlocked(),false);
 f.done.recognition=true;f.tick();assert.equal(f.api.unlocked(),true);assert.equal(f.flags.ready,true);
});
test('modals defer cues, shift requests and dialogue while calm progression remains safe',()=>{
 const f=fixture();run(f,65,{modal:true});assert.equal(f.api.state.stage,1);run(f,100,{modal:true});
 assert.equal(f.cues.length,0);assert.equal(f.calls.length,0);assert.equal(f.api.visible(),false);
 f.tick();assert.equal(f.cues.length,1);run(f,8);assert.equal(f.api.state.stage,2);
 run(f,30,{modal:true,moving:true});assert.equal(f.api.shiftRequested(),false);assert.equal(f.calls.length,0);
 f.tick();assert.equal(f.api.shiftRequested(),true);assert.equal(f.deaths(),0);
});
test('resuming after the cue never plays it twice',()=>{
 const f=fixture(undefined,{}, {'dug-a':true});f.tick();run(f,3);assert.equal(f.cues.length,1);
 const saved=JSON.parse(JSON.stringify(f.api.state)),r=fixture(saved,{}, {'dug-a':true});run(r,10);
 assert.equal(r.api.state.stage,2);assert.equal(r.cues.length,0);assert.equal(r.api.unlocked(),false);
});
test('unfinished reaction retries on resume but completed reaction does not replay',()=>{
 const f=fixture();shifted(f);run(f,5);assert.equal(f.api.state.reactionStarted,true);
 const saved=JSON.parse(JSON.stringify(f.api.state)),retry=fixture({...saved});retry.tick();
 assert.deepEqual(retry.calls.map(x=>x.id),['recognition']);assert.equal(retry.api.unlocked(),false);
 retry.done.recognition=true;retry.tick();assert.equal(retry.api.unlocked(),true);
 const complete=fixture({...saved},{recognition:true});complete.tick();assert.equal(complete.api.unlocked(),true);assert.equal(complete.calls.length,0);
});
test('legacy unlocked save stays unlocked and departure records its outcome',()=>{
 const f=fixture({version:1,stage:3,unlocked:true});assert.equal(f.api.state.version,2);assert.equal(f.api.unlocked(),true);
 f.tick();assert.equal(f.flags.ready,true);assert.equal(f.api.requestDeparture(),true);f.api.depart();f.api.depart();
 assert.equal(f.flags.left,true);assert.equal(f.flags.survived,true);assert.equal(f.calls.length,0);assert.equal(f.cues.length,0);
});
test('blocked departure stays calm until the first cue has actually played',()=>{
 const f=fixture();assert.equal(f.api.requestDeparture(),false);assert.deepEqual(f.calls,[{id:'rest',replaceCurrent:true}]);
 f.flags['dug-a']=true;f.tick();assert.equal(f.api.requestDeparture(),false);
 assert.equal(f.api.state.stage,1);assert.equal(f.cues.length,0);
 assert.deepEqual(f.calls[1],{id:'rest',replaceCurrent:true});
 run(f,2);assert.equal(f.cues.length,1);assert.equal(f.api.requestDeparture(),false);
 assert.deepEqual(f.calls[2],{id:'listen',replaceCurrent:true});assert.equal(f.api.unlocked(),false);
});
test('missing reaction dialogue cannot trap a completed second sighting',()=>{
 const f=fixture();f.accept(false);f.exists(false);shifted(f);run(f,5);
 assert.equal(f.api.unlocked(),true);assert.equal(f.flags.ready,true);assert.equal(f.deaths(),0);
});
test('busy dialogue retries without duplicating accepted reaction and breath',()=>{
 const f=fixture();f.accept(false);shifted(f);run(f,5);assert.equal(f.api.unlocked(),false);
 f.accept(true);f.tick();assert.equal(f.api.state.reactionStarted,true);const calls=f.calls.length;run(f,12);
 assert.equal(f.calls.length,calls);assert.equal(f.cues.filter(x=>x.src==='breath.wav').length,1);
});
test('delayed first appearance does not brighten the scene during continuous walking',()=>{
 const f=fixture(undefined,{}, {'dug-a':true});f.tick(1,{moving:true});run(f,17,{moving:true});
 const before=f.api.mix();f.tick(1,{moving:true});const after=f.api.mix();assert.equal(f.api.state.stage,2);
 assert(after.darkness>=before.darkness,JSON.stringify({before,after}));
 assert(after.background<=before.background,JSON.stringify({before,after}));
});
let failed=0;for(const {name,fn} of tests){try{fn();console.log('PASS '+name);}catch(e){failed++;console.error('FAIL '+name+'\n'+e.message);}}
console.log(`${tests.length-failed}/${tests.length} passed`);process.exitCode=failed?1:0;
