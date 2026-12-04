import {fogControls, patchWithFogMap} from './fog-controls.mjs';
import {isLiveEffect,isConcealment,maskHasContent} from './live-effects.mjs';
import {localName, t} from './i18n.mjs';
import {icon, materialIcon} from './icons.mjs';
import {patchHTML} from './dom.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const byId=id=>document.getElementById(id);
export const liveShowLayout=`<section id="live-show" hidden aria-labelledby="live-show-title">
  <div class="show-map"><header class="show-heading"><h1 id="live-show-title"></h1><span id="live-show-status" role="status"></span></header>
    <div id="show-stage-area"><div id="live-monitor"></div><span id="show-screen-message"></span></div>
    <div id="show-output-controls"></div></div>
  <aside class="show-interactions" aria-labelledby="show-controls-title"><h2 id="show-controls-title"></h2>
    <div id="show-fog"></div><div id="show-effects"></div><p id="show-hint"></p></aside>
</section>`;

function controlName(layer,peers) {
  const name=localName(layer);
  const same=peers.filter(other=>localName(other)===name);
  return same.length>1?name+' '+(same.indexOf(layer)+1):name;
}
function effectRow(layer,disabled,name) {
  const verb=layer.type==='fire'?(layer.enabled?'extinguishFire':'lightFire'):(layer.enabled?'disableEffect':'enableEffect');
  return `<button type="button" class="show-switch" data-live-effect="${esc(layer.id)}" data-enabled="${!layer.enabled}" aria-pressed="${layer.enabled}" aria-label="${esc(t(verb)+' · '+name)}" ${disabled?'disabled':''}>
    ${materialIcon(layer.type,22)}<span>${esc(name)}</span><small>${esc(t(verb))}</small></button>`;
}
export function effectCommand(button) {
  const group=button.closest('[data-effect-session]').dataset;
  return {presentationId:group.effectSession,expectedRevision:Number(group.revision),snapshotId:group.snapshot||null,
    layerId:button.dataset.liveEffect,enabled:button.dataset.enabled==='true'};
}

export function renderLiveShow({state,sceneTitle,displayOptions,resolveAsset}) {
  const live=!!state.presentation.project, shown=(live?state.presentation:state.rehearsal)||{};
  const ready=!!shown.project, savedStage=!!shown.librarySource;
  const scene=shown.project||state.project, zones=scene.layers.filter(l=>isConcealment(l)&&maskHasContent(l.mask));
  const effects=scene.layers.filter(isLiveEffect), blocked=!ready||shown.blackout||shown.calibrating;
  const name=sceneTitle||localName(scene)||scene.asset?.name;
  const dashboard=byId('live-show');
  dashboard.dataset.state=live?(shown.blackout?'blackout':'live'):'standby';
  byId('live-show-title').textContent=scene.asset?name:t('chooseShowMap');
  byId('live-show-status').textContent=t(live?(shown.blackout?'tvBlackout':'onPlayerScreen'):'showStandby');
  const message=byId('show-screen-message');
  message.textContent=shown.blackout&&live?t('tvBlackout'):!scene.asset?t('chooseMapFromLibrary'):'';
  message.hidden=!message.textContent;
  byId('show-controls-title').textContent=t('liveSceneControls');
  const fog={...shown,project:{...scene,layers:zones}};
  patchWithFogMap(byId('show-fog'),zones.length?fogControls(fog,resolveAsset,layer=>controlName(layer,zones),live?'liveFogZones':'previewFogZones'):'');
  const group=shown.effects;
  patchHTML(byId('show-effects'),ready&&effects.length?`<div class="show-switches" data-effect-session="${esc(group?.id)}" data-revision="${group?.revision??0}" data-snapshot="${esc(shown.librarySource?.snapshotId)}">${effects.map(l=>effectRow(l,blocked||!group,controlName(l,effects))).join('')}</div>`:'');
  const hint=byId('show-hint');
  hint.textContent=!scene.asset?'':!zones.length&&!effects.length?t('noLiveControls'):!live?t('controlsWhenLive'):shown.calibrating?t('showCalibration'):'';
  hint.hidden=!hint.textContent;
  const screen=state.displays?.find(s=>String(s.id)===String(shown.displayId));
  const screenName=screen?.id==='preview'?t('windowPreview'):screen?.label||t('externalDisplay');
  const output=live
    ?`<span class="show-display">${icon('screen',16)}${esc(screenName)}</span><button data-action="blackout">${icon(shown.blackout?'sun':'moon',16)}${esc(t(shown.blackout?'restore':'blackout'))}</button><button data-action="close-tv">${icon('close',15)}${esc(t('endShow'))}</button>`
    :`<label class="show-display">${icon('screen',16)}<select id="show-display-select" aria-label="${esc(t('display'))}">${displayOptions}</select></label>
      ${scene.asset?`<button class="primary" data-action="start-show" data-rehearsal-id="${esc(shown.id)}" data-fog-revision="${shown.fog?.revision??0}" data-effect-revision="${shown.effects?.revision??0}" ${!ready||(state.preview&&!savedStage)?'disabled':''}>${icon('screen',17)}${esc(t('showPlayers'))}</button>`:`<button class="primary" data-action="library">${icon('library',17)}${esc(t('chooseShowMap'))}</button>`}`;
  patchHTML(byId('show-output-controls'),output);
}
