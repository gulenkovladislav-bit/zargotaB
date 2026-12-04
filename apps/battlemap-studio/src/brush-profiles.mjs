// The order is the renderer's integer uniform contract. The project file keeps
// the readable string. Omitted profiles retain the original effect for each material.
export const brushProfiles = Object.freeze({
  water: Object.freeze(['river', 'stream', 'sea', 'shore']),
  grass: Object.freeze(['tall', 'meadow', 'reeds', 'conifer', 'blades', 'canopy', 'wildgrass']),
  fog: Object.freeze(['mist', 'concealment', 'sky']),
  light: Object.freeze(['glow', 'sunshaft', 'moonlight', 'pollen', 'fireflies', 'beacon']),
});

// Tuned on the night stage of Storm Spit. Each brush takes its colour and
// geometry from the current artwork and its own mask.
export const vegetationPresets = Object.freeze({
  canopy: {
    type:'grass', name:'Деревья и кусты', nameUk:'Дерева й кущі', opacity:1,
    params:{profile:'canopy', speed:.7144, strength:1, scale:.81, direction:26, foam:0, gust:.86}
  },
  wildgrass: {
    type:'grass', name:'Луговая трава', nameUk:'Лугова трава', opacity:.98,
    params:{profile:'wildgrass', speed:.76, strength:.98, scale:.6, direction:26, foam:0, gust:.86}
  }
});

export const skyPreset = Object.freeze({
  type:'fog', name:'Небо', nameUk:'Небо', opacity:1,
  params:{profile:'sky', speed:.56, strength:.83, scale:1, direction:0, foam:0, gust:.36}
});

export function profileFor(layer) {
  return layer?.params.profile ?? brushProfiles[layer?.type]?.[0];
}

export function profileCode(layer) {
  return brushProfiles[layer.type]?.indexOf(profileFor(layer)) ?? 0;
}

export const defaultBankWidth = 0.45;
export const defaultImpact = type => type === 'snow' ? 0.7 : 0.65;
