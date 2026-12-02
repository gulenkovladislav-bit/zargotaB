const test=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
function setup(reduced=false){return harness(reduced,'knight','ru',s=>{
 s.combatHope=6;s.skipOpening=true;s.meadow.openingPending=false;s.props=[];s.houses=[];delete s.arrivals;
 s.entities=s.entities.filter(e=>['knight','wizard','villager','minion'].includes(e.id));
 const get=id=>s.entities.find(e=>e.id===id);Object.assign(get('knight'),{x:25,y:25});Object.assign(get('wizard'),{x:85,y:80});Object.assign(get('villager'),{x:20,y:75});
 Object.assign(get('minion'),{x:50,y:50,hp:6,maxHp:6});s.entities.push({...get('minion'),id:'victim-2',y:42},{...get('minion'),id:'victim-3',y:58});
},false,'interception',false,false,null,{stageId:'village',upgrades:{knight:['bombard'],wizard:[]}});}
function fire(h){h.action('bombard').click();h.token('minion').click();}
test('catapult flies in from the left, shakes the entire field at contact and damages the area together',async()=>{
 const h=setup();fire(h);await settle();
 for(let i=0;i<100&&!h.byClass('zg-toy-catapult-stone');i++)await h.advance(16);
 const sprite=h.byClass('zg-toy-catapult-stone');assert(sprite);assert.match(sprite.src,/catapult-fireball\.png$/);assert.match(sprite.style.transform,/translate3d\(-/,'starts outside the left edge');
 assert(h.sounds.includes('catapult-flight'));assert(!h.sounds.includes('catapult-impact'));await h.advance(420);assert(!h.byClass('zg-toy-catapult-impact'));assert(!h.byClass('zg-toy-stage-field').classList.contains('is-catapult-shaking'));
 const ids=['minion','victim-2','victim-3'];for(const id of ids)assert.notEqual(h.token(id).querySelector('.zg-toy-token-health').dataset.breaking,'true');
 let impact=false;
 for(let i=0;i<100;i++){await h.advance(16);if(h.byClass('zg-toy-catapult-impact')){impact=true;break;}}
 assert(impact);assert.equal(h.byClass('zg-toy-catapult-stone'),null);assert(h.byClass('zg-toy-stage-field').classList.contains('is-catapult-shaking'));
 for(const id of ids)assert.equal(h.token(id).querySelector('.zg-toy-token-health').dataset.breaking,'true');
 assert.equal(h.sounds.filter(s=>s==='catapult-impact').length,1);
 await h.advance(2000);assert(!h.byClass('zg-toy-catapult-impact'));assert(!h.byClass('zg-toy-stage-field').classList.contains('is-catapult-shaking'));assert.equal(h.byClass('zg-toy-stage-field').style.transform,'');
 for(const id of ids)assert.equal(h.state.entities.find(e=>e.id===id).hp,3);
 h.stop();await settle();assert.equal(h.frames.size,0);
});
test('catapult cancellation during flight or impact and reduced motion leave no effects running',async()=>{
 for(const timing of ['flight','impact','reduced']){
  const h=setup(timing==='reduced');fire(h);await settle();
  if(timing==='flight')for(let i=0;i<100&&!h.byClass('zg-toy-catapult-stone');i++)await h.advance(16);
  if(timing==='impact')for(let i=0;i<180&&!h.byClass('zg-toy-catapult-impact');i++)await h.advance(16);
  if(timing==='reduced'){assert(!h.byClass('zg-toy-catapult-stone'));assert(!h.byClass('zg-toy-catapult-impact'));assert.equal(h.state.entities.find(e=>e.id==='minion').hp,3);}
  h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);assert.equal(h.byClass('zg-toy-catapult-stone'),null);assert.equal(h.byClass('zg-toy-catapult-impact'),null);
 }
});
