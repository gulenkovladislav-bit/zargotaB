const test=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');

function corpseBoard({kind='archer',lang='ru',ownCorpse=false,fallen=false,far=false,reduced=true}={}){
  const id=kind+'-north',stageId=kind==='archer'?'approach':'village';
  const h=harness(reduced,'wizard',lang,state=>{
    state.skipOpening=true;if(state.meadow)state.meadow.openingPending=false;
    state.houses=[];state.props=[];state.summons=0;
    state.entities=state.entities.filter(e=>['knight','wizard','mother','minion',id].includes(e.id));
    const set=(entityId,props)=>Object.assign(state.entities.find(e=>e.id===entityId),props);
    set('knight',{x:18,y:18,guard:false});set('mother',{x:20,y:80});
    // Spare actions isolate one-body/one-spirit validation from turn exhaustion.
    set('wizard',{x:60,y:50,actionsLeft:3});set(id,{x:far?20:50,y:50,hp:fallen?0:1,status:fallen?'fallen':'active'});
    set('minion',ownCorpse?{x:50,y:65,hp:0,status:'fallen'}:{x:44,y:50});
  },false,'interception',false,false,null,{stageId});
  return {h,id};
}
const get=(h,id)=>h.state.entities.find(e=>e.id===id);
const activeSpirits=h=>h.state.entities.filter(e=>e.kind==='minion'&&e.status==='active');
async function killWith(h,id,killer){
  await settle();h.token(killer).click();h.action(killer==='wizard'?'cast':'strike').click();h.token(id).click();await settle();
  assert.equal(get(h,id).status,'fallen','fixture produces a real lethal combat event');assert.equal(get(h,id).hp,0);
  assert.equal(h.token(id).disabled,true,'a fallen figure is initially inert outside the summon mode');
  h.token('wizard').click();h.action('summon').click();
}
async function close(h){
  h.stop();await settle();await h.advance(1000);
  assert.equal(h.host.children.length,0);assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);assert.equal(h.listeners.size,0);
}

test('a defender killed by a wizard becomes a highlighted summon target and can be raised only once',async()=>{
  const {h,id}=corpseBoard();await killWith(h,id,'wizard');
  const corpse=h.token(id);assert.equal(corpse.hidden,false);assert.equal(corpse.disabled,false);
  assert(corpse.classList.contains('is-raisable'));assert(corpse.classList.contains('is-targetable'));
  corpse.dispatch('focus');await settle();
  assert(corpse.classList.contains('is-aim-valid'));assert.equal(h.byClass('zg-toy-stage-aim').dataset.valid,'true');
  corpse.click();await settle();
  const raised=get(h,'summoned-1');assert.equal(get(h,id).raised,true);assert.equal(get(h,id).status,'fallen');
  assert.equal(raised.kind,'minion');assert.equal(raised.x,50);assert.equal(raised.y,50);
  assert.equal(raised.movesLeft,0);assert.equal(raised.actionsLeft,0);assert.equal(raised.reactionReady,false);
  assert.equal(activeSpirits(h).length,2);assert.equal(h.state.lost,0,'a defender death is not counted as a resident loss');
  assert.equal(h.sounds.filter(cue=>cue==='summon').length,1);
  assert.equal(h.action('summon').disabled,false,'another personal action remains, so exhaustion cannot mask a double raise');
  h.action('summon').click();assert.equal(corpse.disabled,true);assert(!corpse.classList.contains('is-raisable'));assert(!corpse.classList.contains('is-targetable'));
  const summons=h.state.summons,remaining=get(h,'wizard').actionsLeft;
  corpse.click();h.byClass('zg-toy-stage-field').dispatch('click',{clientX:800,clientY:500});await settle();
  assert.equal(h.state.summons,summons);assert.equal(activeSpirits(h).length,2);assert.equal(get(h,'wizard').actionsLeft,remaining);
  assert.equal(h.sounds.filter(cue=>cue==='summon').length,1);await close(h);
});

test('a spearman killed by a spirit is found by pointer targeting and raised at the fallen figure',async()=>{
  const {h,id}=corpseBoard({kind:'spearman',lang:'uk'});await killWith(h,id,'minion');
  assert.equal(h.token(id).disabled,false);assert(h.token(id).classList.contains('is-raisable'));
  const field=h.byClass('zg-toy-stage-field');field.dispatch('pointermove',{clientX:800,clientY:500});await h.advance(16);
  assert(h.token(id).classList.contains('is-aim-valid'));assert.equal(h.byClass('zg-toy-stage-aim').dataset.valid,'true');
  field.dispatch('click',{clientX:800,clientY:500});await settle();
  assert.equal(get(h,id).raised,true);assert.equal(get(h,'summoned-1').x,50);assert.equal(get(h,'summoned-1').y,50);
  assert.equal(h.state.summons,1);assert.equal(activeSpirits(h).length,2);assert.equal(h.state.lost,0);
  assert(h.token('summoned-1'));await close(h);
});

test('a fallen allied spirit stays unavailable even while a valid human corpse is selectable',async()=>{
  const {h,id}=corpseBoard({ownCorpse:true});await killWith(h,id,'wizard');
  const own=h.token('minion');assert.equal(own.disabled,true);assert(!own.classList.contains('is-raisable'));assert(!own.classList.contains('is-targetable'));
  assert.equal(h.token(id).disabled,false);assert(h.token(id).classList.contains('is-targetable'));
  own.click();assert.equal(h.state.summons,0);
  const field=h.byClass('zg-toy-stage-field');field.dispatch('pointermove',{clientX:800,clientY:650});await h.advance(16);
  assert.equal(h.byClass('zg-toy-stage-aim').dataset.valid,'false');assert.equal(h.byClass('zg-toy-stage-aim').dataset.error,'corpse-required');
  field.dispatch('click',{clientX:800,clientY:650});await settle();
  assert.equal(h.state.summons,0);assert.equal(activeSpirits(h).length,0);assert.notEqual(get(h,'minion').raised,true);
  assert.notEqual(get(h,id).raised,true,'invalid corpse click is not redirected to a nearby human');
  assert.equal(h.sounds.filter(cue=>cue==='summon').length,0);await close(h);
});

test('an out-of-range defender corpse stays visible but does not advertise a legal summon',async()=>{
  const {h,id}=corpseBoard({fallen:true,far:true});await settle();h.action('summon').click();
  const corpse=h.token(id);assert(corpse.classList.contains('is-raisable'));assert(!corpse.classList.contains('is-targetable'));
  corpse.dispatch('focus');await settle();assert(corpse.classList.contains('is-aim-invalid'));
  assert.equal(h.byClass('zg-toy-stage-aim').dataset.error,'out-of-range');
  corpse.click();await settle();assert.equal(h.state.summons,0);assert.notEqual(get(h,id).raised,true);
  assert.equal(get(h,'wizard').actionsLeft,3);assert.equal(h.sounds.filter(cue=>cue==='summon').length,0);await close(h);
});

test('resurrection visibly rises from the corpse and replaces it with a single spirit token',async()=>{
  const {h,id}=corpseBoard({fallen:true,reduced:false});await settle();h.action('summon').click();h.token(id).click();
  for(let i=0;i<80&&!h.byClass('zg-toy-rising-spirit');i++)await h.advance(32);
  const rising=h.byClass('zg-toy-rising-spirit'),corpse=h.token(id);assert(rising);
  assert.equal(rising.dataset.corpse,id);assert.equal(rising.style.left,'50%');assert.equal(rising.style.top,'50%');
  assert(corpse.classList.contains('is-being-raised'));assert.equal(rising.getAttribute('aria-hidden'),'true');
  const art=rising.querySelector('.zg-toy-figure'),first=art.style.transform;
  await h.advance(250);assert.notEqual(art.style.transform,first,'spirit rises over several frames');
  assert(Number(corpse.style.opacity)<.55,'the original figure fades while the spirit emerges');
  assert.equal(h.token('summoned-1'),undefined,'a second full token does not appear before the rising figure completes');
  await h.advance(1600);
  assert.equal(h.byClass('zg-toy-rising-spirit'),null);assert(!corpse.classList.contains('is-being-raised'));
  assert(corpse.classList.contains('is-raised'));assert.equal(corpse.disabled,true);
  assert.equal(h.host.all().filter(node=>node.dataset.entity==='summoned-1').length,1);
  assert.equal(h.sounds.filter(cue=>cue==='summon').length,1);await close(h);
});

test('closing during emergence removes the transient spirit and cancels later presentation',async()=>{
  const {h,id}=corpseBoard({fallen:true,reduced:false});await settle();h.action('summon').click();h.token(id).click();
  for(let i=0;i<80&&!h.byClass('zg-toy-rising-spirit');i++)await h.advance(32);
  const rising=h.byClass('zg-toy-rising-spirit'),corpse=h.token(id);assert(rising);await h.advance(180);
  const sounds=h.sounds.length;await close(h);
  assert.equal(rising.isConnected,false);assert(!corpse.classList.contains('is-being-raised'));assert.equal(corpse.style.opacity,undefined);
  assert.equal(h.sounds.length,sounds);assert.equal(h.result,null);
});
