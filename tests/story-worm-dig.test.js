'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const window={ZargotaMinigames:{register(){}}};
vm.runInNewContext(fs.readFileSync('story-worm-dig.js','utf8'),{window});
const {prepare,createState,scrape}=window.ZargotaWormDig;
const cfg={toolItemId:'stick',findChance:20},spot={startNodeId:'dig',doneFlag:'dug'};
let rolls=0,run={character:{inventoryItems:[]},flags:{}};
assert.equal(prepare(cfg,spot,run,()=>{rolls++;return .1;}).status,'no-tool');assert.equal(rolls,0);
run.character.inventoryItems.push({itemId:'stick',qty:1});
assert.equal(prepare(cfg,spot,run,()=>{rolls++;return .199;}).outcome,'found');
assert.equal(prepare(cfg,spot,JSON.parse(JSON.stringify(run)),()=>{throw Error('reroll');}).outcome,'found');
run={character:{inventoryItems:[{itemId:'stick',qty:1}]},flags:{}};
assert.equal(prepare(cfg,spot,run,()=>.2).outcome,'empty');
assert.equal(prepare(cfg,spot,run,()=>{throw Error('false roll lost');}).outcome,'empty');
assert.equal(prepare({...cfg,findChance:100},{...spot,doneFlag:'other'},run,()=>.999).outcome,'found');
assert.equal(prepare({...cfg,findChance:0},{...spot,doneFlag:'zero'},run,()=>0).outcome,'empty');
run.flags.dug=true;assert.equal(prepare(cfg,spot,run).status,'done');
const s=createState({strokes:3});
for(let i=0;i<60;i++)scrape(s,i%2?.3:.7,.5,false,i*100);
assert.equal(s.strokes,0,'hover cannot dig');
for(let i=0;i<20;i++){scrape(s,.5,.5,true,i*100);scrape(s,.5,.5,false,i*100+1);}
assert.equal(s.strokes,0,'clicks cannot dig');
for(let i=0;i<50;i++)scrape(s,.9,.95,true,i*100);
assert.equal(s.strokes,0,'outside earth target');
// A powered backswing/reversal counts once; dragging slowly or holding does not.
function swing(state,start,slow=false){
 scrape(state,.5,.5,false,start);scrape(state,.5,.5,true,start);
 scrape(state,.5,.2,true,start+200);
 return scrape(state,.5,.5,true,start+(slow?1800:260));
}
assert.equal(swing(s,6000,true),false,'slow return is not an impact');
for(let i=0;i<3;i++)assert.equal(swing(s,9000+i*1000),true);
assert.equal(s.strokes,3);
for(let i=0;i<30;i++)scrape(s,.5,.5,true,12000+i*30);
assert.equal(s.strokes,3,'holding still cannot repeat');
s.complete=true;assert.equal(scrape(s,.4,.5,true,99999),false);
const e=JSON.parse(fs.readFileSync(process.argv[2]||'output/esteros-worm-dig-v1/episode.json')).episode;
const before=JSON.parse(fs.readFileSync('output/esteros-route-v1/episode.json')).episode;
assert.equal(e.minigames.wormDig.encounters.length,16);
assert.equal(new Set(e.nodes.map(n=>n.id)).size,e.nodes.length);
for(const old of before.nodes)assert.deepEqual(e.nodes.find(n=>n.id===old.id),old);
for(const old of before.scenes){const now=structuredClone(e.scenes.find(s=>s.id===old.id));now.scene.tokens=now.scene.tokens.filter(t=>old.scene.tokens.some(o=>o.id===t.id));assert.deepEqual(now,old);}
for(const n of e.nodes.filter(n=>n.id.startsWith('worm-'))){assert(n.text&&n.textUk);assert(!n.resolveEvent);for(const l of n.links){assert(l.label&&l.labelUk);assert(e.nodes.some(n=>n.id===l.to));}}
for(const item of e.storyItems.filter(i=>['esteros-digging-stick','esteros-food-worms'].includes(i.itemId))){assert(item.nameUk&&item.descriptionUk&&item.inspectTextUk);assert(fs.existsSync(item.image));assert(fs.existsSync(item.inspectSound));}
for(const spot of e.minigames.wormDig.encounters){for(const field of ['startNodeId','foundNodeId','emptyNodeId','abortNodeId','noToolNodeId','repeatNodeId'])assert(e.nodes.some(n=>n.id===spot[field]));assert(e.quests[0].dialogueIds.includes(spot.foundNodeId));}
console.log('PASS: tool gate, fixed independent rolls including failure, save/resume, held dragging, completion, preservation, bilingual links and assets');
// Every authored digging point has a route from the existing player spawn,
// using the same segment collision test as walking (not only point containment).
vm.runInNewContext(fs.readFileSync('story-environment.js','utf8'),{window});
const blocked=window.ZargotaStoryEnvironment.blockedZone;
for(const r of e.scenes){
 const points=r.scene.tokens.filter(t=>t.id.startsWith('worm-point-'));if(!points.length)continue;
 const st=r.scene.story||{},hero=r.scene.tokens.find(t=>t.id===e.heroTokenId),start={x:st.spawnX??hero.x,y:st.spawnY??hero.y},zones=st.zones||[],queue=[start],seen=new Set();
 for(let i=0;i<queue.length;i++){
  const p=queue[i];for(const [dx,dy] of [[2,0],[-2,0],[0,2],[0,-2],[2,2],[-2,2],[2,-2],[-2,-2]]){
   const q={x:p.x+dx,y:p.y+dy},key=q.x.toFixed(4)+','+q.y.toFixed(4);
   if(q.x<0||q.x>100||q.y<0||q.y>100||seen.has(key)||blocked(zones,p,q,{}))continue;
   seen.add(key);queue.push(q);
  }
 }
 for(const p of points)assert(queue.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<3&&!blocked(zones,q,p,{})),'unreachable digging point '+p.id);
}
console.log('PASS: every digging point and the tool reachable with original scene collision polygons');
const {framesFor,stageIndex}=window.ZargotaWormDig;
const stages=framesFor();
assert.equal(stages.length,8);
assert.deepEqual(framesFor({image:'assets/stories/esteros/root-pull/soil-closeup-v1.png'}),stages);
assert.equal(framesFor({image:'custom.png'})[0],'custom.png','custom artwork is preserved');
assert.equal(framesFor({stageImages:['a.png','b.png']}).length,2);
for(const frame of stages){const png=fs.readFileSync(frame);assert.equal(png.readUInt32BE(16),1672);assert.equal(png.readUInt32BE(20),941);}
for(let needed=3;needed<=20;needed++){
 let previous=-1;
 for(let stroke=0;stroke<=needed;stroke++){
  const index=stageIndex(stroke,needed,stages.length);assert(index>=previous,'stages never reverse');previous=index;
  if(stroke===0)assert.equal(index,0,'undisturbed earth before input');
  if(needed===7)assert.equal(index,stroke,'one stage per completed scrape');
 }
 assert.equal(previous,7,'final hole is always the last stage');
}
console.log('PASS: eight matching frames, undisturbed start, monotonic progress, custom artwork preserved');

const earth=window.ZargotaWormDig.createSoil();
window.ZargotaWormDig.digSoil(earth,.5,.5,1);
assert(earth.progress>0&&earth.progress<1);
assert.equal(earth.depth[0],0,'untouched ground stays intact');
const snapshot=earth.depth.slice();
for(let i=0;i<16;i++)window.ZargotaWormDig.digSoil(earth,.5,.5,i);
assert.equal(earth.progress,4);
assert(earth.depth.every((depth,i)=>depth>=snapshot[i]),'excavation never regrows');
assert.equal(earth.depth[0],0);
console.log('PASS: local progressive soil depth, intact surroundings, no regrowth');

// Compare complete excavations with the previous effort at identical locations.
for(const needed of [3,7,12,20]){
 const settings=createState({strokes:needed}),oldForce=4/Math.max(9,needed*1.65);
 function count(force){const soil=window.ZargotaWormDig.createSoil();for(let i=1;i<=100;i++)if(window.ZargotaWormDig.digSoil(soil,.5,.5,i,force))return i;throw Error('dig never completed');}
 const previous=count(oldForce),current=count(settings.soilForce);
 assert(Math.abs(current-previous*.6)<=1,'40% less digging, allowing one indivisible strike');
 assert(current<previous);
 if(needed===7)assert.equal(current,7,'default excavation completes in seven centered hits');
 console.log('Effort '+needed+': '+previous+' -> '+current+' hits');
}
