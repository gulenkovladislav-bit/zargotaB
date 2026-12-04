import {localName, t} from './i18n.mjs';

const escape = value => String(value).replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);

// This overview belongs to the GM. The player receives the composited scene.
export function fogZoneMap(presentation, resolveAsset, zoneName=localName) {
  const scene = presentation?.project;
  if (!scene?.asset || !resolveAsset) return '';
  const zones = scene.layers.filter(l => l.type === 'fog' && l.params.profile === 'concealment');
  const disabled = presentation.blackout || presentation.calibrating;
  const pins = zones.map((zone,i) => {
    // A painted zone can be operated spatially as soon as the GM draws it.
    // Imported raster masks can supply their own hand-placed anchor.
    const stroke = zone.mask.strokes.find(mark => mark.mode === 'add');
    const point = zone.params.zoneAnchor ?? stroke?.points[Math.floor(stroke.points.length / 2)]
      ?? zone.mask.fills?.find(mark => mark.mode === 'add')?.seed;
    if (!point) return '';
    const label = t(zone.enabled ? 'openArea' : 'closeArea') + ' · ' + zoneName(zone);
    return '<button type="button" class="fog-map-pin" data-fog-zone="'+escape(zone.id)+'" data-fog-hidden="'+!zone.enabled+
      '" style="left:'+point[0]*100+'%;top:'+point[1]*100+'%" aria-label="'+escape(label)+'" title="'+escape(label)+'"'+
      (disabled?' disabled':'')+'>'+ (i+1) +'</button>';
  }).join('');
  if (!pins) return '';
  return '<details class="fog-map-details"><summary>'+escape(t('fogMap'))+'</summary><div class="fog-map-board">'+
    '<img loading="lazy" decoding="async" alt="" width="'+scene.asset.width+'" height="'+scene.asset.height+
    '" src="'+escape(resolveAsset(scene.asset))+'">'+pins+'</div></details>';
}
