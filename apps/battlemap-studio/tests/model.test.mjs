import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCommands, CommandError, createLayer, createProject, defaultSurfaceDetail, validateProject, LIMITS,
} from '../src/model.mjs';

const asset = (id = 'test-map') => ({
  id, name: `${id}.png`, mime: 'image/png', width: 1024, height: 512, src: `/media/${id}`,
});
const base = () => applyCommands(createProject({ id: 'test-scene' }), [
  { type: 'map.set', asset: asset() },
  { type: 'layer.add', layer: { id: 'water-main', type: 'water' } },
  { type: 'layer.add', layer: { id: 'grass-main', type: 'grass' } },
]);
const stroke = (mode = 'add') => ({ mode, points: [[0.4, 0.2], [0.45, 0.5]], radius: 0.025, softness: 0.35 });
const polygon = (mode = 'add') => ({ mode, points: [[0.2, 0.1], [0.8, 0.1], [0.8, 0.8], [0.2, 0.8]], feather: 0.003 });
const error = (code) => e => e instanceof CommandError && e.code === code;

test('defaults are serializable, complete, and bilingual for every material', () => {
  const project = createProject();
  assert.match(project.id, /^scene-/);
  assert.equal(project.name, 'Новая карта');
  assert.equal(project.nameUk, 'Нова мапа');
  assert.deepEqual(JSON.parse(JSON.stringify(project)), project);
  assert.equal(validateProject(project), project);
  for (const type of ['water', 'grass', 'fire', 'smoke', 'fog', 'light', 'rain', 'snow']) {
    const layer = createLayer(type);
    assert.ok(layer.name && layer.nameUk);
    assert.deepEqual(Object.keys(layer.params).sort(), ['direction', 'foam', 'gust', 'scale', 'speed', 'strength']);
  }
});

test('legacy projects and explicit zero surface detail survive independent material edits', () => {
  const legacy = base();
  assert.equal(defaultSurfaceDetail('water'), 0.25);
  assert.equal(validateProject(legacy).layers[0].params.surfaceDetail, undefined);
  const change = params => ({ type: 'layer.update', id: 'water-main', patch: { params } });
  const bare = applyCommands(legacy, [change({ surfaceDetail: 0, foam: 0 }), change({ strength: 0.8 })]);
  const saved = validateProject(JSON.parse(JSON.stringify(bare)));
  assert.deepEqual(saved.layers[0].params, { ...legacy.layers[0].params, surfaceDetail: 0, foam: 0, strength: 0.8 });
  assert.deepEqual(saved.layers[1], legacy.layers[1]);
  assert.throws(() => applyCommands(bare, [change({ surfaceDetail: 1.1 })]), error('INVALID_VALUE'));
});

test('weather starts visible across the map and preserves explicit mask edits on round-trip', () => {
  for (const type of ['rain', 'snow']) {
    const weather = applyCommands(base(), [{ type: 'layer.add', layer: { id: 'weather', type } }]);
    const layer = weather.layers.at(-1);
    assert.deepEqual(layer.mask.polygons[0].points, [[0,0],[1,0],[1,1],[0,1]]);
    const local = applyCommands(weather, [
      {type: 'mask.clear', layerId:'weather'},
      {type: 'mask.polygon', layerId:'weather', polygon: polygon()},
    ]);
    assert.deepEqual(validateProject(JSON.parse(JSON.stringify(local))).layers.at(-1).mask.polygons[0].points, polygon().points);
    assert.deepEqual(local.layers.slice(0,2), weather.layers.slice(0,2));
  }
});

test('reversing the latest arrow preserves other guides, water mask, and original state', () => {
  const guide1 = {points: [[0,0],[0.4,0.1]],strength: 0.3};
  const guide2 = {points: [[0.45,0.2],[0.55,0.5],[0.45,0.8]],strength: 0.9};
  const original = applyCommands(base(), [guide1,guide2].map(flow=>({type:'flow.add',layerId:'water-main',flow})));
  const reversed = applyCommands(original, [{type:'flow.reverseLast',layerId:'water-main'}]);
  assert.deepEqual(reversed.layers[0].flow, [guide1,{points:[...guide2.points].reverse(),strength:0.9}]);
  assert.deepEqual(original.layers[0].flow, [guide1,guide2]);
  assert.deepEqual(reversed.layers[0].mask, original.layers[0].mask);
  assert.throws(()=>applyCommands(base(),[{type:'flow.reverseLast',layerId:'water-main'}]),error('NOT_FOUND'));
});

test('one atomic batch creates masks and direction without changing unrelated layers', () => {
  const initial = base(), saved = structuredClone(initial);
  const commands = [
    { type: 'mask.polygon', layerId: 'water-main', polygon: polygon() },
    { type: 'mask.stroke', layerId: 'water-main', stroke: stroke('erase') },
    { type: 'flow.add', layerId: 'water-main', flow: { points: [[0.4, 0.2], [0.4, 0.7]], strength: 0.8 } },
    { type: 'layer.update', id: 'water-main', patch: { params: { speed: 0.6 } } },
  ];
  const beforeCommands = structuredClone(commands);
  const result = applyCommands(initial, commands);
  assert.equal(result.revision, initial.revision + 1);
  assert.deepEqual(initial, saved);
  assert.deepEqual(commands, beforeCommands);
  assert.deepEqual(result.layers[1], initial.layers[1]);
  assert.equal(result.layers[0].mask.polygons[0].order, 0);
  assert.equal(result.layers[0].mask.strokes[0].order, 1);
  assert.equal(result.layers[0].params.speed, 0.6);
  assert.equal(result.layers[0].params.foam, 0.3);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
});

test('invalid tail command leaves original project completely unchanged', () => {
  const initial = base(), saved = structuredClone(initial);
  assert.throws(() => applyCommands(initial, [
    { type: 'mask.stroke', layerId: 'water-main', stroke: stroke() },
    { type: 'flow.add', layerId: 'missing-layer', flow: { points: [[0.1, 0.1], [0.9, 0.9]], strength: 1 } },
  ]), e => error('NOT_FOUND')(e) && e.details.commandIndex === 1);
  assert.deepEqual(initial, saved);
});

test('stroke/polygon chronology survives interleaving, reload, and caller order values', () => {
  let project = applyCommands(base(), [
    { type: 'mask.stroke', layerId: 'water-main', stroke: { ...stroke(), order: 900 } },
    { type: 'mask.polygon', layerId: 'water-main', polygon: polygon('erase') },
    { type: 'mask.stroke', layerId: 'water-main', stroke: stroke() },
  ]);
  project = applyCommands(JSON.parse(JSON.stringify(project)), [
    { type: 'mask.polygon', layerId: 'water-main', polygon: polygon() },
  ]);
  const mask = project.layers[0].mask;
  assert.deepEqual(mask.strokes.map(s => s.order), [0, 2]);
  assert.deepEqual(mask.polygons.map(p => p.order), [1, 3]);
  const invalid = structuredClone(project);
  invalid.layers[0].mask.polygons[0].order = 0;
  assert.throws(() => validateProject(invalid), error('INVALID_VALUE'));
});

test('lock blocks view and calibration changes, but not independent effect edits', () => {
  const locked = applyCommands(base(), [{ type: 'view.update', patch: { locked: true } }]);
  for (const command of [
    { type: 'view.update', patch: { zoom: 2 } },
    { type: 'view.update', patch: { locked: false, panX: 0.4 } },
    { type: 'grid.update', patch: { cellMm: 30 } },
  ]) assert.throws(() => applyCommands(locked, [command]), error('VIEW_LOCKED'));
  const effects = applyCommands(locked, [{ type: 'layer.update', id: 'water-main', patch: { enabled: false } }]);
  assert.equal(effects.view.locked, true);
  const unlocked = applyCommands(locked, [
    { type: 'view.update', patch: { locked: false } },
    { type: 'view.update', patch: { zoom: 2, panX: 0.2 } },
    { type: 'grid.update', patch: { cellMm: 30 } },
  ]);
  assert.equal(unlocked.view.zoom, 2);
  assert.equal(unlocked.grid.cellMm, 30);
});

test('new image replacement has explicit scope; same-image selection preserves masks', () => {
  const original = applyCommands(base(), [
    { type: 'mask.stroke', layerId: 'water-main', stroke: stroke() },
    { type: 'grid.update', patch: { pixelsPerMm: 2.4, cellMm: 32 } },
    { type: 'view.update', patch: { zoom: 2, locked: true } },
  ]);
  const same = applyCommands(original, [{ type: 'map.set', asset: asset() }]);
  assert.deepEqual(same.layers, original.layers);
  assert.deepEqual(same.view, original.view);
  assert.throws(() => applyCommands(original, [{ type: 'map.set', asset: { ...asset(), width: 2048 } }]), error('ASSET_CONFLICT'));
  const replaced = applyCommands(original, [{ type: 'map.set', asset: asset('next-map') }]);
  assert.deepEqual(replaced.layers, []);
  assert.equal(replaced.view.locked, false);
  assert.equal(replaced.view.zoom, 1);
  assert.equal(replaced.grid.pixelsPerMm, 2.4);
  assert.equal(replaced.grid.cellMm, 32);
});

test('raster masks are local, full-frame, and preserve later vector work', () => {
  const original = applyCommands(base(), [{ type: 'mask.stroke', layerId: 'water-main', stroke: stroke('erase') }]);
  const mask = { ...asset('mask'), width: 512, height: 256 };
  const applied = applyCommands(original, [{ type: 'mask.raster', layerId: 'water-main', asset: mask }]);
  assert.deepEqual(applied.layers[0].mask.strokes, original.layers[0].mask.strokes);
  assert.deepEqual(applied.layers[0].mask.raster, mask);
  assert.throws(() => applyCommands(original, [{ type: 'mask.raster', layerId: 'water-main', asset: { ...mask, height: 512 } }]), error('INVALID_VALUE'));
  const replaced = applyCommands(applied, [
    { type: 'mask.clear', layerId: 'water-main' },
    { type: 'mask.raster', layerId: 'water-main', asset: mask },
  ]);
  assert.equal(replaced.layers[0].mask.strokes.length, 0);
  assert.deepEqual(replaced.layers[0].mask.raster, mask);
});

test('rejects ambiguous names, unknown fields, unsupported commands and duplicate IDs', () => {
  const original = base();
  const cases = [
    [{ type: 'layer.add', layer: { id: 'new', type: 'water', name: 'Вода' } }, 'MISSING_TRANSLATION'],
    [{ type: 'layer.update', id: 'water-main', patch: { name: 'Море' } }, 'MISSING_TRANSLATION'],
    [{ type: 'layer.update', id: 'water-main', patch: { type: 'grass' } }, 'UNKNOWN_FIELD'],
    [{ type: 'layer.add', layer: { id: 'water-main', type: 'water' } }, 'DUPLICATE_ID'],
    [{ type: 'project.replace', project: original }, 'INVALID_COMMAND'],
    [{ type: 'playback.update', patch: { speed: 2 } }, 'UNKNOWN_FIELD'],
    [{ type: 'grid.update', patch: { color: 'red' } }, 'INVALID_VALUE'],
  ];
  for (const [command, code] of cases) assert.throws(() => applyCommands(original, [command]), error(code));
  assert.throws(() => applyCommands(createProject(), [{ type: 'layer.add', layer: { id: 'x', type: 'water' } }]), error('NO_IMAGE'));
});

test('validates coordinates, finite numbers, bounds, and nondegenerate geometry', () => {
  const original = base();
  const badStrokes = [
    { ...stroke(), points: [[1.01, 0.2]] }, { ...stroke(), points: [[0.4, -0.1]] },
    { ...stroke(), radius: 0 }, { ...stroke(), softness: 1.1 },
    { ...stroke(), points: [[NaN, 0.1]] }, { ...stroke(), radius: Infinity },
  ];
  for (const bad of badStrokes) assert.throws(() => applyCommands(original, [{ type: 'mask.stroke', layerId: 'water-main', stroke: bad }]), error('INVALID_VALUE'));
  assert.throws(() => applyCommands(original, [{ type: 'mask.polygon', layerId: 'water-main', polygon: { ...polygon(), points: [[0, 0], [0.5, 0.5], [1, 1]] } }]), error('INVALID_VALUE'));
  assert.throws(() => applyCommands(original, [{ type: 'flow.add', layerId: 'water-main', flow: { points: [[0.5, 0.5], [0.5, 0.5]], strength: 1 } }]), error('INVALID_VALUE'));
  assert.throws(() => applyCommands(original, [{ type: 'view.update', patch: { zoom: '2' } }]), error('INVALID_VALUE'));
});

test('rejects unsafe references and prototype keys without polluting objects', () => {
  for (const src of ['file:///etc/passwd', 'https://example.com/map.png', '/media/../private', 'data:image/png;base64,AA']) {
    assert.throws(() => applyCommands(createProject(), [{ type: 'map.set', asset: { ...asset(), src } }]), error('INVALID_VALUE'));
  }
  const commands = JSON.parse('[{"type":"layer.update","id":"water-main","patch":{"__proto__":{"polluted":true}}}]');
  assert.throws(() => applyCommands(base(), commands), error('UNKNOWN_FIELD'));
  assert.equal({}.polluted, undefined);
  const withFunction = [{ type: 'layer.update', id: 'water-main', patch: { enabled: () => true } }];
  assert.throws(() => applyCommands(base(), withFunction), error('INVALID_VALUE'));
});

test('bounded batches, sparse JSON, and oversized projects are rejected', () => {
  assert.throws(() => applyCommands(base(), []), error('LIMIT_EXCEEDED'));
  assert.throws(() => applyCommands(base(), Array.from({ length: LIMITS.commands + 1 }, () => ({ type: 'playback.update', patch: { paused: true } }))), error('LIMIT_EXCEEDED'));
  assert.throws(() => applyCommands(base(), new Array(1)), error('INVALID_VALUE'));
  const project = base();
  project.layers = Array.from({ length: LIMITS.layers + 1 }, (_, i) => createLayer('water', `layer-${i}`));
  assert.throws(() => validateProject(project), error('LIMIT_EXCEEDED'));
});

test('clear and remove commands touch only explicit targets', () => {
  const original = applyCommands(base(), [
    { type: 'mask.stroke', layerId: 'water-main', stroke: stroke() },
    { type: 'mask.stroke', layerId: 'grass-main', stroke: stroke() },
    { type: 'flow.add', layerId: 'water-main', flow: { points: [[0, 0], [1, 1]], strength: 1 } },
  ]);
  const cleared = applyCommands(original, [{ type: 'mask.clear', layerId: 'water-main' }]);
  assert.equal(cleared.layers[0].mask.strokes.length, 0);
  assert.equal(cleared.layers[0].flow.length, 1);
  assert.deepEqual(cleared.layers[1], original.layers[1]);
  const removed = applyCommands(cleared, [{ type: 'layer.remove', id: 'water-main' }]);
  assert.deepEqual(removed.layers, [original.layers[1]]);
});
