export function maskHasContent(mask) {
  return Boolean(mask?.raster || mask?.fills?.some(mark => mark.mode === 'add') ||
    mask?.strokes?.some(mark => mark.mode === 'add' && mark.points?.length) ||
    mask?.polygons?.some(mark => mark.mode === 'add' && mark.points?.length >= 3));
}

export const isConcealment = layer => layer.type === 'fog' && layer.params?.profile === 'concealment';

// Painted fires in earlier scenes already describe a specific lightable spot.
// Other materials become switches only when the author marks them for play.
export const isEffectAssigned = layer => !isConcealment(layer) && (layer.interactive ?? (layer.type === 'fire'));
export const isLiveEffect = layer => isEffectAssigned(layer) && maskHasContent(layer.mask);
