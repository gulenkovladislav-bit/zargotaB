import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { projectAssets } from './assets.mjs';
import { snapshotDigest } from './library.mjs';

export async function readStarterCollection(root) {
  const directory = path.join(root, 'assets', 'storm-spit');
  const loadJson = async name => JSON.parse(await readFile(path.join(directory, name), 'utf8'));
  const [catalog, common] = await Promise.all(['catalog.json', 'scene.json'].map(loadJson));
  const { variants, ...map } = catalog;
  const stages = await Promise.all(variants.map(async entry => {
    const { layersFile, project:identity, ...labels } = entry;
    const layers = await loadJson(layersFile);
    const project = {...common, ...identity, layers:[...layers, ...common.layers]};
    const unique = new Map(projectAssets(project).map(asset => [asset.id, asset]));
    const assets = await Promise.all([...unique.values()].map(async ({id, name}) => ({
      id, name, data:await readFile(path.join(directory, name), 'base64')
    })));
    return {...labels, bundle:{format:'zargota-battlemap-bundle', version:1, project, assets}};
  }));
  return {map, stages};
}

export async function loadStarterLibrary(service, root) {
  const library = service.readLibrary();
  if (library.revision !== 0) {
    // Upgrade only the shipped night scene with the three local fog banks.
    // Edited scenes have a different snapshot, and cloned maps are ambiguous.
    const shippedNights = new Set([
      '90642e9d852ca6ce521b3d1fa465aad3c2cc0b3bbaeca86eb285a13a840b4a7b',
      'f0a41a340758e0dbb77d8211f0b77a2d78bd40a2f6cbfa8103299ff9ce83e0bf',
      '0e9dd99399c944767a1fc60edb581ab9ad6039ff6086ca3ea9acf299fdfb03b5'
    ]);
    const matches = library.maps.flatMap(map => map.variants
      .filter(stage => shippedNights.has(stage.snapshotId))
      .map(stage => ({mapId:map.id, variantId:stage.id, previous:stage.snapshotId})));
    if (matches.length !== 1) return;
    try {
      const {stages} = await readStarterCollection(root);
      const {bundle} = stages.find(stage => stage.bundle.project.id === 'scene-storm-spit-night');
      const {mapId,variantId,previous} = matches[0];
      if (snapshotDigest(bundle.project) !== previous)
        await service.libraryAction({op:'variant.replace', mapId, variantId, expectedRevision:library.revision, bundle}, previous);
    } catch (error) {
      // The old library remains usable if replacement media cannot be loaded.
      console.warn('Night surf update deferred:', error.code || error.message);
    }
    return;
  }
  const {map, stages} = await readStarterCollection(root);
  return service.installStarterMap(map, stages);
}
