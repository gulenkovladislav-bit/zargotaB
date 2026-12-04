'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const sandbox={window:{}};
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../story-grove-respite.js'),'utf8'),sandbox);
const create=sandbox.window.ZargotaGroveRespite.create;
const base={calmSeconds:25,calmFallbackSeconds:60,uneaseSeconds:22,uneaseFallbackSeconds:45,revealSeconds:10,
 activities:[{dialogue:'cloth'},{dialogue:'board'},{flag:'dug-a'},{flag:'dug-b'}],revealNodeId:'recognition',blockedNodeId:'rest',readyFlag:'ready',leftFlag:'left',survivedFlag:'survived',stepSound:'step.wav',breathSound:'breath.wav'};
function fixture(saved,overrides={},completed={}){
 const done={...completed},flags={},calls=[],dialogueOptions=[],cues=[];let accepts=true,exists=true;
 const api=create({...base,...overrides},saved,{completed:()=>done,flags:()=>flags,flag:id=>{flags[id]=true;},
  dialogue:(id,replaceCurrent)=>{calls.push(id);dialogueOptions.push({id,replaceCurrent});return accepts;},hasDialogue:()=>exists,cue:(src,gain)=>cues.push({src,gain})});
 return {api,done,flags,calls,dialogueOptions,cues,accept:v=>accepts=v,exists:v=>exists=v,
  tick:(dt=1,view={})=>api.tick(dt,{moving:false,modal:false,...view})};
}
function advance(f,seconds,view){for(let i=0;i<seconds;i++)f.tick(1,view);}
function reveal(f){advance(f,60);assert.equal(f.api.state.stage,1);advance(f,45);assert.equal(f.api.state.stage,2);}
const tests=[];function test(name,fn){tests.push({name,fn});}
test('fresh arrival is quiet, invisible, and cannot depart',()=>{
 const f=fixture();assert.equal(f.api.visible(),false);assert.equal(f.api.unlocked(),false);
 assert.deepEqual(JSON.parse(JSON.stringify(f.api.mix())),{whisper:0,background:1,darkness:0});
 assert.equal(f.api.requestDeparture(),false);assert.deepEqual(f.calls,['rest']);
 assert.equal(f.dialogueOptions[0].replaceCurrent,true,'departure response can replace an already open travel dialogue');
 advance(f,24);assert.equal(f.api.state.stage,0);assert.equal(f.cues.length,0);
});
test('finishing an inspection cannot skip the minimum calm interval',()=>{
 const f=fixture();f.done.cloth=true;f.done.board=true;advance(f,24);assert.equal(f.api.state.stage,0);
 f.tick();assert.equal(f.api.state.stage,1);advance(f,21);assert.equal(f.api.state.stage,1);
 f.tick();assert.equal(f.api.state.stage,2);assert.equal(f.api.visible(),true);assert.equal(f.api.unlocked(),false);
});
test('both completed empty and found digs can advance; cancelled digs cannot',()=>{
 for(const outcome of ['found','empty']){
  const f=fixture();f.flags['dug-a']=true;f.done['dig-'+outcome]=true;advance(f,25);assert.equal(f.api.state.stage,1,outcome);
  f.flags['dug-b']=true;advance(f,22);assert.equal(f.api.state.stage,2,outcome);
 }
 const aborted=fixture();aborted.done['dig-aborted']=true;advance(aborted,25);assert.equal(aborted.api.state.stage,0);
});
test('no item or completed activity is required for bounded fallback',()=>{
 const f=fixture();reveal(f);advance(f,10);assert.equal(f.api.state.reactionStarted,true);
 assert.equal(f.api.unlocked(),false);f.done.recognition=true;f.tick();assert.equal(f.api.unlocked(),true);
 assert.equal(f.flags.ready,true);assert.equal(f.api.requestDeparture(),true);
});
test('recognition completion, not merely opening its dialogue, releases departure',()=>{
 const f=fixture();reveal(f);advance(f,10);assert.equal(f.calls.filter(x=>x==='recognition').length,1);
 advance(f,50);assert.equal(f.api.unlocked(),false);assert.equal(f.calls.filter(x=>x==='recognition').length,1);
 f.done.recognition=true;f.tick();assert.equal(f.api.state.stage,3);assert.equal(f.api.unlocked(),true);
});
test('viewing a modal delays recognition while preserving a nonlethal visual reveal',()=>{
 const f=fixture();reveal(f);advance(f,20,{modal:true});assert.equal(f.api.visible(),true);
 assert.equal(f.api.state.reactionStarted,false);assert.equal(f.calls.length,0);
 f.tick();assert.equal(f.api.state.reactionStarted,true);
});
test('closing the passage allows the new step to sound before its reaction',()=>{
 const f=fixture({version:1,stage:2,age:12,looked:true,stepPlayed:false,reactionStarted:false,unlocked:false});
 advance(f,20,{modal:true});assert.equal(f.cues.length,0);assert.equal(f.calls.length,0);
 f.tick(.1);assert.equal(f.cues.filter(x=>x.src==='step.wav').length,1);assert.equal(f.api.state.stepAge,0);
 assert.equal(f.calls.length,0);f.tick(.69);assert.equal(f.calls.length,0);
 f.tick(.02);assert.deepEqual(f.calls,['recognition']);assert.equal(f.cues.filter(x=>x.src==='breath.wav').length,1);
 assert.equal(f.dialogueOptions[0].replaceCurrent,undefined,'automatic recognition does not replace another dialogue');
});
test('external pause and departure checks do not advance scene time',()=>{
 const f=fixture();advance(f,12);const before=JSON.stringify(f.api.state);
 for(let i=0;i<50;i++){f.api.mix();f.api.visible();f.api.unlocked();}
 assert.equal(JSON.stringify(f.api.state),before);
 for(let i=0;i<3;i++)assert.equal(f.api.requestDeparture(),false);
 assert.equal(f.api.state.age,12);assert.equal(f.api.state.stage,0);
});
test('resume preserves progress and never relocks an unlocked encounter',()=>{
 const f=fixture();reveal(f);advance(f,10);f.done.recognition=true;f.tick();
 const saved=JSON.parse(JSON.stringify(f.api.state)),r=fixture(saved);r.tick();
 assert.equal(r.api.unlocked(),true);assert.equal(r.flags.ready,true);assert.equal(r.api.requestDeparture(),true);
 r.api.depart();r.api.depart();assert.equal(r.flags.left,true);assert.equal(r.flags.survived,true);assert.equal(r.calls.length,0);
 const mid=fixture({version:1,stage:1,age:8,looked:true,stepPlayed:true,reactionStarted:false,unlocked:false});
 advance(mid,13);assert.equal(mid.api.state.stage,1);assert.equal(mid.api.state.age,21);
});
test('a save during an unfinished recognition dialogue can finish after resuming',()=>{
 const saved={version:1,stage:2,age:14,looked:true,stepPlayed:true,stepAge:12,reactionStarted:true,unlocked:false};
 const f=fixture({...saved});assert.equal(f.api.state.reactionStarted,false);
 f.tick();assert.deepEqual(f.calls,['recognition']);assert.equal(f.api.unlocked(),false);
 f.done.recognition=true;f.tick();assert.equal(f.api.unlocked(),true);assert.equal(f.flags.ready,true);
 const finished=fixture({...saved},{},{recognition:true});finished.tick();
 assert.equal(finished.api.unlocked(),true);assert.deepEqual(finished.calls,[],'completed recognition is not replayed');
});
test('missing recognition node does not permanently trap a broken episode',()=>{
 const f=fixture();f.accept(false);f.exists(false);reveal(f);advance(f,10);
 assert.equal(f.api.unlocked(),true);assert.equal(f.flags.ready,true);
});
test('busy dialogue retries without replaying recognition or breath after acceptance',()=>{
 const f=fixture();f.accept(false);reveal(f);advance(f,10);assert.equal(f.api.unlocked(),false);
 f.accept(true);f.tick();assert.equal(f.api.state.reactionStarted,true);
 const n=f.calls.length;advance(f,20);assert.equal(f.calls.length,n);assert.equal(f.cues.filter(x=>x.src==='breath.wav').length,1);
});
test('stray step fires once after a stop, with no cue during the calm stage',()=>{
 const f=fixture();f.done.cloth=true;advance(f,25,{moving:true});assert.equal(f.cues.length,0);
 f.tick(.4);assert.equal(f.cues.length,0);f.tick(.5);assert.equal(f.cues.filter(x=>x.src==='step.wav').length,1);
 advance(f,25);assert.equal(f.cues.filter(x=>x.src==='step.wav').length,1);
});
test('continuous walking cannot suppress the step or cause a reaction to an unplayed sound',()=>{
 const f=fixture();advance(f,60,{moving:true});assert.equal(f.api.state.stage,1);assert.equal(f.cues.length,0);
 advance(f,44,{moving:true});assert.equal(f.cues.length,0);f.tick(1,{moving:true});
 assert.equal(f.api.state.stage,2);assert.equal(f.cues.filter(x=>x.src==='step.wav').length,1);assert.equal(f.calls.length,0);
 advance(f,9,{moving:true});assert.equal(f.calls.length,0);f.tick(1,{moving:true});
 assert.deepEqual(f.calls,['recognition']);assert.equal(f.cues.filter(x=>x.src==='step.wav').length,1);
 assert.equal(f.cues[0].src,'step.wav');assert.equal(f.cues[1].src,'breath.wav');
});
test('recognition does not abruptly change whisper volume at the stage boundary',()=>{
 const f=fixture();advance(f,60);advance(f,44);const before=f.api.mix();f.tick();const after=f.api.mix();
 assert(Math.abs(after.whisper-before.whisper)<=.005,JSON.stringify({before,after}));
 assert(Math.abs(after.darkness-before.darkness)<=.005,JSON.stringify({before,after}));
});
test('unlocking does not brighten the scene or restart its dimming animation',()=>{
 const f=fixture();reveal(f);advance(f,10);const before=f.api.mix();f.done.recognition=true;f.tick();const after=f.api.mix();
 assert(after.darkness>=before.darkness-.005,JSON.stringify({before,after}));
 assert(Math.abs(after.darkness-before.darkness)<=.02,JSON.stringify({before,after}));
 assert(Math.abs(after.whisper-before.whisper)<=.005,JSON.stringify({before,after}));
});
let failed=0;for(const {name,fn} of tests){try{fn();console.log('PASS '+name);}catch(e){failed++;console.error('FAIL '+name+'\n'+e.message);}}
console.log(`${tests.length-failed}/${tests.length} passed`);process.exitCode=failed?1:0;
