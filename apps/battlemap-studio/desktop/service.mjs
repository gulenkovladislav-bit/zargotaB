import http from 'node:http';
import path from 'node:path';
import {randomBytes,randomUUID,timingSafeEqual,createHash} from 'node:crypto';
import {readFile,mkdir,stat,unlink} from 'node:fs/promises';
import {createProject,validateProject,applyCommands} from '../src/model.mjs';
import {AssetStore,atomicJson,makeBundle,projectAssets,MAX_IMAGE_BYTES} from './assets.mjs';
import {createDemo} from './demo.mjs';
import {Thumbnails} from './thumbnails.mjs';
import {MapLibrary,snapshotDigest} from './library.mjs';
import {displayCalibrations,displayModeKey} from './display-calibration.mjs';
import {preferredDisplay} from '../src/displays.mjs';

const MIME={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.json':'application/json'};
const CSP="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
export class StudioError extends Error{constructor(code,status=400,details){super(code);this.code=code;this.status=status;this.details=details;}}
async function body(req,max=16*1024*1024){const parts=[];let size=0;for await(const part of req){size+=part.length;if(size>max)throw new StudioError('BODY_TOO_LARGE',413);parts.push(part);}return Buffer.concat(parts);}
async function jsonBody(req,max){try{return JSON.parse((await body(req,max)).toString('utf8'));}catch(error){if(error instanceof StudioError)throw error;throw new StudioError('INVALID_JSON');}}
function rejectKeys(value,keys){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!keys.includes(key)))throw new StudioError('INVALID_REQUEST');}
function clone(v){return structuredClone(v);}

export async function createService({dataDir,staticDir,hooks={},port=0,connectionFile=path.join(dataDir,'connection.json')}={}){
  await mkdir(dataDir,{recursive:true});
  const assets=new AssetStore(path.join(dataDir,'media'),{validateImage:hooks.validateImage});await assets.initialize();
  const token=randomBytes(32).toString('hex'),epoch=Date.now(),events=new Set(),previews=new Map(),receipts=new Map();
  const stateFile=path.join(dataDir,'autosave.json');
  const draftLinkFile=path.join(dataDir,'draft-library-source.json');
  const thumbnails=new Thumbnails(dataDir);
  const languageFile=path.join(dataDir,'language.json');
  let uiLocale=null;
  try {
    const saved=JSON.parse(await readFile(languageFile,'utf8'));
    if(['ru','uk'].includes(saved))uiLocale=saved;
  } catch(error) {
    if(error.code!=='ENOENT')console.warn('Cannot load interface language:',error.code||error.name);
  }
  const calibration=await displayCalibrations(dataDir);
  const library=new MapLibrary(dataDir);
  await library.initialize();
  let project=createProject(),presentation={project:null,blackout:false,displayId:null,calibrating:false};
  let displayBaseline=null;
  let visiblePreview=null,undo=[],redo=[],queue=Promise.resolve(),baseUrl,sequence=0;
  try{const saved=JSON.parse(await readFile(stateFile,'utf8'));validateProject(saved);for(const asset of projectAssets(saved))await assets.verifyFile(asset);project=saved;}
  catch(error){if(error.code!=='ENOENT'||error.path!==stateFile){
    // Never overwrite unreadable user work during startup.
    throw new StudioError('AUTOSAVE_UNREADABLE',500,{reason:error.code||error.message});
  }}
  // A document handle follows ordinary edits through undo and redo. Opening a
  // stage or importing a map starts a separate handle even for identical art.
  let document={source:null};
  let draftHash=snapshotDigest(project);
  if (library.index.lastDraftSave?.snapshotId === draftHash) {
    document.source=library.index.lastDraftSave;
  } else {
    try {
      const links=JSON.parse(await readFile(draftLinkFile,'utf8'));
      document.source=links[draftHash] ?? null;
    } catch(error) {
      if(error.code!=='ENOENT')console.warn('Draft save destination unavailable:',error.code||error.name);
    }
  }
  document.source=library.activeSource(document.source);
  const precedingDraft=await library.previousDraftFor(project);
  if(precedingDraft)undo.push({project:precedingDraft.project,document:{source:library.activeSource(precedingDraft.source)}});
  const displays=()=>hooks.displays?.()||[{id:'preview',label:'Preview',width:1920,height:1080,primary:true}];
  function read(){return clone({project,presentation,uiLocale,draftLibrarySource:document.source,libraryRevision:library.revision,preview:visiblePreview&&previews.has(visiblePreview)?{id:visiblePreview,project:previews.get(visiblePreview).project}:null,history:{canUndo:undo.length>0,canRedo:redo.length>0},displays:displays(),connectionPath:connectionFile,epoch,sequence});}
  function emit(){sequence++;const packet=`data: ${JSON.stringify(read())}\n\n`;for(const res of events){if(!res.destroyed)res.write(packet);else events.delete(res);}}
  function serial(fn){const operation=queue.then(fn);queue=operation.catch(()=>{});return operation;}
  function verifyAssets(candidate){for(const asset of projectAssets(candidate))assets.verify(asset);}
  const verifiedLibraryFiles=new Map();
  async function checkLibraryMedia(candidate){
    for(const asset of projectAssets(candidate)){
      assets.verify(asset);
      const info=await stat(assets.file(asset.id));
      const signature=[info.size,info.mtimeMs,info.ctimeMs].join('/');
      if(verifiedLibraryFiles.get(asset.id)===signature)continue;
      await assets.verifyFile(asset);
      verifiedLibraryFiles.set(asset.id,signature);
    }
  }
  function checkRevision(revision){if(!Number.isSafeInteger(revision)||revision!==project.revision)throw new StudioError('REVISION_CONFLICT',409,{expected:revision,actual:project.revision});}
  function invalidatePreviews(){previews.clear();visiblePreview=null;}
  async function writeDraft(next,nextDocument){
    validateProject(next);verifyAssets(next);
    const nextHash=snapshotDigest(next);
    if(document.source || nextDocument.source) {
      // Keep both sides of the atomic autosave rename valid across a crash.
      await atomicJson(draftLinkFile,{[draftHash]:document.source,[nextHash]:nextDocument.source});
    }
    await atomicJson(stateFile,next);
    project=next;document=nextDocument;draftHash=nextHash;
  }
  async function persist(next,nextDocument={source:null}){
    const previous={project,document};
    await writeDraft(next,nextDocument);
    undo.push(previous);if(undo.length>40)undo.shift();redo=[];
    invalidatePreviews();emit();return read();
  }
  function preview(packet){
    rejectKeys(packet,['expectedRevision','commands','visible']);checkRevision(packet.expectedRevision);
    const candidate=applyCommands(project,packet.commands);verifyAssets(candidate);
    const id=randomUUID();previews.set(id,{baseRevision:project.revision,project:candidate,created:Date.now(),commands:clone(packet.commands)});
    if(previews.size>12)previews.delete(previews.keys().next().value);
    if(packet.visible!==false){visiblePreview=id;emit();}
    return {previewId:id,baseRevision:project.revision,project:clone(candidate),summary:{commands:packet.commands.length,layers:candidate.layers.length},state:read()};
  }
  function apply(packet){return serial(async()=>{
    rejectKeys(packet,['previewId','expectedRevision','requestId']);
    const key=packet.requestId;
    if(key!==undefined&&(typeof key!=='string'||key.length>120||key.length<1))throw new StudioError('INVALID_REQUEST_ID');
    if(key&&receipts.has(key)){
      const receipt=receipts.get(key);
      if(receipt.previewId!==packet.previewId||receipt.baseRevision!==packet.expectedRevision)throw new StudioError('REQUEST_ID_REUSED',409);
      return {...receipt,state:read(),replayed:true};
    }
    checkRevision(packet.expectedRevision);
    const pending=previews.get(packet.previewId);
    if(!pending||Date.now()-pending.created>15*60*1000)throw new StudioError('PREVIEW_EXPIRED',409);
    if(pending.baseRevision!==project.revision)throw new StudioError('REVISION_CONFLICT',409);
    const next=clone(pending.project);
    const sameArtwork=pending.commands.every(command=>command.type!=='map.set'||command.asset.id===project.asset?.id);
    const state=await persist(next,sameArtwork?document:{source:null});
    const receipt={previewId:packet.previewId,baseRevision:packet.expectedRevision,appliedRevision:next.revision,projectId:next.id};
    if(key){receipts.set(key,receipt);if(receipts.size>100)receipts.delete(receipts.keys().next().value);}
    return {...receipt,state};
  });}
  function execute(commands,revision=project.revision){const p=preview({commands,expectedRevision:revision,visible:false});return apply({previewId:p.previewId,expectedRevision:p.baseRevision,requestId:randomUUID()});}
  function cancelPreview(){if(visiblePreview)previews.delete(visiblePreview);visiblePreview=null;emit();return read();}
  function historyAction(direction,revision){return serial(async()=>{
    checkRevision(revision);const source=direction==='undo'?undo:redo,target=direction==='undo'?redo:undo;
    if(!source.length)throw new StudioError('HISTORY_EMPTY');
    const entry=source.at(-1), previous={project,document};
    const next={...clone(entry.project),revision:project.revision+1};
    entry.document.source=library.activeSource(entry.document.source);
    await writeDraft(next,entry.document);
    source.pop();target.push(previous);invalidatePreviews();emit();return read();
  });}
  async function unpackProject(bundle){
    rejectKeys(bundle,['format','version','project','assets']);
    if(bundle.format!=='zargota-battlemap-bundle'||bundle.version!==1||!Array.isArray(bundle.assets)||bundle.assets.length>40)throw new StudioError('INVALID_BUNDLE');
    validateProject(bundle.project);
    const requiredIds=new Set(projectAssets(bundle.project).map(asset=>asset.id)),providedIds=new Set(bundle.assets.map(asset=>asset?.id));
    if(providedIds.size!==bundle.assets.length||providedIds.size!==requiredIds.size||[...requiredIds].some(id=>!providedIds.has(id)))throw new StudioError('INCOMPLETE_BUNDLE');
    const decoded=[];let total=0;
    for(const item of bundle.assets){
      rejectKeys(item,['id','name','data']);
      if(typeof item.name!=='string'||!item.name.trim()||item.name.length>512)throw new StudioError('INVALID_BUNDLE');
      if(typeof item.data!=='string'||item.data.length>MAX_IMAGE_BYTES*1.4||!/^[A-Za-z0-9+/]*={0,2}$/.test(item.data))throw new StudioError('INVALID_BUNDLE');
      const bytes=Buffer.from(item.data,'base64');total+=bytes.length;if(total>256*1024*1024)throw new StudioError('BUNDLE_TOO_LARGE');
      if(createHash('sha256').update(bytes).digest('hex')!==item.id)throw new StudioError('ASSET_HASH_MISMATCH');
      decoded.push({bytes,name:item.name});
    }
    for(const item of decoded)await assets.import(item.bytes,item.name);
    verifyAssets(bundle.project);
    return clone(bundle.project);
  }
  async function importProject(bundle,revision){return serial(async()=>{
    checkRevision(revision);
    const next=await unpackProject(bundle);
    next.revision=project.revision+1;return persist(next);
  });}
  function checkPresentation(expected,displayId){
    if(expected===undefined)return;
    const keys=['mapId','variantId','snapshotId','displayId'];
    rejectKeys(expected,keys);
    if(keys.some(k=>typeof expected[k]!=='string'||!expected[k]))throw new StudioError('INVALID_REQUEST');
    const source=presentation.librarySource;
    if(!source||presentation.blackout||presentation.calibrating||expected.displayId!==String(presentation.displayId)||
       String(displayId??presentation.displayId)!==expected.displayId||
       source.mapId!==expected.mapId||source.variantId!==expected.variantId||source.snapshotId!==expected.snapshotId){
      throw new StudioError('PRESENTATION_CHANGED',409);
    }
  }
  const fogLayers = candidate => candidate?.layers.filter(layer => layer.type === 'fog' && layer.params.profile === 'concealment') || [];
  function fogFile(source) {
    const key = createHash('sha256').update(JSON.stringify([source.mapId,source.variantId,source.snapshotId])).digest('hex');
    return path.join(dataDir,'fog-progress',key + '.json');
  }
  async function restoreFog(layers, source) {
    if (!source) return;
    try {
      const open = JSON.parse(await readFile(fogFile(source),'utf8'));
      if (!Array.isArray(open) || open.some(id => typeof id !== 'string')) throw new Error('INVALID_FOG_PROGRESS');
      const revealed = new Set(open);
      for (const layer of layers) layer.enabled = !revealed.has(layer.id);
    } catch (error) {
      if (error.code === 'ENOENT') return;
      // Keep unexplored ground covered if a session file cannot be read.
      for (const layer of layers) layer.enabled = true;
      console.warn('Cannot load fog progress:', error.code || error.message);
    }
  }
  function setFogZone(packet) { return serial(async () => {
    rejectKeys(packet,['presentationId','expectedRevision','snapshotId','zoneId','hidden']);
    const {presentationId,expectedRevision,snapshotId,zoneId,hidden} = packet;
    if (typeof presentationId !== 'string' || !Number.isSafeInteger(expectedRevision) ||
        (snapshotId !== null && typeof snapshotId !== 'string') || typeof hidden !== 'boolean' ||
        (typeof zoneId !== 'string' && !(zoneId === null && hidden))) throw new StudioError('INVALID_REQUEST');
    const shown = presentation;
    const check = () => {
      if (presentation !== shown || !shown.fog || shown.blackout || shown.calibrating ||
          shown.fog.id !== presentationId || shown.fog.revision !== expectedRevision ||
          (shown.librarySource?.snapshotId ?? null) !== snapshotId) throw new StudioError('PRESENTATION_CHANGED',409);
    };
    check();
    const zones = fogLayers(shown.project);
    const selected = zoneId === null ? zones : zones.filter(layer => layer.id === zoneId);
    if (!selected.length) throw new StudioError('UNKNOWN_FOG_ZONE',404);
    if (selected.every(layer => layer.enabled === hidden)) return read();
    if (shown.librarySource) {
      const file = fogFile(shown.librarySource);
      const open = zones.filter(layer => !layer.enabled).map(layer => layer.id);
      const nextOpen = zones.filter(layer => !(selected.includes(layer) ? hidden : layer.enabled)).map(layer => layer.id);
      await atomicJson(file,nextOpen);
      // Closing the player or emergency blackout can interrupt an in-flight disk write.
      try { check(); } catch (error) { await atomicJson(file,open); throw error; }
    }
    for (const layer of selected) layer.enabled = hidden;
    shown.fog.revision++;
    emit();return read();
  });}
  async function showProject(candidate,displayId,librarySource,expected){
    checkPresentation(expected,displayId);
    if(!candidate.asset)throw new StudioError('NO_MAP');
    const display=displays().find(d=>String(d.id)===String(displayId))||(!displayId?preferredDisplay(displays()):null);
    if(!display)throw new StudioError('DISPLAY_NOT_FOUND');
    if(candidate.view.locked&&(candidate.grid.referenceWidth!==display.width||candidate.grid.referenceHeight!==display.height))throw new StudioError('LOCKED_DISPLAY_CHANGE',409);
    const outputProject=clone(candidate);
    outputProject.grid.referenceWidth=display.width;outputProject.grid.referenceHeight=display.height;
    const measuredScale=calibration.forDisplay(display);
    if(measuredScale!==null)outputProject.grid.pixelsPerMm=measuredScale;
    const zones=fogLayers(outputProject);
    if(zones.length)await restoreFog(zones,librarySource);
    await hooks.present?.(display);
    checkPresentation(expected,displayId);
    displayBaseline={mode:displayModeKey(display),fallback:candidate.grid.pixelsPerMm};
    presentation={project:outputProject,blackout:false,displayId:display.id,calibrating:false,calibrated:measuredScale!==null,...(zones.length?{fog:{id:randomUUID(),revision:0}}:{}),...(librarySource?{librarySource}:{})};
    emit();return read();
  }
  function present(displayId){return serial(()=>showProject(project,displayId));}

  function checkLibraryDraft(revision){
    checkRevision(revision);
    if(visiblePreview)throw new StudioError('PREVIEW_ACTIVE',409);
  }
  function libraryCommand(packet,previousStarterSnapshot){return serial(async()=>{
    library.check(packet);
    const {op,mapId,variantId}=packet;
    if(op==='map.archive' && (document.source?.mapId===mapId || presentation.librarySource?.mapId===mapId))
      throw new StudioError('MAP_IN_USE',409);
    if(op==='variant.present')checkPresentation(packet.expectedPresentation,packet.displayId);
    if(op==='variant.open'||op==='variant.present'){
      if(op==='variant.open')checkLibraryDraft(packet.expectedDraftRevision);
      const {variant}=library.find(mapId,variantId);
      const candidate=await library.readSnapshot(variant.snapshot);
      await checkLibraryMedia(candidate);
      if(op==='variant.open'){
        candidate.revision=project.revision+1;
        await library.rememberOpen(project,candidate,document.source);
        checkLibraryDraft(packet.expectedDraftRevision);
        await persist(candidate,{source:{mapId,variantId,snapshotId:variant.snapshot,savedDraftRevision:candidate.revision}});
      }else{
        await showProject(candidate,packet.displayId??presentation.displayId,{mapId,variantId,snapshotId:variant.snapshot},packet.expectedPresentation);
      }
      return {library:library.list(),state:read(),mapId,variantId};
    }
    let source;
    const guardedSave=Object.hasOwn(packet,'expectedSnapshotId');
    if(guardedSave){
      const binding=document.source;
      if(Object.hasOwn(packet,'bundle') || !binding || binding.mapId!==mapId || binding.variantId!==variantId ||
         binding.snapshotId!==packet.expectedSnapshotId || library.find(mapId,variantId).variant.snapshot!==packet.expectedSnapshotId)
        throw new StudioError('LIBRARY_REVISION_CONFLICT',409);
    }
    if(['map.create','variant.add','variant.replace'].includes(op)){
      if(Object.hasOwn(packet,'bundle'))source=await unpackProject(packet.bundle);
      else{
        checkLibraryDraft(packet.expectedDraftRevision);
        source=project;
      }
      if(!source.asset)throw new StudioError('NO_MAP');
    }
    if(guardedSave && document.source.savedDraftRevision===project.revision)
      return {mapId,variantId,library:library.list(),state:read()};
    if(previousStarterSnapshot){
      const {variant}=library.find(mapId,variantId);
      if(op!=='variant.replace' || variant.snapshot!==previousStarterSnapshot)
        throw new StudioError('LIBRARY_CHANGED',409);
      const previous=await library.readSnapshot(previousStarterSnapshot);
      if(previous.asset.id===source.asset.id && JSON.stringify(fogLayers(previous))===JSON.stringify(fogLayers(source))){
        const key={mapId,variantId,snapshotId:previousStarterSnapshot};
        let progress;
        try{progress=await readFile(fogFile(key),'utf8');}catch(error){if(error.code!=='ENOENT')throw error;}
        if(progress!==undefined){
          const destination=fogFile({...key,snapshotId:snapshotDigest(source)});
          try{await stat(destination);}catch(error){
            if(error.code!=='ENOENT')throw error;
            await atomicJson(destination,JSON.parse(progress));
          }
        }
      }
    }
    const fromDraft=source===project;
    const changed=await library.change(packet,source,fromDraft);
    if(fromDraft)document.source=library.index.lastDraftSave;
    emit();
    return {...changed,library:library.list(),state:read()};
  });}
  function installStarterMap(metadata,stages){return serial(async()=>{
    if(library.revision!==0)return {installed:false,library:library.list()};
    if(!Array.isArray(stages)||!stages.length)throw new StudioError('INVALID_LIBRARY_COMMAND');
    const prepared=[];
    for(const {bundle,...labels} of stages){
      const candidate=await unpackProject(bundle);
      if(!candidate.asset)throw new StudioError('NO_MAP');
      prepared.push({project:candidate,labels});
    }
    const entries=await library.installStarterMap(metadata,prepared);
    emit();
    return {installed:true,library:library.list(),...entries};
  });}
  function displaysChanged(){return serial(async()=>{
    const display=displays().find(d=>d.id===presentation.displayId);
    if(display && presentation.project && displayBaseline && displayBaseline.mode!==displayModeKey(display)){
      displayBaseline.mode=displayModeKey(display);
      const scale=calibration.forDisplay(display);
      presentation.calibrated=scale!==null;
      const grid=presentation.project.grid;
      // A locked field keeps scene registration across an OS mode change.
      // The renderer scales its existing grid geometry to the new viewport.
      if(!presentation.project.view.locked){
        grid.referenceWidth=display.width;grid.referenceHeight=display.height;
        grid.pixelsPerMm=scale??displayBaseline.fallback;
      }else if(scale===null){
        presentation.calibrated=false;
      }else{
        grid.pixelsPerMm=scale;
      }
      delete presentation.ruler;presentation.calibrating=false;
    }
    emit();
  });}
  function setRuler(packet){return serial(async()=>{
    rejectKeys(packet,['calibrating']);
    if(typeof packet.calibrating!=='boolean')throw new StudioError('INVALID_REQUEST');
    if(packet.calibrating){
      const display=displays().find(d=>d.id===presentation.displayId);
      if(!display||!presentation.project)throw new StudioError('NO_PRESENTATION',409);
      if(!presentation.calibrating){
        const pixels=Math.min(100*presentation.project.grid.pixelsPerMm,Math.floor(Math.min(display.width/2,540)));
        presentation.ruler={id:randomUUID(),mode:displayModeKey(display),pixels};
      }
    }else{
      delete presentation.ruler;
    }
    presentation.calibrating=packet.calibrating;emit();return read();
  });}
  function measureDisplay(packet){return serial(async()=>{
    rejectKeys(packet,['rulerId','measuredMm']);
    const current=presentation,display=displays().find(d=>d.id===current.displayId);
    if(!current.calibrating||!display||packet.rulerId!==current.ruler?.id||displayModeKey(display)!==current.ruler.mode){
      throw new StudioError('STALE_RULER',409);
    }
    if(current.project.view.locked)throw new StudioError('VIEW_LOCKED',409);
    if(!Number.isFinite(packet.measuredMm)||packet.measuredMm<1||packet.measuredMm>2000)throw new StudioError('INVALID_MEASUREMENT');
    const scale=current.ruler.pixels/packet.measuredMm;
    if(scale<0.1||scale>100)throw new StudioError('INVALID_MEASUREMENT');
    await calibration.save(current.ruler.mode,scale);
    current.project.grid.pixelsPerMm=scale;current.calibrated=true;current.calibrating=false;
    delete current.ruler;emit();return read();
  });}
  async function closePresentation(){await hooks.closePresentation?.();presentation={project:null,blackout:false,displayId:null,calibrating:false};emit();return read();}
  async function capabilities(){
    let schema=null;try{schema=JSON.parse(await readFile(path.join(staticDir,'docs','project.schema.json'),'utf8'));}catch{}
    return {name:'Zargota Battlemap Studio',apiVersion:1,coordinateSpace:{origin:'top-left',bounds:[0,1],relativeTo:'full uncropped source image',brushRadius:'fraction of source width'},workflow:['read','inspect source image','preview','inspect preview','apply','read back'],commands:['project.rename','map.set','layer.add','layer.update','layer.remove','mask.stroke','mask.fill','mask.polygon','mask.raster','mask.clear','flow.add','flow.clear','flow.reverseLast','grid.update','view.update','playback.update'],libraryOperations:['map.create','map.edit','map.archive','variant.add','variant.replace','variant.edit','variant.move','variant.open','variant.present'],routes:['GET /api/state','GET /api/library','POST /api/library','GET /api/capabilities','POST /api/assets','POST /api/preview','POST /api/apply','POST /api/undo','POST /api/redo','GET /api/bundle','POST /api/import-project','POST /api/present','POST /api/blackout','POST /api/fog-zone','POST /api/calibrate','POST /api/calibrate-display','GET /api/capture?target=editor|player','GET /media/:id'],schema};
  }
  function authenticate(req,url){
    const candidate=req.headers.authorization?.replace(/^Bearer /,'')||((url.pathname.startsWith('/media/')||url.pathname==='/api/events')?url.searchParams.get('token'):null);
    if(typeof candidate!=='string'||candidate.length!==token.length||!timingSafeEqual(Buffer.from(candidate),Buffer.from(token)))throw new StudioError('UNAUTHORIZED',401);
  }
  function send(res,status,value,type='application/json; charset=utf-8'){
    res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':CSP});
    res.end(Buffer.isBuffer(value)||typeof value==='string'?value:JSON.stringify(value));
  }
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,baseUrl||'http://127.0.0.1');
      if(req.headers.host!==new URL(baseUrl).host)throw new StudioError('INVALID_HOST',403);
      if(req.headers.origin&&req.headers.origin!==baseUrl)throw new StudioError('INVALID_ORIGIN',403);
      if(url.pathname.startsWith('/api/')||url.pathname.startsWith('/media/'))authenticate(req,url);
      if(url.pathname==='/api/events'&&req.method==='GET'){
        res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','Connection':'keep-alive','X-Content-Type-Options':'nosniff'});
        events.add(res);res.write(`data: ${JSON.stringify(read())}\n\n`);req.on('close',()=>events.delete(res));return;
      }
      if(req.method==='GET'&&url.pathname.startsWith('/media/')){
        const id=url.pathname.slice(7),asset=assets.assets.get(id);if(!asset)throw new StudioError('ASSET_NOT_FOUND',404);
        if(url.searchParams.get('size')==='thumbnail'){
          const image=await thumbnails.get(asset,assets.file(id));
          if(image)return send(res,200,image,'image/png');
        }
        return send(res,200,await assets.bytes(id),asset.mime);
      }
      if(req.method==='GET'&&url.pathname==='/api/state')return send(res,200,read());
      if(req.method==='GET'&&url.pathname==='/api/library')return send(res,200,library.list());
      if(req.method==='GET'&&url.pathname==='/api/capabilities')return send(res,200,await capabilities());
      if(req.method==='GET'&&url.pathname==='/api/bundle')return send(res,200,await makeBundle(project,assets));
      if(req.method==='GET'&&url.pathname==='/api/capture'){
        if(!hooks.capture)throw new StudioError('CAPTURE_UNAVAILABLE',501);
        return send(res,200,await hooks.capture(url.searchParams.get('target')||'editor'),'image/png');
      }
      if(req.method==='POST'&&url.pathname==='/api/assets'){
        const bytes=await body(req,MAX_IMAGE_BYTES);
        let filename='image';try{filename=decodeURIComponent(req.headers['x-file-name']||'image');}catch{}
        return send(res,200,await assets.import(bytes,filename));
      }
      if(req.method==='POST'&&url.pathname==='/api/import-project'){
        const packet=await jsonBody(req,360*1024*1024);rejectKeys(packet,['bundle','expectedRevision']);
        return send(res,200,await importProject(packet.bundle,packet.expectedRevision));
      }
      if(req.method==='POST'&&url.pathname==='/api/library'){
        const packet=await jsonBody(req,360*1024*1024);
        return send(res,200,await libraryCommand(packet));
      }
      if(req.method==='POST'){
        const packet=await jsonBody(req);
        switch(url.pathname){
          case '/api/language':return send(res,200,await serial(async()=>{
            rejectKeys(packet,['locale']);
            if(!['ru','uk'].includes(packet.locale))throw new StudioError('INVALID_REQUEST');
            if(uiLocale!==packet.locale){
              await atomicJson(languageFile,packet.locale);
              uiLocale=packet.locale;
              hooks.languageChanged?.(uiLocale);
              emit();
            }
            return read();
          }));
          case '/api/preview':return send(res,200,preview(packet));
          case '/api/apply':return send(res,200,await apply(packet));
          case '/api/cancel-preview':return send(res,200,cancelPreview());
          case '/api/undo':case '/api/redo':return send(res,200,await historyAction(url.pathname.slice(5),packet.expectedRevision));
          case '/api/present':return send(res,200,await present(packet.displayId));
          case '/api/close-presentation':return send(res,200,await closePresentation());
          case '/api/fog-zone':return send(res,200,await setFogZone(packet));
          case '/api/blackout':
            if(typeof packet.blackout!=='boolean')throw new StudioError('INVALID_REQUEST');
            presentation.blackout=packet.blackout;emit();return send(res,200,read());
          case '/api/calibrate':return send(res,200,await setRuler(packet));
          case '/api/calibrate-display':return send(res,200,await measureDisplay(packet));
          case '/api/demo':{
            checkRevision(packet.expectedRevision);const revision=project.revision;
            const demo=await createDemo(assets,path.join(staticDir,'assets','woodland.webp'));
            return send(res,200,await serial(()=>{checkRevision(revision);demo.revision=project.revision+1;return persist(demo);}));
          }
          case '/api/new':return send(res,200,await serial(()=>{checkRevision(packet.expectedRevision);const next=createProject();next.revision=project.revision+1;return persist(next);}));
          case '/api/save':{
            if(!hooks.save)return send(res,200,{unsupported:true});
            const result=await hooks.save(await makeBundle(project,assets));emit();return send(res,200,result);
          }
          case '/api/open':{
            if(!hooks.open)return send(res,200,{unsupported:true});
            const revision=project.revision,bundle=await hooks.open();if(!bundle)return send(res,200,{canceled:true});
            return send(res,200,await importProject(bundle,revision));
          }
          default:throw new StudioError('NOT_FOUND',404);
        }
      }
      if(req.method!=='GET'&&req.method!=='HEAD')throw new StudioError('METHOD_NOT_ALLOWED',405);
      const relative=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname).slice(1);
      if(!/^(index\.html|src\/[a-zA-Z0-9_./-]+|assets\/[a-zA-Z0-9_./-]+)$/.test(relative)||relative.split('/').includes('..'))throw new StudioError('NOT_FOUND',404);
      const filename=path.resolve(staticDir,relative);
      if(!filename.startsWith(path.resolve(staticDir)+path.sep))throw new StudioError('NOT_FOUND',404);
      return send(res,200,await readFile(filename),MIME[path.extname(filename)]||'application/octet-stream');
    }catch(error){
      if(res.headersSent){res.end();return;}
      const status=error.status||(error.code==='ENOENT'?404:400);
      send(res,status,{error:{code:error.code||error.message||'INTERNAL_ERROR',message:error.message,details:error.details}});
    }
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  baseUrl=`http://127.0.0.1:${server.address().port}`;
  await atomicJson(connectionFile,{format:'zargota-battlemap-connection',version:1,baseUrl,token,pid:process.pid,startedAt:new Date(epoch).toISOString()});
  const heartbeat=setInterval(()=>{for(const res of events)if(!res.destroyed)res.write(': heartbeat\n\n');},20000);heartbeat.unref();
  return {baseUrl,token,connectionFile,assets,read,preview,apply,execute,emit,displaysChanged,importProject,present,closePresentation,
    readLibrary:()=>library.list(),libraryAction:libraryCommand,installStarterMap,
    async close(){clearInterval(heartbeat);for(const res of events)res.end();events.clear();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));try{await unlink(connectionFile);}catch{}},
    url(mode='editor'){return `${baseUrl}/#token=${token}&mode=${mode}`;}};
}
