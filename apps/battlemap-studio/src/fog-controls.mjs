import { localName, t } from './i18n.mjs';
import { icon } from './icons.mjs';
import { patchHTML } from './dom.mjs';
import { fogZoneMap } from './fog-zone-map.mjs';

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function fogControls(shown,resolveAsset,zoneName=localName,heading='liveFogZones') {
  if (!shown?.fog || !shown.project) return '';
  const zones = shown.project.layers.filter(layer => layer.type === 'fog' && layer.params.profile === 'concealment');
  if (!zones.length) return '';
  const open = zones.filter(layer => !layer.enabled).length;
  const disabled = shown.blackout || shown.calibrating;
  const groupName = t(heading);
  const count = t('fogOpenCount').replace('{open}',open).replace('{total}',zones.length);
  const buttons = zones.map(layer => {
    const name = zoneName(layer);
    const label = (layer.enabled ? t('revealZone') : t('coverZone')) + ' · ' + name;
    return `<button type="button" class="fog-zone" data-fog-zone="${escape(layer.id)}" data-fog-hidden="${!layer.enabled}" aria-pressed="${!layer.enabled}" aria-label="${escape(label)}" title="${escape(label)}" ${disabled?'disabled':''}>${icon(layer.enabled?'eyeOff':'eye',14)}<span>${escape(name)}</span></button>`;
  }).join('');
  return `<section class="fog-controls" aria-label="${escape(groupName)}" data-fog-id="${escape(shown.fog.id)}" data-fog-revision="${shown.fog.revision}" data-fog-snapshot="${escape(shown.librarySource?.snapshotId)}">
    <div class="fog-controls-heading"><strong>${escape(groupName)}</strong><span aria-live="polite">${escape(count)}</span><button type="button" data-fog-zone="" data-fog-hidden="true" ${disabled||!open?'disabled':''}>${escape(t('coverAllZones'))}</button></div>
    <div class="fog-zone-list">${buttons}</div>${fogZoneMap(shown,resolveAsset,zoneName)}
  </section>`;
}

export function fogCommand(button) {
  const {fogId,fogRevision,fogSnapshot} = button.closest('.fog-controls').dataset;
  return {presentationId:fogId,expectedRevision:Number(fogRevision),snapshotId:fogSnapshot||null,
    zoneId:button.dataset.fogZone||null,hidden:button.dataset.fogHidden==='true'};
}

export function patchWithFogMap(target, html) {
  const openId = target.querySelector('.fog-map-details[open]')?.closest('.fog-controls')?.dataset.fogId;
  patchHTML(target,html);
  if (!openId) return;
  const map = target.querySelector('.fog-map-details');
  if (map?.closest('.fog-controls')?.dataset.fogId === openId) map.open = true;
}
