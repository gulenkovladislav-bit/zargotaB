'use strict';
// Apply only the agreed grove approach to a fresh, guarded exchange snapshot.
const fs=require('node:fs');
function update(wrapper){
 const e=wrapper.episode,record=e.scenes.find(s=>s.id==='scene-esteros-route-whisper-wood');
 if(!record?.scene?.story?.dreadEncounter)throw Error('Grove encounter missing');
 record.scene.story.dreadEncounter.approach={enabled:true,durationSeconds:60,lookAccelerateAfter:10,lookAccelerateSeconds:12,maxSpeed:2.4,warningAt:[.28,.68],warningSeconds:6,warningNodeIds:['route-grove-warning-nearer','route-grove-warning-run']};
 const findLook=o=>{if(!o||typeof o!=='object')return;if(o.entryId==='route-grove-look'||o.dialogueId==='route-grove-look'||o.dialogue==='route-grove-look'){o.once=false;o.hideAfterUse=false;o.hideAfterInteraction=false;}Object.values(o).forEach(v=>{if(v&&typeof v==='object')Array.isArray(v)?v.forEach(findLook):findLook(v);});};findLook(record.scene);
 const base=e.nodes.find(n=>n.id==='route-grove-board');
 const warnings=[
  {id:'route-grove-warning-nearer',title:'Шёпотник · ближе',titleUk:'Шепітник · ближче',text:'Он был там, в глубине… А теперь ближе.',textUk:'Він був там, у глибині… А тепер ближче.',y:4000},
  {id:'route-grove-warning-run',title:'Шёпотник · уходи',titleUk:'Шепітник · тікай',text:'Он не остановится. Надо уходить. Сейчас.',textUk:'Він не зупиниться. Треба йти. Зараз.',y:4250}
 ];
 for(const line of warnings){const node={...base,...line,emotion:'worried',slides:[],links:[],x:1400};const i=e.nodes.findIndex(n=>n.id===line.id);if(i<0)e.nodes.push(node);else e.nodes[i]=node;}
 e.scene=e.scenes.find(s=>s.id===e.activeSceneId).scene;
 return wrapper;
}
if(require.main===module){const [input,output]=process.argv.slice(2);if(!input||!output)throw Error('input and output required');fs.writeFileSync(output,JSON.stringify(update(JSON.parse(fs.readFileSync(input))),null,2));}
module.exports={update};
