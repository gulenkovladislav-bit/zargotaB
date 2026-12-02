const test=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');

function burningBoard(reduced=false){
  let houseId;
  const h=harness(reduced,'wizard','uk',state=>{
    state.skipOpening=true;if(state.meadow)state.meadow.openingPending=false;
    const house=state.houses[0];houseId=house.id;house.hp=2;
    Object.assign(state.entities.find(e=>e.id==='wizard'),{x:house.x+12,y:house.y});
    Object.assign(state.entities.find(e=>e.id==='villager'),{x:house.x,y:house.y,houseId});
  },false,'interception',false,false,null,{stageId:'approach',upgrades:{knight:[],wizard:['burn']}});
  return {...h,get state(){return h.state;},house:()=>h.token(houseId),burn:()=>{h.action('burn').click();h.token(houseId).click();}};
}
async function ignition(h){
  h.burn();
  for(let i=0;i<40&&!h.byClass('zg-toy-house-fire');i++)await h.advance(50);
  assert(h.byClass('zg-toy-house-fire'),'cast contact is followed by an actual fire');
}

test('burn spreads across a still-standing house, chars the roof, collapses, then leaves the ruin',async()=>{
  const h=burningBoard();await ignition(h);const house=h.house(),fire=h.byClass('zg-toy-house-fire');
  assert.equal(h.state.houses[0].status,'ruined','gameplay damage remains immediate');
  assert.equal(h.state.entities.find(e=>e.id==='villager').status,'fallen','burn still kills an occupant');
  assert.equal(house.dataset.status,'active','presentation retains the original house through ignition');
  assert.equal(house.dataset.burnPhase,'ignite');assert(!house.classList.contains('is-collapsing'));
  assert.equal(fire.dataset.fireKind,'hellfire');assert.equal(fire.querySelectorAll('.zg-toy-house-flame').length,7);
  assert.equal(fire.querySelectorAll('.zg-toy-house-smoke-puff').length,5);
  assert.equal(fire.querySelectorAll('.zg-toy-fire-spark').length,12);
  await h.advance(430);
  const first=fire.querySelectorAll('.zg-toy-house-flame').map(n=>Number(n.style.opacity));
  assert(first[0]>0&&first.at(-1)===0,'fire starts locally instead of appearing over the entire roof');
  assert.equal(house.style.getPropertyValue('--burn-intact'),'1');
  assert.equal(house.style.getPropertyValue('--burn-ruin'),'0');
  await h.advance(1120);
  assert.equal(house.dataset.burnPhase,'engulf');
  assert(fire.querySelectorAll('.zg-toy-house-flame').every(n=>Number(n.style.opacity)>0));
  assert(Number(house.style.getPropertyValue('--burn-brightness'))<.5,'straw darkens before structural collapse');
  assert.equal(h.sounds.filter(c=>c==='house-break').length,0,'collapse sound waits for the roof');
  await h.advance(760);
  assert.equal(house.dataset.burnPhase,'collapse');
  assert(Number(house.style.getPropertyValue('--burn-intact'))>0&&Number(house.style.getPropertyValue('--burn-intact'))<1);
  assert(Number(house.style.getPropertyValue('--burn-ruin'))>0);
  assert.equal(h.sounds.filter(c=>c==='house-break').length,1);
  await h.advance(850);assert.equal(house.dataset.burnPhase,'embers');
  assert(Number(fire.querySelector('.zg-toy-house-smoke').style.opacity)>.7,'smoke stays visible through collapse until the sustained ruin smoke takes over');
  await h.advance(2400);
  assert.equal(house.dataset.status,'ruined');assert.equal(house.dataset.burned,'true');
  assert.equal(h.byClass('zg-toy-house-fire'),null);assert(!house.classList.contains('is-burning'));assert(house.querySelector('.zg-toy-sustained-fire'),'ruins keep burning without a JS frame loop');
  assert.equal(house.style.getPropertyValue('--burn-intact'),'');assert.equal(house.dataset.burnPhase,undefined);
  assert.equal(house.querySelector('.zg-toy-sustained-fire').dataset.fireKind,'hellfire');assert.equal(house.querySelector('.zg-toy-sustained-fire').querySelectorAll('.zg-toy-house-smoke-puff').length,3);
  assert.equal(h.frames.size,0,'finished fire does not run an idle frame loop');
  h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});

test('burn timeline pauses while hidden and resumes from the same charred silhouette',async()=>{
  const h=burningBoard();await ignition(h);await h.advance(1300);
  const before=h.house().style.getPropertyValue('--burn-brightness');
  h.document.hidden=true;h.listeners.get('document:visibilitychange')();await h.advance(5000);
  assert.equal(h.house().style.getPropertyValue('--burn-brightness'),before);
  assert.equal(h.house().dataset.burnPhase,'engulf');assert.equal(h.sounds.filter(c=>c==='house-break').length,0);
  h.document.hidden=false;h.listeners.get('document:visibilitychange')();await h.advance(4000);
  assert.equal(h.house().dataset.status,'ruined');assert.equal(h.sounds.filter(c=>c==='house-break').length,1);
  h.stop();await settle();assert.equal(h.frames.size,0);
});

test('closing during ignition, engulfing or collapse removes every fire node and cancels future cues',async()=>{
  for(const delay of [150,1300,2350]){
    const h=burningBoard();await ignition(h);await h.advance(delay);const house=h.house();
    const soundCount=h.sounds.length;h.stop();h.stop();await settle();await h.advance(10000);
    assert.equal(house.querySelector('.zg-toy-house-fire'),null);assert(!house.classList.contains('is-burning'));
    assert.equal(house.dataset.burnPhase,undefined);assert.equal(house.style.getPropertyValue('--burn-collapse'),'');
    assert.equal(h.host.children.length,0);assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);assert.equal(h.listeners.size,0);
    assert.equal(h.sounds.length,soundCount,'cancelled burn cannot play a delayed collapse');
  }
});

test('reduced motion resolves to the charred ruin without temporary fire or scheduled motion',async()=>{
  const h=burningBoard(true);h.burn();await settle();
  assert.equal(h.house().dataset.status,'ruined');assert.equal(h.house().dataset.burned,'true');
  assert.equal(h.byClass('zg-toy-house-fire'),null);assert.equal(h.sounds.filter(c=>c==='house-break').length,1);
  assert.equal(h.frames.size,0);h.stop();await settle();
});

test('outskirts fire uses sparse localized groups, tracks backdrop cropping and leaves the exit clear',async()=>{
  const h=harness(true,'wizard','ru',state=>{state.skipOpening=true;},false,'interception',false,false,null,{stageId:'outskirts'});
  const edge=h.byClass('zg-toy-burning-edge'),patches=edge.querySelectorAll('.zg-toy-edge-fire');
  assert.equal(patches.length,6);assert.equal(edge.querySelectorAll('.zg-toy-edge-flame').length,18);
  assert(patches.every(n=>parseFloat(n.style.left)>=88),'every fire is attached to the right-side scenery');
  assert(new Set(patches.map(n=>n.style.top)).size===patches.length,'there is no regular horizontal border row');
  assert(new Set(patches.map(n=>n.style.width)).size>=4,'sites have different sizes');
  const top=patches[0].style.top;h.setFieldSize(1800,900);
  assert.notEqual(patches[0].style.top,top,'fire follows the same image-space crop as its painted building');
  assert.equal(h.frames.size,0,'ambient fire uses only bounded compositor animations');
  h.stop();await settle();assert.equal(h.host.children.length,0);assert.equal(h.frames.size,0);
});

test('selecting hellfire preserves the scrolled skill strip and uses a compact hint',async()=>{
 const h=burningBoard(true),skills=h.byClass('zg-toy-stage-skills');skills.scrollLeft=85;h.action('burn').click();assert.equal(skills.scrollLeft,85);assert.equal(h.byClass('zg-toy-stage-hint').textContent,'Обери ціль для пекельного полум’я.');h.stop();await settle();
});

test('late scenes share one quiet fire bed with sparse bottom sparks and clean it up',async()=>{
 for(const stageId of ['meadow','approach','village','outskirts','finale']){
  const fireCalls=[];let stopped=0;
  const audio={play(){},unlock(){},setMuted(){},setFire(kinds){fireCalls.push(kinds);},stopEffects(){stopped++;}};
  const h=harness(true,'wizard','ru',s=>{s.skipOpening=true;},false,'interception',false,false,null,{stageId,audio});
  const expected=['village','outskirts','finale'].includes(stageId),glow=h.byClass('zg-toy-bottom-fire');
  assert.equal(!!glow,expected);
  if(glow){assert.equal(glow.querySelectorAll('.zg-toy-bottom-spark').length,8);assert.equal(glow.getAttribute('aria-hidden'),'true');}
  assert.equal(fireCalls.at(-1).includes('ordinary'),expected);
  assert.equal(h.frames.size,0,'no continuous JavaScript animation loop');
  h.stop();await settle();assert.equal(stopped,1);assert.equal(h.host.children.length,0);
 }
});
