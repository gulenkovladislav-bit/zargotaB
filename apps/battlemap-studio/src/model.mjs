/**
 * Versioned, JSON-only project model. UI, CLI and agents share this reducer.
 * Coordinates always refer to the complete, uncropped source image.
 */
import { brushProfiles } from './brush-profiles.mjs';

export const FORMAT = 'zargota-battlemap';
export const VERSION = 1;
export const MATERIAL_TYPES = Object.freeze(['water', 'grass', 'fire', 'smoke', 'fog', 'light', 'rain', 'snow']);
export const LIMITS = Object.freeze({
  layers: 32, commands: 256, strokes: 2048, polygons: 256, fills: 32, flows: 256,
  strokePoints: 4096, polygonPoints: 4096, flowPoints: 512, projectPoints: 200000,
  dimension: 16384, imagePixels: 134217728,
});

export class CommandError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'CommandError';
    this.code = code;
    this.details = details;
  }
}

const names = {
  water: ['Вода', 'Вода'], grass: ['Трава', 'Трава'], fire: ['Огонь', 'Вогонь'],
  smoke: ['Дым', 'Дим'], fog: ['Туман', 'Туман'], light: ['Свет', 'Світло'],
  rain: ['Дождь', 'Дощ'], snow: ['Снег', 'Сніг'],
};
const own = (object, key) => Object.hasOwn(object, key);
const copy = (value) => structuredClone(value);
const randomId = (prefix) => `${prefix}-${globalThis.crypto.randomUUID()}`;
const fail = (code, message, path, extra = {}) => {
  throw new CommandError(code, message, { path, ...extra });
};

function record(value, path) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    fail('INVALID_VALUE', 'Expected a plain JSON object.', path);
  }
}

function keys(value, allowed, required, path) {
  record(value, path);
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key) || ['__proto__', 'prototype', 'constructor'].includes(key)) {
      fail('UNKNOWN_FIELD', `Unsupported field: ${key}.`, `${path}.${key}`);
    }
  }
  for (const key of required) {
    if (!own(value, key)) fail('INVALID_VALUE', `Missing field: ${key}.`, `${path}.${key}`);
  }
}

function json(value, path = '$', seen = new WeakSet(), depth = 0) {
  if (depth > 40) fail('LIMIT_EXCEEDED', 'JSON nesting is too deep.', path);
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) fail('INVALID_VALUE', 'Numbers must be finite.', path);
    return;
  }
  if (typeof value !== 'object') fail('INVALID_VALUE', 'Only JSON values are accepted.', path);
  if (seen.has(value)) fail('INVALID_VALUE', 'Circular or shared object references are not accepted.', path);
  seen.add(value);
  if (!Array.isArray(value)) record(value, path);
  else if (Object.keys(value).length !== value.length
      || Object.keys(value).some((key, i) => key !== String(i))) {
    fail('INVALID_VALUE', 'Sparse arrays and extra array properties are not accepted.', path);
  }
  for (const key of Object.keys(value)) {
    if (['__proto__', 'prototype', 'constructor'].includes(key)) {
      fail('UNKNOWN_FIELD', 'Prototype-related keys are not accepted.', `${path}.${key}`);
    }
    json(value[key], `${path}.${key}`, seen, depth + 1);
  }
  seen.delete(value);
}

function number(value, min, max, path, integer = false) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max
      || (integer && !Number.isInteger(value))) {
    fail('INVALID_VALUE', `Expected ${integer ? 'an integer' : 'a number'} between ${min} and ${max}.`, path);
  }
}
function bool(value, path) {
  if (typeof value !== 'boolean') fail('INVALID_VALUE', 'Expected a boolean.', path);
}
function text(value, path, max = 160) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u001f]/.test(value)) {
    fail('INVALID_VALUE', `Expected nonempty text of at most ${max} characters.`, path);
  }
}
function id(value, path) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/.test(value)) {
    fail('INVALID_VALUE', 'Expected a stable identifier with 1–96 safe ASCII characters.', path);
  }
}
function array(value, min, max, path) {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    fail('LIMIT_EXCEEDED', `Expected an array with ${min}–${max} entries.`, path);
  }
}
function pair(value, path) {
  if (own(value, 'name') !== own(value, 'nameUk')) {
    fail('MISSING_TRANSLATION', 'Supply name and nameUk together.', path);
  }
  if (own(value, 'name')) {
    text(value.name, `${path}.name`);
    text(value.nameUk, `${path}.nameUk`);
  }
}

const assetKeys = ['id', 'name', 'mime', 'width', 'height', 'src'];
export function validateAsset(asset, path = '$.asset') {
  keys(asset, assetKeys, assetKeys, path);
  id(asset.id, `${path}.id`);
  text(asset.name, `${path}.name`, 512);
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(asset.mime)) {
    fail('INVALID_VALUE', 'Only PNG, JPEG and WebP raster assets are accepted.', `${path}.mime`);
  }
  number(asset.width, 1, LIMITS.dimension, `${path}.width`, true);
  number(asset.height, 1, LIMITS.dimension, `${path}.height`, true);
  if (asset.width * asset.height > LIMITS.imagePixels) fail('LIMIT_EXCEEDED', 'Image pixel budget exceeded.', path);
  if (asset.src !== `/media/${asset.id}`) {
    fail('INVALID_VALUE', 'Assets must reference an imported local media identifier.', `${path}.src`);
  }
  return asset;
}

function points(value, min, max, path, budget) {
  array(value, min, max, path);
  for (let i = 0; i < value.length; i++) {
    array(value[i], 2, 2, `${path}[${i}]`);
    number(value[i][0], 0, 1, `${path}[${i}][0]`);
    number(value[i][1], 0, 1, `${path}[${i}][1]`);
  }
  if (budget) {
    budget.points += value.length;
    if (budget.points > LIMITS.projectPoints) fail('LIMIT_EXCEEDED', 'Project point budget exceeded.', path);
  }
}
function mode(value, path) {
  if (!['add', 'erase'].includes(value)) fail('INVALID_VALUE', 'Mask mode must be add or erase.', path);
}
function stroke(value, path, budget, persisted = true) {
  keys(value, ['mode', 'points', 'radius', 'softness', 'order', 'side'],
    ['mode', 'points', 'radius', 'softness', ...(persisted ? ['order'] : [])], path);
  mode(value.mode, `${path}.mode`);
  points(value.points, 1, LIMITS.strokePoints, `${path}.points`, budget);
  if (own(value, 'side')) {
    if (!['left', 'right'].includes(value.side) || value.points.length < 2 ||
        !value.points.some(p => p[0] !== value.points[0][0] || p[1] !== value.points[0][1])) {
      fail('INVALID_VALUE', 'A one-sided stroke needs a side and a directed line.', path);
    }
  }
  number(value.radius, 0.0001, 0.5, `${path}.radius`);
  number(value.softness, 0, 1, `${path}.softness`);
  if (own(value, 'order')) number(value.order, 0, Number.MAX_SAFE_INTEGER - 1, `${path}.order`, true);
}
function polygon(value, path, budget, persisted = true) {
  keys(value, ['mode', 'points', 'feather', 'order'],
    ['mode', 'points', 'feather', ...(persisted ? ['order'] : [])], path);
  mode(value.mode, `${path}.mode`);
  points(value.points, 3, LIMITS.polygonPoints, `${path}.points`, budget);
  number(value.feather, 0, 0.1, `${path}.feather`);
  if (own(value, 'order')) number(value.order, 0, Number.MAX_SAFE_INTEGER - 1, `${path}.order`, true);
  // Reject a line masquerading as a filled region; concave polygons are accepted.
  const [a, ...rest] = value.points;
  const b = rest.find(p => p[0] !== a[0] || p[1] !== a[1]);
  const hasArea = b && rest.some(p => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) > 1e-12);
  if (!hasArea) fail('INVALID_VALUE', 'A polygon must contain a nonzero area.', `${path}.points`);
}
function fill(value, path, budget, persisted = true) {
  keys(value, ['mode', 'seed', 'tolerance', 'order'], ['mode', 'seed', 'tolerance', ...(persisted ? ['order'] : [])], path);
  mode(value.mode, path + '.mode');
  points([value.seed], 1, 1, path + '.seed', budget);
  number(value.tolerance, 0, 1, path + '.tolerance');
  if (own(value, 'order')) number(value.order, 0, Number.MAX_SAFE_INTEGER - 1, path + '.order', true);
}
function flow(value, path, budget) {
  keys(value, ['points', 'strength', 'kind'], ['points', 'strength'], path);
  if (own(value, 'kind') && !['shore', 'current'].includes(value.kind)) fail('INVALID_VALUE', 'Unknown guide kind.', path);
  points(value.points, 2, LIMITS.flowPoints, `${path}.points`, budget);
  number(value.strength, 0, 1, `${path}.strength`);
  if (!value.points.some(p => p[0] !== value.points[0][0] || p[1] !== value.points[0][1])) {
    fail('INVALID_VALUE', 'A flow guide must have a direction.', `${path}.points`);
  }
}
const paramKeys = ['speed', 'strength', 'scale', 'direction', 'foam', 'gust'];
export function defaultSurfaceDetail(type) {
  return type === 'water' ? 0.25 : 1;
}
function params(value, path, material, partial = false) {
  // Existing version-one projects predate the optional surface control.
  keys(value, [...paramKeys, 'surfaceDetail', 'profile', 'bankWidth', 'shoreStyle', 'impact', 'zoneAnchor', 'fogStyle'], partial ? [] : paramKeys, path);
  for (const key of Object.keys(value)) {
    if (key === 'zoneAnchor') {
      if (material !== 'fog') fail('INVALID_VALUE', 'A zone anchor belongs to a fog layer.', path + '.zoneAnchor');
      array(value.zoneAnchor, 2, 2, path + '.zoneAnchor');
      value.zoneAnchor.forEach((n,i) => number(n, 0, 1, path + '.zoneAnchor[' + i + ']'));
    } else if (key === 'shoreStyle') {
      if (material !== 'water' || !['standard','rocky'].includes(value.shoreStyle))
        fail('INVALID_VALUE', 'Unknown surf style for this material.', path + '.shoreStyle');
    } else if (key === 'fogStyle') {
      if (material !== 'fog' || !['standard','sea-bank'].includes(value.fogStyle))
        fail('INVALID_VALUE', 'Unknown fog style for this material.', path + '.fogStyle');
    } else if (key === 'profile') {
      if (!brushProfiles[material]?.includes(value.profile)) fail('INVALID_VALUE', 'Unknown brush profile for this material.', path + '.profile');
    } else if ((key === 'bankWidth' && material !== 'water') || (key === 'impact' && !['rain','snow'].includes(material))) {
      fail('INVALID_VALUE', 'Parameter does not apply to this material.', path + '.' + key);
    } else if (key === 'scale') number(value[key], 0.1, 4, `${path}.${key}`);
    else if (key === 'direction') number(value[key], -360, 360, `${path}.${key}`);
    else number(value[key], 0, 1, `${path}.${key}`);
  }
}
const gridKeys = ['enabled', 'cellMm', 'pixelsPerMm', 'referenceWidth', 'referenceHeight', 'opacity', 'color', 'offsetX', 'offsetY'];
function grid(value, path, partial = false) {
  keys(value, gridKeys, partial ? [] : gridKeys, path);
  for (const key of Object.keys(value)) {
    const v = value[key], p = `${path}.${key}`;
    if (key === 'enabled') bool(v, p);
    else if (key === 'color') {
      if (typeof v !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(v)) fail('INVALID_VALUE', 'Expected a six-digit hex color.', p);
    } else if (key === 'cellMm') number(v, 1, 200, p);
    else if (key === 'pixelsPerMm') number(v, 0.1, 100, p);
    else if (key === 'referenceWidth' || key === 'referenceHeight') number(v, 64, LIMITS.dimension, p, true);
    else if (key === 'opacity') number(v, 0, 1, p);
    else number(v, -LIMITS.dimension, LIMITS.dimension, p);
  }
}
const viewKeys = ['zoom', 'panX', 'panY', 'rotation', 'locked'];
function view(value, path, partial = false) {
  keys(value, viewKeys, partial ? [] : viewKeys, path);
  for (const key of Object.keys(value)) {
    const v = value[key], p = `${path}.${key}`;
    if (key === 'locked') bool(v, p);
    else if (key === 'zoom') number(v, 0.05, 20, p);
    else if (key === 'rotation') {
      if (![0, 90, 180, 270].includes(v)) fail('INVALID_VALUE', 'Rotation must be 0, 90, 180 or 270 degrees.', p);
    } else number(v, -5, 5, p);
  }
}
function playback(value, path, partial = false) {
  keys(value, ['paused', 'volume'], partial ? [] : ['paused', 'volume'], path);
  if (own(value, 'paused')) bool(value.paused, `${path}.paused`);
  if (own(value, 'volume')) number(value.volume, 0, 1, `${path}.volume`);
}

const requiredLayerKeys = ['id', 'type', 'name', 'nameUk', 'enabled', 'opacity', 'mask', 'flow', 'params'];
const layerKeys = [...requiredLayerKeys, 'interactive'];
function validateLayer(layer, path, budget, asset) {
  keys(layer, layerKeys, requiredLayerKeys, path);
  id(layer.id, `${path}.id`);
  if (!MATERIAL_TYPES.includes(layer.type)) fail('INVALID_VALUE', 'Unknown material type.', `${path}.type`);
  pair(layer, path);
  bool(layer.enabled, `${path}.enabled`);
  if (own(layer, 'interactive')) bool(layer.interactive, `${path}.interactive`);
  number(layer.opacity, 0, 1, `${path}.opacity`);
  params(layer.params, `${path}.params`, layer.type);
  keys(layer.mask, ['strokes', 'polygons', 'raster', 'fills'], ['strokes', 'polygons', 'raster'], `${path}.mask`);
  array(layer.mask.strokes, 0, LIMITS.strokes, `${path}.mask.strokes`);
  array(layer.mask.polygons, 0, LIMITS.polygons, `${path}.mask.polygons`);
  const orders = new Set();
  if (own(layer.mask, 'fills')) array(layer.mask.fills, 0, LIMITS.fills, `${path}.mask.fills`);
  for (const [list, validate] of [['strokes', stroke], ['polygons', polygon], ['fills', fill]]) {
    (layer.mask[list] || []).forEach((mark, i) => {
      const p = `${path}.mask.${list}[${i}]`;
      validate(mark, p, budget);
      if (orders.has(mark.order)) fail('INVALID_VALUE', 'Mask mark order must be unique within a layer.', `${p}.order`);
      orders.add(mark.order);
    });
  }
  if (layer.mask.raster !== null) {
    validateAsset(layer.mask.raster, `${path}.mask.raster`);
    if (asset && Math.abs((layer.mask.raster.width / layer.mask.raster.height) / (asset.width / asset.height) - 1) > 0.005) {
      fail('INVALID_VALUE', 'Raster masks must have the source image aspect ratio (within 0.5%).', `${path}.mask.raster`);
    }
  }
  array(layer.flow, 0, LIMITS.flows, `${path}.flow`);
  layer.flow.forEach((guide, i) => flow(guide, `${path}.flow[${i}]`, budget));
}

export function createLayer(type, layerId = randomId('layer')) {
  if (!MATERIAL_TYPES.includes(type)) fail('INVALID_VALUE', 'Unknown material type.', '$.type');
  id(layerId, '$.id');
  const [name, nameUk] = names[type];
  const adjustments = {
    water: { speed: 0.35, strength: 0.45, foam: 0.3 },
    grass: { speed: 0.3, strength: 0.3, gust: 0.25 },
    fire: { speed: 0.55, strength: 0.7 }, smoke: { speed: 0.2, strength: 0.4 },
    fog: { speed: 0.15, strength: 0.3 }, light: { speed: 0.2, strength: 0.45 },
    rain: { speed: 0.62, strength: 0.68, direction: 106, gust: 0.22 },
    snow: { speed: 0.45, strength: 0.65, direction: 80, gust: 0.5 },
  };
  const weather = type === 'rain' || type === 'snow';
  const polygons = weather ? [{ mode: 'add', points: [[0,0],[1,0],[1,1],[0,1]], feather: 0, order: 0 }] : [];
  return {
    id: layerId, type, name, nameUk, enabled: true, opacity: 1,
    mask: { strokes: [], polygons, raster: null }, flow: [],
    params: { speed: 0.35, strength: 0.45, scale: 1, direction: 0, foam: 0, gust: 0.25, ...adjustments[type] },
  };
}

export function createProject(options = {}) {
  keys(options, ['id', 'name', 'nameUk'], [], '$.options');
  pair(options, '$.options');
  const project = {
    format: FORMAT, version: VERSION, id: options.id || randomId('scene'),
    name: options.name || 'Новая карта', nameUk: options.nameUk || 'Нова мапа', revision: 0,
    asset: null, layers: [],
    grid: { enabled: true, cellMm: 25.4, pixelsPerMm: 1.52, referenceWidth: 1920, referenceHeight: 1080, opacity: 0.22, color: '#e8c060', offsetX: 0, offsetY: 0 },
    view: { zoom: 1, panX: 0, panY: 0, rotation: 0, locked: false },
    playback: { paused: false, volume: 0 },
  };
  return validateProject(project);
}

export function validateProject(project) {
  json(project);
  const required = ['format', 'version', 'id', 'name', 'nameUk', 'revision', 'asset', 'layers', 'grid', 'view', 'playback'];
  keys(project, required, required, '$');
  if (project.format !== FORMAT || project.version !== VERSION) {
    fail('INVALID_FORMAT', 'Unsupported project format or version.', '$.version');
  }
  id(project.id, '$.id');
  pair(project, '$');
  number(project.revision, 0, Number.MAX_SAFE_INTEGER - 1, '$.revision', true);
  if (project.asset !== null) validateAsset(project.asset);
  array(project.layers, 0, LIMITS.layers, '$.layers');
  if (project.asset === null && project.layers.length) fail('NO_IMAGE', 'Import an image before adding material layers.', '$.layers');
  const ids = new Set(), budget = { points: 0 };
  project.layers.forEach((layer, i) => {
    validateLayer(layer, `$.layers[${i}]`, budget, project.asset);
    if (ids.has(layer.id)) fail('DUPLICATE_ID', 'Layer identifiers must be unique.', `$.layers[${i}].id`);
    ids.add(layer.id);
  });
  grid(project.grid, '$.grid');
  view(project.view, '$.view');
  playback(project.playback, '$.playback');
  return project;
}

function findLayer(project, layerId, path) {
  id(layerId, path);
  const layer = project.layers.find(candidate => candidate.id === layerId);
  if (!layer) fail('NOT_FOUND', 'Layer not found.', path, { id: layerId });
  return layer;
}
function nextOrder(mask) {
  let order = -1;
  for (const mark of [...mask.strokes, ...mask.polygons, ...(mask.fills || [])]) order = Math.max(order, mark.order);
  return order + 1;
}
function changed(previous, patch, except = []) {
  return Object.keys(patch).some(key => !except.includes(key) && patch[key] !== previous[key]);
}

/** Apply a transaction to a clone; one failed command rejects the whole batch. */
export function applyCommands(project, commands) {
  validateProject(project);
  json(commands, '$.commands');
  array(commands, 1, LIMITS.commands, '$.commands');
  const draft = copy(project);
  commands.forEach((command, index) => {
    const path = `$.commands[${index}]`;
    record(command, path);
    if (typeof command.type !== 'string') fail('INVALID_COMMAND', 'Command type is required.', `${path}.type`);
    try {
      switch (command.type) {
        case 'project.rename':
          keys(command, ['type', 'name', 'nameUk'], ['type', 'name', 'nameUk'], path);
          pair(command, path);
          draft.name = command.name; draft.nameUk = command.nameUk;
          break;
        case 'map.set': {
          keys(command, ['type', 'asset'], ['type', 'asset'], path);
          validateAsset(command.asset, `${path}.asset`);
          if (draft.asset?.id === command.asset.id) {
            if (assetKeys.some(key => command.asset[key] !== draft.asset[key])) {
              fail('ASSET_CONFLICT', 'An existing asset ID cannot be rebound to different metadata.', `${path}.asset`);
            }
            break;
          }
          draft.asset = copy(command.asset);
          draft.layers = [];
          draft.view = { zoom: 1, panX: 0, panY: 0, rotation: 0, locked: false };
          break;
        }
        case 'layer.add': {
          keys(command, ['type', 'layer'], ['type', 'layer'], path);
          keys(command.layer, layerKeys, ['id', 'type'], `${path}.layer`);
          pair(command.layer, `${path}.layer`);
          if (!draft.asset) fail('NO_IMAGE', 'Import an image before adding a material layer.', path);
          if (draft.layers.some(layer => layer.id === command.layer.id)) fail('DUPLICATE_ID', 'Layer ID already exists.', `${path}.layer.id`);
          const layer = createLayer(command.layer.type, command.layer.id);
          Object.assign(layer, copy(command.layer));
          layer.params = { ...createLayer(command.layer.type, command.layer.id).params, ...(command.layer.params || {}) };
          validateLayer(layer, `${path}.layer`, { points: 0 }, draft.asset);
          draft.layers.push(layer);
          break;
        }
        case 'layer.update': {
          keys(command, ['type', 'id', 'patch'], ['type', 'id', 'patch'], path);
          keys(command.patch, ['name', 'nameUk', 'enabled', 'interactive', 'opacity', 'params'], [], `${path}.patch`);
          pair(command.patch, `${path}.patch`);
          const layer = findLayer(draft, command.id, `${path}.id`);
          if (own(command.patch, 'params')) params(command.patch.params, `${path}.patch.params`, layer.type, true);
          const nextParams = { ...layer.params, ...(command.patch.params || {}) };
          Object.assign(layer, copy(command.patch));
          layer.params = nextParams;
          break;
        }
        case 'layer.remove':
          keys(command, ['type', 'id'], ['type', 'id'], path);
          findLayer(draft, command.id, `${path}.id`);
          draft.layers = draft.layers.filter(layer => layer.id !== command.id);
          break;
        case 'mask.stroke': {
          keys(command, ['type', 'layerId', 'stroke'], ['type', 'layerId', 'stroke'], path);
          stroke(command.stroke, `${path}.stroke`, undefined, false);
          const layer = findLayer(draft, command.layerId, `${path}.layerId`);
          layer.mask.strokes.push({ ...copy(command.stroke), order: nextOrder(layer.mask) });
          break;
        }
        case 'mask.fill': {
          keys(command, ['type', 'layerId', 'fill'], ['type', 'layerId', 'fill'], path);
          fill(command.fill, path + '.fill', undefined, false);
          const layer = findLayer(draft, command.layerId, path);
          (layer.mask.fills ??= []).push({ ...copy(command.fill), order: nextOrder(layer.mask) });
          break;
        }
        case 'mask.polygon': {
          keys(command, ['type', 'layerId', 'polygon'], ['type', 'layerId', 'polygon'], path);
          polygon(command.polygon, `${path}.polygon`, undefined, false);
          const layer = findLayer(draft, command.layerId, `${path}.layerId`);
          layer.mask.polygons.push({ ...copy(command.polygon), order: nextOrder(layer.mask) });
          break;
        }
        case 'mask.raster': {
          keys(command, ['type', 'layerId', 'asset'], ['type', 'layerId', 'asset'], path);
          const layer = findLayer(draft, command.layerId, `${path}.layerId`);
          if (command.asset !== null) validateAsset(command.asset, `${path}.asset`);
          layer.mask.raster = copy(command.asset);
          break;
        }
        case 'mask.clear': {
          keys(command, ['type', 'layerId'], ['type', 'layerId'], path);
          findLayer(draft, command.layerId, `${path}.layerId`).mask = { strokes: [], polygons: [], raster: null };
          break;
        }
        case 'flow.add': {
          keys(command, ['type', 'layerId', 'flow'], ['type', 'layerId', 'flow'], path);
          flow(command.flow, `${path}.flow`);
          findLayer(draft, command.layerId, `${path}.layerId`).flow.push(copy(command.flow));
          break;
        }
        case 'flow.clear': {
          keys(command, ['type', 'layerId', 'kind'], ['type', 'layerId'], path);
          const layer = findLayer(draft, command.layerId, path);
          if (own(command, 'kind') && !['current', 'shore'].includes(command.kind)) fail('INVALID_VALUE', 'Unknown guide kind.', path);
          layer.flow = command.kind ? layer.flow.filter(guide => (guide.kind || 'current') !== command.kind) : [];
          break;
        }
        case 'flow.reverseLast': {
          keys(command, ['type', 'layerId'], ['type', 'layerId'], path);
          const layer = findLayer(draft, command.layerId, path);
          const guide = layer.flow.findLast(item => item.kind !== 'shore');
          if (!guide) fail('NOT_FOUND', 'No current guide to reverse.', path);
          guide.points.reverse();
          break;
        }
        case 'grid.update':
          keys(command, ['type', 'patch'], ['type', 'patch'], path);
          grid(command.patch, `${path}.patch`, true);
          if (draft.view.locked && changed(draft.grid, command.patch)) fail('VIEW_LOCKED', 'Unlock the field before changing the grid.', path);
          Object.assign(draft.grid, copy(command.patch));
          break;
        case 'view.update':
          keys(command, ['type', 'patch'], ['type', 'patch'], path);
          view(command.patch, `${path}.patch`, true);
          if (draft.view.locked && changed(draft.view, command.patch, ['locked'])) fail('VIEW_LOCKED', 'Unlock the field in a prior command before changing its view.', path);
          Object.assign(draft.view, copy(command.patch));
          break;
        case 'playback.update':
          keys(command, ['type', 'patch'], ['type', 'patch'], path);
          playback(command.patch, `${path}.patch`, true);
          Object.assign(draft.playback, copy(command.patch));
          break;
        default:
          fail('INVALID_COMMAND', `Unknown command type: ${command.type}.`, `${path}.type`);
      }
    } catch (error) {
      if (error instanceof CommandError) error.details.commandIndex = index;
      throw error;
    }
  });
  draft.revision += 1;
  return validateProject(draft);
}
