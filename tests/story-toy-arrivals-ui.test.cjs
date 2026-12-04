const test=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');

function arrivalsBoard({stageId='approach',role='knight',reduced=false,skipOpening=false,spirits=[{id:'minion',hp:1,maxHp:2},{id:'minion2',hp:2,maxHp:2}]}={}){
  let created;
  const carry={survivorIds:['villager','mother','other'],residents:[{id:'villager',kind:'villager',hp:1,maxHp:1},{id:'mother',kind:'mother',hp:1,maxHp:1},{id:'other',kind:'other',hp:1,maxHp:1}],spirits,summons:2,knightHp:4,knightMaxHp:5,wizardHp:3,wizardMaxHp:5,combatHope:3,originalTotal:5,lost:2};
  const arrivalPlan=stageId==='village'?{bottom:Math.ceil(spirits.length/2),top:Math.floor(spirits.length/2)}:{bottom:spirits.length};
  const h=harness(reduced,role,'uk',state=>{state.skipOpening=skipOpening;created=state;},false,'interception',false,false,null,{stageId,carry,flankArrivals:true,arrivalPlan});
  return {h,get initial(){return created;}};
}
const spiritsIn=state=>state.entities.filter(e=>e.kind==='minion');
const arrivalNodes=(h,state)=>state.arrivals.map(arrival=>h.token(arrival.actorId));
const walkingArrivals=(h,state)=>arrivalNodes(h,state).filter(node=>node?.dataset.moving==='true');
async function until(h,predicate,message,max=12000){
  await settle();for(let time=0;time<max&&!predicate();time+=32)await h.advance(32);
  assert(predicate(),message);
}
function noSummonPresentation(h,arrivalOnly=true){
  assert(!h.sounds.includes('summon'),'carried spirits must walk in without a new summoning cue');
  assert.equal(h.byClass('is-summon'),null);assert.equal(h.byClass('is-manifesting'),null);
  assert(!h.token('wizard').classList.contains('is-calling'));
  if(arrivalOnly)assert(h.draws.every(p=>p.color==='#b89c67'),'walking arrivals draw only settling dust, not magical projectiles');
}
function assertFinalPositions(h,state){
  for(const arrival of state.arrivals){
    const token=h.token(arrival.actorId);assert.equal(token.hidden,false);
    assert.equal(parseFloat(token.style.left),arrival.to.x);assert.equal(parseFloat(token.style.top),arrival.to.y);
  }
}
async function close(h){
  const sounds=h.sounds.length;h.stop();await settle();await h.advance(5000);
  assert.equal(h.host.children.length,0);assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);assert.equal(h.listeners.size,0);
  assert.equal(h.sounds.length,sounds,'closed arrival cannot continue footsteps or other cues');
}

test('second-stage carried spirits enter from below without resummoning, healing or spending actions',async()=>{
  const board=arrivalsBoard(),{h}=board,s=board.initial;
  assert.equal(s.arrivals.length,2);assert(s.arrivals.every(a=>a.side==='bottom'));
  assert(s.arrivals.every(a=>a.from.y>a.to.y),'a bottom arrival starts below its settled position');
  const before=JSON.stringify(s.entities),turn=s.turn;
  for(const arrival of s.arrivals){
    const token=h.token(arrival.actorId);
    assert(token.hidden||parseFloat(token.style.top)===arrival.from.y,'a revealed figure starts at the edge, not its final destination');
  }
  assert(h.action('strike').disabled);assert(h.byClass('zg-toy-stage-end-turn').disabled);
  h.action('strike').click();h.byClass('zg-toy-stage').dispatch('keydown',{key:'1'});
  h.byClass('zg-toy-stage-field').dispatch('click',{clientX:900,clientY:500});h.byClass('zg-toy-stage-end-turn').click();
  assert.equal(h.state,undefined,'entry input cannot spend an action or advance the turn');
  await until(h,()=>walkingArrivals(h,s).length>0,'at least one carried spirit starts walking');
  await h.advance(180);
  const node=walkingArrivals(h,s)[0];assert(node,'sample is still within the walking animation');
  const arrival=s.arrivals.find(a=>a.actorId===node.dataset.entity);
  assert(parseFloat(node.style.top)>arrival.to.y,'mid-entry token remains between the bottom edge and destination');
  assert(h.action('strike').disabled);assert(h.byClass('zg-toy-stage-end-turn').disabled);noSummonPresentation(h);
  await until(h,()=>!h.byClass('zg-toy-stage-end-turn').disabled,'controls unlock after the entire arrival');
  assertFinalPositions(h,s);noSummonPresentation(h);assert(h.sounds.includes('spirit-move'));
  assert.equal(JSON.stringify(s.entities),before,'presentation retains every HP, position and personal action value');
  assert.equal(s.turn,turn);assert.equal(h.state,undefined,'knight-side entry does not perform any gameplay action');
  assert.deepEqual(Array.from(spiritsIn(s),e=>[e.id,e.hp,e.maxHp]),[['minion',1,2],['minion2',2,2]]);
  assert.equal(h.token('minion').querySelectorAll('.zg-toy-heart').length,1);
  assert.equal(h.token('minion2').querySelectorAll('.zg-toy-heart').length,2);
  await close(h);
});

test('third-stage spirits use both top and bottom entries and settle at their own destinations',async()=>{
  const board=arrivalsBoard({stageId:'village',spirits:[{id:'minion',hp:1,maxHp:2},{id:'minion2',hp:2,maxHp:2},{id:'summoned-3',hp:1,maxHp:2}]}),{h}=board,s=board.initial;
  assert.deepEqual(Array.from(new Set(s.arrivals.map(a=>a.side))).sort(),['bottom','top']);
  const observed=new Set();
  for(let time=0;time<16000&&h.byClass('zg-toy-stage-end-turn').disabled;time+=32){
    await h.advance(32);
    for(const node of walkingArrivals(h,s)){
      const a=s.arrivals.find(row=>row.actorId===node.dataset.entity),y=parseFloat(node.style.top);
      if(a.side==='top'&&y<a.to.y||a.side==='bottom'&&y>a.to.y)observed.add(a.side);
    }
    noSummonPresentation(h);
  }
  assert.deepEqual([...observed].sort(),['bottom','top'],'both entries visibly traverse their respective flanks');
  assert(!h.byClass('zg-toy-stage-end-turn').disabled);assertFinalPositions(h,s);
  assert.equal(spiritsIn(s).length,3);assert.equal(h.state,undefined);await close(h);
});

test('wizard-side first knight response waits until every carried spirit has finished entering',async()=>{
  const board=arrivalsBoard({role:'wizard'}),{h}=board,s=board.initial;
  assert(s.meadow.openingPending,'fixture retains the existing initiative rule');
  assert.equal(h.state,undefined,'core.begin must not run before the arrival starts');
  await until(h,()=>walkingArrivals(h,s).length>0,'wizard-side arrivals begin');
  for(let time=0;time<16000&&h.state===undefined;time+=32){
    if(walkingArrivals(h,s).length)assert.equal(h.state,undefined);
    await h.advance(32);
    if(h.state!==undefined)assert.equal(walkingArrivals(h,s).length,0,'no spirit is still entering when the knight AI begins');
  }
  assert(h.state,'the existing first knight response still runs after entry');
  await until(h,()=>!h.byClass('zg-toy-stage-end-turn').disabled,'initiative finishes without leaving an input lock',25000);
  assert(!h.state.meadow.openingPending);noSummonPresentation(h,false);await close(h);
});

test('reduced motion and explicit opening skip show carried tokens immediately without a stuck lock',async()=>{
  for(const options of [{reduced:true},{skipOpening:true},{reduced:true,skipOpening:true}]){
    const board=arrivalsBoard(options),{h}=board,s=board.initial;await settle();
    assert(!h.byClass('zg-toy-stage-end-turn').disabled);assert(!h.action('strike').disabled);
    assertFinalPositions(h,s);assert.equal(walkingArrivals(h,s).length,0);assert.equal(h.state,undefined);
    noSummonPresentation(h);assert(!h.sounds.includes('step'),'skipped visual travel is silent');await close(h);
  }
  for(const options of [{reduced:true},{reduced:true,skipOpening:true}]){
    const {h}=arrivalsBoard({...options,role:'wizard'});await settle();
    assert(h.state);assert(!h.state.meadow.openingPending);assert(!h.byClass('zg-toy-stage-end-turn').disabled);
    noSummonPresentation(h);await close(h);
  }
});

test('closing during a flank entrance cancels motion and cannot begin the pending knight response',async()=>{
  for(const role of ['knight','wizard']){
    const board=arrivalsBoard({role}),{h}=board,s=board.initial;
    await until(h,()=>walkingArrivals(h,s).length>0,'arrival is in progress before closing');await h.advance(120);
    const moving=walkingArrivals(h,s);assert(moving.length);assert.equal(h.state,undefined);
    await close(h);assert.equal(h.state,undefined);assert.equal(h.result,null);
    for(const node of moving)assert(!node.classList.contains('is-walking'),'motion cleanup removes the walking state');
  }
});

test('an empty carried army creates no phantom arrival, summon effect or delayed input lock',async()=>{
  const board=arrivalsBoard({spirits:[]}),{h}=board,s=board.initial;await settle();
  assert.equal(s.arrivals.length,0);assert.equal(spiritsIn(s).length,0);
  assert(!h.byClass('zg-toy-stage-end-turn').disabled);await h.advance(4000);
  assert.equal(h.state,undefined);assert.equal(h.sounds.length,0);noSummonPresentation(h);await close(h);
});
