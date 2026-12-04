'use strict';
// Apply to a fresh story-exchange working copy, then use its guarded apply command.
const fs=require('node:fs');
function fix(envelope){
 const p=envelope.episode;if(!p)throw new Error('Expected story-exchange envelope');
 const id='scene-esteros-route-whisper-wood';
 const scene=p.scenes?.find(s=>s.id===id)?.scene;
 if(!scene)throw new Error('Whisperer scene missing');
 const tokens=['worm-point-route-whisper-wood-1','worm-point-route-whisper-wood-2'];
 for(const tokenId of tokens){
  const token=scene.tokens?.find(t=>t.id===tokenId);
  if(!token||!p.nodes?.some(n=>n.id===token.entryId))throw new Error('Missing digging entry: '+tokenId);
  Object.assign(token,{visible:true,enabled:true,markerVisible:true,hideAfterInteraction:false});
 }
 const spots=p.minigames?.wormDig?.encounters?.filter(e=>e.sceneId===id)||[];
 if(spots.length!==2||!p.minigames.wormDig.enabled)throw new Error('Expected two enabled worm encounters');
 for(const spot of spots)spot.groveSearch=false;
 const reward=p.nodes.find(n=>n.id==='food-shell-grove-take');
 if(!reward)throw new Error('Shell reward missing');
 if(reward.resolveEvent?.type==='hope')delete reward.resolveEvent;
 if(p.activeSceneId===id&&p.scene){
  for(const tokenId of tokens){const target=p.scene.tokens?.find(t=>t.id===tokenId),source=scene.tokens.find(t=>t.id===tokenId);if(target)Object.assign(target,{visible:source.visible,enabled:source.enabled,markerVisible:true,hideAfterInteraction:false});}
 }
 return envelope;
}
module.exports=fix;
if(require.main===module){const file=process.argv[2];if(!file)throw new Error('Pass fresh exchange working JSON');const data=fix(JSON.parse(fs.readFileSync(file,'utf8')));fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');console.log('Prepared: two visible digging points, shell food retained, shell hope removed. Not applied to editor yet.');}
