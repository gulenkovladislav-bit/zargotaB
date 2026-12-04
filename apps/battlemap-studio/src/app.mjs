import { fogControls, fogCommand, patchWithFogMap } from './fog-controls.mjs';
import {preferredDisplay} from './displays.mjs';
import { createLibraryUI } from './library-ui.mjs';
import {liveShowLayout, renderLiveShow, effectCommand} from './live-show.mjs';
import { connect } from './client.mjs';
import { patchHTML, patchElement } from './dom.mjs';
import { BattlemapRenderer } from './renderer.mjs';
import { rasterizeMask, shorelinePath, sampleColorRegion } from './masks.mjs';
import { brushProfiles, profileFor, vegetationPresets, skyPreset, defaultBankWidth, defaultImpact } from './brush-profiles.mjs';
import { MATERIAL_TYPES, createLayer, defaultSurfaceDetail } from './model.mjs';
import { isConcealment, isEffectAssigned } from './live-effects.mjs';
import { t, getLocale, setLocale, localName } from './i18n.mjs';
import { icon, materialIcon } from './icons.mjs';

const $ = id => document.getElementById(id);
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
const clone = value => structuredClone(value);
const inside = point => point && Number.isFinite(point.x) && Number.isFinite(point.y) && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1;
const pointArray = point => [Number(point.x.toFixed(6)),Number(point.y.toFixed(6))];
const weatherTypes = ['rain', 'snow'];
const isWeather = type => weatherTypes.includes(type);
const blankMask = mask => !mask.raster && !mask.polygons.length && !mask.strokes.length && !mask.fills?.length;
const coast = layer => profileFor(layer) === 'shore';
const conifer = layer => ['conifer','canopy'].includes(profileFor(layer));
const beacon = layer => profileFor(layer) === 'beacon';
const skyLayer = layer => profileFor(layer)==='sky';
const layerGlyph = layer => skyLayer(layer)?'sky':conifer(layer)?'trees':layer.type;
const paintsInResult = layer => skyLayer(layer) || profileFor(layer)==='concealment' || Boolean(vegetationPresets[profileFor(layer)]);
const acceptsGuides = layer => layer?.type === 'water' || conifer(layer) || beacon(layer);
const guideTool = layer => beacon(layer) ? 'beaconTool' : conifer(layer) ? 'branchTool' : coast(layer) ? 'shoreTool' : 'flowTool';
const visibleGuides = layer => (acceptsGuides(layer) ? layer.flow : []).filter(g => (g.kind === 'shore') === coast(layer));
const stripMask = mask => !mask.raster && !mask.polygons.length && !mask.fills?.length && mask.strokes.every(s => s.side);
const pct = value => `${Math.round(value * 100)}%`;
const number = value => new Intl.NumberFormat(getLocale(),{maximumFractionDigits:2}).format(value);
let api, state, renderer, tvRenderer, frameId, unsub, resizeObserver;
let libraryUI;
let languageChange;
let nextMonitorFrame = 0;
let playerSceneKey, playerSceneReady, rehearsalRequest;
let selectedId = null, tool = 'brush', editorMode = 'prepare', panelTab = 'brush', showMask = false;
let brushPixels = 100, brushSoftness = .5, selectedDisplay = '', currentCursor = null, drag = null;
let shoreSide = 'right', fillTolerance = .27;
let measuredMm = 100, manualDisplay = false;
let maskCanvas = null, maskCacheKey = '', maskGeneration = 0, drawDirty = true, stateKey = '', loading = false;
let transient = null, transientFrame = 0, zoomTimer = 0, zoomPatch = null, spacePan = false;
let activeControl = null, viewGesture = null, pendingEdits = 0, ignoredControl = null;
const materialRequests = new Map(), busyActions = new Set();
const pendingViews = [];
let materialChoice = 0, pendingActions = 0, cameraMotion = null;
let toastTimer, loadGeneration = 0, lastImageId = null, renderingNotice = false, disposed = false;
let renderedState = {ready:false,projectId:null,revision:null,previewId:null,sequence:-1};

function project() { return state?.preview?.project || state?.project; }
function selectedLayer() { return (transient||project())?.layers.find(layer => layer.id === selectedId) || null; }
function actionButton(action,label,iconName,extra='') {
  return `<button type="button" data-action="${action}" title="${escape(t(label))}" ${extra}>${iconName?icon(iconName):''}<span>${escape(t(label))}</span></button>`;
}
function iconButton(action,label,iconName,extra='') {
  return `<button type="button" class="icon-button" data-action="${action}" title="${escape(t(label))}" aria-label="${escape(t(label))}" ${extra}>${icon(iconName)}</button>`;
}
function toast(message,error=false,action=null) {
  const el=$('toast'); if(!el || api?.mode==='player') return;
  el.textContent=message;el.classList.toggle('error',error);el.classList.add('show');
  if(action) {
    const button=document.createElement('button');
    button.type='button';button.textContent=action.label;
    button.onclick=()=>{el.classList.remove('show');action.run();};
    el.append(' ',button);
  }
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),action?9000:4500);
}
function report(error) {
  console.error('Battlemap Studio',error);
  const code=String(error?.code || error?.message || '');
  let key='errorAction';
  if(/REVISION|CONFLICT|STALE|PREVIEW_EXPIRED/.test(code))key='errorConflict';
  else if(code==='PRESENTATION_CHANGED')key='fogChanged';
  else if(code==='LOCKED_DISPLAY_CHANGE')key='displayMismatch';
  else if(code==='STALE_RULER')key='staleRuler';
  else if(code==='INVALID_MEASUREMENT')key='invalidMeasurement';
  else if(code==='PREVIEW_ACTIVE')key='previewExit';
  else if(/LOCKED/.test(code))key='errorLocked';
  else if(/NO_IMAGE|NO_MAP/.test(code))key='noImage';
  else if(/IMAGE|ASSET|IMPORT|DECODE/.test(code))key='errorImage';
  toast(t(key),true);
}
async function run(task,success) {
  try { const result=await task();if(success)toast(t(success));return result; }
  catch(error){report(error);return null;}
}
async function commit(commands,options={}) {
  if(state?.preview){toast(t('previewExit'));return null;}
  pendingEdits++;updateSaveStatus();
  try{return await run(async()=>{
    const snapshot=await api.execute(commands,options);
    if(snapshot?.project)await consume(snapshot);
    return snapshot;
  });}finally{pendingEdits--;updateSaveStatus();}
}
function updateSaveStatus(){
  const el=$('save-state');if(!el)return;
  const source=state?.draftLibrarySource;
  const key=pendingEdits?'processing':activeControl||viewGesture?'liveAdjustment':!source?'projectSavedLocally'
    :source.savedDraftRevision===state.project.revision?'libraryClean':'libraryDirty';
  el.textContent=t(key);
}
function confirmAction(title,description,confirmLabel='accept',layerName='') {
  const dialog=$('confirmation');
  return new Promise(resolve=>{
    dialog.innerHTML=`<h2>${escape(t(title).replace('{name}',()=>layerName))}</h2><p>${escape(t(description))}</p><div class="dialog-actions"><button value="cancel">${escape(t('cancel'))}</button><button class="primary" value="confirm">${escape(t(confirmLabel))}</button></div>`;
    const finish=value=>{dialog.close();dialog.onclick=null;dialog.oncancel=null;resolve(value);};
    dialog.onclick=e=>{const button=e.target.closest('button');if(button)finish(button.value==='confirm');};
    dialog.oncancel=e=>{e.preventDefault();finish(false);};
    dialog.showModal();
  });
}
async function removeLayer(id) {
  const draft=state.project,layer=draft.layers.find(item=>item.id===id);
  if(!layer || state.preview)return;
  const name=localName(layer);
  if(!await confirmAction('deleteTitle','deleteText','remove',name))return;
  const revision=draft.revision;
  const result=await commit([{type:'layer.remove',id}],{guard:current=>current.revision===revision});
  if(result?.project.revision!==revision+1)return;
  toast(t('removedNamedLayer').replace('{name}',()=>name),false,{
    label:t('restoreLayer'),run:()=>run(()=>api.undo(revision+1))
  });
}
function headerHTML() {
  const source=state?.draftLibrarySource;
  const canSave=!!state?.project.asset&&!state.preview;
  const fileActions=`<details id="project-files" ${$('project-files')?.open?'open':''}><summary>${escape(t('fileMenu'))}${icon('down',12)}</summary><div>${actionButton('open','open','folder')}${actionButton('save','save','save',canSave?'':'disabled')}</div></details>`;
  return `<header class="app-header"><div class="brand"><div class="brand-symbol">Z</div><div><div class="brand-name">ZARGOTA</div><div class="brand-subtitle">${escape(t('studio'))}</div></div></div>
  <nav class="mode-tabs" aria-label="${escape(t('controls'))}"><button data-mode="prepare" class="${editorMode==='prepare'?'active':''}" aria-pressed="${editorMode==='prepare'}">${icon('brush',16)}${escape(t('prepare'))}</button><button data-mode="play" class="${editorMode==='play'?'active':''}" aria-pressed="${editorMode==='play'}">${icon('screen',16)}${escape(t('play'))}</button></nav>
  <div class="header-actions">${editorMode==='play'?actionButton('library','chooseShowMap','library','id="show-library" aria-haspopup="dialog"'):
    actionButton('library','libraryTitle','library','aria-haspopup="dialog"')+actionButton('library-save',source?'saveStageChanges':'saveToLibrary','save',canSave?'':'disabled')+fileActions+`<span class="header-separator"></span><div class="locale" aria-label="RU / UK"><button data-locale="ru" class="${getLocale()==='ru'?'active':''}" aria-pressed="${getLocale()==='ru'}">RU</button><button data-locale="uk" class="${getLocale()==='uk'?'active':''}" aria-pressed="${getLocale()==='uk'}">UK</button></div><span class="header-separator"></span><button class="primary" data-action="present" id="show-tv">${icon('screen',18)}<span>${escape(t('showTV'))}</span></button>`}</div></header>`;
}
function mountEditor() {
  $('app').innerHTML=`<div class="app-shell">${headerHTML()}<section class="ai-preview-banner" id="ai-banner" aria-live="polite"></section><div class="workspace">
    <aside class="sidebar"><h2 class="side-heading" data-label="brushes"></h2><div class="brush-palette" id="brush-palette"></div><section class="weather-section"><h2 class="side-heading" data-label="weather"></h2><div id="weather-switches"></div></section><section class="layers-section"><div class="layers-title"><h2 class="side-heading" data-label="layers"></h2><button id="add-layer" class="icon-button quiet" data-action="add-layer">${icon('plus',17)}</button></div><div class="layers-list" id="layers-list"></div></section><div class="project-actions"><button data-action="import">${icon('upload',15)}<span data-label="import"></span></button></div></aside>
    <section class="canvas-column"><div class="canvas-title"><h1 id="project-title"></h1><span class="image-meta" id="image-meta"></span><button class="quiet" id="pause-button" data-action="pause"></button></div>
      <div class="canvas-workspace"><div class="canvas-tools" id="canvas-tools"></div><div class="stage-area" id="stage-area"><div class="stage" id="stage"><canvas id="map-canvas"></canvas><canvas id="overlay"></canvas></div><div class="empty-state" id="empty-state"></div><div class="drop-overlay" id="drop-overlay"></div><div class="loading-overlay" id="loading-overlay" hidden><i class="spinner"></i><span data-label="loading"></span></div></div><div class="stage-caption"><span id="tool-symbol">${icon('brush',14)}</span><span id="tool-hint"></span><span id="brush-coordinates"></span></div></div>
      <div class="canvas-bottom" id="canvas-bottom"></div></section>
    <aside class="right-sidebar"><section class="inspector"><div class="inspector-tabs" id="inspector-tabs"></div><div class="inspector-content" id="inspector-content"></div></section>
      <section class="tv-panel"><div class="tv-heading"><i class="tv-dot" id="tv-dot"></i><h2 data-label="shownOnTV"></h2><button class="icon-button quiet" data-action="close-tv" id="close-tv">${icon('close',15)}</button></div><div class="tv-preview" id="tv-preview"><canvas id="tv-canvas"></canvas><div class="tv-placeholder" id="tv-placeholder">${icon('screen',24)}<span data-label="noTV"></span></div></div><div class="tv-status" id="tv-status"></div><div class="tv-actions"><select id="display-select"></select><button data-action="blackout" id="blackout-button"></button></div><div id="tv-fog-controls"></div></section></aside>
    </div>${liveShowLayout}<footer class="footer"><span class="agent-status" id="agent-status"><i></i><span data-label="aiReady"></span></span><span id="save-state"></span></footer></div>`;
  renderer=new BattlemapRenderer($('map-canvas'),{resolveAsset:api.resolveAsset,onError:rendererError});
  tvRenderer=new BattlemapRenderer($('tv-canvas'),{resolveAsset:api.resolveAsset,onError:rendererError});
  resizeObserver=new ResizeObserver(()=>resizeCanvases());resizeObserver.observe($('stage-area'));resizeObserver.observe($('tv-preview'));
  resizeObserver.observe($('show-stage-area'));
  libraryUI=createLibraryUI({
    api, getState:()=>state, getDisplay:()=>selectedDisplay,
    setDisplay:value=>{selectedDisplay=value;manualDisplay=true;renderTV();}, toast,onCatalog:renderUI,
    showOnly:()=>editorMode==='play',
  });
  bindEditor();renderUI();resizeCanvases();
  void libraryUI.refresh();
}
function rendererError(error) {
  console.error('Battlemap renderer',error);
  if(!renderingNotice && api?.mode!=='player'){renderingNotice=true;toast(t('errorRenderer'),true);}
}
function renderUI() {
  if(!state || api.mode==='player')return;
  const p=project();
  document.documentElement.lang=getLocale();
  // Keep canvas nodes and interaction listeners intact while translating controls.
  const oldHeader=document.querySelector('.app-header');if(oldHeader)patchElement(oldHeader,headerHTML());
  const show=editorMode==='play';
  document.querySelector('.app-shell').classList.toggle('in-show',show);
  $('live-show').hidden=!show;
  if(show){
    renderTV();libraryUI?.sync();
    return;
  }
  document.querySelectorAll('[data-label]').forEach(el=>el.textContent=t(el.dataset.label));
  $('agent-status').title=t('aiInfo');
  $('drop-overlay').textContent=t('dropHint');
  $('add-layer').title=t(profileFor(selectedLayer())?'newBrushLayer':'addLayer');$('add-layer').setAttribute('aria-label',t('addLayer'));
  $('add-layer').disabled=!p.asset || !!state.preview;
  $('project-title').textContent=libraryUI?.sourceNames() || localName(p) || p.asset?.name || t('stageEmpty');
  $('project-title').title=p.asset?.name||'';
  $('image-meta').textContent=p.asset?`${p.asset.width} × ${p.asset.height}`:'';
  patchHTML($('pause-button'),icon(p.playback.paused?'play':'pause',15));
  $('pause-button').title=t(p.playback.paused?'resume':'pause');$('pause-button').setAttribute('aria-label',$('pause-button').title);$('pause-button').disabled=!p.asset;
  $('show-tv').disabled=!p.asset || !!state.preview;
  const current = selectedLayer();
  const materialButton = (type, label, picture, active, preset) =>
    `<button class="material-button ${active?'active':''}" data-material="${preset==='canopy'?'trees':type}" ${preset?`data-vegetation="${preset}" title="${escape(t(preset+'Hint'))}"`:''} aria-pressed="${active}" ${!p.asset||state.preview?'disabled':''}>${materialIcon(picture)}<span>${escape(t(label))}</span></button>`;
  const palette = [
    `<button class="material-button fog-tool ${current&&isConcealment(current)?'active':''}" data-action="fog-tool" aria-pressed="${!!current&&isConcealment(current)}" title="${escape(t('zoneHint'))}" ${!p.asset||state.preview?'disabled':''}>${icon('concealment',21)}<span>${escape(t('concealment'))}</span></button>`,
    materialButton('grass','trees','trees',conifer(current),'canopy'),
    materialButton('grass','grass','grass',current?.type==='grass'&&!conifer(current),'wildgrass')
  ];
  for (const type of MATERIAL_TYPES.filter(type=>type!=='grass'&&!isWeather(type)))
    palette.push(materialButton(type,type==='fog'?'shortMist':type,type,current?.type===type&&(type!=='fog'||profileFor(current)==='mist')));
  palette.push(materialButton('sky','sky','sky',skyLayer(current)));
  patchHTML($('brush-palette'),palette.join(''));
  const weatherButtons=weatherTypes.map(type=>{
    const enabled=p.layers.some(layer=>layer.type===type&&layer.enabled);
    return `<button class="weather-button ${enabled?'active':''}" data-action="weather-${type}" aria-pressed="${enabled}" ${!p.asset||state.preview?'disabled':''}>${materialIcon(type,25)}<span>${escape(t(type))}</span></button>`;
  });
  patchHTML($('weather-switches'),weatherButtons.join(''));
  patchHTML($('layers-list'),p.layers.length?p.layers.map(layer=>`<div class="layer-row ${layer.id===selectedId?'selected':''} ${!layer.enabled?'disabled':''}"><button class="icon-button quiet" data-toggle-layer="${escape(layer.id)}" aria-label="${escape(t(layer.enabled?'layerOn':'layerOff'))}" title="${escape(t(layer.enabled?'layerOn':'layerOff'))}" ${state.preview?'disabled':''}>${icon(layer.enabled?'eye':'eyeOff',16)}</button><button class="layer-select" title="${escape(layerLabel(layer))}" data-select-layer="${escape(layer.id)}" aria-pressed="${layer.id===selectedId}">${materialIcon(layerGlyph(layer),26)}<span>${escape(layerLabel(layer))}</span></button><button class="icon-button quiet remove-layer" data-remove-layer="${escape(layer.id)}" title="${escape(t('deleteLayer'))}" aria-label="${escape(t('deleteLayer'))}" ${state.preview?'disabled':''}>${icon('trash',13)}</button></div>`).join(''):`<p class="sidebar-note">${escape(t('noLayers'))}</p>`);
  renderTools();renderBottom();renderInspector();renderTV();renderBanner();libraryUI?.sync();
  $('empty-state').hidden=!!p.asset;
  if(!p.asset)patchHTML($('empty-state'),`<h2>${escape(t('emptyTitle'))}</h2><p>${escape(t('emptyText'))}</p>${libraryUI?.homeCards()||''}<div class="empty-actions"><button class="primary" data-action="browse-library">${icon('library',17)}${escape(t('libraryTitle'))}</button><button data-action="import">${icon('upload',17)}${escape(t('import'))}</button></div><button class="quiet" data-action="demo">${escape(t('demo'))}</button>`);
  updateSaveStatus();for(const action of busyActions)setActionBusy(action,true);
  drawDirty=true;
}
function renderBanner() {
  const el=$('ai-banner');el.classList.toggle('visible',!!state.preview);
  patchHTML(el,state.preview?`${icon('spark',23)}<div><strong>${escape(t('aiPreview'))}</strong><p>${escape(t('aiPreviewDetail'))}</p></div><button data-action="cancel-preview">${escape(t('cancel'))}</button><button class="primary" data-action="accept-preview">${escape(t('accept'))}</button>`:'');
}
function renderTools() {
  const layer=selectedLayer(),p=project();
  const tools=[['brush','paintTool'],['fill','fillTool'],['erase','eraseTool'],['flow',guideTool(layer)],['protect','protectTool'],['pan','panTool']];
  patchHTML($('canvas-tools'),`<div class="tool-group">${tools.map(([name,label])=>`<button class="icon-button ${tool===name?'active':''}" data-tool="${name}" title="${escape(t(label))}" aria-label="${escape(t(label))}" aria-pressed="${tool===name}" ${!p.asset||state.preview||(!['pan','flow'].includes(name)&&!layer)?'disabled':''}>${icon(name,18)}</button>`).join('')}</div><span class="tool-divider"></span><div class="view-switch"><button data-view="mask" class="${showMask&&editorMode==='prepare'?'active':''}" aria-pressed="${showMask&&editorMode==='prepare'}">${escape(t('mask'))}</button><button data-view="effect" class="${!showMask||editorMode==='play'?'active':''}" aria-pressed="${!showMask||editorMode==='play'}">${escape(t('effect'))}</button></div>`);
  const brushHint=({sky:'skyHint',concealment:'zoneHint',beacon:'beaconHint',conifer:'coniferHint',canopy:'canopyHint',wildgrass:'wildgrassHint',blades:'bladesHint',sunshaft:'forestLightHint',moonlight:'forestLightHint',pollen:'motesHint',fireflies:'motesHint'})[profileFor(layer)] || (layer?.type==='grass'?'grassHint':'brushHint');
  const flowHint=beacon(layer)?'beaconHint':conifer(layer)?'branchHint':coast(layer)?(stripMask(layer.mask)?'shoreDrawHint':'shoreMaskHint'):layer&&blankMask(layer.mask)?'flowBlank':'flowHint';
  const hint=tool==='fill'?'fillHint':isWeather(layer?.type)&&tool==='pan'?'weatherHint':tool==='flow'?flowHint:tool==='protect'?'protectHint':tool==='pan'?'panTool':brushHint;
  patchHTML($('tool-symbol'),icon(tool,14));$('tool-hint').textContent=state.preview?t('previewExit'):editorMode==='play'?t('previewSeparate'):t(hint);
  $('overlay').classList.toggle('pan-cursor',tool==='pan'||spacePan||editorMode==='play');
}
function renderBottom() {
  const p=project(),disabled=!p.asset?'disabled':'';
  patchHTML($('canvas-bottom'),`${iconButton('undo','undo','undo',state.history?.canUndo&&!state.preview?'':'disabled')}${iconButton('redo','redo','redo',state.history?.canRedo&&!state.preview?'':'disabled')}<span class="tool-divider"></span>${iconButton('zoom-out','zoom','minus',disabled)}<span class="zoom-display">${pct((transient||p).view.zoom)}</span>${iconButton('zoom-in','zoom','plus',disabled)}${iconButton('fit','fit','fit',disabled)}${iconButton('rotate','rotate','rotate',disabled)}<button class="icon-button ${p.grid.enabled?'active':''}" data-action="grid-toggle" title="${escape(t('grid'))}" aria-label="${escape(t('grid'))}" ${disabled}>${icon('grid',17)}</button><button class="lock-button ${p.view.locked?'active':''}" data-action="lock" title="${escape(t(p.view.locked?'unlock':'lock'))}" aria-pressed="${p.view.locked}" ${disabled}>${icon(p.view.locked?'lock':'unlock',16)}<span>${escape(t(p.view.locked?'locked':'lock'))}</span></button>`);
}
function rangeField(key,label,value,min,max,step,display,attributes='') {
  return `<label class="field"><span class="field-heading"><span>${escape(t(label))}</span><output data-output="${key}">${escape(display)}</output></span><input type="range" data-control="${key}" min="${min}" max="${max}" step="${step}" value="${value}" style="--range-progress:${100*(value-min)/(max-min)}%" aria-label="${escape(t(label))}" ${attributes}></label>`;
}
function numericField(key,label,value,min,max,step='1',suffix='') {
  return `<label class="field numeric"><span class="field-heading">${escape(t(label))}${suffix?` · ${escape(suffix)}`:''}</span><input type="number" data-control="${key}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${escape(t(label))}"></label>`;
}
function toggleField(key,label,checked,disabled=false) {
  return `<label class="toggle-row"><span>${escape(t(label))}</span><input type="checkbox" data-control="${key}" ${checked?'checked':''} ${disabled?'disabled':''} aria-label="${escape(t(label))}"></label>`;
}
function liveAuthoringFields(layer) {
  const zone=isConcealment(layer), assigned=isEffectAssigned(layer);
  const toggle=zone?'':toggleField('layer.interactive','liveAssignment',assigned);
  const name=zone||assigned ? `<label class="field live-control-name"><span class="field-heading">${escape(t('liveControlName'))}</span><input id="live-name-${escape(layer.id)}" data-live-name="${escape(layer.id)}" type="text" maxlength="160" value="${escape(localName(layer))}"></label>` : '';
  const newZone=zone?actionButton('new-fog-zone','newFogZone','plus','class="new-fog-zone"'):'';
  return `<div class="live-authoring">${toggle}${name}${newZone}</div>`;
}
function brushPicker(layer) {
  if(skyLayer(layer))return '';
  const options=brushProfiles[layer.type]?.filter(profile=>profile!=='sky');
  if(!options)return '';
  const buttons=options.map(profile=>`<button data-profile="${profile}" aria-pressed="${profile===profileFor(layer)}">${icon(profile,17)}${escape(t(profile))}</button>`).join('');
  const picker=`<div class="profile-picker" role="group" aria-label="${escape(t(layer.type==='light'?'lightBrush':'brushProfile'))}">${buttons}</div>`;
  if (!vegetationPresets[profileFor(layer)]) return picker;
  const previous = $('vegetation-profiles');
  const expanded = previous?.dataset.layer === layer.id && previous.open;
  return `<details id="vegetation-profiles" data-layer="${escape(layer.id)}" ${expanded?'open':''}><summary>${escape(t('vegetationProfile'))}</summary>${picker}</details>`;
}
function guideControls(layer) {
  if(!acceptsGuides(layer))return '';
  const shore=coast(layer), guides=visibleGuides(layer);
  const draw=`<button data-action="draw-flow" aria-pressed="${tool==='flow'&&showMask}" title="${escape(t(guideTool(layer)))}">${icon(beacon(layer)?'beacon':conifer(layer)?'conifer':shore?'shore':'flow',15)}${escape(t(beacon(layer)?'beaconAxis':conifer(layer)?'branchAxis':shore?'shoreLine':'flow'))} <kbd>F</kbd></button>`;
  const reverse=`<button data-action="reverse-flow" title="${escape(t('reverseFlowTip'))}" ${guides.length?'':'disabled'}>${icon('reverseFlow',15)}${escape(t('reverseFlow'))}</button>`;
  const sides=['left','right'].map(side=>`<button data-shore-side="${side}" aria-pressed="${shoreSide===side}">${escape(t(side==='left'?'shoreLeft':'shoreRight'))}</button>`).join('');
  return `<div class="water-actions">${draw}${shore||conifer(layer)||beacon(layer)?'':reverse}</div>`+
    (shore&&stripMask(layer.mask)?`<div class="shore-sides">${sides}</div>`:'');
}
function layerLabel(layer) {
  const name=localName(layer), profile=profileFor(layer);
  if(!profile)return name;
  if(isConcealment(layer)&&name!==t('fog'))return name;
  if(name===t(profile))return name;
  if(name!==t(layer.type))return profile===brushProfiles[layer.type][0]?name:name+' · '+t(profile);
  const peers=project().layers.filter(other=>other.type===layer.type&&profileFor(other)===profile&&localName(other)===name);
  if(peers.length>1)return t(profile)+' '+(peers.findIndex(other=>other.id===layer.id)+1);
  return profile===brushProfiles[layer.type][0]?name:t(profile);
}
function renderInspector() {
  const p=transient||project(),layer=selectedLayer();
  patchHTML($('inspector-tabs'),`<button data-panel="brush" class="${panelTab==='brush'?'active':''}">${icon('brush',15)}${escape(t('brushTab'))}</button><button data-panel="grid" class="${panelTab==='grid'?'active':''}">${icon('grid',15)}${escape(t('gridTab'))}</button>`);
  if(panelTab==='grid') {
    const g=p.grid,disabled=p.view.locked||!p.asset||!!state.preview;
    patchHTML($('inspector-content'),`<h3>${escape(t('grid'))}</h3>${p.view.locked?`<p class="help-text">${escape(t('lockHint'))}</p><div class="inspector-divider"></div>`:''}<fieldset ${disabled?'disabled':''} style="border:0;padding:0;margin:0;min-width:0">${toggleField('grid.enabled','grid',g.enabled)}${numericField('grid.cellMm','gridSize',g.cellMm,1,200,.1,t('mm'))}${rangeField('grid.opacity','gridOpacity',g.opacity,0,1,.01,pct(g.opacity))}<label class="toggle-row"><span>${escape(t('gridColor'))}</span><input type="color" data-control="grid.color" value="${escape(g.color)}"></label><div class="field-pair"><label class="field"><span class="field-heading">${escape(t('offsetX'))}</span><input type="number" data-control="grid.offsetX" value="${g.offsetX}" min="-16384" max="16384" step="1"></label><label class="field"><span class="field-heading">${escape(t('offsetY'))}</span><input type="number" data-control="grid.offsetY" value="${g.offsetY}" min="-16384" max="16384" step="1"></label></div></fieldset><div class="calibration-box"><h3>${escape(t('calibration'))}</h3><p class="help-text">${escape(t(state.presentation?.project?.view.locked?'calibrationLocked':'calibrationHint'))}</p><button data-action="calibrate" ${!state.presentation?.project?'disabled':''}>${icon('ruler',16)}${escape(t(state.presentation?.calibrating?'endCalibration':'calibrate'))}</button>${numericField('measured','measured',measuredMm,1,2000,.1,t('mm'))}<button class="primary" data-action="apply-calibration" ${!state.presentation?.ruler||state.presentation.project.view.locked?'disabled':''}>${escape(t('calibrateApply'))}</button><p class="help-text">${escape(t('pixelsPerMm'))}: ${number(state.presentation?.project?.grid.pixelsPerMm??g.pixelsPerMm)}</p></div>`);
    return;
  }
  if(!layer) {patchHTML($('inspector-content'),`<div class="inspector-empty">${icon('brush',32)}<h2>${escape(t('noLayerSelected'))}</h2><p>${escape(t('noLayerDetail'))}</p></div>`);return;}
  const common=tool==='fill'?rangeField('brush.tolerance','fillTolerance',fillTolerance,0,1,.01,pct(fillTolerance)):
    rangeField('brush.size',coast(layer)&&tool==='flow'?'shoreStrokeSize':'brushSize',brushPixels,4,600,1,`${brushPixels} px`)+rangeField('brush.softness','softness',brushSoftness,0,1,.01,pct(brushSoftness));
  const params=layer.params,weather=isWeather(layer.type),sky=skyLayer(layer);
  const light=layer.type==='light' && profileFor(layer)!=='glow';
  const motes=light && ['pollen','fireflies'].includes(profileFor(layer));
  let fields=rangeField('param.speed',sky?'cloudSpeed':'speed',params.speed,0,1,.01,pct(params.speed));
  if(layer.type==='water') {
    const width=params.bankWidth??defaultBankWidth;
    fields=rangeField('param.bankWidth',coast(layer)?'surfWidth':'bankWidth',width,0,1,.01,pct(width))+fields;
    if(coast(layer))fields=toggleField('param.shoreStyle','rockyShore',params.shoreStyle==='rocky')+fields;
  }
  if(weather) {
    const value=params.impact??defaultImpact(layer.type);
    fields=rangeField('param.impact',layer.type==='rain'?'rainImpact':'snowImpact',value,0,1,.01,pct(value))+fields;
  }
  fields+=rangeField('param.strength',sky?'cloudTravel':layer.type==='grass'?'wind':layer.type==='water'?'textureFlow':weather?'weatherDensity':light?'brightness':'strength',params.strength,0,1,.01,pct(params.strength));
  if(!sky)fields+=rangeField('param.scale',layer.type==='water'?'scale':layer.type==='grass'?'grassScale':layer.type==='rain'?'dropSize':layer.type==='snow'?'flakeSize':beacon(layer)?'beaconWidth':motes?'moteScale':light?'beamScale':'effectScale',params.scale,.1,4,.05,`${number(params.scale)}×`);
  fields+=rangeField('param.direction',sky?'cloudWind':weather?'weatherDirection':motes?'driftDirection':light?'beamDirection':'direction',params.direction,-180,180,1,`${Math.round(params.direction)}°`);
  if(!sky&&['water','fire','smoke','fog'].includes(layer.type)) {
    const detail=params.surfaceDetail??defaultSurfaceDetail(layer.type);
    fields+=rangeField('param.surfaceDetail',layer.type==='water'?'waterReflections':'additionalEffect',detail,0,1,.01,pct(detail));
  }
  if(layer.type==='water')fields+=rangeField('param.foam','foam',params.foam,0,1,.01,pct(params.foam));
  if(light||['grass','smoke','fog','snow'].includes(layer.type))fields+=rangeField('param.gust',sky?'cloudShear':beacon(layer)?'beaconMist':motes?'wandering':light?'shadowMotion':'gust',params.gust,0,1,.01,pct(params.gust));
  fields+=rangeField('layer.opacity','opacity',layer.opacity,0,1,.01,pct(layer.opacity));
  if(profileFor(layer)==='concealment')fields='<p class="help-text">'+escape(t('zoneHint'))+'</p>';
  patchHTML($('inspector-content'),`<div class="inspector-title">${materialIcon(layerGlyph(layer),38)}<h2>${escape(localName(layer))}</h2><button class="icon-button quiet" data-toggle-layer="${escape(layer.id)}" title="${escape(t(layer.enabled?'disableEffect':'enableEffect'))}">${icon(layer.enabled?'eye':'eyeOff',18)}</button></div><fieldset ${state.preview?'disabled':''} style="border:0;padding:0;margin:0;min-width:0">${liveAuthoringFields(layer)}${brushPicker(layer)}${guideControls(layer)}${weather?fields:common}<div class="inspector-divider"></div>${weather?common:fields}<div class="small-actions"><button data-action="import-mask" title="${escape(t('maskImportHint'))}">${icon('upload',14)}${escape(t('maskImport'))}</button>${acceptsGuides(layer)?`<button data-action="clear-flow" ${!visibleGuides(layer).length?'disabled':''}>${icon('flow',14)}${escape(t(beacon(layer)?'clearBeacon':conifer(layer)?'clearBranches':coast(layer)?'clearShore':'clearFlow'))}</button>`:''}<button class="quiet" data-action="clear-mask">${icon('erase',14)}${escape(t('clearMask'))}</button></div></fieldset>`);
}
function renderTV() {
  const presentation=state.presentation||{},live=presentation.project;
  $('tv-placeholder').hidden=!!live?.asset;$('tv-preview').classList.toggle('blacked',!!presentation.blackout&&!!live);
  $('tv-dot').classList.toggle('on',!!live);$('close-tv').disabled=!live;
  $('close-tv').title=t('closeTV');$('close-tv').setAttribute('aria-label',t('closeTV'));
  const current=live?.id===state.project.id && live?.revision===state.project.revision;
  $('tv-status').textContent=live?t(presentation.blackout?'tvBlackout':presentation.librarySource?'libraryTV':current?'tvCurrent':'tvUnchanged'):t('previewSeparate');
  patchHTML($('blackout-button'),icon(presentation.blackout?'sun':'moon',13)+escape(t(presentation.blackout?'restore':'blackout')));
  $('blackout-button').disabled=!live;
  patchWithFogMap($('tv-fog-controls'),editorMode==='prepare'?fogControls(presentation,api.resolveAsset):'');
  const displays=state.displays||[];
  if(!displays.some(d=>String(d.id)===selectedDisplay))manualDisplay=false;
  if(!manualDisplay)selectedDisplay=String(preferredDisplay(displays)?.id??'');
  const list=displays.length?displays.map(d=>`<option value="${escape(d.id)}" ${String(d.id)===selectedDisplay?'selected':''}>${escape(d.id==='preview'?t('windowPreview'):d.label||t(d.primary?'primaryDisplay':'externalDisplay'))} · ${d.width}×${d.height}</option>`).join(''):`<option value="">${escape(t('windowPreview'))}</option>`;
  patchHTML($('display-select'),list);$('display-select').title=t('display');$('display-select').setAttribute('aria-label',t('display'));
  if(editorMode==='play'){
    const source=presentation.librarySource || (!live && state.draftLibrarySource);
    renderLiveShow({state,sceneTitle:source?libraryUI?.sourceNames(source):'',
      displayOptions:list,resolveAsset:api.resolveAsset});
    if(!live && state.project.asset && !state.rehearsal)loadRehearsal();
  }
}
function loadRehearsal() {
  const revision=state.project.revision;
  if(rehearsalRequest===revision)return;
  rehearsalRequest=revision;
  api.beginRehearsal(revision).catch(error=>{
    if(!['REVISION_CONFLICT','PRESENTATION_CHANGED'].includes(error.code))report(error);
  }).finally(()=>{if(rehearsalRequest===revision)rehearsalRequest=null;});
}
async function switchMode(mode) {
  if(mode===editorMode || !['prepare','play'].includes(mode))return;
  materialChoice++;
  await finishViewGesture();
  if(drag)pointerCancel();
  if(activeControl)cancelControl();
  spacePan=false;currentCursor=null;editorMode=mode;
  const host=$(mode==='play'?'live-monitor':'tv-preview');
  host.prepend($('tv-canvas'));
  renderUI();resizeCanvases();
  await preparePlayerScene(tvRenderer);
  tvRenderer.render(api.time());drawDirty=true;
}
function snapshotKey(next) {
  return JSON.stringify([next.project.id,next.project.revision,next.preview?.id,next.presentation?.project?.id,next.presentation?.project?.revision,next.presentation?.blackout,next.presentation?.calibrating,next.presentation?.displayId,next.history,next.displays,next.sequence]);
}
async function consume(next) {
  if(disposed || !next?.project)return;
  if(state?.epoch===next.epoch&&Number.isFinite(state?.sequence)&&Number.isFinite(next.sequence)&&next.sequence<state.sequence)return;
  if(!languageChange && next.uiLocale && next.uiLocale!==getLocale())setLocale(next.uiLocale);
  const key=snapshotKey(next),previous=state;state=next;
  if(next.presentation?.ruler && next.presentation.ruler.id!==previous?.presentation?.ruler?.id){
    measuredMm=Math.round(10*next.presentation.ruler.pixels/next.presentation.project.grid.pixelsPerMm)/10;
  }
  if(key===stateKey)return;stateKey=key;
  const ticket=++loadGeneration;
  renderedState={...renderedState,ready:false};
  if(api.mode==='player'){await updatePlayer();if(ticket===loadGeneration)markRendered();return;}
  const p=project();
  if(activeControl&&(state.preview||p.id!==activeControl.projectId||p.revision!==activeControl.revision)) {
    ignoredControl=activeControl.input;ignoredControl.blur();activeControl=null;clearTransient();toast(t('errorConflict'),true);
  }
  const knownLocalView=pendingViews.some(edit=>edit.projectId===p.id&&edit.assetId===p.asset?.id&&[edit.patch,edit.baseView].some(view=>JSON.stringify(p.view)===JSON.stringify(view)));
  if(viewGesture&&(state.preview||p.id!==viewGesture.projectId||p.asset?.id!==viewGesture.assetId||(!knownLocalView&&JSON.stringify(p.view)!==JSON.stringify(viewGesture.baseView)))) {
    cancelViewGesture();if(drag?.kind==='pan')drag=null;toast(t('errorConflict'),true);
  }
  const pendingViewPreview=transient&&pendingViews.some(edit=>edit.candidate===transient)&&knownLocalView&&JSON.stringify(p.view)!==JSON.stringify(transient.view);
  if(transient&&!activeControl&&!viewGesture&&!pendingViewPreview&&(p.id!==previous?.project.id||p.revision!==previous?.project.revision||state.preview))clearTransient();
  if(viewGesture&&transient)transient={...p,view:transient.view};
  if(!p.layers.some(layer=>layer.id===selectedId))selectedId=p.layers[0]?.id||null;
  if(lastImageId!==p.asset?.id){lastImageId=p.asset?.id;maskCacheKey='';drag=null;currentCursor=null;transient=null;}
  if(tool==='flow' && !acceptsGuides(selectedLayer()))tool='brush';
  renderUI();resizeCanvases();
  const imageChanged=renderer.artKey?.split(':')[0]!==p.asset?.id;
  if(imageChanged && p.asset){loading=true;$('loading-overlay').hidden=false;}
  try {
    await Promise.all([renderer.setProject(transient||p),preparePlayerScene(tvRenderer)]);
    if(ticket!==loadGeneration)return;
    drawDirty=true;await updateMask();
    if(ticket!==loadGeneration)return;
    renderer.render(api.time());drawOverlay();markRendered();
    if(renderer.backend==='canvas2d'&&p.asset&&!renderingNotice){renderingNotice=true;toast(t('errorRenderer'));}
  }catch(error){report(error);}
  finally {if(ticket===loadGeneration){loading=false;$('loading-overlay').hidden=true;}}
}
function markRendered() {
  const p=api.mode==='player'?state.presentation?.project:project();
  renderedState={ready:!transient,projectId:p?.id||null,revision:p?.revision??null,previewId:api.mode==='player'?null:state.preview?.id||null,sequence:state.sequence??0};
}
async function updateMask() {
  const p=project(),layer=selectedLayer();
  const key=p?.asset&&layer?`${p.asset.id}:${layer.id}:${JSON.stringify(layer.mask)}`:'';
  if(key===maskCacheKey)return;maskCacheKey=key;
  const generation=++maskGeneration;
  if(!key){maskCanvas=null;drawDirty=true;return;}
  try {
    const prepared=renderer.getMaskPreview(layer.id);
    const source=prepared?.mask===layer.mask&&prepared.assetId===p.asset.id?prepared.canvas:await rasterizeMask(layer.mask,p.asset.width,p.asset.height,{resolveAsset:api.resolveAsset,maxSize:1024,artwork:layer.mask.fills?.length?await renderer.loadAsset(p.asset):undefined});
    if(generation!==maskGeneration)return;
    const factor=Math.min(1,1024/Math.max(source.width,source.height));
    const canvas=document.createElement('canvas');canvas.width=Math.round(source.width*factor);canvas.height=Math.round(source.height*factor);
    const ctx=canvas.getContext('2d');ctx.drawImage(source,0,0,canvas.width,canvas.height);ctx.globalCompositeOperation='source-in';
    ctx.fillStyle=layer.type==='water'?'#73cbd5':'#e8c060';ctx.fillRect(0,0,canvas.width,canvas.height);maskCanvas=canvas;drawDirty=true;
  }catch(error){console.error('Mask preview',error);maskCanvas=null;drawDirty=true;}
}
function resizeCanvases() {
  if(!renderer||disposed)return;
  if(api.mode==='player') {
    renderer.resize(innerWidth,innerHeight,devicePixelRatio);updateRuler();return;
  }
  if(editorMode==='play'){
    const display=state.displays.find(d=>String(d.id)===selectedDisplay);
    const shown=state.presentation?.project, candidate=state.project;
    const ratio=shown?shown.grid.referenceWidth/shown.grid.referenceHeight:
      display?display.width/display.height:candidate.grid.referenceWidth/candidate.grid.referenceHeight;
    const area=$('show-stage-area'), host=$('live-monitor');
    const width=Math.max(1,Math.floor(Math.min(area.clientWidth,area.clientHeight*ratio)));
    const height=Math.max(1,Math.round(width/ratio));
    host.style.width=width+'px';host.style.height=height+'px';
    tvRenderer.resize(width,height,Math.min(devicePixelRatio,2));
    return;
  }
  const area=$('stage-area'),stage=$('stage'),p=project();
  if(!area||!p)return;
  const ratio=(p.grid.referenceWidth||1920)/(p.grid.referenceHeight||1080);
  let width=area.clientWidth,height=width/ratio;
  if(height>area.clientHeight){height=area.clientHeight;width=height*ratio;}
  width=Math.max(1,Math.floor(width));height=Math.max(1,Math.floor(height));
  stage.style.width=`${width}px`;stage.style.height=`${height}px`;
  renderer.resize(width,height,devicePixelRatio);
  const overlay=$('overlay'),dpr=Math.min(devicePixelRatio||1,2);
  if(overlay.width!==Math.round(width*dpr))overlay.width=Math.round(width*dpr);
  if(overlay.height!==Math.round(height*dpr))overlay.height=Math.round(height*dpr);
  overlay.style.width=`${width}px`;overlay.style.height=`${height}px`;
  const tv=$('tv-preview');tvRenderer.resize(tv.clientWidth,tv.clientHeight,Math.min(devicePixelRatio,1.5));drawDirty=true;
}
function drawOverlay() {
  if(!renderer||api.mode==='player'||!drawDirty)return;drawDirty=false;
  const canvas=$('overlay'),ctx=canvas.getContext('2d'),width=canvas.clientWidth,height=canvas.clientHeight;
  if(!width||!height)return;
  const dpr=canvas.width/width;ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.scale(dpr,dpr);
  const p=project(),layer=selectedLayer();if(!p?.asset)return;
  if(showMask&&editorMode==='prepare'&&layer) {
    if(maskCanvas) {
      const a=renderer.imageToScreen(0,0),b=renderer.imageToScreen(1,0),c=renderer.imageToScreen(0,1);
      ctx.save();ctx.transform((b.x-a.x)/maskCanvas.width,(b.y-a.y)/maskCanvas.width,(c.x-a.x)/maskCanvas.height,(c.y-a.y)/maskCanvas.height,a.x,a.y);
      ctx.globalAlpha=tool==='flow'?.12:.25;ctx.drawImage(maskCanvas,0,0);ctx.restore();
    }
    for(const flow of visibleGuides(layer))drawFlow(ctx,flow.points,.8,coast(layer));
    if(drag?.kind==='flow')for(const segment of drag.segments) {
      if(drag.coast && stripMask(layer.mask)) {
        const path=segment.map(point=>{const s=renderer.imageToScreen(...point);return [s.x,s.y];});
        ctx.fillStyle='rgba(107,206,212,.32)';ctx.fill(shorelinePath(path,screenBrushRadius(drag.radius)*2,drag.side));
      }
      drawFlow(ctx,segment,1,drag.coast);
    }
  }
  if(drag?.kind==='stroke'&&editorMode==='prepare') {
      ctx.save();ctx.strokeStyle=drag.mode==='erase'?'#e79273':'#ffe09a';ctx.fillStyle=ctx.strokeStyle;ctx.globalAlpha=.37;
      const radius=screenBrushRadius(drag.radius);
      ctx.lineWidth=radius*2;ctx.lineCap='round';ctx.lineJoin='round';
      for(const segment of drag.segments){const first=renderer.imageToScreen(...segment[0]);ctx.beginPath();ctx.moveTo(first.x,first.y);
        for(const point of segment.slice(1)){const pixel=renderer.imageToScreen(...point);ctx.lineTo(pixel.x,pixel.y);}ctx.stroke();
        if(segment.length===1){ctx.beginPath();ctx.arc(first.x,first.y,radius,0,Math.PI*2);ctx.fill();}}
      ctx.restore();
  }
  if(currentCursor&&(showMask||paintsInResult(layer))&&editorMode==='prepare'&&tool!=='pan'&&!spacePan&&layer&&!state.preview) {
    const r=tool==='fill'?5:screenBrushRadius(brushPixels/2/p.asset.width);
    ctx.save();ctx.strokeStyle=tool==='erase'||tool==='protect'?'#edb79d':'#ffe6ac';ctx.lineWidth=1;ctx.shadowColor='#000';ctx.shadowBlur=3;
    ctx.beginPath();ctx.arc(currentCursor.x,currentCursor.y,Math.max(2,r),0,Math.PI*2);ctx.stroke();ctx.shadowBlur=0;
    ctx.globalAlpha=.45;ctx.beginPath();ctx.arc(currentCursor.x,currentCursor.y,Math.max(1,r*(1-brushSoftness)),0,Math.PI*2);ctx.stroke();
    ctx.globalAlpha=.9;ctx.beginPath();ctx.moveTo(currentCursor.x-3,currentCursor.y);ctx.lineTo(currentCursor.x+3,currentCursor.y);ctx.moveTo(currentCursor.x,currentCursor.y-3);ctx.lineTo(currentCursor.x,currentCursor.y+3);ctx.stroke();ctx.restore();
  }
}
function screenBrushRadius(radius) {
  const a=renderer.imageToScreen(0,0),b=renderer.imageToScreen(radius,0);return Math.hypot(b.x-a.x,b.y-a.y);
}
function drawFlow(ctx,points,alpha,shore=false) {
  if(points.length<2)return;
  const path=points.map(point=>renderer.imageToScreen(...point));
  ctx.save();
  ctx.globalAlpha=alpha;ctx.strokeStyle=shore?'#8fdade':'#fcdf8f';ctx.fillStyle=ctx.strokeStyle;
  ctx.lineWidth=2;ctx.lineCap='round';ctx.lineJoin='round';ctx.shadowBlur=2;ctx.shadowColor='#201506';
  ctx.beginPath();ctx.moveTo(path[0].x,path[0].y);
  for(const point of path.slice(1))ctx.lineTo(point.x,point.y);
  ctx.stroke();
  if(shore){ctx.restore();return;}
  function arrowAt(x,y,angle,size) {
    ctx.beginPath();ctx.moveTo(x,y);
    ctx.lineTo(x-size*Math.cos(angle-.55),y-size*Math.sin(angle-.55));
    ctx.lineTo(x-size*Math.cos(angle+.55),y-size*Math.sin(angle+.55));
    ctx.closePath();ctx.fill();
  }
  let next=46;
  for(let i=1;i<path.length;i++) {
    const a=path[i-1],b=path[i],dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
    if(!length)continue;
    const angle=Math.atan2(dy,dx);
    while(next<length){arrowAt(a.x+dx*next/length,a.y+dy*next/length,angle,7);next+=54;}
    next-=length;
    if(i===path.length-1)arrowAt(b.x,b.y,angle,9);
  }
  ctx.beginPath();ctx.arc(path[0].x,path[0].y,2.4,0,Math.PI*2);ctx.fill();ctx.restore();
}
function pointerPoint(event) {
  const rect=$('overlay').getBoundingClientRect();return{x:event.clientX-rect.left,y:event.clientY-rect.top};
}
function pointerDown(event) {
  if(event.button!==0&&event.button!==1)return;
  if(!project()?.asset||loading||state.preview)return;
  if(drag)return;
  const screen=pointerPoint(event),p=transient||project(),layer=selectedLayer();
  currentCursor=screen;
  const isPan=tool==='pan'||spacePan||event.button===1||editorMode==='play';
  if(isPan) {
    if(p.view.locked){toast(t('errorLocked'));return;}
    clearTimeout(zoomTimer);zoomTimer=0;
    drag={kind:'pan',start:screen,view:clone(p.view),projectId:p.id,assetId:p.asset.id,revision:p.revision};
    $('overlay').classList.add('dragging');
  }else {
    if(!layer)return;
    const point=renderer.screenToImage(screen.x,screen.y);if(!inside(point))return;
    if(viewGesture)finishViewGesture();
    const kind=tool==='flow'?'flow':tool==='fill'?'fill':'stroke';
    drag={kind,coast:coast(layer),conifer:conifer(layer),beacon:beacon(layer),side:shoreSide,tolerance:fillTolerance,points:[pointArray(point)],mode:['erase','protect'].includes(tool)?'erase':'add',radius:clamp(brushPixels/2/p.asset.width,.0001,.5),softness:brushSoftness,layerId:layer.id,projectId:p.id,assetId:p.asset.id,revision:p.revision,view:clone(p.view)};
    drag.segments=[drag.points];drag.pointCount=1;
    if (kind!=='stroke'||!layer.enabled||!paintsInResult(layer)) showMask=true;
    renderTools();
  }
  $('overlay').setPointerCapture(event.pointerId);event.preventDefault();drawDirty=true;
}
function pointerMove(event) {
  const screen=pointerPoint(event);currentCursor=screen;drawDirty=true;
  const image=renderer.screenToImage(screen.x,screen.y);
  $('brush-coordinates').textContent=inside(image)?`${Math.round(image.x*100)} · ${Math.round(image.y*100)}`:'';
  if(!drag)return;
  if(drag.kind==='pan') {
    const patch={panX:clamp(drag.view.panX+(screen.x-drag.start.x)/$('overlay').clientWidth,-5,5),panY:clamp(drag.view.panY+(screen.y-drag.start.y)/$('overlay').clientHeight,-5,5)};
    drag.patch=patch;previewView(patch);return;
  }
  if(drag.kind==='fill')return;
  if(!inside(image)){drag.pointerOutside=true;return;}
  if(drag.pointerOutside){
    drag.pointerOutside=false;
    if(drag.segments.length>=128||drag.pointCount>=4000)return;
    drag.points=[pointArray(image)];drag.segments.push(drag.points);drag.pointCount++;return;
  }
  const last=drag.points.at(-1),next=pointArray(image),asset=project().asset;
  const distance=Math.hypot((next[0]-last[0])*asset.width,(next[1]-last[1])*asset.height);
  const max=drag.kind==='flow'?480:4000;
  if(distance>(drag.kind==='flow'?Math.min(5,asset.width*.002):Math.max(1,brushPixels*.06))&&drag.points.length<max&&drag.pointCount<4000){drag.points.push(next);drag.pointCount++;}
}
// Inspect the layer's actual composed mask, including raster masks and erased
// islands. A guide outside the painted area is saved for subsequent painting.
function crossesWater(layer,segments) {
  const source=renderer.getMaskPreview(layer.id);
  if(!source||source.assetId!==project().asset?.id)return null;
  if(source.mask!==layer.mask&&JSON.stringify(source.mask)!==JSON.stringify(layer.mask))return null;
  const canvas=document.createElement('canvas');
  const ratio=Math.min(1,320/Math.max(source.canvas.width,source.canvas.height));
  canvas.width=Math.max(1,Math.round(source.canvas.width*ratio));
  canvas.height=Math.max(1,Math.round(source.canvas.height*ratio));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(source.canvas,0,0,canvas.width,canvas.height);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  for(const points of segments)for(let i=1;i<points.length;i++){
    const [ax,ay]=points[i-1], [bx,by]=points[i];
    const steps=Math.max(1,Math.ceil(Math.hypot((bx-ax)*canvas.width,(by-ay)*canvas.height)));
    for(let j=0;j<=steps;j++){
      const x=clamp(Math.floor((ax+(bx-ax)*j/steps)*canvas.width),0,canvas.width-1);
      const y=clamp(Math.floor((ay+(by-ay)*j/steps)*canvas.height),0,canvas.height-1);
      if(pixels[(y*canvas.width+x)*4+3]>16)return true;
    }
  }
  return false;
}

async function saveFlow(finished,options) {
  const segments=finished.segments.filter(points=>points.length>1);
  if(!segments.length){toast(t(finished.conifer?'branchHint':'flowShort'));return;}
  const existing=project().layers.find(l=>l.id===finished.layerId);
  if(!existing)return;
  const outside=!finished.coast&&!blankMask(existing.mask)&&crossesWater(existing,segments)===false;
  const snapshot=await commit(p=>{
    const layer=p.layers.find(l=>l.id===finished.layerId);
    if(finished.beacon){
      const segment=segments[0], origin=segment[0], end=segment.at(-1);
      const radius=Math.hypot(end[0]-origin[0],(end[1]-origin[1])*p.asset.height/p.asset.width);
      if(radius<.0001)return [];
      const commands=[{type:'flow.clear',layerId:layer.id,kind:'current'}];
      if(blankMask(layer.mask))commands.push({type:'mask.stroke',layerId:layer.id,stroke:{
        mode:'add',points:[origin],radius:Math.min(radius,.5),softness:.35
      }});
      commands.push({type:'flow.add',layerId:layer.id,flow:{points:[origin,end],strength:1}});
      return commands;
    }
    // Only the first guide on an untouched mask may create a strip of water.
    // Even erase-only work counts as authored protection.
    const addStrip=finished.coast?stripMask(layer.mask):blankMask(layer.mask)&&!visibleGuides(layer).length;
    const commands=[];
    for(const points of segments){
      if(addStrip)commands.push({type:'mask.stroke',layerId:layer.id,stroke:{
        mode:'add',points,radius:finished.radius,softness:finished.softness,...(finished.coast?{side:finished.side}:{}),
      }});
      commands.push({type:'flow.add',layerId:layer.id,flow:{points,strength:1,...(finished.coast?{kind:'shore'}:{})}});
    }
    return commands;
  },options);
  if(!snapshot||selectedId!==finished.layerId)return;
  const layer=snapshot.project.layers.find(l=>l.id===finished.layerId);
  showMask=outside;
  const notice=finished.beacon?'beaconSaved':finished.conifer?(outside?'branchOutside':'branchSaved'):outside?'flowOutside':snapshot.project.playback.paused?'flowPaused':
    !layer.enabled||!layer.opacity?'flowHidden':finished.coast?'shoreApplied':'flowApplied';
  renderTools();drawDirty=true;toast(t(notice));
}
async function pointerUp(event) {
  if(!drag)return;
  // The release may carry the only far endpoint of a quick mouse gesture.
  if(drag.kind==='flow'&&Number.isFinite(event.clientX)){
    const {x,y}=pointerPoint(event),end=renderer.screenToImage(x,y);
    if(inside(end)&&!drag.pointerOutside&&drag.points.length<480&&drag.pointCount<4000){
      const last=drag.points.at(-1),to=pointArray(end);
      if(to[0]!==last[0]||to[1]!==last[1])drag.points.push(to);
    }
  }
  const finished=drag;drag=null;$('overlay').classList.remove('dragging');
  try {if($('overlay').hasPointerCapture(event.pointerId))$('overlay').releasePointerCapture(event.pointerId);}catch{}
  drawDirty=true;
  if(finished.projectId!==project().id||finished.assetId!==project().asset?.id||state.preview){cancelViewGesture();await renderer.setProject(project());toast(t('errorConflict'),true);return;}
  if(finished.kind==='pan') {
    if(viewGesture)await finishViewGesture();
    return;
  }
  const options={guard:p=>p.id===finished.projectId&&p.asset?.id===finished.assetId&&p.layers.some(l=>
    l.id===finished.layerId&&(finished.kind!=='flow'||(coast(l)===finished.coast&&conifer(l)===finished.conifer&&beacon(l)===finished.beacon)))&&JSON.stringify(p.view)===JSON.stringify(finished.view)};
  if(finished.kind==='fill') {
    const fill={mode:'add',seed:finished.segments[0][0],tolerance:finished.tolerance};
    const sample=await run(async()=>sampleColorRegion(await renderer.loadAsset(project().asset),fill));
    if(!sample)return;
    if(!sample.fraction){toast(t('fillInvisible'));return;}
    const next=await commit([{type:'mask.fill',layerId:finished.layerId,fill}],options);
    if(next)toast(t('sampleArea')+' · '+new Intl.NumberFormat(getLocale(),{style:'percent',maximumFractionDigits:2}).format(sample.fraction));
  }else if(finished.kind==='flow') {
    await saveFlow(finished,options);
  }else {
    $('save-state').textContent=t('strokeSaving');
    await commit(finished.segments.map(points=>({type:'mask.stroke',layerId:finished.layerId,stroke:{mode:finished.mode,points,radius:finished.radius,softness:finished.softness}})),options);
  }
}
function pointerCancel() {cancelViewGesture();drag=null;currentCursor=null;drawDirty=true;$('overlay').classList.remove('dragging');renderer.setProject(project()).then(()=>{renderBottom();markRendered();}).catch(rendererError);}
function cancelControl() {
  if(!activeControl)return;
  const input=activeControl.input;activeControl=null;ignoredControl=input;clearTransient();
  input.blur();ignoredControl=input;renderInspector();updateSaveStatus();
  renderer.setProject(project()).then(()=>markRendered()).catch(rendererError);
}
function schedulePreview() {
  renderedState={...renderedState,ready:false};
  if(transientFrame)return;
  transientFrame=requestAnimationFrame(time=>{
    transientFrame=0;
    let candidate=transient||project();
    if(cameraMotion){
      const progress=clamp((time-cameraMotion.start)/120,0,1),amount=1-(1-progress)**3;
      const view={...candidate.view};
      for(const key of ['zoom','panX','panY'])view[key]=cameraMotion.from[key]+(candidate.view[key]-cameraMotion.from[key])*amount;
      candidate={...candidate,view};
      if(progress===1)cameraMotion=null;else schedulePreview();
    }
    renderer.setProject(candidate,{deferRender:true}).then(()=>{drawDirty=true;}).catch(rendererError);
    const label=document.querySelector('.zoom-display');if(label)label.textContent=pct((transient||project()).view.zoom);
  });
}
function clearTransient() {
  cancelAnimationFrame(transientFrame);transientFrame=0;transient=null;cameraMotion=null;
}
function previewView(patch) {
  cameraMotion=null;
  if(!viewGesture){
    const pending=pendingViews.findLast(edit=>edit.projectId===project().id&&edit.assetId===project().asset.id);
    viewGesture={projectId:project().id,assetId:project().asset.id,baseView:clone(pending?.patch||project().view)};
  }
  transient={...(transient||project()),view:{...(transient||project()).view,...patch}};
  zoomPatch={...transient.view};schedulePreview();updateSaveStatus();
}
function cancelViewGesture() {
  clearTimeout(zoomTimer);zoomTimer=0;zoomPatch=null;viewGesture=null;clearTransient();
}
async function finishViewGesture() {
  clearTimeout(zoomTimer);zoomTimer=0;
  const gesture=viewGesture,patch=zoomPatch,candidate=transient;
  if(!gesture||!patch)return pendingViews.at(-1)?.promise;
  viewGesture=null;zoomPatch=null;
  const pending={...gesture,patch,candidate};pendingViews.push(pending);
  pending.promise=commit([{type:'view.update',patch}],{guard:p=>p.id===gesture.projectId&&p.asset?.id===gesture.assetId&&JSON.stringify(p.view)===JSON.stringify(gesture.baseView)});
  try{await pending.promise;}finally{pendingViews.splice(pendingViews.indexOf(pending),1);}
  if(transient===candidate){clearTransient();await renderer.setProject(project());renderBottom();markRendered();}
}
async function changeView(patch) {
  if(project().view.locked){toast(t('errorLocked'));return;}
  cancelViewGesture();
  await commit(p=>[{type:'view.update',patch:typeof patch==='function'?patch(p.view):patch}]);
}
function zoomBy(factor,screen) {
  if(!project()?.asset||state.preview||project().view.locked)return;
  const view=(transient||project()).view,zoom=clamp(view.zoom*factor,.1,12);
  if(zoom===view.zoom)return;
  const patch={zoom};
  if(screen){
    const x=screen.x/$('overlay').clientWidth-.5,y=screen.y/$('overlay').clientHeight-.5,ratio=zoom/view.zoom;
    patch.panX=clamp(x-(x-view.panX)*ratio,-5,5);patch.panY=clamp(y-(y-view.panY)*ratio,-5,5);
  }
  const from=clone(renderer.project?.view||view);
  previewView(patch);
  if(!screen&&!matchMedia('(prefers-reduced-motion: reduce)').matches)cameraMotion={from,start:performance.now()};
  clearTimeout(zoomTimer);zoomTimer=setTimeout(()=>finishViewGesture(),180);
}
function wheel(event) {
  if(!project()?.asset||state.preview)return;event.preventDefault();
  if(drag||activeControl||project().view.locked)return;
  const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?$('overlay').clientHeight:1);
  zoomBy(Math.exp(-delta*(event.ctrlKey?.008:.0015)),pointerPoint(event));
}
async function importImage(file,isMask=false) {
  if(!file)return;
  if(!/\.(png|jpe?g|webp)$/i.test(file.name)&&!['image/png','image/jpeg','image/webp'].includes(file.type)){toast(t('invalidImage'),true);return;}
  if(state.preview){toast(t('previewExit'));return;}
  if(isMask&&!selectedLayer()){toast(t('noLayerSelected'));return;}
  if(!isMask&&project().asset&&!await confirmAction('replaceTitle','replaceText','replace'))return;
  const id=selectedId;
  await run(async()=>{
    loading=true;$('loading-overlay').hidden=false;
    const imported=await api.importImage(file),asset=imported.asset||imported;
    const name=(asset.name.replace(/\.[^.]+$/,'').replace(/[\u0000-\u001f]/g,' ').trim()||t('stageEmpty')).slice(0,150);
    const commands=isMask?[{type:'mask.raster',layerId:id,asset}]:[{type:'map.set',asset},{type:'project.rename',name,nameUk:name}];
    const next=await api.execute(commands);
    if(next?.project)await consume(next);toast(t(isMask?'maskLoaded':'imageLoaded'));
  });
  loading=false;$('loading-overlay').hidden=true;
}
function fogZoneNames(index) {
  return {name:'Зона тумана '+index,nameUk:'Зона туману '+index};
}
function nextFogZoneNames(layers) {
  const zones=layers.filter(isConcealment);
  let index=zones.length+1;
  let names=fogZoneNames(index);
  while(zones.some(zone=>zone.name===names.name||zone.nameUk===names.nameUk))names=fogZoneNames(++index);
  return names;
}
async function openFogTool() {
  if(document.querySelector('dialog[open]:not(#map-library)'))return;
  if($('map-library')?.open)$('map-library').close();
  await switchMode('prepare');
  if(project().asset&&!state.preview&&project().layers.some(isConcealment)){
    await chooseMaterial('fog',false,'concealment');
  }
  document.querySelector('[data-action="fog-tool"]')?.focus();
}
async function chooseMaterial(type,forceNew=false,presetProfile=null) {
  const scene=project();
  if(!scene.asset){toast(t('noImage'));return;}
  if(state.preview){toast(t('previewExit'));return;}
  const selected=selectedLayer(), choice=++materialChoice;
  const matches=layer=>layer?.type===type&&(!presetProfile||profileFor(layer)===presetProfile);
  const find=layers=>layers.find(l=>l.id===selected?.id&&matches(l))
    || layers.find(l=>l.enabled&&matches(l)) || layers.find(matches);
  let layer=!forceNew&&find(scene.layers);
  const found=Boolean(layer);
  if(!layer){
    const key=presetProfile||type;
    let operation=!forceNew&&materialRequests.get(key);
    if(!operation){
      const id=`${type}-${crypto.randomUUID()}`;
      const createProfile=presetProfile||(forceNew&&selected?.type===type?profileFor(selected):null);
      const preset=createProfile==='sky'?skyPreset:vegetationPresets[createProfile];
      let settings=preset || {params:createProfile?{profile:createProfile}:{}};
      if(forceNew&&preset&&selected){
        settings={...preset,opacity:selected.opacity,params:{...selected.params}};
      }
      operation=commit(p=>{
        if(!forceNew&&find(p.layers))return [];
        const names=createProfile==='concealment'?nextFogZoneNames(p.layers):{};
        return [{type:'layer.add',layer:{...settings,...names,id,type}}];
      },{
        guard:p=>p.id===scene.id&&p.asset?.id===scene.asset.id
      }).then(next=>next?.project.layers.find(l=>l.id===id)||next&&find(next.project.layers));
      if(!forceNew)materialRequests.set(key,operation);
    }
    try{layer=await operation;}finally{if(materialRequests.get(key)===operation)materialRequests.delete(key);}
  }
  if(!layer||choice!==materialChoice||project().id!==scene.id||project().asset?.id!==scene.asset.id)return;
  selectedId=layer.id;
  tool=!found&&type==='water'&&profileFor(layer)!=='sea'?'flow':'brush';
  panelTab='brush';editorMode='prepare';showMask=!layer.enabled||!paintsInResult(layer);
  renderUI();await updateMask();
}

async function chooseProfile(profile) {
  const layer=selectedLayer(),scene=project();
  if(!brushProfiles[layer?.type]?.includes(profile)||profileFor(layer)===profile)return;
  const next=await commit([{type:'layer.update',id:layer.id,patch:{params:{profile}}}],{
    guard:p=>p.id===scene.id&&p.asset?.id===scene.asset?.id&&p.layers.some(l=>l.id===layer.id),
  });
  if(!next||selectedId!==layer.id)return;
  tool=profile==='shore'||profile==='stream'||profile==='river'?'flow':'brush';
  showMask=blankMask(layer.mask);editorMode='prepare';renderUI();
}
async function toggleWeather(type) {
  const scene=project(),choice=++materialChoice;
  const next=await commit(p=>{
    const layers=p.layers.filter(layer=>layer.type===type);
    if(layers.length){
      const enabled=!layers.some(layer=>layer.enabled);
      return layers.filter(layer=>layer.enabled!==enabled).map(layer=>({
        type:'layer.update',id:layer.id,patch:{enabled},
      }));
    }
    return [{type:'layer.add',layer:{id:`${type}-${crypto.randomUUID()}`,type}}];
  },{guard:p=>p.id===scene.id&&p.asset?.id===scene.asset?.id});
  if(!next||choice!==materialChoice)return;
  const layer=next.project.layers.find(layer=>layer.type===type);
  if(!layer)return;
  selectedId=layer.id;panelTab='brush';showMask=false;tool='pan';
  renderUI();await updateMask();
}
async function selectFlow() {
  if(!project()?.asset||state.preview)return;
  if(!acceptsGuides(selectedLayer()))await chooseMaterial('water');
  if(!acceptsGuides(selectedLayer()))return;
  tool='flow';editorMode='prepare';showMask=true;renderUI();
}
async function reverseFlow() {
  const scene=project(),water=selectedLayer();
  if(water?.type!=='water'||coast(water)||!visibleGuides(water).length)return;
  const next=await commit([{type:'flow.reverseLast',layerId:water.id}],{
    guard:p=>p.id===scene.id&&p.asset?.id===scene.asset?.id&&p.revision===scene.revision,
  });
  if(next&&selectedId===water.id){
    showMask=false;renderTools();drawDirty=true;
    toast(t(next.project.playback.paused?'flowPaused':'flowReversed'));
  }
}
async function handleAction(action,button) {
  const p=project(),layer=selectedLayer();
  switch(action) {
    case'library':case'browse-library':await finishViewGesture();await libraryUI.open();break;
    case'library-save':await finishViewGesture();await libraryUI.saveDraft();break;
    case'import':$('image-file').click();break;
    case'import-mask':$('mask-file').click();break;
    case'open':await run(async()=>{const result=await api.open();if(result?.unsupported)toast(t('unsupportedOpen'));else if(!result?.canceled&&!result?.cancelled)toast(t('opened'));});break;
    case'save':await finishViewGesture();await run(async()=>{const result=await api.save();toast(t(result?.unsupported?'unsupportedSave':result?.canceled||result?.cancelled?'saveCancelled':'saved'));});break;
    case'demo':if(!p.asset||await confirmAction('replaceTitle','replaceText','replace'))await run(()=>api.demo());break;
    case'undo':if(viewGesture){cancelViewGesture();await renderer.setProject(project());renderBottom();markRendered();}else await run(()=>api.undo());break;
    case'redo':cancelViewGesture();await run(()=>api.redo());break;
    case'add-layer':await chooseMaterial(layer?.type||'water',true);break;
    case'fog-tool':await chooseMaterial('fog',false,'concealment');break;
    case'new-fog-zone':await chooseMaterial('fog',true,'concealment');break;
    case'clear-mask':if(layer&&await confirmAction('clearTitle','clearText','clear'))await commit([{type:'mask.clear',layerId:layer.id}]);break;
    case'weather-rain':case'weather-snow':await toggleWeather(action.slice('weather-'.length));break;
    case'draw-flow':await selectFlow();break;
    case'reverse-flow':await reverseFlow();break;
    case'clear-flow':if(layer)await commit([{type:'flow.clear',layerId:layer.id,kind:coast(layer)?'shore':'current'}]);break;
    case'pause':await commit(p=>[{type:'playback.update',patch:{paused:!p.playback.paused}}]);break;
    case'zoom-in':zoomBy(1.2);break;
    case'zoom-out':zoomBy(1/1.2);break;
    case'fit':await changeView({zoom:1,panX:0,panY:0});break;
    case'rotate':await changeView(view=>({rotation:(view.rotation+90)%360}));break;
    case'lock':await finishViewGesture();await commit(p=>[{type:'view.update',patch:{locked:!p.view.locked}}]);break;
    case'grid-toggle':if(p.view.locked)toast(t('errorLocked'));else await commit(p=>[{type:'grid.update',patch:{enabled:!p.grid.enabled}}]);break;
    case'present':await present();break;
    case'start-show':{
      if(state.presentation.project||!button?.dataset.rehearsalId)return;
      const {rehearsalId,fogRevision,effectRevision}=button.dataset;
      await api.startRehearsal({id:rehearsalId,fogRevision:Number(fogRevision),
        effectRevision:Number(effectRevision),displayId:selectedDisplay||null});
      break;
    }
    case'blackout':await run(()=>api.blackout(value=>!value));break;
    case'close-tv':await run(()=>api.closePresentation());break;
    case'cancel-preview':await run(()=>api.cancelPreview());break;
    case'accept-preview':await run(()=>api.acceptPreview());break;
    case'calibrate':if(!state.presentation?.project)toast(t('calibrationNeedTV'));else await run(()=>api.calibrate(value=>!value));break;
    case'apply-calibration':{
      const ruler=state.presentation?.ruler;
      if(!ruler||!Number.isFinite(measuredMm)||measuredMm<1||measuredMm>2000)return;
      const result=await run(()=>api.measureDisplay(ruler.id,measuredMm));
      if(result)toast(t('calibrationSaved'));break;
    }
  }
}
async function dispatchAction(action,button) {
  if(editorMode==='play'&&!['library','start-show','blackout','close-tv'].includes(action))return;
  const exclusive=['open','save','library-save','demo','present','start-show','clear-mask','new-fog-zone'].includes(action);
  if(exclusive&&busyActions.has(action))return;
  if(exclusive){busyActions.add(action);setActionBusy(action,true);}
  pendingActions++;
  try{return await handleAction(action,button);}finally{pendingActions--;if(exclusive){busyActions.delete(action);setActionBusy(action,false);}}
}
function setActionBusy(action,busy){document.querySelectorAll(`[data-action="${action}"]`).forEach(button=>{if(busy)button.setAttribute('aria-busy','true');else button.removeAttribute('aria-busy');});}
async function present() {
  await finishViewGesture();
  if(!project().asset){toast(t('noImage'));return;}
  if(state.preview){toast(t('previewExit'));return;}
  await run(async()=>{
    const display=(state.displays||[]).find(d=>String(d.id)===selectedDisplay);
    if(display&&(project().grid.referenceWidth!==display.width||project().grid.referenceHeight!==display.height)&&project().view.locked){toast(t('displayMismatch'),true);return;}
    if(display&&(project().grid.referenceWidth!==display.width||project().grid.referenceHeight!==display.height)&&!project().view.locked){
      const result=await api.execute([{type:'grid.update',patch:{referenceWidth:display.width,referenceHeight:display.height}}]);
      if(result?.project)await consume(result);
    }
    await api.present(display?.id??null);toast(t('displayStarted'));
  });
}
function controlValue(input) {
  if(input.dataset.control==='param.shoreStyle')return input.checked?'rocky':'standard';
  return input.type==='checkbox'?input.checked:input.type==='color'?input.value:Number(input.value);
}
function controlCommand(key,value,layerId) {
  if(key.startsWith('param.')&&layerId)return {type:'layer.update',id:layerId,patch:{params:{[key.slice(6)]:value}}};
  if(key==='layer.opacity'&&layerId)return {type:'layer.update',id:layerId,patch:{opacity:value}};
  if(key==='layer.interactive'&&layerId)return {type:'layer.update',id:layerId,patch:{interactive:value}};
  if(key.startsWith('grid.'))return {type:'grid.update',patch:{[key.slice(5)]:value}};
  return null;
}
function previewControl(key,value,layerId) {
  const base=project();
  if(key.startsWith('grid.'))return {...base,grid:{...base.grid,[key.slice(5)]:value}};
  return {...base,layers:base.layers.map(layer=>layer.id!==layerId?layer:{...layer,...(key==='layer.opacity'?{opacity:value}:{params:{...layer.params,[key.slice(6)]:value}})})};
}
function validControl(input) {return input.value!==''&&input.validity.valid;}
function inputControl(input) {
  const key=input.dataset.control,value=controlValue(input),output=document.querySelector(`[data-output="${key}"]`);
  if(input.type==='range')input.style.setProperty('--range-progress',`${100*(value-Number(input.min))/(Number(input.max)-Number(input.min))}%`);
  if(output)output.textContent=key==='brush.size'?`${Math.round(value)} px`:key==='param.scale'?`${number(value)}×`:key==='param.direction'?`${Math.round(value)}°`:pct(value);
  if(key==='brush.size'){brushPixels=value;drawDirty=true;return;}
  if(key==='brush.softness'){brushSoftness=value;drawDirty=true;return;}
  if(key==='brush.tolerance'){fillTolerance=value;return;}
  if(key==='measured'){measuredMm=value;return;}
  if(input.type==='checkbox'||!validControl(input)||state.preview||!project().asset||input.matches(':disabled'))return;
  if(ignoredControl===input)return;
  if(!activeControl)activeControl={input,key,layerId:selectedId,projectId:project().id,revision:project().revision};
  if(activeControl.input!==input)return;
  transient=previewControl(key,value,activeControl.layerId);schedulePreview();updateSaveStatus();
}
async function changeControl(input) {
  const key=input.dataset.control,value=controlValue(input);
  if(key.startsWith('brush.')||key==='measured')return;
  if(ignoredControl===input){ignoredControl=null;renderInspector();return;}
  if(state.preview||input.matches(':disabled'))return;
  if(!validControl(input)){
    activeControl=null;clearTransient();input.blur();renderInspector();await renderer.setProject(project());markRendered();return;
  }
  const edit=activeControl?.input===input?activeControl:null,candidate=transient;
  if(edit)activeControl=null;
  const command=controlCommand(key,value,edit?.layerId||selectedId);
  if(!command)return;
  const base=project(),layer=base.layers.find(l=>l.id===command.id);
  const oldValue=key.startsWith('grid.')?base.grid[key.slice(5)]:key.startsWith('layer.')?layer?.[key.slice(6)]:layer?.params[key.slice(6)];
  if(value!==oldValue)await commit([command],{guard:p=>p.id===(edit?.projectId||base.id)&&(!edit||p.revision===edit.revision)});
  if(transient===candidate){clearTransient();await renderer.setProject(project());renderInspector();markRendered();}
  updateSaveStatus();
}
async function chooseLanguage(locale) {
  const request={previous:languageChange?.previous||getLocale()};
  languageChange=request;
  setLocale(locale);
  renderUI();
  try {
    await api.setLanguage(locale);
  } finally {
    // An older response must not undo a second click while disk I/O is pending.
    if(languageChange===request){
      languageChange=null;
      const persisted=state.uiLocale||request.previous;
      if(getLocale()!==persisted){setLocale(persisted);renderUI();}
    }
  }
}
function bindEditor() {
  const inspector=$('inspector-content');
  let naming=null;
  inspector.addEventListener('focusin',event=>{
    const input=event.target,layer=selectedLayer();
    if(layer && input.dataset.liveName===layer.id)naming={input,layer,sceneId:project().id,assetId:project().asset.id,locale:getLocale()};
  });
  inspector.addEventListener('keydown',event=>{
    if(!event.target.dataset.liveName || event.isComposing)return;
    if(event.key==='Escape')event.target.value=localName(selectedLayer());
    if(event.key==='Enter'||event.key==='Escape'){event.preventDefault();event.stopPropagation();event.target.blur();}
  });
  inspector.addEventListener('change',async event=>{
    const input=event.target,edit=naming;
    if(input!==edit?.input || !input.dataset.liveName || editorMode!=='prepare' || state.preview)return;
    naming=null;
    const {layer,locale}=edit,name=input.value.trim(),field=locale==='uk'?'nameUk':'name';
    if(!name || name===layer[field]){input.value=layer[field];return;}
    const patch={name:layer.name,nameUk:layer.nameUk,[field]:name};
    const zoneIndex=isConcealment(layer)&&/^Зона тумана (\d+)$/.exec(layer.name)?.[1];
    const defaults=zoneIndex?fogZoneNames(zoneIndex):createLayer(layer.type,layer.id);
    if(layer.name===defaults.name && layer.nameUk===defaults.nameUk)patch.name=patch.nameUk=name;
    await commit([{type:'layer.update',id:layer.id,patch}],{guard:p=>{
      const current=p.layers.find(l=>l.id===layer.id);
      return p.id===edit.sceneId && p.asset?.id===edit.assetId && current?.name===layer.name && current.nameUk===layer.nameUk;
    }});
  });
  document.addEventListener('pointerdown',event=>{
    if(!event.target.closest('#project-files') && $('project-files')?.open)$('project-files').open=false;
  });
  $('app').addEventListener('click',async event=>{
    const button=event.target.closest('button');if(!button||button.disabled)return;
    if(button.closest('#project-files'))$('project-files').open=false;
    try {
      if(editorMode==='play'&&!button.closest('#live-show,.app-header'))return;
      if(button.hasAttribute('data-live-effect'))await api.setLiveEffect(effectCommand(button));
      else if(button.hasAttribute('data-fog-zone'))await api.setFogZone(fogCommand(button));
      else if(button.dataset.savedMap)await libraryUI.open(button.dataset.savedMap);
      else if(button.dataset.action)await dispatchAction(button.dataset.action,button);
      else if(button.dataset.locale){await chooseLanguage(button.dataset.locale);}
      else if(button.dataset.mode)await switchMode(button.dataset.mode);
      else if(button.dataset.profile)await chooseProfile(button.dataset.profile);
      else if(button.dataset.shoreSide){shoreSide=button.dataset.shoreSide;await selectFlow();}
      else if(button.dataset.vegetation)await chooseMaterial('grass',false,button.dataset.vegetation);
      else if(button.dataset.material==='sky')await chooseMaterial('fog',false,'sky');
      else if(button.dataset.material)await chooseMaterial(button.dataset.material,false,button.dataset.material==='fog'?'mist':null);
      else if(button.dataset.selectLayer){selectedId=button.dataset.selectLayer;if(tool==='flow'&&!acceptsGuides(selectedLayer()))tool='brush';renderUI();await updateMask();}
      else if(button.dataset.toggleLayer){const layer=project().layers.find(l=>l.id===button.dataset.toggleLayer);if(layer)await commit(p=>{const current=p.layers.find(l=>l.id===layer.id);return current?[{type:'layer.update',id:current.id,patch:{enabled:!current.enabled}}]:[];});}
      else if(button.dataset.removeLayer)await removeLayer(button.dataset.removeLayer);
      else if(button.dataset.tool==='flow')await selectFlow();
      else if(button.dataset.tool){tool=button.dataset.tool;editorMode='prepare';showMask=tool!=='pan';renderUI();drawDirty=true;}
      else if(button.dataset.view){showMask=button.dataset.view==='mask';if(showMask)editorMode='prepare';renderUI();drawDirty=true;}
      else if(button.dataset.panel){panelTab=button.dataset.panel;renderInspector();}
    }catch(error){report(error);}
  });
  $('app').addEventListener('input',event=>{if(event.target.dataset.control)inputControl(event.target);});
  $('app').addEventListener('pointerdown',event=>{if(event.target.dataset.control)ignoredControl=null;});
  $('app').addEventListener('pointercancel',event=>{if(activeControl?.input===event.target)cancelControl();});
  $('app').addEventListener('keydown',event=>{if(event.target.dataset.control&&event.key!=='Escape')ignoredControl=null;});
  $('app').addEventListener('change',event=>{
    if(['display-select','show-display-select'].includes(event.target.id)){
      selectedDisplay=event.target.value;manualDisplay=true;renderTV();resizeCanvases();
    }else if(editorMode==='prepare'&&event.target.dataset.control)changeControl(event.target).catch(report);
  });
  $('image-file').addEventListener('change',event=>{const file=event.target.files?.[0];event.target.value='';importImage(file);});
  $('mask-file').addEventListener('change',event=>{const file=event.target.files?.[0];event.target.value='';importImage(file,true);});
  const overlay=$('overlay');overlay.addEventListener('pointerdown',pointerDown);overlay.addEventListener('pointermove',pointerMove);overlay.addEventListener('pointerup',pointerUp);overlay.addEventListener('pointercancel',pointerCancel);
  overlay.addEventListener('pointerleave',()=>{if(!drag){currentCursor=null;drawDirty=true;$('brush-coordinates').textContent='';}});
  overlay.addEventListener('wheel',wheel,{passive:false});
  const area=$('stage-area');let depth=0;
  area.addEventListener('dragenter',event=>{if(event.dataTransfer?.types.includes('Files')){event.preventDefault();depth++;area.classList.add('drag-over');}});
  area.addEventListener('dragover',event=>{if(event.dataTransfer?.types.includes('Files')){event.preventDefault();event.dataTransfer.dropEffect='copy';}});
  area.addEventListener('dragleave',()=>{depth=Math.max(0,depth-1);if(!depth)area.classList.remove('drag-over');});
  area.addEventListener('drop',event=>{event.preventDefault();depth=0;area.classList.remove('drag-over');importImage(event.dataTransfer?.files?.[0]);});
  window.addEventListener('keydown',keyboard);window.addEventListener('keyup',keyup);window.addEventListener('blur',windowBlur);
}
function keyboard(event) {
  if(libraryUI?.isOpen())return;
  if(editorMode==='play'){
    if((event.metaKey||event.ctrlKey)&&!event.shiftKey&&!event.altKey&&['KeyL','KeyO'].includes(event.code)){
      event.preventDefault();if(!event.repeat)dispatchAction('library');
    }
    return;
  }
  if(event.key==='Escape' && $('project-files')?.open){$('project-files').open=false;$('project-files').querySelector('summary').focus();return;}
  if(event.key==='Escape'&&!$('confirmation').open){
    if(activeControl){event.preventDefault();cancelControl();return;}
    if(drag||viewGesture){event.preventDefault();pointerCancel();return;}
  }
  if($('confirmation').open||/INPUT|SELECT|TEXTAREA/.test(event.target.tagName)||event.target.isContentEditable)return;
  if(event.code==='Space'){if(event.target.closest('button'))return;event.preventDefault();spacePan=true;renderTools();return;}
  if((event.metaKey||event.ctrlKey)&&!event.altKey){
    const action={KeyZ:event.shiftKey?'redo':'undo',KeyS:event.shiftKey?'save':'library-save',KeyL:'library',KeyO:event.shiftKey?'open':'library'}[event.code];
    if(action){event.preventDefault();if(!event.repeat)dispatchAction(action);return;}
  }
  if(event.metaKey||event.ctrlKey||event.altKey)return;
  if(event.code==='KeyF'&&!event.repeat){event.preventDefault();selectFlow().catch(report);return;}
  if(event.code==='KeyR'&&selectedLayer()?.type==='water'&&!coast(selectedLayer())&&!event.repeat){event.preventDefault();dispatchAction('reverse-flow');return;}
  const shortcuts={KeyB:'brush',KeyE:'erase',KeyP:'protect',KeyH:'pan'};
  if(shortcuts[event.code]){tool=shortcuts[event.code];editorMode='prepare';showMask=tool!=='pan';renderUI();drawDirty=true;}
  if(event.code==='BracketLeft'||event.code==='BracketRight'){brushPixels=clamp(brushPixels+(event.code==='BracketLeft'?-10:10),4,600);renderInspector();drawDirty=true;}
  if(event.key==='Escape'&&drag)pointerCancel();
}
function keyup(event){if(event.code==='Space'){spacePan=false;renderTools();}}
function windowBlur(){spacePan=false;if(activeControl?.input.type==='range')cancelControl();if(drag||viewGesture)pointerCancel();renderTools();}
function mountPlayer() {
  $('app').innerHTML='<div class="player-view"><canvas id="player-canvas"></canvas><div class="player-blackout" id="player-blackout"></div><div class="calibration-ruler" id="calibration-ruler" hidden><span>100 mm</span></div></div>';
  renderer=new BattlemapRenderer($('player-canvas'),{resolveAsset:api.resolveAsset,onError:rendererError,physicalGrid:()=>!!state?.presentation?.calibrated});
  window.addEventListener('resize',resizeCanvases);resizeCanvases();
}
// Both the monitor and the player receive editor updates. Keep using the
// prepared scene while a master paints, renames a card or opens a preview.
function preparePlayerScene(target) {
  const standby=api.mode==='editor'&&editorMode==='play'&&!state.presentation?.project;
  const shown=(standby?state.rehearsal:state.presentation)||{};
  const scene=shown.project;
  const key=scene?JSON.stringify([standby,state.epoch,scene.id,scene.revision,scene.asset?.id,shown.librarySource?.snapshotId,shown.fog?.id,shown.fog?.revision,shown.effects?.id,shown.effects?.revision,scene.grid]):'empty';
  if(key!==playerSceneKey){
    playerSceneKey=key;
    playerSceneReady=target.setProject(scene||null).catch(error=>{
      if(playerSceneKey===key)playerSceneKey=undefined;
      throw error;
    });
  }
  return playerSceneReady;
}
let renderedFogId=null;
async function updatePlayer() {
  const presentation=state.presentation||{},ticket=loadGeneration;
  const cover=$('player-blackout');
  // A new player window can connect while the previous display still owns the
  // presentation. Keep that snapshot off the new screen until the host switches.
  const targetDisplay=new URLSearchParams(location.hash.slice(1)).get('displayId');
  const onThisDisplay=!targetDisplay||String(presentation.displayId)===targetDisplay;
  if(!onThisDisplay||!presentation.project?.asset||presentation.blackout||
     (presentation.fog && renderedFogId!==presentation.fog.id))cover.hidden=false;
  await preparePlayerScene(renderer);
  if(ticket!==loadGeneration)return;
  resizeCanvases();updateRuler();renderer.render(api.time());
  renderedFogId=presentation.fog?.id??null;
  cover.hidden=onThisDisplay&&!!presentation.project?.asset&&!presentation.blackout;
}
function updateRuler() {
  if(api?.mode!=='player'||!state)return;
  const presentation=state.presentation||{},el=$('calibration-ruler'),p=presentation.project;
  el.hidden=!presentation.calibrating||!p?.asset;
  if(p && presentation.ruler){el.style.width=`${presentation.ruler.pixels}px`;el.querySelector('span').textContent=number(presentation.ruler.pixels/p.grid.pixelsPerMm)+' '+t('mm');}
}
function tick() {
  if(disposed)return;
  try {
    const time=api.time(), presentation=state?.presentation;
    if(api.mode==='player'?!presentation?.blackout:editorMode==='prepare')renderer?.render(time);
    // The small monitor duplicates the player. Keep live HDMI and editor
    // interaction at display cadence, and sample this thumbnail at 20 Hz.
    if(tvRenderer&&(presentation?.project||editorMode==='play')&&!presentation?.blackout&&time>=nextMonitorFrame){
      tvRenderer.render(time);nextMonitorFrame=time+(editorMode==='play'?0:.048);
    }
    drawOverlay();
  }catch(error){rendererError(error);}
  frameId=requestAnimationFrame(tick);
}
function dispose() {
  disposed=true;cancelAnimationFrame(frameId);cancelAnimationFrame(transientFrame);clearTimeout(zoomTimer);clearTimeout(toastTimer);resizeObserver?.disconnect();unsub?.();api?.dispose?.();renderer?.destroy();tvRenderer?.destroy();
}
async function start() {
  setLocale(getLocale());
  const args=new URLSearchParams(location.hash.slice(1));
  let requestedCard=args.get('section')==='library'?{mapId:args.get('mapId'),variantId:args.get('variantId')}:null;
  let fogRequested=args.get('tool')==='fog-zone';
  let libraryReady=false;
  if(args.get('mode')!=='player'){
    window.addEventListener('zargota-open-fog-tool',()=>{
      if(!libraryReady){fogRequested=true;return;}
      openFogTool().catch(report);
    });
    window.addEventListener('zargota-open-library',async event=>{
      const card=typeof event.detail==='string'?{mapId:event.detail}:event.detail;
      if(!libraryReady){requestedCard=card;return;}
      if(document.querySelector('dialog[open]:not(#map-library)'))return;
      try{await finishViewGesture();await libraryUI.open(card?.mapId,card?.variantId);}catch(error){report(error);}
    });
  }
  try {
    api=await connect();state=await api.read();
    if(state.uiLocale)setLocale(state.uiLocale);
    if(api.mode==='player')mountPlayer();else mountEditor();
    unsub=api.onChange(next=>{consume(next).catch(report);});
    stateKey='';await consume(state);tick();
    window.addEventListener('beforeunload',dispose,{once:true});
    if(api.mode==='editor'){
      libraryReady=true;
      if(args.get('section')==='show')await switchMode('play');
      if(requestedCard)await libraryUI.open(requestedCard.mapId,requestedCard.variantId);
      if(fogRequested)await openFogTool();
    }
    // Read-only diagnostics for screenshot tests; edits still use the shared service.
    window.ZargotaBattlemapUI={getInteractionState:()=>({kind:activeControl?'control':viewGesture?'view':drag?.kind||null,key:activeControl?.key||null,project:transient?clone(transient):null,pending:!!(pendingEdits||pendingActions||activeControl||viewGesture||busyActions.size||materialRequests.size)}),getState:()=>clone(state),getRenderer:()=>({...renderer.getDiagnostics(),transform:clone(renderer.getTransform())}),getRenderedState:()=>clone(renderedState),getSelection:()=>selectedId};
  }catch(error){console.error('Startup failed',error);$('app').innerHTML=`<div class="boot-error"><strong>ZARGOTA</strong><p>${escape(t('errorConnect'))}</p></div>`;}
}
start();
