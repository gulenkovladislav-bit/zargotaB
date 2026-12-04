import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {createProject,createLayer,applyCommands} from '../src/model.mjs';

// Demonstration geometry, not world lore. Artwork came from the user's reference.
export async function createDemo(assets,artPath){
  const asset=await assets.import(await readFile(artPath),'woodland.webp');
  const geometry=JSON.parse(await readFile(path.join(path.dirname(artPath),'demo-geometry.json'),'utf8'));
  const water=createLayer('water','demo-water'),grass=createLayer('grass','demo-grass');
  water.params={...water.params,speed:.58,strength:.67,scale:.9,direction:88,foam:.12,surfaceDetail:.16};
  grass.params={...grass.params,speed:.50,strength:.61,gust:.48,direction:25};
  const waterRegions=geometry.waterRegions;
  const grassRegions=geometry.grassRegions;
  const rain=createLayer('rain','demo-rain');
  const snow=createLayer('snow','demo-snow');
  snow.enabled=false;
  return applyCommands(createProject(),[
    {type:'map.set',asset},
    {type:'project.rename',name:'Лесной брод',nameUk:'Лісовий брід'},
    {type:'layer.add',layer:water},{type:'layer.add',layer:grass},
    ...waterRegions.map(points=>({type:'mask.polygon',layerId:water.id,polygon:{points,mode:'add',feather:geometry.feather}})),
    ...grassRegions.map(points=>({type:'mask.polygon',layerId:grass.id,polygon:{points,mode:'add',feather:geometry.grassFeather}})),
    ...(geometry.protectedRocks||[]).map(points=>({type:'mask.polygon',layerId:water.id,polygon:{points,mode:'erase',feather:.0005}})),
    ...geometry.flows.map(points=>({type:'flow.add',layerId:water.id,flow:{points,strength:1}})),
    {type:'layer.add',layer:rain},{type:'layer.add',layer:snow}
  ]);
}
