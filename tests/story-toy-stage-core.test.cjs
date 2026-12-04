'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),window={};
const context=vm.createContext({window});
for(const file of ['story-esteros-resolve-core.js','story-toy-stage-core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const core=window.ZargotaToyStageCore,resolve=window.ZargotaEsterosResolveCore;
const plain=value=>JSON.parse(JSON.stringify(value));
const config=Object.freeze({enabled:true,initialHope:3});

for(let hope=0;hope<=6;hope++){
  const events=Object.freeze({day:Object.freeze({id:'day',type:hope===6?'hope':'fatalism',to:hope})});
  const state=Object.freeze({hope:hope,events:events});
  const run=Object.freeze({esterosResolve:state,flags:Object.freeze({existing:true})});
  const before=JSON.stringify(run),role=hope===6?'knight':'wizard';
  assert.deepEqual(plain(core.result(run,config)),{hope,fatalism:6-hope,role});
  assert.equal(core.canChoose(run,config,'knight'),hope===6);
  assert.equal(core.canChoose(run,config,'wizard'),hope!==6);
  for(const unknown of ['',null,undefined,'hope','fatalism','Knight'])assert.equal(core.canChoose(run,config,unknown),false);
  assert.equal(JSON.stringify(run),before);
  assert.strictEqual(run.esterosResolve,state);
  assert.strictEqual(run.esterosResolve.events,events);
  // Callers may animate a detached result without changing the accumulated day.
  const display=core.result(run,config);display.hope=0;display.fatalism=6;display.role='wizard';
  assert.equal(core.result(run,config).hope,hope);
}

const empty=Object.freeze({});
assert.deepEqual(plain(core.result(empty,config)),{hope:3,fatalism:3,role:'wizard'});
assert.equal(Object.hasOwn(empty,'esterosResolve'),false,'Reading the finale must not initialize run state');
for(const missing of [null,undefined,{}, {esterosResolve:null}, {esterosResolve:{}}]){
  assert.equal(core.result(missing,undefined).hope,3);
  assert.equal(core.result(missing,{initialHope:0}).hope,0);
  assert.equal(core.result(missing,{initialHope:6}).role,'knight');
}
for(const invalid of [NaN,Infinity,-Infinity,null,undefined,'6','',false,{},[]]){
  assert.equal(core.result({esterosResolve:{hope:invalid}},{initialHope:2}).hope,2);
  assert.equal(core.result({}, {initialHope:invalid}).hope,3);
}
for(const [value,hope] of [[-100,0],[100,6],[5.49,5],[5.5,6],[0.49,0],[0.5,1]]){
  assert.equal(core.result({esterosResolve:{hope:value}},config).hope,hope);
  assert.equal(core.result({}, {initialHope:value}).hope,hope);
}

// Standard resolve state and awarded-event history stay authoritative.
const run={};
resolve.current(run,config);
for(let step=0;step<3;step++)resolve.apply(run,config,{id:'hope-'+step,type:'hope'});
const atSix=JSON.stringify(run),events=run.esterosResolve.events;
assert.equal(core.result(run,config).role,'knight');
assert.equal(JSON.stringify(run),atSix);
assert.strictEqual(run.esterosResolve.events,events);
resolve.apply(run,config,{id:'setback',type:'fatalism'});
assert.deepEqual(plain(core.result(run,config)),{hope:5,fatalism:1,role:'wizard'});
assert.equal(Object.keys(events).length,4);
assert.equal(resolve.apply(run,config,{id:'setback',type:'fatalism'}),null);
assert.equal(core.result(run,config).hope,5);
console.log('PASS toy-stage role rule: all seven balances, malformed values, clamping, immutable input, resolve-event history and exact role access.');
