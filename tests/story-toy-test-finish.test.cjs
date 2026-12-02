const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={};vm.runInNewContext(fs.readFileSync('story-toy-battle-core.js','utf8'),ctx);const core=ctx.ZargotaToyBattleCore;
test('editor completion evacuates only survivors, retains casualties and army, and retreats through all four stages',()=>{
 for(const stageId of ['meadow','approach','village','outskirts'])for(const role of ['wizard','knight'])for(const practice of [false,true]){
  const s=core.create(role,1,practice,1.6,'interception',{stageId,deferFinale:true});s.meadow.openingPending=false;
  const fallen=s.entities.find(e=>e.team==='civilian');fallen.hp=0;fallen.status='fallen';s.lost=1;
  const spirits=JSON.stringify(s.entities.filter(e=>e.kind==='minion')),before=JSON.stringify(s);
  const r=core.completeStageForTest(s);assert.equal(r.error,null);assert.equal(JSON.stringify(s),before);assert.equal(r.state.phase,'ended');
  assert.equal(r.state.rescued,4);assert.equal(r.state.lost,1);assert.equal(r.state.entities.find(e=>e.id==='knight').status,'retreated');
  assert.equal(JSON.stringify(r.state.entities.filter(e=>e.kind==='minion')),spirits);
  assert(r.events.some(e=>e.type==='move'&&e.retreating));assert.equal(r.state.outcome.reason,stageId==='outskirts'?'finale-ready':'escaped');
  assert.equal(core.completeStageForTest(r.state).error,'ended');assert.equal(core.playerDefeated(r.state,role),false);
 }
});
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
test('test-only control disables during animations and accepts the outcome exactly once',async()=>{
 let control;
 const h=harness(true,'knight','ru',s=>{s.skipOpening=true;s.meadow.openingPending=false;},false,'interception',false,false,null,{stageId:'meadow',testControls:true,onTestControls(c){control=c;}});
 await h.advance(3000);assert(control.enabled);const complete=control.complete;assert.equal(complete(),true);assert.equal(complete(),false);assert.equal(control.enabled,false);
 await h.advance(10000);await settle();assert(h.result);const receipt=h.result;assert.equal(h.result.state.outcome.knightRetreated,true);assert.equal(h.byClass('zg-toy-stage-outcome'),null);assert.equal(complete(),false);assert.equal(h.result,receipt);assert.equal(control.enabled,false);h.stop();
});
test('normal play never exposes a test command',async()=>{
 let calls=0;const h=harness(true,'knight','ru',null,false,'interception',false,false,null,{stageId:'meadow',onTestControls(){calls++;}});
 await h.advance(3000);assert.equal(calls,0);h.stop();await settle();assert.equal(calls,0);
});

test('test completion accepts a click during entrance animation without waiting for its duration',async()=>{
 let control;
 const h=harness(false,'knight','ru',null,false,'interception',false,false,null,{stageId:'meadow',testControls:true,onTestControls(c){control=c;}});
 await settle();assert(control.enabled);const complete=control.complete;assert.equal(complete(),true);assert.equal(complete(),false);
 assert(h.result,'skip must complete synchronously, before another animation frame');await h.advance(1500);await settle();h.stop();await settle();assert.equal(h.frames.size,0);
});

test('wizard can skip during the knight first move with no extra animation frame',async()=>{
 let control;
 const h=harness(false,'wizard','ru',s=>{s.skipOpening=true;},false,'interception',false,false,null,{stageId:'meadow',testControls:true,onTestControls(c){control=c;}});
 await settle();assert(control.enabled);const complete=control.complete;
 assert.equal(complete(),true);assert(h.result,'first opponent turn must not delay completion');const receipt=h.result;
 await h.advance(10000);assert.equal(h.result,receipt);assert.equal(complete(),false);assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);h.stop();
});
