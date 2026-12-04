import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readdir, readFile, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createLayer} from '../src/model.mjs';
import {isEffectAssigned,isLiveEffect} from '../src/live-effects.mjs';
import {createService} from '../desktop/service.mjs';

const staticDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function fixture(t, hooks={}) {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'zargota-library-'));
  const options = {dataDir, staticDir, hooks:{displays:() => [
    {id:'mac', width:1280, height:800, primary:true},
    {id:'tv', width:1920, height:1080, primary:false}
  ], ...hooks}};
  let service = await createService(options);
  t.after(() => service.close());
  async function raw(route, packet) {
    const response = await fetch(service.baseUrl + '/api/' + route, {
      headers:{Authorization:'Bearer ' + service.token, 'Content-Type':'application/json'},
      method:packet === undefined ? 'GET' : 'POST',
      body:packet === undefined ? undefined : JSON.stringify(packet)
    });
    return {status:response.status, body:await response.json()};
  }
  async function request(route, packet, status = 200) {
    const result = await raw(route, packet);
    assert.equal(result.status, status, result.body.error?.message);
    return result.body;
  }
  return {
    raw, request, dataDir, execute:commands => service.execute(commands),
    install:(labels, stages) => service.installStarterMap(labels, stages),
    restart:async () => { await service.close(); service = await createService(options); },
    library:(packet, status) => request('library', packet, status)
  };
}

test('live effect switches target this showing only and restore by library snapshot',async t=>{
  const f=await fixture(t);
  await f.request('demo',{expectedRevision:0});
  const bundle=await f.request('bundle');
  const torch={...createLayer('fire','torch'),enabled:false};
  torch.mask.strokes.push({mode:'add',softness:.4,radius:.035,points:[[.4,.7]],order:0});
  const accent={...createLayer('light','signal'),mask:structuredClone(torch.mask),interactive:true};
  const ambient={...torch,id:'embers',interactive:false};
  const weather={...createLayer('snow','weather'),interactive:true};
  const blank={...createLayer('fire','blank')};
  blank.mask.strokes.push({mode:'erase',softness:0,radius:.1,points:[[.5,.5]],order:0});
  const zone={...createLayer('fog','zone'),mask:structuredClone(torch.mask),interactive:true};
  zone.params.profile='concealment';
  bundle.project.layers=[torch,ambient,accent,weather,blank,zone];
  assert.deepEqual(bundle.project.layers.filter(isLiveEffect).map(l=>l.id),['torch','signal','weather']);
  assert.ok(isEffectAssigned(blank));
  const {mapId,variantId}=await f.library({op:'map.create',bundle,expectedRevision:0});
  const alt=await f.library({op:'variant.add',mapId,bundle,expectedRevision:1});
  const snapshot=await f.library();
  const draft=await f.request('state');
  const present=async variantId=>(await f.library({op:'variant.present',mapId,variantId,expectedRevision:snapshot.revision})).state.presentation;
  const toggle=(shown,layerId,enabled)=>({presentationId:shown.effects.id,expectedRevision:shown.effects.revision,
    snapshotId:shown.librarySource?.snapshotId??null,layerId,enabled});
  const on=(shown,id)=>shown.project.layers.find(l=>l.id===id).enabled;
  let shown=await present(variantId);
  assert.equal(on(shown,'torch'),false);
  for(const id of ['embers','blank','zone','unknown'])await f.request('live-effect',toggle(shown,id,true),404);
  await f.request('live-effect',{...toggle(shown,'torch',true),enabled:'yes'},400);
  await f.request('live-effect',{...toggle(shown,'torch',true),snapshotId:null},409);
  const before=toggle(shown,'torch',true);
  const fogId=shown.fog.id;
  shown=(await f.request('live-effect',before)).presentation;
  assert.equal(on(shown,'torch'),true);
  assert.equal(shown.effects.revision,1);
  await f.request('live-effect',before,409);
  shown=(await f.request('fog-zone',{presentationId:fogId,expectedRevision:0,snapshotId:shown.librarySource.snapshotId,zoneId:'zone',hidden:false})).presentation;
  assert.equal(shown.effects.revision,1);
  assert.equal((await f.request('live-effect',toggle(shown,'torch',true))).presentation.effects.revision,1);
  await f.request('blackout',{blackout:true});
  await f.request('live-effect',toggle(shown,'signal',false),409);
  await f.request('blackout',{blackout:false});
  await f.request('calibrate',{calibrating:true});
  await f.request('live-effect',toggle(shown,'signal',false),409);
  await f.request('calibrate',{calibrating:false});
  const concurrent=await Promise.all(['signal','weather'].map(id=>f.raw('live-effect',toggle(shown,id,false))));
  assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409]);
  assert.equal(on(await present(alt.variantId),'torch'),false);
  await f.request('live-effect',toggle(shown,'torch',false),409);
  await f.restart();
  shown=await present(variantId);
  assert.equal(on(shown,'torch'),true);
  assert.equal(on(shown,'zone'),false);
  assert.deepEqual((await f.request('state')).project,draft.project);
  assert.deepEqual(await f.library(),snapshot);
  const standalone=await f.request('import-project',{bundle,expectedRevision:draft.project.revision});
  await f.request('present',{expectedDraftRevision:draft.project.revision},409);
  shown=(await f.request('present',{expectedDraftRevision:standalone.project.revision})).presentation;
  assert.equal(on(shown,'torch'),false);
  assert.equal(on((await f.request('live-effect',toggle(shown,'torch',true))).presentation,'torch'),true);
  assert.equal(on((await f.request('present',{})).presentation,'torch'),false);
  assert.deepEqual((await f.request('state')).project,standalone.project);
  await f.execute([{type:'layer.update',id:'torch',patch:{interactive:false}}]);
  const current=(await f.request('state')).project;
  assert.equal(current.layers.find(l=>l.id==='torch').interactive,false);
  assert.throws(()=>f.execute([{type:'layer.update',id:'torch',patch:{interactive:1}}]),{code:'INVALID_VALUE'});
});

test('advancing the live stage respects changes to the player window while the next stage is opening', async t => {
  let blockNext=false;
  const entered=Promise.withResolvers(), release=Promise.withResolvers();
  const f=await fixture(t,{present:async()=>{if(blockNext){entered.resolve();await release.promise;}}});
  const draft=(await f.request('demo',{expectedRevision:0})).project;
  const first=await f.library({op:'map.create',expectedRevision:0,expectedDraftRevision:draft.revision});
  const second=await f.library({op:'variant.add',expectedRevision:1,expectedDraftRevision:draft.revision,mapId:first.mapId});
  const packet={op:'variant.present',expectedRevision:2,mapId:first.mapId,displayId:'tv'};
  const original=(await f.library({...packet,variantId:first.variantId})).state.presentation;
  const expectedPresentation={...original.librarySource,displayId:original.displayId};
  const advance={...packet,variantId:second.variantId,expectedPresentation};
  blockNext=true;
  const inFlight=f.raw('library',advance);
  await entered.promise;
  await f.request('blackout',{blackout:true});
  release.resolve();
  const interrupted=await inFlight;
  assert.equal(interrupted.status,409);
  assert.equal(interrupted.body.error.code,'PRESENTATION_CHANGED');
  assert.deepEqual((await f.request('state')).presentation,{...original,blackout:true});
  await f.request('blackout',{blackout:false});
  blockNext=false;
  await f.library(advance);
  assert.equal((await f.library(advance,409)).error.code,'PRESENTATION_CHANGED');
  assert.deepEqual((await f.request('state')).project,draft);
});

test('ordered cards have stable IDs, small summaries and independent editable bilingual captions after a restart', async t => {
  const f = await fixture(t);
  assert.deepEqual(await f.library(), {revision:0, maps:[]});
  const draft = (await f.request('demo', {expectedRevision:0})).project;
  const source = {expectedDraftRevision:draft.revision};
  const first = await f.library({op:'map.create', expectedRevision:0, ...source, name:'Переправа', nameUk:'Переправа',
    caption:'Переход через реку', captionUk:'Перехід через річку', variantName:'Утро', variantNameUk:'Ранок'});
  const {mapId, variantId} = first;
  const stage = first.library.maps[0].variants[0];
  assert.match(stage.snapshotId, /^[a-f0-9]{64}$/);
  assert.deepEqual(stage, {id:variantId, name:'Утро', nameUk:'Ранок', caption:'', captionUk:'', asset:draft.asset, snapshotId:stage.snapshotId});
  const added = await f.library({op:'variant.add', mapId, expectedRevision:1, ...source, name:'Дождь', nameUk:'Дощ'});
  const secondId = added.variantId;
  const moved = await f.library({op:'variant.move', mapId, variantId:secondId, expectedRevision:2, index:0});
  assert.deepEqual(moved.library.maps[0].variants.map(v => v.id), [secondId, variantId]);
  await f.library({op:'variant.edit', mapId, variantId, expectedRevision:3, caption:'Обзор', captionUk:'Огляд'});
  const renamed = await f.library({op:'map.edit', mapId, expectedRevision:4, name:'Место переправы', nameUk:'Місце переправи'});
  assert.equal(renamed.library.maps[0].captionUk, 'Перехід через річку');
  const invalidIndex = await f.library({op:'variant.move', mapId, variantId, expectedRevision:5, index:2}, 400);
  assert.equal(invalidIndex.error.code, 'INVALID_VARIANT_INDEX');
  assert.equal((await readdir(path.join(f.dataDir, 'library', 'snapshots'))).length, 1);
  assert.deepEqual((await readdir(path.join(f.dataDir, 'media'))).sort(), [draft.asset.id, 'index.json'].sort());
  await f.restart();
  assert.deepEqual(await f.library(), renamed.library);
  assert.deepEqual((await f.request('state')).project, draft);
});

test('bundle capture, player stage switching and reversible editor opening preserve distinct scenes, masks and calibration', async t => {
  const f = await fixture(t);
  const source = (await f.request('demo', {expectedRevision:0})).project;
  const packet = await f.request('bundle');
  const {mapId, variantId} = await f.library({op:'map.create', expectedRevision:0, bundle:packet,
    name:'Переправа', nameUk:'Переправа', variantName:'Утро', variantNameUk:'Ранок'});
  packet.project.name = 'Ливень';
  packet.project.nameUk = 'Злива';
  packet.project.layers[0].params.speed = 0.66;
  packet.project.grid.pixelsPerMm = 2.3;
  packet.project.view.locked = true;
  const {variantId:stormId} = await f.library({op:'variant.add', expectedRevision:1, mapId, bundle:packet, name:'Ливень', nameUk:'Злива'});
  assert.deepEqual((await f.request('state')).project, source);
  const ids = {mapId, expectedRevision:2};
  await f.library({op:'variant.present', ...ids, variantId});
  const draft = (await f.execute([{type:'project.rename', name:'Текущий черновик', nameUk:'Поточна чернетка'}])).state.project;
  const preview = await f.request('preview', {expectedRevision:draft.revision, commands:[
    {type:'project.rename', name:'Предпросмотр', nameUk:'Попередній перегляд'}]});
  const show = {op:'variant.present', ...ids, variantId:stormId};
  const locked = await f.library({...show, displayId:'mac'}, 409);
  assert.equal(locked.error.code, 'LOCKED_DISPLAY_CHANGE');
  assert.equal((await f.request('state')).presentation.librarySource.variantId, variantId);
  const live = (await f.library(show)).state;
  assert.deepEqual(live.project, draft);
  assert.deepEqual(live.preview.id, preview.previewId);
  assert.deepEqual(live.presentation.librarySource, {mapId, variantId:stormId, snapshotId:(await f.library()).maps[0].variants[1].snapshotId});
  assert.deepEqual(live.presentation.project, packet.project);
  const open = {op:'variant.open', ...ids, variantId, expectedDraftRevision:draft.revision};
  assert.equal((await f.library(open, 409)).error.code, 'PREVIEW_ACTIVE');
  await f.request('cancel-preview', {});
  const opened = (await f.library(open)).state;
  assert.deepEqual(opened.project, {...source, revision:draft.revision + 1});
  assert.deepEqual(opened.presentation, live.presentation);
  await f.restart();
  const current = await f.request('state');
  assert.deepEqual(current.project, opened.project);
  assert.equal(current.history.canUndo, true);
  const restored = await f.request('undo', {expectedRevision:current.project.revision});
  assert.deepEqual(restored.project, {...draft, revision:current.project.revision + 1});
});

test('concurrent edits, stale drafts, incompatible bundles and unavailable assets cannot replace a good stage', async t => {
  const f = await fixture(t);
  await f.request('demo', {expectedRevision:0});
  const {mapId, variantId} = await f.library({op:'map.create', expectedRevision:0, expectedDraftRevision:1});
  const stale = await f.library({op:'variant.add', mapId, expectedRevision:1, expectedDraftRevision:0}, 409);
  assert.equal(stale.error.code, 'REVISION_CONFLICT');
  const staleCatalog = await f.library({op:'map.edit', mapId, expectedRevision:0, caption:'Черновик'}, 409);
  assert.equal(staleCatalog.error.code, 'LIBRARY_REVISION_CONFLICT');
  const patch = caption => ({op:'map.edit', mapId, expectedRevision:1, caption});
  const concurrent = await Promise.all([f.raw('library', patch('А')), f.raw('library', patch('Б'))]);
  assert.deepEqual(concurrent.map(r => r.status).sort(), [200, 409]);
  assert.equal(concurrent.find(r => r.status === 409).body.error.code, 'LIBRARY_REVISION_CONFLICT');
  assert.equal((await f.library()).revision, 2);
  const bundle = await f.request('bundle');
  const broken = structuredClone(bundle);
  broken.project.asset.width++;
  assert.equal((await f.library({op:'variant.replace', expectedRevision:2, mapId, variantId, bundle:broken}, 400)).error.code, 'ASSET_NOT_FOUND');
  const draft = (await f.execute([{type:'project.rename', name:'Луг', nameUk:'Лука'}])).state.project;
  const oldShow = await f.library({op:'variant.present', expectedRevision:2, mapId, variantId});
  const result = await f.library({op:'variant.replace', expectedRevision:2, expectedDraftRevision:draft.revision, mapId, variantId});
  assert.equal(result.variantId, variantId);
  assert.deepEqual(result.state.presentation, oldShow.state.presentation);
  assert.notEqual(result.library.maps[0].variants[0].snapshotId, oldShow.state.presentation.librarySource.snapshotId);
  const shown = await f.library({op:'variant.present', expectedRevision:3, mapId, variantId});
  assert.equal(shown.state.presentation.project.name, 'Луг');
  assert.equal(shown.state.presentation.project.nameUk, 'Лука');
  assert.deepEqual((await f.library()).maps[0].variants[0].id, variantId);
  await writeFile(path.join(f.dataDir, 'media', draft.asset.id), 'broken');
  const failed = await f.library({op:'variant.present', expectedRevision:3, mapId, variantId}, 400);
  assert.equal(failed.error.code, 'ASSET_HASH_MISMATCH');
  assert.deepEqual((await f.request('state')).presentation, shown.state.presentation);
});

test('native starter stages install once in one revision and a failed import remains retryable', async t => {
  const f = await fixture(t);
  const draft = (await f.request('demo', {expectedRevision:0})).project;
  const bundle = await f.request('bundle');
  const map = {name:'Коса', nameUk:'Коса', caption:'Берег', captionUk:'Берег'};
  const stages = [{name:'Утро', nameUk:'Ранок', bundle}, {name:'Дождь', nameUk:'Дощ', bundle}];
  const bad = structuredClone(stages);
  bad[1].bundle.assets = [];
  await assert.rejects(f.install(map, bad), {code:'INCOMPLETE_BUNDLE'});
  assert.deepEqual(await f.library(), {revision:0, maps:[]});
  const result = await f.install(map, stages);
  assert.equal(result.installed, true);
  assert.equal(result.library.revision, 1);
  assert.equal(result.library.maps[0].variants.length, 2);
  assert.equal(result.library.maps[0].variants[1].nameUk, 'Дощ');
  assert.deepEqual((await f.request('state')).project, draft);
  await f.restart();
  assert.deepEqual(await f.install(map, stages), {installed:false, library:result.library});
});

test('ordinary Save follows the opened draft across edits, undo and restart, including identical stages', async t => {
  const f=await fixture(t);
  const draft=(await f.request('demo',{expectedRevision:0})).project;
  const created=await f.library({op:'map.create',expectedRevision:0,expectedDraftRevision:draft.revision});
  const original=created.state.draftLibrarySource;
  assert.equal(original.variantId,created.variantId);
  const noop=await f.library({op:'variant.replace',mapId:original.mapId,variantId:original.variantId,
    expectedSnapshotId:original.snapshotId,expectedRevision:1,expectedDraftRevision:draft.revision});
  assert.equal(noop.library.revision,1);
  const copy=await f.library({op:'variant.add',mapId:original.mapId,expectedRevision:1,expectedDraftRevision:draft.revision});
  assert.equal(copy.state.draftLibrarySource.snapshotId,original.snapshotId);
  await f.restart();
  const second=(await f.request('state')).draftLibrarySource;
  assert.equal(second.variantId,copy.variantId);
  const edited=(await f.execute([{type:'project.rename',name:'Вечер',nameUk:'Вечір'}])).state;
  const guarded={op:'variant.replace',expectedRevision:2,expectedDraftRevision:edited.project.revision,
    mapId:second.mapId,variantId:second.variantId,expectedSnapshotId:second.snapshotId};
  await f.library({...guarded,variantId:original.variantId},409);
  const updated=await f.library(guarded);
  const target=updated.state.draftLibrarySource;
  assert.equal(target.savedDraftRevision,edited.project.revision);
  assert.notEqual(target.snapshotId,original.snapshotId);
  assert.equal(updated.library.maps[0].variants[0].snapshotId,original.snapshotId);
  const foreign=await f.request('bundle');
  foreign.project.name='Другой вечер';
  await f.library({op:'variant.replace',expectedRevision:3,mapId:target.mapId,variantId:target.variantId,bundle:foreign});
  await f.library({...guarded,expectedRevision:4,expectedSnapshotId:target.snapshotId},409);
  const undone=await f.request('undo',{expectedRevision:edited.project.revision});
  assert.deepEqual(undone.draftLibrarySource,target);
  await f.restart();
  assert.deepEqual((await f.request('state')).draftLibrarySource,target);
  const opened=await f.library({op:'variant.open',expectedRevision:4,expectedDraftRevision:undone.project.revision,
    mapId:original.mapId,variantId:original.variantId});
  assert.equal(opened.state.draftLibrarySource.variantId,original.variantId);
  await f.restart();
  const back=await f.request('undo',{expectedRevision:opened.state.project.revision});
  assert.deepEqual(back.draftLibrarySource,target);
  const again=await f.request('redo',{expectedRevision:back.project.revision});
  assert.equal(again.draftLibrarySource.variantId,original.variantId);
  const standalone=await f.request('import-project',{bundle:foreign,expectedRevision:again.project.revision});
  assert.equal(standalone.draftLibrarySource,null);
  await f.restart();
  assert.equal((await f.request('state')).draftLibrarySource,null);
});

test('an unreadable existing archive is preserved', async () => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'zargota-library-invalid-'));
  const service = await createService({dataDir, staticDir});
  await service.close();
  await mkdir(path.join(dataDir, 'library'), {recursive:true});
  const index = path.join(dataDir, 'library', 'index.json');
  await writeFile(index, 'broken');
  await assert.rejects(createService({dataDir, staticDir}), {code:'LIBRARY_UNREADABLE'});
  assert.equal(await readFile(index, 'utf8'), 'broken');
});

test('archiving a card preserves its snapshots and protects current and historical save targets', async t => {
  const f=await fixture(t);
  await f.request('demo',{expectedRevision:0});
  const bundle=await f.request('bundle');
  const live=await f.library({op:'map.create',expectedRevision:0,bundle,name:'Брод',caption:'Основная карта'});
  const extra=await f.library({op:'map.create',expectedRevision:1,bundle,name:'Брод',caption:'Второй вид'});
  bundle.project.view.zoom=1.5;
  const stages=await f.library({op:'variant.add',expectedRevision:2,mapId:extra.mapId,bundle,name:'Ночь'});
  const [keep,archive]=stages.library.maps;
  const open=async(mapId,variantId)=>f.library({op:'variant.open',mapId,variantId,expectedRevision:3,
    expectedDraftRevision:(await f.request('state')).project.revision});
  const show=(mapId,variantId)=>f.library({op:'variant.present',mapId,variantId,expectedRevision:3});
  const packet={op:'map.archive',mapId:extra.mapId,expectedRevision:3};
  assert.equal((await f.library({...packet,expectedRevision:2},409)).error.code,'LIBRARY_REVISION_CONFLICT');
  assert.equal((await f.library({...packet,mapId:'missing'},404)).error.code,'MAP_NOT_FOUND');
  assert.equal((await f.library({...packet,mapId:null},400)).error.code,'INVALID_LIBRARY_COMMAND');
  await open(extra.mapId,stages.variantId);
  assert.equal((await f.library(packet,409)).error.code,'MAP_IN_USE');
  await show(extra.mapId,extra.variantId);
  const editor=await open(live.mapId,live.variantId);
  assert.equal((await f.library(packet,409)).error.code,'MAP_IN_USE');
  const showing=await show(live.mapId,live.variantId);
  const result=await f.library(packet);
  assert.deepEqual(result.library,{revision:4,maps:[keep]});
  assert.deepEqual(result.state.project,editor.state.project);
  assert.deepEqual(result.state.draftLibrarySource,editor.state.draftLibrarySource);
  assert.deepEqual(result.state.presentation,showing.state.presentation);
  await f.library(packet,409);
  await f.library({...packet,expectedRevision:4},404);
  const saved=JSON.parse(await readFile(path.join(f.dataDir,'library','index.json'),'utf8'));
  assert.equal(saved.archivedMaps.length,1);
  const stored=saved.archivedMaps[0];
  assert.deepEqual({...stored,variants:stored.variants.map(({snapshot,...stage})=>({...stage,snapshotId:snapshot}))},archive);
  for(const stage of archive.variants){
    await readFile(path.join(f.dataDir,'library','snapshots',stage.snapshotId+'.json'),'utf8');
    await readFile(path.join(f.dataDir,'media',stage.asset.id));
  }
  await f.restart();
  assert.deepEqual(await f.library(),result.library);
  const history=await f.request('undo',{expectedRevision:editor.state.project.revision});
  assert.equal(history.project.view.zoom,1.5);
  assert.equal(history.draftLibrarySource,null);
  const back=await f.request('redo',{expectedRevision:history.project.revision});
  assert.equal(back.draftLibrarySource.mapId,live.mapId);
});

test('redo of a draft whose stage was just archived has no stale save destination', async t => {
  const f=await fixture(t);
  const draft=(await f.request('demo',{expectedRevision:0})).project;
  const stage=await f.library({op:'map.create',expectedRevision:0,bundle:await f.request('bundle')});
  const opened=await f.library({op:'variant.open',expectedRevision:1,mapId:stage.mapId,variantId:stage.variantId,expectedDraftRevision:draft.revision});
  const undo=await f.request('undo',{expectedRevision:opened.state.project.revision});
  await f.library({op:'map.archive',mapId:stage.mapId,expectedRevision:1});
  const redo=await f.request('redo',{expectedRevision:undo.project.revision});
  assert.equal(redo.project.asset.id,draft.asset.id);
  assert.equal(redo.draftLibrarySource,null);
});

test('live fog zones guard the current screen, persist per stage snapshot and preserve the editor', async t => {
  const f = await fixture(t);
  const draft = (await f.request('demo', {expectedRevision:0})).project;
  const bundle = await f.request('bundle');
  const zones = ['gate','grove','headland'].map(id => {
    const layer = createLayer('fog', id);
    layer.params.profile = 'concealment';
    return layer;
  });
  bundle.project.layers = zones;
  const {mapId, variantId} = await f.library({op:'map.create', expectedRevision:0, bundle});
  const second = await f.library({op:'variant.add', mapId, expectedRevision:1, bundle});
  let catalog = await f.library();
  const present = async id => (await f.library({op:'variant.present', mapId, variantId:id, expectedRevision:catalog.revision})).state.presentation;
  const command = (shown, zoneId, hidden) => ({presentationId:shown.fog.id, expectedRevision:shown.fog.revision,
    snapshotId:shown.librarySource?.snapshotId ?? null, zoneId, hidden});
  const revealed = shown => shown.project.layers.filter(layer => !layer.enabled).map(layer => layer.id);
  let shown = await present(variantId);
  assert.deepEqual(revealed(shown), []);
  const packet = command(shown,'grove',false);
  assert.equal((await f.raw('fog-zone',{...packet,snapshotId:'other-snapshot'})).status,409);
  assert.equal((await f.raw('fog-zone',{...packet,zoneId:'unrelated'})).status,404);
  assert.equal((await f.raw('fog-zone',{...packet,zoneId:null})).status,400);
  shown = (await f.request('fog-zone',packet)).presentation;
  assert.deepEqual(revealed(shown),['grove']);
  assert.equal((await f.raw('fog-zone',packet)).status,409);
  const concurrent = await Promise.all(['gate','headland'].map(id => f.raw('fog-zone',command(shown,id,false))));
  assert.deepEqual(concurrent.map(r => r.status).sort(),[200,409]);
  shown = (await f.request('state')).presentation;
  assert.equal(revealed(shown).length,2);
  assert.ok(revealed(shown).includes('grove'));
  const previous = command(shown,'grove',true);
  await f.request('blackout',{blackout:true});
  assert.equal((await f.raw('fog-zone',previous)).status,409);
  await f.request('blackout',{blackout:false});
  await f.request('calibrate',{calibrating:true});
  assert.equal((await f.raw('fog-zone',previous)).status,409);
  await f.request('calibrate',{calibrating:false});
  const beforeRestart = revealed(shown);
  const independent = await present(second.variantId);
  assert.deepEqual(revealed(independent),[]);
  assert.equal((await f.raw('fog-zone',previous)).status,409);
  await f.restart();
  shown = await present(variantId);
  assert.deepEqual(revealed(shown),beforeRestart);
  assert.notEqual(shown.fog.id,previous.presentationId);
  shown = (await f.request('fog-zone',command(shown,'grove',true))).presentation;
  assert.equal(revealed(shown).length,1);
  shown = (await f.request('fog-zone',command(shown,null,true))).presentation;
  assert.deepEqual(revealed(shown),[]);
  const repeated = (await f.request('fog-zone',command(shown,null,true))).presentation;
  assert.deepEqual(repeated,shown);
  assert.deepEqual(await f.library(),catalog);
  assert.deepEqual((await f.request('state')).project,draft);
  await f.request('fog-zone',command(shown,'gate',false));
  bundle.project.name = 'Другая версия';
  bundle.project.nameUk = 'Інша версія';
  catalog = (await f.library({op:'variant.replace',mapId,variantId,expectedRevision:catalog.revision,bundle})).library;
  const replaced = await present(variantId);
  assert.notEqual(replaced.librarySource.snapshotId,shown.librarySource.snapshotId);
  assert.deepEqual(revealed(replaced),[]);
  const imported = (await f.request('import-project',{bundle,expectedRevision:draft.revision})).project;
  const temporary = (await f.request('present',{})).presentation;
  assert.equal(temporary.librarySource,undefined);
  await f.request('fog-zone',command(temporary,'grove',false));
  assert.deepEqual((await f.request('state')).project,imported);
  assert.deepEqual(revealed((await f.request('present',{})).presentation),[]);
});

test('rehearsal resumes saved switches, stays offscreen and commits the exact reviewed view',async t=>{
  let shows=0;
  const f=await fixture(t,{present:async()=>{shows++;}});
  const demo=await f.request('demo',{expectedRevision:0});
  const torch=createLayer('fire','torch');
  torch.enabled=false;
  torch.mask.strokes=[{mode:'add',radius:.03,softness:.6,points:[[.4,.5]],order:0}];
  const fog=createLayer('fog','bank');fog.params.profile='concealment';fog.mask=structuredClone(torch.mask);
  await f.execute([torch,fog].map(layer=>({type:'layer.add',layer})));
  const draft=(await f.request('state')).project;
  assert.ok(draft.revision>demo.project.revision);
  const saved=await f.library({op:'map.create',expectedDraftRevision:draft.revision,expectedRevision:0});
  const {mapId,variantId}=saved, snapshotId=saved.library.maps[0].variants[0].snapshotId;
  // These two files use the format shipped before the rehearsal feature.
  const {createHash}=await import('node:crypto');
  const file=createHash('sha256').update(JSON.stringify([mapId,variantId,snapshotId])).digest('hex')+'.json';
  for(const [dir,ids] of [['fog-progress',['bank']],['effect-progress',['torch']]]){
    await mkdir(path.join(f.dataDir,dir),{recursive:true});
    await writeFile(path.join(f.dataDir,dir,file),JSON.stringify(ids));
  }
  const begin=()=>f.request('rehearsal',{expectedDraftRevision:draft.revision});
  const start=view=>({id:view.id,fogRevision:view.fog.revision,effectRevision:view.effects.revision,displayId:'tv'});
  const value=(view,id)=>view.project.layers.find(layer=>layer.id===id).enabled;
  const fogCmd=(view,hidden)=>({presentationId:view.fog.id,expectedRevision:view.fog.revision,snapshotId,zoneId:'bank',hidden});
  const effectCmd=(view,enabled)=>({presentationId:view.effects.id,expectedRevision:view.effects.revision,snapshotId,layerId:'torch',enabled});
  const frame=await begin();
  assert.equal(frame.presentation.project,null);
  assert.equal(value(frame.rehearsal,'bank'),false);
  assert.equal(value(frame.rehearsal,'torch'),true);
  const obsolete=start(frame.rehearsal);
  await f.request('fog-zone',fogCmd(frame.rehearsal,true));
  const edited=(await f.request('live-effect',effectCmd(frame.rehearsal,false))).rehearsal;
  assert.equal((await begin()).rehearsal.id,edited.id);
  assert.equal(shows,0);
  await f.request('start-rehearsal',obsolete,409);
  await assert.rejects(readFile(path.join(f.dataDir,'show-progress',file)),{code:'ENOENT'});
  assert.deepEqual((await f.request('state')).project,draft);
  assert.deepEqual(await f.library(),saved.library);
  const live=(await f.request('start-rehearsal',start(edited))).presentation;
  assert.equal(shows,1);
  assert.equal(value(live,'bank'),true);
  assert.equal(value(live,'torch'),false);
  assert.deepEqual(live.librarySource,{mapId,variantId,snapshotId});
  await f.request('start-rehearsal',start(edited),409);
  await f.request('fog-zone',fogCmd(edited,false),409);
  await f.restart();
  const resumed=(await begin()).rehearsal;
  assert.equal(value(resumed,'bank'),true);
  assert.equal(value(resumed,'torch'),false);
  await f.execute([{type:'project.rename',name:'Новый черновик',nameUk:'Нова чернетка'}]);
  await f.request('start-rehearsal',start(resumed),409);
  assert.equal((await f.request('state')).presentation.project,null);
});
