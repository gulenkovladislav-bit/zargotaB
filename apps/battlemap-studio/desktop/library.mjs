import {createHash, randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {atomicJson} from './assets.mjs';
import {validateAsset, validateProject} from '../src/model.mjs';

const textKeys = ['name', 'nameUk', 'caption', 'captionUk'];
const sources = ['expectedDraftRevision', 'bundle'];
const stageKeys = ['mapId', 'variantId'];
const commands = {
  'map.create': [...textKeys, ...sources, 'variantName', 'variantNameUk', 'variantCaption', 'variantCaptionUk'],
  'map.edit': ['mapId', ...textKeys],
  'map.archive': ['mapId'],
  'variant.add': ['mapId', ...sources, ...textKeys],
  'variant.replace': [...stageKeys, ...sources, ...textKeys, 'expectedSnapshotId'],
  'variant.edit': [...stageKeys, ...textKeys],
  'variant.move': [...stageKeys, 'index'],
  'variant.open': [...stageKeys, 'expectedDraftRevision'],
  'variant.present': [...stageKeys, 'displayId', 'expectedPresentation']
};

function fail(code, status = 400, details) {
  throw Object.assign(new Error(code), {code, status, details});
}

export function snapshotDigest(project) {
  return createHash('sha256').update(JSON.stringify(project)).digest('hex');
}

function checkedText(value, limit, emptyAllowed = false) {
  if (typeof value !== 'string' || value.length > limit || (!emptyAllowed && !value.trim())) {
    fail('INVALID_LIBRARY_TEXT');
  }
  return value.trim();
}

function metadata(input, original = {}) {
  // User-authored free text can be shared by both locales. Once separately
  // translated, an untouched field retains both translations.
  const name = checkedText(input.name ?? original.name, 160);
  const caption = checkedText(input.caption ?? original.caption ?? '', 2000, true);
  return {
    name,
    nameUk: checkedText(input.nameUk ?? (input.name !== undefined ? name : original.nameUk ?? name), 160),
    caption,
    captionUk: checkedText(input.captionUk ?? (input.caption !== undefined ? caption : original.captionUk ?? caption), 2000, true)
  };
}

function validId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(id);
}

function validateIndex(index) {
  if (index?.format !== 'zargota-map-library' || index.version !== 1 ||
      !Number.isSafeInteger(index.revision) || index.revision < 0 || !Array.isArray(index.maps) ||
      (index.archivedMaps !== undefined && !Array.isArray(index.archivedMaps))) {
    fail('INVALID_LIBRARY');
  }
  const ids = new Set();
  function entry(item) {
    if (!validId(item?.id) || ids.has(item.id)) fail('INVALID_LIBRARY');
    ids.add(item.id);
    metadata(item);
  }
  for (const map of [...index.maps, ...(index.archivedMaps ?? [])]) {
    entry(map);
    if (!Array.isArray(map.variants) || !map.variants.length) fail('INVALID_LIBRARY');
    for (const variant of map.variants) {
      entry(variant);
      if (typeof variant.snapshot !== 'string' || !/^[a-f0-9]{64}$/.test(variant.snapshot)) fail('INVALID_LIBRARY');
      validateAsset(variant.asset);
    }
  }
}

/** The index contains only labels and content addresses. Saving a label or
 * moving a stage never reads, encodes or copies a raster image or mask. */
export class MapLibrary {
  constructor(directory) {
    this.directory = path.join(directory, 'library');
    this.indexFile = path.join(this.directory, 'index.json');
    this.openUndoFile = path.join(this.directory, 'last-open.json');
    this.index = {format:'zargota-map-library', version:1, revision:0, maps:[]};
  }

  async initialize() {
    try {
      const index = JSON.parse(await readFile(this.indexFile, 'utf8'));
      validateIndex(index);
      this.index = index;
    } catch (error) {
      if (error.code !== 'ENOENT') fail('LIBRARY_UNREADABLE', 500, {reason:error.code || error.message});
    }
  }

  get revision() { return this.index.revision; }

  list() {
    return {
      revision:this.revision,
      maps:this.index.maps.map(({variants, ...map}) => ({
        ...map,
        variants:variants.map(({snapshot, ...variant}) => ({...structuredClone(variant), snapshotId:snapshot}))
      }))
    };
  }

  check(packet) {
    const fields = packet && Object.hasOwn(commands, packet.op) && commands[packet.op];
    if (!fields || Object.keys(packet).some(k => !['op', 'expectedRevision', ...fields].includes(k))) {
      fail('INVALID_LIBRARY_COMMAND');
    }
    if (packet.expectedRevision !== this.revision) {
      fail('LIBRARY_REVISION_CONFLICT', 409, {expected:packet.expectedRevision, actual:this.revision});
    }
    if (packet.op === 'map.archive' && !validId(packet.mapId)) fail('INVALID_LIBRARY_COMMAND');
  }

  find(mapId, variantId, index = this.index) {
    const map = index.maps.find(item => item.id === mapId);
    if (!map) fail('MAP_NOT_FOUND', 404);
    const variant = map.variants.find(item => item.id === variantId);
    if (!variant) fail('VARIANT_NOT_FOUND', 404);
    return {map, variant};
  }

  // Old undo records still contain the complete project after archival.
  // They must reopen as independent drafts without a dangling Save target.
  activeSource(source) {
    const map = source && this.index.maps.find(item => item.id === source.mapId);
    return map?.variants.some(variant => variant.id === source.variantId) ? source : null;
  }

  async saveSnapshot(project) {
    const hash = snapshotDigest(project);
    const file = path.join(this.directory, 'snapshots', hash + '.json');
    // Atomic rename makes an interrupted write unobservable to the catalog.
    await atomicJson(file, project);
    return hash;
  }

  async readSnapshot(hash) {
    if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) fail('INVALID_SNAPSHOT');
    const file = path.join(this.directory, 'snapshots', hash + '.json');
    const project = JSON.parse(await readFile(file, 'utf8'));
    if (snapshotDigest(project) !== hash) fail('INVALID_SNAPSHOT');
    return validateProject(project);
  }

  async rememberOpen(previous, next, previousSource) {
    if (!previous.asset) return;
    const before = await this.saveSnapshot(previous);
    await atomicJson(this.openUndoFile, {before, after:snapshotDigest(next), previousSource});
  }

  async previousDraftFor(project) {
    try {
      const recovery = JSON.parse(await readFile(this.openUndoFile, 'utf8'));
      if (recovery.after === snapshotDigest(project)) {
        return {project:await this.readSnapshot(recovery.before), source:recovery.previousSource ?? null};
      }
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('Library opening history unavailable:', error.code || error.message);
    }
    return null;
  }

  async makeVariant(info, project) {
    return {id:randomUUID(), ...info, asset:project.asset, snapshot:await this.saveSnapshot(project)};
  }

  async writeIndex(next) {
    await atomicJson(this.indexFile, next);
    this.index = next;
  }

  async installStarterMap(labels, stages) {
    const map = {id:randomUUID(), ...metadata(labels), variants:[]};
    for (const {labels:stageLabels, project} of stages) {
      map.variants.push(await this.makeVariant(metadata(stageLabels), project));
    }
    await this.writeIndex({...this.index, revision:1, maps:[map]});
    return {mapId:map.id, variantId:map.variants[0].id};
  }

  /** Called inside the service's shared mutation queue after checking revisions. */
  async change(packet, project, fromDraft = false) {
    const next = {...this.index, maps:this.index.maps.slice(), revision:this.revision + 1};
    let map, variant;
    if (packet.op === 'map.create') {
      map = {id:randomUUID(), ...metadata(packet, project), variants:[]};
      next.maps.push(map);
    } else {
      const mapIndex = next.maps.findIndex(item => item.id === packet.mapId);
      if (mapIndex < 0) fail('MAP_NOT_FOUND', 404);
      const existing = next.maps[mapIndex];
      map = {...existing, variants:existing.variants.slice()};
      next.maps[mapIndex] = map;
    }

    if (packet.op === 'map.archive') {
      next.archivedMaps = [...(next.archivedMaps ?? []), map];
      next.maps = next.maps.filter(item => item.id !== map.id);
      if (next.lastDraftSave?.mapId === map.id) delete next.lastDraftSave;
    } else if (packet.op === 'map.edit') {
      Object.assign(map, metadata(packet, map));
    } else if (packet.op === 'map.create' || packet.op === 'variant.add') {
      const info = packet.op === 'map.create'
        ? metadata({name:packet.variantName, nameUk:packet.variantNameUk, caption:packet.variantCaption,
                    captionUk:packet.variantCaptionUk}, {name:'Исходный вид', nameUk:'Початковий вигляд'})
        : metadata(packet, project);
      variant = await this.makeVariant(info, project);
      map.variants.push(variant);
    } else {
      const {variant:current} = this.find(map.id, packet.variantId, next);
      const from = map.variants.indexOf(current);
      if (packet.op === 'variant.move') {
        if (!Number.isInteger(packet.index) || packet.index < 0 || packet.index >= map.variants.length) {
          fail('INVALID_VARIANT_INDEX');
        }
        map.variants.splice(from, 1);
        map.variants.splice(packet.index, 0, current);
        variant = current;
      } else {
        variant = {...current, ...metadata(packet, current)};
        if (packet.op === 'variant.replace') {
          variant.asset = project.asset;
          variant.snapshot = await this.saveSnapshot(project);
        }
        map.variants[from] = variant;
      }
    }
    if (fromDraft) {
      // Commit the save destination with the stage. A lost response or restart
      // after the index rename must still resolve Save to the same stage.
      next.lastDraftSave = {mapId:map.id, variantId:variant.id, snapshotId:variant.snapshot, savedDraftRevision:project.revision};
    }
    await this.writeIndex(next);
    return {mapId:map.id, ...(variant ? {variantId:variant.id} : {})};
  }
}
