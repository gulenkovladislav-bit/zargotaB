const test=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');

function defenderBoard(kind='archer',reduced=false,role='knight',lang='ru'){
  const id=kind+'-north',stageId=kind==='archer'?'approach':'village';
  const h=harness(reduced,role,lang,state=>{
    state.skipOpening=true;if(state.meadow)state.meadow.openingPending=false;
    state.houses=[];state.props=[];
    const defender=state.entities.find(e=>e.id===id);assert(defender,'stage supplies the requested local defender');
    Object.assign(defender,{x:36,y:50});
    Object.assign(state.entities.find(e=>e.id==='minion'),{x:kind==='archer'?55:44,y:50,hp:3,maxHp:3,status:'active'});
  },false,'interception',false,false,null,{stageId});
  return {h,id,shoot(){h.token(id).click();h.action('shoot').click();h.token('minion').click();}};
}

test('archer arrow follows a visible arc and heart loss begins at arrival, not launch',async()=>{
  const {h,id,shoot}=defenderBoard();await settle();
  const hp=h.token('minion').querySelector('.zg-toy-token-health');
  assert.equal(hp.querySelectorAll('.zg-toy-heart').length,3);
  shoot();assert(h.token(id).classList.contains('is-shooting'));
  await h.advance(180);assert.equal(h.byClass('zg-toy-arrow'),null,'draw precedes release');assert.notEqual(hp.dataset.breaking,'true');
  await h.advance(360);
  const arrow=h.byClass('zg-toy-arrow');assert(arrow,'released arrow remains visible in flight');
  const p=Number(arrow.dataset.progress);assert(p>.15&&p<.85,'sample lies in the middle of the flight');
  assert(Number(arrow.dataset.flightY)<Number(arrow.dataset.groundY)-20,'arrow rises above its projected ground route');
  assert(h.byClass('zg-toy-arrow-shadow'));assert.notEqual(hp.dataset.breaking,'true','hearts remain whole while the arrow is airborne');
  assert.equal(h.sounds.filter(c=>c==='arrow-hit').length,0);
  for(let i=0;i<30&&h.byClass('zg-toy-arrow');i++)await h.advance(32);
  assert.equal(h.byClass('zg-toy-arrow'),null);assert.equal(h.byClass('zg-toy-arrow-shadow'),null);
  assert.equal(hp.dataset.breaking,'true','impact starts the existing heart fracture');
  assert.equal(h.sounds.filter(c=>c==='arrow-hit').length,1);
  await h.advance(2200);
  assert.equal(h.state.entities.find(e=>e.id==='minion').hp,2);
  assert.equal(hp.querySelectorAll('.zg-toy-heart').length,2);
  assert(!h.token(id).classList.contains('is-shooting'));
  assert(h.action('shoot').disabled);assert(!h.action('move').disabled,'the personal movement remains available');
  h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});

test('closing during bow draw or flight removes projectiles and prevents delayed impact',async()=>{
  for(const delay of [100,430]){
    const {h,id,shoot}=defenderBoard();await settle();shoot();await h.advance(delay);
    const actor=h.token(id),cues=h.sounds.length;h.stop();await settle();await h.advance(3000);
    assert.equal(h.byClass('zg-toy-arrow'),null);assert.equal(h.byClass('zg-toy-arrow-shadow'),null);
    assert(!actor.classList.contains('is-shooting'));assert.equal(actor.style.transform,'');
    assert.equal(h.sounds.length,cues,'closed scene cannot play arrow contact');
    assert.equal(h.host.children.length,0);assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
  }
});

test('reduced motion keeps shot damage and contact cue without a flying arrow',async()=>{
  const {h,shoot}=defenderBoard('archer',true);await settle();shoot();await settle();
  assert.equal(h.byClass('zg-toy-arrow'),null);assert.equal(h.byClass('zg-toy-arrow-shadow'),null);
  assert.equal(h.state.entities.find(e=>e.id==='minion').hp,2);
  assert.equal(h.sounds.filter(c=>c==='arrow-hit').length,1);
  assert.equal(h.frames.size,0);h.stop();await settle();
});

test('defender selection uses distinct art, localized names and only the appropriate actions',async()=>{
  for(const [kind,lang,name,attack,hp,damage] of [['archer','ru','Лучник','shoot',2,1],['spearman','uk','Списник','strike',3,2]]){
    const {h,id}=defenderBoard(kind,true,'knight',lang);await settle();h.token(id).click();
    assert.match(h.token(id).getAttribute('aria-label'),new RegExp(name));
    assert.equal(h.token(id).dataset.maxHp,String(hp));
    assert(h.token(id).querySelectorAll('img').some(img=>img.src.endsWith('/toy-defenders-v1/'+kind+'.png')));
    assert.deepEqual(h.byClass('zg-toy-stage-skills').children.filter(n=>n.dataset.action).map(n=>n.dataset.action),['move',attack]);
    assert(!h.action(attack).disabled);assert.equal(h.action('guard'),undefined);assert.equal(h.action('hide'),undefined);
    h.action(attack).click();h.token('minion').click();await settle();
    const defender=h.state.entities.find(e=>e.id===id);assert.equal(defender.hp,hp);assert.equal(defender.damage,damage);
    assert.equal(h.state.entities.find(e=>e.id==='minion').hp,3-damage);
    h.stop();await settle();
  }
});

test('wizard can inspect opposing defender skills but cannot use them',async()=>{
  const {h,id}=defenderBoard('archer',true,'wizard');await settle();h.token(id).click();
  assert(h.action('shoot').disabled);assert(h.action('move').disabled);
  assert.match(h.action('shoot').dataset.skillDescription,/стрела/i);
  assert.match(h.action('shoot').dataset.skillStatus,/соперника/i);
  h.stop();await settle();
});
