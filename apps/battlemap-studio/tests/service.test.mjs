import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,stat} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createService} from '../desktop/service.mjs';
import {inspectImage} from '../desktop/assets.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
async function fixture(t){const dataDir=await mkdtemp(path.join(os.tmpdir(),'zg-battlemap-service-'));const service=await createService({dataDir,staticDir:root});t.after(()=>service.close());const request=async(route,body,token=service.token)=>{const response=await fetch(service.baseUrl+route,{method:body===undefined?'GET':'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});return {status:response.status,body:await response.json()};};return {service,request,dataDir};}

test('authenticated preview/apply persists once, with conflict detection and idempotent receipt',async t=>{
  const {service,request,dataDir}=await fixture(t);
  assert.equal((await request('/api/state',undefined,'bad')).status,401);
  const base=service.read().project.revision;
  const candidate=await request('/api/preview',{expectedRevision:base,commands:[{type:'project.rename',name:'Море',nameUk:'Море'}]});
  assert.equal(candidate.status,200);assert.equal(service.read().project.revision,base);assert.equal(service.read().preview.project.name,'Море');
  const packet={previewId:candidate.body.previewId,expectedRevision:base,requestId:'test-transaction-1'};
  const committed=await request('/api/apply',packet);assert.equal(committed.status,200);assert.equal(committed.body.state.project.name,'Море');
  assert.deepEqual(JSON.parse(await readFile(path.join(dataDir,'autosave.json'),'utf8')),committed.body.state.project);
  const repeated=await request('/api/apply',packet);assert.equal(repeated.status,200);assert.equal(repeated.body.replayed,true);assert.equal(repeated.body.state.project.revision,base+1);
  const conflict=await request('/api/preview',{expectedRevision:base,commands:[{type:'project.rename',name:'Лес',nameUk:'Ліс'}]});assert.equal(conflict.status,409);
  const permissions=(await stat(service.connectionFile)).mode&0o777;assert.equal(permissions,0o600);
});

test('simultaneous writes from the same revision cannot clobber each other',async t=>{
  const {service,request}=await fixture(t),base=service.read().project.revision;
  const a=await request('/api/preview',{expectedRevision:base,commands:[{type:'project.rename',name:'Первый',nameUk:'Перший'}]});
  const b=await request('/api/preview',{expectedRevision:base,commands:[{type:'project.rename',name:'Второй',nameUk:'Другий'}]});
  const results=await Promise.all([a,b].map((p,i)=>request('/api/apply',{previewId:p.body.previewId,expectedRevision:base,requestId:'concurrent-'+i})));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.equal(service.read().project.revision,base+1);
});

test('image-backed demo roundtrips through a portable bundle and live output stays independent',async t=>{
  const {service,request}=await fixture(t);
  const demo=await request('/api/demo',{expectedRevision:0});assert.equal(demo.status,200,JSON.stringify(demo.body));
  const state=demo.body;assert.deepEqual(state.project.layers.map(l=>[l.type,l.enabled]),[['water',true],['grass',true],['rain',true],['snow',false]]);assert.equal(state.project.asset.mime,'image/webp');
  assert.ok(state.project.layers[0].mask.polygons.length>=2);
  assert.equal((await request('/api/present',{displayId:'preview'})).status,200);
  const live=service.read().presentation.project;
  await service.execute([{type:'project.rename',name:'Правка',nameUk:'Зміна'}]);
  assert.deepEqual(service.read().presentation.project,live);
  const bundle=(await request('/api/bundle')).body;assert.equal(bundle.assets.length,1);
  const revision=service.read().project.revision;
  const opened=await request('/api/import-project',{expectedRevision:revision,bundle});assert.equal(opened.status,200,JSON.stringify(opened.body));
  assert.equal(opened.body.project.revision,revision+1);assert.deepEqual(opened.body.project.layers,bundle.project.layers);
  const bytes=await service.assets.bytes(state.project.asset.id);assert.deepEqual(inspectImage(bytes),{width:1672,height:941,mime:'image/webp',ext:'webp'});
  const invalid=structuredClone(bundle);invalid.assets[0].id='0'.repeat(64);
  const failed=await request('/api/import-project',{expectedRevision:revision+1,bundle:invalid});assert.equal(failed.status,400);assert.equal(service.read().project.revision,revision+1);
});

test('undo/redo maintain monotonically increasing revisions and reject missing assets atomically',async t=>{
  const {service,request}=await fixture(t);
  await service.execute([{type:'project.rename',name:'Море',nameUk:'Море'}]);
  const before=service.read().project;
  const bad=await request('/api/preview',{expectedRevision:before.revision,commands:[{type:'map.set',asset:{id:'missing',name:'image',width:100,height:100,mime:'image/png',src:'/media/missing'}}]});
  assert.equal(bad.status,400);assert.deepEqual(service.read().project,before);
  const undone=await request('/api/undo',{expectedRevision:before.revision});assert.equal(undone.body.project.revision,before.revision+1);assert.notEqual(undone.body.project.name,'Море');
  const redone=await request('/api/redo',{expectedRevision:undone.body.project.revision});assert.equal(redone.body.project.name,'Море');assert.equal(redone.body.project.revision,before.revision+2);
});

test('local service rejects foreign origins and never serves local data or source host files',async t=>{
  const {service}=await fixture(t);
  const foreign=await fetch(service.baseUrl+'/api/state',{headers:{Authorization:`Bearer ${service.token}`,Origin:'https://example.org'}});assert.equal(foreign.status,403);
  for(const route of ['/desktop/main.cjs','/.runtime/connection.json','/docs/AGENT_API.md','/node_modules/electron/package.json']){
    assert.equal((await fetch(service.baseUrl+route)).status,404);
  }
  const media=await fetch(service.baseUrl+'/media/'+'a'.repeat(64));assert.equal(media.status,401);
});
