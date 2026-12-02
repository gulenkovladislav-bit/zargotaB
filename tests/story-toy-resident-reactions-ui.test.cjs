const test=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');

function board({hidden=false,practice=false,lang='ru',followup=false}={}){
  return harness(false,'wizard',lang,state=>{
    state.skipOpening=true;
    if(state.meadow)state.meadow.openingPending=false;
    state.entities=state.entities.filter(e=>['knight','wizard','villager','mother','other',...(followup?['minion']:[])].includes(e.id));
    const set=(id,props)=>Object.assign(state.entities.find(e=>e.id===id),props);
    set('wizard',{x:60,y:50});set('knight',{x:20,y:20,guard:false});
    set('villager',{x:50,y:50,hp:1});
    set('mother',{x:40,y:50,sheltered:hidden});
    set('other',{x:88,y:80});
    if(followup)set('minion',{x:45,y:50});
  },practice,'interception',false,false,null,{stageId:'approach',testScripts:['story-toy-resident-reactions.js']});
}
async function kill(h){
  h.action('cast').click();h.token('villager').click();
  for(let i=0;i<70&&!h.byClass('is-battle-cry');i++)await h.advance(50);
}

test('real cast/fall sequence displays a nearby living witness and grief expires',async()=>{
  const h=board();await kill(h);
  assert.equal(h.state.entities.find(e=>e.id==='villager').status,'fallen','real core fall reached the presentation');
  const bubble=h.byClass('is-battle-cry');assert(bubble);
  assert.equal(bubble.dataset.kind,'grief');assert.equal(bubble.textContent,'Вставай… слышишь? Вставай.');
  assert.equal(bubble.style.left,'40%','cry is anchored to the witness, not the victim');
  assert.equal(bubble.style.top,'50%');assert.equal(h.host.querySelectorAll('.is-battle-cry').length,1);
  await h.advance(3000);assert.equal(h.byClass('is-battle-cry'),null);
  h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});

test('hidden nearby witness and distant survivor do not produce a ghost cry',async()=>{
  const h=board({hidden:true});await kill(h);
  assert.equal(h.state.entities.find(e=>e.id==='villager').status,'fallen');
  assert.equal(h.byClass('is-battle-cry'),null);
  h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});

test('practice health preview does not generate a death reaction',async()=>{
  const h=board({practice:true});await kill(h);
  assert.equal(h.state.entities.find(e=>e.id==='villager').status,'active');
  assert.equal(h.byClass('is-battle-cry'),null);
  h.stop();await settle();
});

test('closing during a Ukrainian grief cry removes it and cancels its delayed lifetime',async()=>{
  const h=board({lang:'uk'});await kill(h);
  const bubble=h.byClass('is-battle-cry');assert(bubble);
  assert.equal(bubble.textContent,'Вставай… чуєш? Вставай.');
  const soundCount=h.sounds.length;h.stop();await settle();await h.advance(10000);
  assert.equal(bubble.isConnected,false);assert.equal(h.host.children.length,0);
  assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);assert.equal(h.listeners.size,0);
  assert.equal(h.sounds.length,soundCount,'no delayed activity after closing');
});

test('a witness killed during their cry stops speaking before the bubble lifetime ends',async()=>{
  const h=board({followup:true});await kill(h);
  const bubble=h.byClass('is-battle-cry');assert(bubble);assert.equal(bubble.dataset.speaker,'mother');
  await h.advance(350);
  h.token('minion').click();h.action('strike').click();h.token('mother').click();
  for(let i=0;i<32&&bubble.isConnected;i++)await h.advance(50);
  assert.equal(h.state.entities.find(e=>e.id==='mother').status,'fallen');
  assert.equal(bubble.isConnected,false,'speaker death removes the cry in less than its 2800ms lifetime');
  assert.equal(h.byClass('is-battle-cry'),null,'a distant survivor does not replace it');
  h.stop();await settle();assert.equal(h.timers.size,0);
});
