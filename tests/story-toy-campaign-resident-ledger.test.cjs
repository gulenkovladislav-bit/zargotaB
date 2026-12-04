const test=require('node:test'),assert=require('node:assert/strict');
require('../story-toy-battle-core.js');require('../story-toy-layouts.js');
const core=globalThis.ZargotaToyBattleCore;
const layout=(count,inheritResidents)=>({version:1,opening:false,inheritResidents,inheritSpirits:true,objects:[
 {id:'knight',kind:'knight',x:20,y:50},{id:'wizard',kind:'wizard',x:85,y:50},
 ...Array.from({length:count},(_,i)=>({id:'local-'+i,kind:'villager',x:35+i*10,y:30}))
]});
const create=(stageId,count,inheritResidents,carry)=>core.create('knight',1,false,1.6,'interception',{stageId,layout:layout(count,inheritResidents),carry});
function resolve(state,statuses){
 const residents=state.entities.filter(e=>e.team==='civilian');assert.equal(residents.length,statuses.length);
 residents.forEach((e,i)=>{e.status=statuses[i];if(e.status==='fallen')e.hp=0;});
 state.rescued=statuses.filter(s=>s==='escaped').length;state.lost=statuses.filter(s=>s==='fallen').length;
 return core.campaignCarry(state);
}
test('fresh groups bank escaped and stranded residents once while inherited groups stay uncounted',()=>{
 const meadow=create('meadow',5,false);
 assert.equal(meadow.previousEscaped,0);assert.equal(meadow.previousStranded,0);
 const first=resolve(meadow,['escaped','escaped','active','fallen','fallen']);
 assert.equal(first.escaped,2);assert.equal(first.remaining,1);assert.equal(first.survivorIds.length,3);
 const approach=create('approach',3,false,first);
 assert.equal(approach.previousEscaped,2);assert.equal(approach.previousStranded,1);assert.equal(approach.originalTotal,8);
 assert.equal(approach.rescued,0);assert.equal(approach.previousLost,2);
 const second=resolve(approach,['escaped','active','active']),village=create('village',3,true,second);
 assert.equal(village.previousEscaped,2,'inherited escape is not banked');assert.equal(village.previousStranded,1);
 assert.equal(village.originalTotal,8);assert.equal(village.rescued,0);
 const third=resolve(village,['escaped','escaped','fallen']),outskirts=create('outskirts',2,false,third);
 assert.equal(outskirts.previousEscaped,4);assert.equal(outskirts.previousStranded,1);assert.equal(outskirts.originalTotal,10);
 const last=resolve(outskirts,['escaped','fallen']);
 assert.equal(last.previousEscaped+last.escaped,5);assert.equal(last.lost,4);assert.equal(last.previousStranded+last.remaining,1);
 assert.equal(last.previousEscaped+last.escaped+last.lost+last.previousStranded+last.remaining,last.originalTotal);
});
test('legacy carry defaults banks to zero and keeps current escapes separate',()=>{
 const carry={survivorIds:['mother'],knightHp:2,wizardHp:3,combatHope:1,lost:1};
 const state=core.create('knight',1,false,1.6,'interception',{stageId:'village',carry});
 assert.equal(state.previousEscaped,0);assert.equal(state.previousStranded,0);
 const next=resolve(state,['escaped']);assert.equal(next.escaped,1);assert.equal(next.remaining,0);
 assert.equal(next.previousEscaped,0);assert.equal(next.previousStranded,0);
});
