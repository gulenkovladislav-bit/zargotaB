const test=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');

test('ending early reveals the remaining spirit, selection keeps the turn and explicit skip advances it',async()=>{
  const h=harness(true,'wizard','ru',state=>{
    state.skipOpening=true;if(state.meadow)state.meadow.openingPending=false;
    state.entities=state.entities.filter(e=>['knight','wizard','villager','mother','minion'].includes(e.id));
    const set=(id,props)=>Object.assign(state.entities.find(e=>e.id===id),props);
    set('wizard',{movesLeft:0,actionsLeft:0,x:85,y:50});
    set('minion',{movesLeft:1,actionsLeft:0,reactionReady:false,x:70,y:30});
    set('knight',{x:25,y:50});set('villager',{x:30,y:75});set('mother',{x:40,y:65});
  },false,'interception',false,false,null,{stageId:'approach',testScripts:['story-toy-turn-readiness.js']});
  await settle();
  assert.equal(h.byClass('zg-toy-ready-note').hidden,false);
  assert.match(h.byClass('zg-toy-ready-note').textContent,/1$/);
  h.byClass('zg-toy-stage-end-turn').click();await settle();
  assert.equal(h.state,undefined,'opening the reminder never calls endTurn');
  assert.equal(h.byClass('zg-toy-ready-panel').hidden,false);
  const units=h.host.querySelectorAll('.zg-toy-ready-unit');assert.equal(units.length,1);
  units[0].click();await settle();
  assert(h.token('minion').classList.contains('is-selected'));
  assert.equal(h.document.activeElement,h.token('minion'));
  assert.equal(h.byClass('zg-toy-ready-panel').hidden,true);
  assert.equal(h.state,undefined,'choosing the forgotten spirit preserves the active turn');
  assert.equal(h.action('move').disabled,false);
  h.byClass('zg-toy-stage-end-turn').click();h.byClass('zg-toy-ready-skip').click();await settle();
  assert(h.state.turn>1,'only explicit skip advances the round');
  assert.equal(h.byClass('zg-toy-ready-panel').hidden,true);
  h.stop();await settle();assert.equal(h.timers.size,0);assert.equal(h.frames.size,0);
});
