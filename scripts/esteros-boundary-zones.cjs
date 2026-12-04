// Explicit episode migration: ordinary editable blocking zones replace legacy walkable.
const fs=require('node:fs'),assert=require('node:assert/strict');
const area=p=>p.reduce((sum,a,i)=>{const b=p[(i+1)%p.length];return sum+a[0]*b[1]-b[0]*a[1];},0)/2;
function outsideZones(points,sceneId,settings={}){
 const p=points.map(v=>v.slice());
 assert(p.length>=3&&p.every(v=>v.length===2&&v.every(n=>Number.isFinite(n)&&n>=0&&n<=100)),'Invalid boundary');
 if(area(p)<0)p.reverse();
 const left=p.reduce((a,v,i)=>v[0]<p[a][0]?i:a,0),right=p.reduce((a,v,i)=>v[0]>p[a][0]?i:a,0);
 assert(left!==right,'Degenerate boundary');
 const chain=step=>{const out=[];for(let i=left;;i=(i+step+p.length)%p.length){out.push(p[i]);if(i===right)break;}return out;};
 return [0,100].map((edge,i)=>{
  const polygon=chain(i?-1:1).concat([[100,p[right][1]],[100,edge],[0,edge],[0,p[left][1]]]);
  const clean=polygon.filter((v,j)=>j===0||v[0]!==polygon[j-1][0]||v[1]!==polygon[j-1][1]);
  return {id:sceneId+'-terrain-block-'+(i+1),name:'Непроходимая местность · '+(i+1),nameUk:'Непрохідна місцевість · '+(i+1),enabled:true,blocked:true,occlusion:false,markerVisible:false,x:clean.reduce((a,v)=>a+v[0],0)/clean.length,y:clean.reduce((a,v)=>a+v[1],0)/clean.length,points:clean,...(settings.blockedMessage?{blockedMessage:settings.blockedMessage}:{}),...(settings.blockedMessageUk?{blockedMessageUk:settings.blockedMessageUk}:{})};
 });
}
function migrate(episode){
 const report=[];
 for(const record of episode.scenes||[]){
  const s=record.scene?.story;if(!s?.walkable?.length)continue;
  // Only the shore and three food locations authored for this episode.
  if(!['scene-mvctoydb','scene-esteros-food-backwater','scene-esteros-food-roots','scene-esteros-food-channel'].includes(record.id))continue;
  const zones=outsideZones(s.walkable,record.id,s);
  assert(!zones.some(z=>(s.zones||[]).some(old=>old.id===z.id)),'Existing migrated zone; inspect before replacing');
  s.zones=(s.zones||[]).concat(zones);delete s.walkable;
  report.push({sceneId:record.id,zones:zones.map(z=>z.id)});
 }
 const active=(episode.scenes||[]).find(r=>r.id===episode.activeSceneId);
 if(active&&report.some(r=>r.sceneId===active.id)){
  // Keep the editor's active copy in sync without replacing unrelated fields.
  assert.deepEqual(episode.scene.story.zones||[],active.scene.story.zones.slice(0,-2),'Active scene zones differ; inspect fresh state');
  episode.scene.story.zones=structuredClone(active.scene.story.zones);delete episode.scene.story.walkable;
 }
 return report;
}
if(require.main===module){const [input,output]=process.argv.slice(2);assert(input&&output,'Pass input and output paths');const data=JSON.parse(fs.readFileSync(input));const report=migrate(data.episode);fs.writeFileSync(output,JSON.stringify(data,null,2)+'\n');console.log(JSON.stringify(report,null,2));}
module.exports={outsideZones,migrate,area};
