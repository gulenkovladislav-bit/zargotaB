const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {migrate,outsideZones,area}=require('../scripts/esteros-boundary-zones.cjs');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync('story-environment.js','utf8'),ctx);const api=ctx.window.ZargotaStoryEnvironment;
const source=JSON.parse(fs.readFileSync(process.env.EPISODE_FILE||'story-content/esteros/episode-1-food-search-v1.json')).episode;
if(!process.env.EPISODE_FILE){const boundaries={"scene-mvctoydb": [[21, 46], [30, 42], [43, 45], [56, 48], [67, 49], [76, 57], [75, 70], [62, 77], [57, 94], [43, 94], [42, 78], [28, 69], [19, 57]], "scene-esteros-food-backwater": [[45, 97], [55, 97], [64, 78], [71, 62], [80, 42], [85, 27], [77, 25], [70, 41], [60, 56], [45, 61], [35, 58], [28, 64], [41, 81]], "scene-esteros-food-roots": [[46, 97], [55, 97], [63, 79], [79, 65], [78, 54], [64, 43], [48, 35], [27, 34], [21, 49], [28, 65], [42, 78]], "scene-esteros-food-channel": [[44, 97], [56, 97], [66, 76], [73, 63], [71, 53], [59, 46], [43, 30], [31, 26], [23, 35], [23, 53], [36, 72]]};for(const r of source.scenes){if(!boundaries[r.id])continue;r.scene.story.walkable=boundaries[r.id];r.scene.story.zones=(r.scene.story.zones||[]).filter(z=>!z.id.startsWith(r.id+'-terrain-block-'));}source.scene=structuredClone(source.scenes.find(r=>r.id===source.activeSceneId).scene);}
const output=structuredClone(source),report=migrate(output);assert.equal(report.length,4);
for(const item of report){
 const old=source.scenes.find(r=>r.id===item.sceneId),now=output.scenes.find(r=>r.id===item.sceneId),poly=old.scene.story.walkable;
 const added=now.scene.story.zones.slice(-2);
 assert(Math.abs(added.reduce((n,z)=>n+Math.abs(area(z.points)),0)+Math.abs(area(poly))-10000)<1e-7);
 for(let x=.173;x<100;x+=1.07)for(let y=.239;y<100;y+=1.13){
  const p={x,y},inside=api.contains({points:poly},p),count=added.filter(z=>api.contains(z,p)).length;
  assert.equal(count,inside?0:1,item.sceneId+' '+x+','+y);
 }
 const from={x:old.scene.story.spawnX,y:old.scene.story.spawnY};
 assert(api.contains({points:poly},from));
 for(let x=1.137;x<100;x+=7.1)for(let y=1.243;y<100;y+=7.3){
  const to={x,y};let legacyBlocked=false;
  for(let t=0;t<=1000;t++){if(!api.contains({points:poly},{x:from.x+(to.x-from.x)*t/1000,y:from.y+(to.y-from.y)*t/1000})){legacyBlocked=true;break;}}
  assert.equal(!!api.blockedZone(added,from,to,{}),legacyBlocked,'movement '+item.sceneId);
 }
 const stripped=structuredClone(now);stripped.scene.story.zones=stripped.scene.story.zones.slice(0,-2);stripped.scene.story.walkable=poly;
 assert.deepEqual(stripped,old,'no scene data beyond boundary changes');
}
assert.deepEqual(migrate(output),[],'idempotent');
assert.deepEqual(output.nodes,source.nodes);assert.deepEqual(output.storyItems,source.storyItems);
const fixture=structuredClone(source);fixture.scenes[0].scene.story.zones.push({id:'author-zone',blocked:true,points:[[1,1],[2,1],[2,2]]});fixture.scene=structuredClone(fixture.scenes[0].scene);migrate(fixture);assert(fixture.scenes[0].scene.story.zones.some(z=>z.id==='author-zone'));
assert.throws(()=>outsideZones([[0,0],[101,5],[5,9]],'bad'));
console.log('PASS: four locations, exact complement areas, 33000+ points, movement paths, preserved author data/zones, idempotence.');
