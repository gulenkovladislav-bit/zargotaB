const assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
(async()=>{
  {
    let resume,cancelled=0,calls=0;
    const project={nodes:[{id:'opening',text:'Wizard line'}]};
    const dialogue={project,entryId:'opening',render(p,node,host,api,finish){
      assert.equal(p,project);assert.equal(node.id,'opening');assert.equal(api.lang,'uk');
      calls++;resume=finish;return()=>{cancelled++;};
    }};
    const h=harness(true,'wizard','uk',null,false,'interception',false,true,dialogue);
    await settle();assert.equal(calls,1);assert.equal(h.state,undefined,'opponent waits for the story dialogue');
    assert.equal(h.byClass('zg-toy-stage-field').inert,true);
    assert.equal(h.byClass('zg-toy-stage-controls').inert,true);
    assert(h.byClass('zg-toy-stage').classList.contains('has-story-dialogue'));
    resume();await settle();assert(h.state,'opponent opening resumes after dialogue');
    assert.equal(h.byClass('zg-toy-stage-field').inert,false);
    assert.equal(h.action('summon').getAttribute('aria-pressed'),'false','highlight does not select summon');
    h.stop();await settle();assert.equal(cancelled,0,'finished dialogue is not cancelled again');
    const closed=harness(true,'wizard','uk',null,false,'interception',false,true,dialogue);
    closed.stop();await settle();assert.equal(cancelled,1);assert.equal(closed.state,undefined,'closing dialogue never starts combat');
    const before=calls,practice=harness(true,'wizard','uk',null,true,'interception',false,true,dialogue);
    await settle();assert.equal(calls,before,'unlimited test skips introductory dialogue');practice.stop();
  }

console.log('PASS toy dialogue: pause, continuation, selection, cancel cleanup, practice bypass');
})().catch(error=>{console.error(error);process.exitCode=1;});
