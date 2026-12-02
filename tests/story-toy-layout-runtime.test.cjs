const {test}=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
const layout={version:1,opening:false,objects:[{id:'knight',kind:'knight',x:35,y:40,hp:7},{id:'wizard',kind:'wizard',x:85,y:40,hp:5},{id:'custom-resident',kind:'villager',x:29,y:60,hp:3},{id:'custom-house',kind:'house',x:45,y:30,hp:8,size:18},{id:'prop',kind:'decoration',x:60,y:60,size:12,blocking:false,image:'assets/stories/esteros/toy-houses-v1/house.png'}]};
test('board uses edited HP, houses and decoration; an opening without any spirits completes',async()=>{for(const opening of [false,true]){const h=harness(true,'knight','ru',null,false,'interception',false,true,null,{stageId:'meadow',layout:{...layout,opening}});await h.advance(20000);assert.match(h.token('knight').attributes['aria-label'],/7\/7/);assert.match(h.token('custom-resident').attributes['aria-label'],/3\/3/);assert.match(h.token('custom-house').attributes['aria-label'],/8\/8/);assert.equal(h.byClass('zg-toy-haystack').querySelector('img').src,layout.objects[4].image);assert.equal(h.action('move').disabled,false);h.stop();await settle();assert.equal(h.frames.size,0);}});

test('next board displays fully restored heroes and the knight stage health bonus',async()=>{
 const carry={stageId:'meadow',knightHp:2,knightMaxHp:7,wizardHp:3,wizardMaxHp:5,spirits:[],survivorIds:['custom-resident'],residents:[{id:'custom-resident',kind:'villager',hp:3,maxHp:3}],combatHope:2};
 const h=harness(false,'knight','ru',null,false,'interception',false,true,null,{stageId:'approach',layout,carry});
 await h.advance(20000);
 assert.match(h.token('knight').attributes['aria-label'],/8\/8/);
 assert.match(h.token('wizard').attributes['aria-label'],/5\/5/);
 assert.equal(h.host.all().filter(e=>e.dataset.kind==='minion'&&e.dataset.entity).length,0);
 h.stop();await settle();
});
