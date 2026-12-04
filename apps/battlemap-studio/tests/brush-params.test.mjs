import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {applyCommands, createProject, validateProject} from '../src/model.mjs';
import {brushProfiles, profileFor} from '../src/brush-profiles.mjs';

const scene=applyCommands(createProject(),[{type:'map.set',asset:{id:'source',mime:'image/png',name:'scan',width:360,height:520,src:'/media/source'}},
  ...['water','grass','rain','snow','light','fog'].map(type=>({type:'layer.add',layer:{id:type,type}}))]);
const patch=(id,params)=>({type:'layer.update',id,patch:{params}});
test('readable material profiles round-trip and reject assignments to the wrong material',()=>{
  for(const [material,profiles] of Object.entries(brushProfiles)){
    assert.equal(profileFor(scene.layers.find(l=>l.type===material)),profiles[0]);
    for(const profile of profiles){
      const after=applyCommands(scene,[patch(material,{profile})]);
      assert.equal(profileFor(validateProject(structuredClone(after)).layers.find(l=>l.type===material)),profile);
    }
  }
  for(const [material,params] of [['grass',{profile:'sea'}],['water',{profile:'missing'}],['rain',{profile:'moonlight'}],['light',{profile:'meadow'}],['snow',{bankWidth:1}],['water',{impact:.9}],['grass',{bankWidth:0}],['rain',{impact:-.01}]]){
    assert.throws(()=>applyCommands(scene,[patch(material,params)]),{code:'INVALID_VALUE'});
  }
  const tuned=applyCommands(scene,[patch('rain',{impact:0}),patch('water',{bankWidth:0})]);
  assert.equal(tuned.layers[2].params.impact,0);assert.equal(tuned.layers[0].params.bankWidth,0);
});
test('the automation schema accepts every material profile available in the editor',async()=>{
  const schema=JSON.parse(await readFile(new URL('../docs/project.schema.json',import.meta.url),'utf8'));
  for(const field of ['params','paramsPatch']){
    const allowed=schema.$defs[field].properties.profile.enum;
    for(const profile of Object.values(brushProfiles).flat())assert.ok(allowed.includes(profile),profile);
  }
  for(const field of ['layer','layerInput']){
    for(const [type,profiles] of Object.entries(brushProfiles)){
      const rule=schema.$defs[field].allOf.find(entry=>entry.if.properties.type.enum.includes(type));
      assert.deepEqual(rule.then.properties.params.properties.profile.enum,profiles);
    }
  }
});
test('fog markers use normalized artwork coordinates and survive export',()=>{
  const after=applyCommands(scene,[patch('fog',{profile:'concealment',zoneAnchor:[.3,.92]})]);
  assert.deepEqual(validateProject(JSON.parse(JSON.stringify(after))).layers.at(-1).params.zoneAnchor,[.3,.92]);
  for(const bad of [[-.1,.2],[.3,1.01]])
    assert.throws(()=>applyCommands(scene,[patch('fog',{zoneAnchor:bad})]),{code:'INVALID_VALUE'});
  for(const bad of [[.2],null])
    assert.throws(()=>applyCommands(scene,[patch('fog',{zoneAnchor:bad})]),{code:'LIMIT_EXCEEDED'});
  assert.throws(()=>applyCommands(scene,[patch('water',{zoneAnchor:[.2,.4]})]),{code:'INVALID_VALUE'});
});
test('an individual fog bank can opt into coastal rendering and revert to standard',()=>{
  const local=applyCommands(scene,[patch('fog',{profile:'concealment',fogStyle:'sea-bank'})]);
  const restored=validateProject(JSON.parse(JSON.stringify(local)));
  assert.equal(restored.layers.at(-1).params.fogStyle,'sea-bank');
  assert.equal(applyCommands(restored,[patch('fog',{fogStyle:'standard'})]).layers.at(-1).params.fogStyle,'standard');
  assert.equal(scene.layers.at(-1).params.fogStyle,undefined);
  for (const [layer,style] of [['water','sea-bank'],['fog','typo']])
    assert.throws(()=>applyCommands(scene,[patch(layer,{fogStyle:style})]),{code:'INVALID_VALUE'});
});
test('rocky shore rendering travels with the water layer',()=>{
  const edited=applyCommands(scene,[patch('water',{profile:'shore',shoreStyle:'rocky'})]);
  assert.equal(validateProject(JSON.parse(JSON.stringify(edited))).layers[0].params.shoreStyle,'rocky');
  assert.equal(applyCommands(edited,[patch('water',{shoreStyle:'standard'})]).layers[0].params.shoreStyle,'standard');
  for(const [id,style] of [['water','bad'],['fog','rocky']])
    assert.throws(()=>applyCommands(scene,[patch(id,{shoreStyle:style})]),{code:'INVALID_VALUE'});
});
test('generated fills and one-sided strokes respect mask order and old saves',()=>{
  const fill={mode:'add',seed:[.2,.4],tolerance:.25};
  const stroke={mode:'add',side:'right',points:[[.3,.3],[.5,.6]],softness:.4,radius:.04};
  const after=applyCommands(scene,[{type:'mask.fill',layerId:'water',fill},{type:'mask.stroke',layerId:'water',stroke},
    {type:'mask.fill',layerId:'water',fill:{...fill,mode:'erase',seed:[.3,.3]}}]);
  assert.deepEqual(after.layers[0].mask.fills.map(f=>f.order),[0,2]);assert.equal(after.layers[0].mask.strokes[0].order,1);
  const clear=applyCommands(after,[{type:'mask.clear',layerId:'water'}]);
  assert.deepEqual(clear.layers[0].mask,scene.layers[0].mask);
  assert.throws(()=>applyCommands(scene,[{type:'mask.fill',layerId:'water',fill:{...fill,tolerance:2}}]),{code:'INVALID_VALUE'});
  assert.throws(()=>applyCommands(scene,[{type:'mask.stroke',layerId:'water',stroke:{...stroke,points:[[.1,.2],[.1,.2]]}}]),{code:'INVALID_VALUE'});
});
