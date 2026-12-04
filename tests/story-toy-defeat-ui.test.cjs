const test=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
test('a fallen player hero hands off to the eclipse once, without accept/retry controls',async()=>{
 for(const role of ['knight','wizard']){
  const receipts=[];
  const h=harness(true,role,'ru',s=>{
   s.phase='ended';s.outcome={reason:role==='wizard'?'wizard-fallen':'overrun',knightFallen:role==='knight'};
   const hero=s.entities.find(e=>e.id===role);hero.hp=0;hero.status='fallen';
  },false,'interception',false,false,null,{onDefeat:r=>receipts.push(r)});
  await settle();assert.equal(receipts.length,1);assert.equal(receipts[0].role,role);
  assert.equal(h.byClass('zg-toy-stage-outcome'),null);assert.equal(h.result,null);
  await h.advance(5000);assert.equal(receipts.length,1);assert.equal(h.result,null);
  h.stop();await settle();assert.equal(h.frames.size,0);
 }
});
test('losing a resident or the opposing hero does not restart the player campaign',async()=>{
 const receipts=[];
 const h=harness(true,'wizard','ru',s=>{
  s.phase='ended';s.outcome={reason:'overrun',knightFallen:true};
  for(const id of ['knight','villager']){const e=s.entities.find(e=>e.id===id);e.hp=0;e.status='fallen';}
 },false,'interception',false,false,null,{onDefeat:r=>receipts.push(r)});
 await settle();assert.equal(receipts.length,0);assert(h.byClass('zg-toy-stage-outcome'));h.stop();await settle();
});
