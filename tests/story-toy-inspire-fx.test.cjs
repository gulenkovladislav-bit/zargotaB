const test=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
function scene(reduced){return harness(reduced,'knight','ru',s=>{
 s.skipOpening=true;s.meadow.openingPending=false;s.combatHope=6;delete s.arrivals;
 const k=s.entities.find(e=>e.id==='knight');
 s.entities.push({id:'near-bow',kind:'archer',team:'knight',x:k.x+8,y:k.y,hp:2,maxHp:2,damage:1,status:'active',movesLeft:1,actionsLeft:1},{id:'near-spear',kind:'spearman',team:'knight',x:k.x+4,y:k.y+8,hp:3,maxHp:3,damage:2,status:'active',movesLeft:1,actionsLeft:1},{id:'far-bow',kind:'archer',team:'knight',x:95,y:95,hp:2,maxHp:2,damage:1,status:'active',movesLeft:1,actionsLeft:1});
},false,'interception',false,false,null,{stageId:'meadow',upgrades:{knight:['inspire'],wizard:[]}});}
test('inspiration has one horn, simultaneous recipient motes, textured standards and no idle frame loop',async()=>{
 const h=scene(false);assert.equal(h.action('inspire').querySelector('.zg-toy-cost-uses').textContent,'2/2');h.action('inspire').click();
 for(let i=0;i<100&&!h.byClass('zg-toy-inspire-wave');i++)await h.advance(25);
 assert(h.byClass('zg-toy-inspire-wave'));assert.equal(h.sounds.filter(s=>s==='inspire-horn').length,1);
 assert.equal(h.host.all().filter(e=>e.classList.contains('zg-toy-inspire-mote')).length,6);
 for(const id of ['knight','near-bow','near-spear']){const n=h.token(id);assert(n.classList.contains('is-inspired-cast'));assert(n.querySelector('.zg-toy-inspire-banner').querySelector('img').src.endsWith('/toy-inspire-v1/banner.png'));}
 assert.equal(h.token('far-bow').querySelector('.zg-toy-inspire-banner'),null);
 await h.advance(2400);assert.equal(h.byClass('zg-toy-inspire-wave'),null);assert.equal(h.byClass('zg-toy-inspire-mote'),null);assert.equal(h.frames.size,0);
 assert(h.token('near-bow').querySelector('.zg-toy-inspire-banner'));assert.equal(h.action('inspire').querySelector('.zg-toy-cost-uses').textContent,'1/2');assert(!h.token('near-bow').classList.contains('is-inspired-cast'));h.stop();await settle();assert.equal(h.timers.size,0);
});
test('inspiration respects reduced motion and closing during the cast',async()=>{
 const reduced=scene(true);reduced.action('inspire').click();await settle();assert(reduced.token('near-bow').querySelector('.zg-toy-inspire-banner'));assert.equal(reduced.byClass('zg-toy-inspire-wave'),null);assert.equal(reduced.sounds.filter(s=>s==='inspire-horn').length,1);reduced.stop();
 const h=scene(false);h.action('inspire').click();for(let i=0;i<100&&!h.byClass('zg-toy-inspire-wave');i++)await h.advance(25);h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);assert.equal(h.byClass('zg-toy-inspire-wave'),null);
});
