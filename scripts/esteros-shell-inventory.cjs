'use strict';
// Apply only the shell pickup/action metadata to a fresh episode snapshot.
function patch(episode){
 const cfg=episode.minigames?.shellCrack;if(!cfg?.encounters?.length)throw Error('Shell encounters missing');
 cfg.collectBeforeCrack=true;
 episode.storyItems=episode.storyItems||[];
 for(const spot of cfg.encounters){
  spot.inventoryItemId=spot.inventoryItemId||spot.startNodeId+'-closed-item';
  const image=cfg.wholeImage||'assets/stories/esteros/shell-crack/whole.png';
  const item={itemId:spot.inventoryItemId,name:'Закрытая ракушка',nameUk:'Закрита мушля',description:'Тяжёлые створки плотно сомкнуты. Можно расколоть камнем.',descriptionUk:'Важкі стулки щільно зімкнуті. Можна розколоти каменем.',category:'story',stackable:false,image,inspectImage:image,inspectVolume:.09};
  const old=episode.storyItems.find(i=>i.itemId===item.itemId);if(old)Object.assign(old,item);else episode.storyItems.push(item);
  for(const node of episode.nodes||[])for(const link of node.links||[])if(link.to===spot.startNodeId){link.label='Забрать ракушку';link.labelUk='Забрати мушлю';}
 }
 return episode;
}
module.exports={patch};
if(require.main===module){const fs=require('node:fs'),file=process.argv[2];if(!file)throw Error('Pass a fresh exchange snapshot or episode export');const doc=JSON.parse(fs.readFileSync(file));patch(doc.episode||doc);fs.writeFileSync(file,JSON.stringify(doc,null,2)+'\n');}
