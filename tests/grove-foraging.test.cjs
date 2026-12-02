'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const window={ZargotaMinigames:{register(){}}};
vm.runInNewContext(fs.readFileSync('story-worm-dig.js','utf8'),{window});
const {createGroveSearchState,strokeSearch,searchProgress,prepare,createState,scrape}=window.ZargotaWormDig;

const saved={};
const state=createGroveSearchState(saved);
assert.equal(state,saved,'the episode owns one live mutable state object');
assert.equal(state.phase,'brush');
for(let n=0;n<30;n++)assert.equal(strokeSearch(state,{x:.5,y:.5},{x:.5,y:.5}),false);
assert.equal(searchProgress(state)[0],0,'holding or clicking cannot brush');
assert.equal(strokeSearch(state,{x:NaN,y:.5},{x:.5,y:.5}),false);
assert.equal(strokeSearch(state,{x:.01,y:.01},{x:.1,y:.01}),false,'strokes away from the soil do not progress');

strokeSearch(state,{x:.2,y:.5},{x:.8,y:.5});
const stripProgress=searchProgress(state)[0];
for(let n=0;n<20;n++)strokeSearch(state,{x:.2,y:.5},{x:.8,y:.5});
assert.equal(searchProgress(state)[0],stripProgress,'one repeatedly brushed strip does not clear the whole patch');
assert.equal(state.phase,'brush');
const resumed=createGroveSearchState(JSON.parse(JSON.stringify(state)));
assert.equal(searchProgress(resumed)[0],stripProgress,'partial strokes survive save and reopen');
for(let y=.25;y<.8&&resumed.phase==='brush';y+=.045)strokeSearch(resumed,{x:.13,y},{x:.87,y});
assert.equal(resumed.phase,'dig');
assert.equal(strokeSearch(resumed,{x:.1,y:.5},{x:.9,y:.5}),false,'brushing cannot bypass the stick stage');

resumed.phase='sift';
function siftPatch(state,index){
 const p=state.patches[index];
 for(let y=p.y-.12;y<=p.y+.12;y+=.035)strokeSearch(state,{x:p.x-.17,y},{x:p.x+.17,y});
}
siftPatch(resumed,0);
assert.equal(searchProgress(resumed)[0],1);
assert.equal(resumed.phase,'sift','one sifted patch does not reveal the reward');
const siftResume=createGroveSearchState(JSON.parse(JSON.stringify(resumed)));
assert.equal(searchProgress(siftResume)[0],1,'completed patch survives reopening');
siftPatch(siftResume,1);
assert.equal(siftResume.phase,'sift');
siftPatch(siftResume,2);
assert.equal(siftResume.phase,'collect');
assert(searchProgress(siftResume).every(p=>p===1));
assert.equal(strokeSearch(siftResume,{x:.1,y:.5},{x:.9,y:.5}),false);

const corrupt=createGroveSearchState({phase:'finished',brush:[Infinity,-20,'oops'],patches:[{}]});
assert.equal(corrupt.phase,'brush');
assert(corrupt.brush.every(Number.isFinite));
assert.equal(corrupt.patches.length,3);

const run={flags:{},character:{inventoryItems:[]}},spot={startNodeId:'grove-dig',doneFlag:'grove-done'};
const cfg={groveSearch:true,groveSearchState:siftResume,findChance:20};
assert.equal(prepare(cfg,spot,run,()=>.9).outcome,'empty');
assert.equal(prepare(cfg,spot,run,()=>{throw Error('search rerolled reward');}).outcome,'empty');
assert.equal(run.flags['grove-done'],undefined,'sifting is not a reward/done flag');

const normal=createState({strokes:7});
scrape(normal,.5,.5,true,0);scrape(normal,.5,.2,true,200);
assert.equal(scrape(normal,.5,.5,true,260),true);
assert.equal(normal.strokes,1,'normal digging intent still works');
console.log('PASS: spatial brushing, three sifted patches, interrupted progress, stable outcome and normal digging');
