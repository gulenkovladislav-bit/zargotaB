const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const e=JSON.parse(fs.readFileSync(process.argv[2]||'.story-exchange/working/esteros-route-branches-ready.json')).episode;
const w={ZargotaI18n:{getLocale:()=>locale}};let locale='ru';vm.runInNewContext(fs.readFileSync('story-travel-map.js','utf8'),{window:w});
const m=e.storyItems.find(i=>i.itemId==='esteros-mothers-map').travelMap;
const ids={shore:'scene-mvctoydb',roots:'scene-esteros-food-roots',backwater:'scene-esteros-food-backwater',channel:'scene-esteros-food-channel',reeds:'scene-esteros-route-reeds'};
function places(current,seen=[],flags={'food-planned':true}){
 return Array.from(w.ZargotaStoryTravelMap.destinations(m,e.scenes,flags,{currentSceneId:ids[current],visitedScenes:Object.fromEntries(seen.map(k=>[ids[k],true]))})).filter(d=>d.sceneId).map(d=>d.id).sort();
}
const base=['food-roots','food-shore'],branches=[...base,'food-backwater','food-channel','route-reeds'];
for(locale of ['ru','uk']){
 assert.deepEqual(places('shore',[],{}),[],'planning unlocks first travel destination');
 assert.deepEqual(places('shore'),base);
 assert.deepEqual(places('roots',['shore']),branches.slice().sort(),'all three branches at once');
 assert.deepEqual(places('backwater',['shore','roots']),[...branches,'route-quarantine'].sort());
 assert.deepEqual(places('channel',['shore','roots']),[...branches,'route-village-path'].sort(),'no food-success gate');
 assert.deepEqual(places('reeds',['shore','roots']),branches.slice().sort(),'grove needs path discovery');
 assert.deepEqual(places('reeds',['shore','roots'],{'food-planned':true,'route-grove-known':true}),[...branches,'danger-1'].sort());
 assert.deepEqual(places('shore',['shore','roots','backwater','channel','reeds'],{'food-planned':true,'route-grove-known':true}),[...branches,'danger-1','route-quarantine','route-village-path'].sort(),'unlocked branches survive returning');
}
for(const item of e.player.inventoryItems.filter(i=>i.itemId==='esteros-mothers-map'&&i.travelMap))assert.deepEqual(item.travelMap,m);
const nodes=new Map(e.nodes.map(n=>[n.id,n]));
assert.equal(nodes.get('route-reeds-net').effect,'route-grove-known');
const entry=nodes.get('esteros-map-danger-1').links.find(l=>l.to==='route-map-grove');assert.equal(entry.requires,'route-grove-known');
assert(nodes.get('route-map-grove').links.some(l=>l.sceneId==='scene-esteros-route-whisper-wood'));
assert(e.scenes.find(s=>s.id===ids.reeds).scene.tokens.some(t=>t.entryId==='route-reeds-net'&&t.visible!==false));
const old=JSON.parse(fs.readFileSync('.story-exchange/working/461c94f1-a50b-4edf-b23f-794a09f377a6.json')).episode;
for(const key of Object.keys(old).filter(k=>!['storyItems','player','nodes'].includes(k)))assert.deepEqual(e[key],old[key],`preserve ${key}`);
for(const n of old.nodes)if(n.id!=='route-map-village-path')assert.deepEqual(nodes.get(n.id),n);
console.log('PASS RU/UK: shore→roots→three branches, quarantine/channel gates, discovered grove, returns, unchanged scenes/quests/dialogues');
