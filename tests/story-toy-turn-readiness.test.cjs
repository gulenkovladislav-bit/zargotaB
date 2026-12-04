const test=require('node:test'),assert=require('node:assert/strict');
require('../story-toy-battle-core.js');require('../story-toy-turn-readiness.js');
const core=globalThis.ZargotaToyBattleCore,ready=state=>globalThis.ZargotaToyTurnReadiness.ready(state,core);
function scene(){
 const s=core.create('wizard',3,false,1.6,'interception');s.props=[];s.houses=[];s.deployment=null;s.meadow=null;s.phase='player';
 s.entities=s.entities.filter(e=>['wizard','knight'].includes(e.kind)||e.kind==='minion');
 s.entities.forEach((e,i)=>{e.x=20+i*20;e.y=50;e.movesLeft=0;e.actionsLeft=0;e.reactionReady=false;});
 return s;
}
test('wizard reminder includes a spent wizard’s still-mobile spirit and excludes enemy',()=>{
 const s=scene(),spirit=s.entities.find(e=>e.kind==='minion');spirit.movesLeft=1;
 const result=ready(s);assert.deepEqual(result,[{id:spirit.id,actions:['move']}]);
});
test('passive interception without an active target does not nag at end turn',()=>{
 const s=scene(),spirit=s.entities.find(e=>e.kind==='minion');spirit.reactionReady=true;spirit.actionsLeft=1;spirit.x=90;
 assert.deepEqual(ready(s),[]);
});
test('strike counts when a real reachable target is available',()=>{
 const s=scene(),spirit=s.entities.find(e=>e.kind==='minion');spirit.reactionReady=true;spirit.actionsLeft=1;spirit.x=60;
 s.entities.push({id:'resident',kind:'villager',team:'civilian',x:65,y:50,status:'active',hp:1,maxHp:1});
 assert.deepEqual(ready(s),[{id:spirit.id,actions:['strike']}]);
});
test('practice, ended rounds, fallen units and newly summoned waiting spirits are excluded',()=>{
 const s=scene(),spirit=s.entities.find(e=>e.kind==='minion');spirit.movesLeft=1;spirit.status='fallen';assert.deepEqual(ready(s),[]);
 spirit.status='active';s.practice=true;assert.deepEqual(ready(s),[]);s.practice=false;s.phase='ended';assert.deepEqual(ready(s),[]);
 s.phase='player';spirit.movesLeft=0;assert.deepEqual(ready(s),[]);
});
test('second dark-thread cast remains actionable after the normal ability was spent',()=>{
 const s=scene(),wizard=s.entities.find(e=>e.kind==='wizard');s.upgrades={wizard:['doublecast'],knight:[]};wizard.castsThisTurn=1;
 s.entities.push({id:'resident',kind:'villager',team:'civilian',x:25,y:50,status:'active',hp:1,maxHp:1});
 assert(ready(s).find(e=>e.id===wizard.id)?.actions.includes('cast'));
});
