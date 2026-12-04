const test=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
test('resident selects the new card and house, becomes its occupant, then exits after the round',async()=>{
  const h=harness(true,'knight','uk',s=>{Object.assign(s.entities.find(e=>e.id==='villager'),{x:33,y:23});Object.assign(s.entities.find(e=>e.id==='other'),{x:33,y:77});},false,'interception',true);
  assert(h.token('house-north'));h.token('villager').click();assert(h.action('enter'));
  h.action('enter').click();h.token('house-north').click();await settle();
  assert.equal(h.state.entities.find(e=>e.id==='villager').houseId,'house-north');
  assert(h.token('villager').classList.contains('is-in-house'));assert(h.action('leave').disabled);
  h.byClass('zg-toy-stage-end-turn').click();await settle();
  h.token('villager').click();assert(!h.action('leave').disabled);h.action('leave').click();await settle();
  assert.equal(h.state.entities.find(e=>e.id==='villager').houseId,null);
  h.stop();await settle();assert.equal(h.frames.size,0);
});
test('spirit strike uses house target, damages hearts, collapses art, and releases occupant',async()=>{
  const h=harness(true,'wizard','ru',s=>{
    const home=s.houses[0];home.hp=1;
    Object.assign(s.entities.find(e=>e.id==='villager'),{houseId:home.id,x:home.x,y:home.y});
    Object.assign(s.entities.find(e=>e.id==='minion'),{x:44,y:20});
  },false,'interception',true);
  await settle();h.token('minion').click();assert(h.action('strike'));h.action('strike').click();
  h.token('house-north').click();await settle();
  assert.equal(h.state.houses[0].status,'ruined');assert.equal(h.token('house-north').dataset.status,'ruined');
  assert.equal(h.token('villager').classList.contains('is-in-house'),false);assert(h.sounds.includes('house-break'));
  assert(h.sounds.includes('strike'));h.stop();await settle();assert.equal(h.frames.size,0);
});
test('house can be inspected without gaining skills, including unlimited practice',async()=>{
  const h=harness(true,'wizard','ru',null,true,'interception',true);await settle();h.token('house-south').click();
  assert.match(h.byClass('zg-toy-stage-hint').textContent,/Один житель/);assert(!h.action('move'));assert(!h.action('strike'));
  h.stop();await settle();
});
test('animated destruction finishes, plays one collapse cue and releases all scheduled motion on close',async()=>{
  const h=harness(false,'wizard','uk',s=>{s.houses[0].hp=1;Object.assign(s.entities.find(e=>e.id==='minion'),{x:44,y:20});},false,'interception',true);
  await h.advance(4000);h.token('minion').click();h.action('strike').click();h.token('house-north').click();
  await h.advance(5000);assert.equal(h.token('house-north').dataset.status,'ruined');assert.equal(h.sounds.filter(s=>s==='house-break').length,1);
  assert(!h.byClass('zg-toy-stage').classList.contains('is-busy'));h.stop();await settle();assert.equal(h.frames.size,0);
});
test('entry badge and card appear only for a nearby eligible resident; one click enters the house',async()=>{
  const h=harness(true,'knight','uk',s=>{Object.assign(s.entities.find(e=>e.id==='villager'),{x:33,y:23});Object.assign(s.entities.find(e=>e.id==='other'),{x:33,y:77});},false,'interception',true);
  const badges=()=>h.host.querySelectorAll('.zg-toy-house-enter').filter(n=>!n.hidden);
  assert.equal(badges().length,0,'knight does not see resident interactions');
  h.token('mother').click();assert.equal(badges().length,0);assert(!h.action('enter'),'distant resident has no enter card');
  h.token('villager').click();assert.equal(badges().length,1);assert.match(h.action('enter').querySelector('img').src,/enter\.png$/);
  assert.equal(badges()[0].dataset.house,'house-north');badges()[0].click();await settle();
  assert.equal(h.state.entities.find(e=>e.id==='villager').houseId,'house-north');assert.equal(badges().length,0);
  h.token('other').click();assert.equal(badges().length,1,'other empty house remains available');
  h.action('hide').click();await settle();assert.equal(badges().length,0,'spent action cannot display an entry affordance');
  h.stop();await settle();
});
test('occupied and destroyed houses never offer entry; ruins use a separate preloaded texture',async()=>{
  for(const status of ['active','ruined']){
    const h=harness(true,'knight','ru',s=>{
      s.houses[0].status=status;
      if(status==='active')Object.assign(s.entities.find(e=>e.id==='mother'),{houseId:'house-north',x:37,y:20});
    },false,'interception',true);
    h.token('villager').click();assert(!h.action('enter'));assert(h.host.querySelectorAll('.zg-toy-house-enter').every(n=>n.hidden));
    assert.match(h.token('house-north').querySelector('.zg-toy-house-ruin').src,/house-ruined\.png$/);
    h.stop();await settle();
  }
});
test('clicking a distant house in move mode approaches it rather than silently rejecting entry',async()=>{
  const h=harness(true,'knight','uk',null,true,'interception',true);await settle();
  h.token('villager').click();assert(!h.action('enter'));h.action('move').click();h.token('house-north').click();await settle();
  const resident=h.state.entities.find(e=>e.id==='villager');assert(!resident.houseId);assert.notEqual(resident.x,31);
  assert(h.action('enter'));assert(h.host.querySelectorAll('.zg-toy-house-enter').some(n=>!n.hidden));
  h.stop();await settle();
});
test('covered exit keeps move enabled with a zero-action cost and a visible short-step hint in both locales',async()=>{
 for(const lang of ['ru','uk']){
  const h=harness(true,'knight',lang,s=>{
   const home=s.houses[0];Object.assign(s.entities.find(e=>e.id==='villager'),{houseId:home.id,x:home.x,y:home.y});
   Object.assign(s.entities.find(e=>e.id==='knight'),{x:28,y:23});
   s.entities=s.entities.filter(e=>e.kind!=='minion');Object.assign(s.entities.find(e=>e.id==='wizard'),{x:88,y:80});
  },false,'interception',true);
  h.token('villager').click();h.action('leave').click();await settle();
  assert(h.state.entities.find(e=>e.id==='villager').houseExitStep);assert(!h.action('move').disabled);
  assert.equal(h.action('move').querySelector('.zg-toy-cost-ap').textContent,'◆ 0');
  assert.match(h.byClass('zg-toy-stage-hint').textContent,lang==='ru'?/бесплатный шаг/:/безкоштовний крок/);
  assert(h.action('hide').disabled);h.stop();await settle();assert.equal(h.frames.size,0);
 }
});
