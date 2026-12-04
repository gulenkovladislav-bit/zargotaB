#!/usr/bin/env node
import path from 'node:path';
import {profileFor} from '../src/brush-profiles.mjs';
import {isLiveEffect} from '../src/live-effects.mjs';
import os from 'node:os';
import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const input=process.argv.slice(2),args=[],options={};
for(let i=0;i<input.length;i++){
  if(input[i].startsWith('--')){const key=input[i].slice(2);if(key==='force')options[key]=true;else{if(!input[i+1]||input[i+1].startsWith('--'))throw new Error(`Missing --${key} value`);options[key]=input[++i];}}
  else args.push(input[i]);
}
const command=args.shift()||'help';
function print(value){console.log(JSON.stringify(value,null,2));}
async function output(filename,bytes){if(!filename)throw new Error('An output filename is required');const dest=path.resolve(filename);await mkdir(path.dirname(dest),{recursive:true});await writeFile(dest,bytes,{flag:options.force?'w':'wx',mode:0o600});return dest;}
async function connection(){
  const explicit=options.connection||process.env.ZARGOTA_BATTLEMAP_CONNECTION;
  const candidates=explicit?[explicit]:[path.join(os.homedir(),'Library/Application Support/Zargota Battlemap/connection.json'),path.join(root,'.runtime/connection.json')];
  for(const filename of candidates){try{const data=JSON.parse(await readFile(filename,'utf8'));if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(data.baseUrl)||typeof data.token!=='string')throw new Error('Invalid local connection descriptor');return {...data,filename};}catch(error){if(error.code!=='ENOENT')throw error;}}
  throw new Error(explicit?`CONNECTION_REQUIRED: requested connection file does not exist: ${explicit}`:'CONNECTION_REQUIRED: start Zargota Battlemap, or pass --connection PATH');
}
function required(value,label){if(!value)throw new Error(`${label} is required`);return value;}
try{
  if(command==='help'){
    const libraryCommands = {
      library: 'List local map cards and their ordered stages',
      fog: 'list | open ZONE_ID | close ZONE_ID | reset — live zones on the current player screen',
      effect: 'list | on LAYER_ID | off LAYER_ID — switch a prepared effect on the player screen',
      'library-action': 'PACKET.json [--bundle FILE.zargotamap] — save, edit, reorder, open or present a stage. See docs/AGENT_API.md'
    };
    print({usage:'node scripts/battlemap.mjs COMMAND [arguments] [--connection PATH]',commands:{status:'Compact live state',read:'Complete live project and preview',schema:'Capabilities and JSON schema',...libraryCommands,import:'IMAGE — register a PNG/JPEG/WebP; returns asset metadata',asset:'ASSET_ID --out FILE — source image for visual inspection',preview:'PACKET.json — expectedRevision and commands; no persistent mutation',apply:'PREVIEW_ID --revision N [--request-id UUID] — atomic commit and fresh readback',undo:'Undo last transaction',redo:'Redo last transaction',export:'FILE.zargotamap — portable bundle including all artwork',open:'FILE.zargotamap — load portable bundle',show:'[DISPLAY_ID] — show prepared scene in player window',blackout:'on|off',capture:'--target editor|player --out FILE.png',demo:'Replace draft with the bundled demonstration', 'launch-url':'Print private development URL (contains local session credential)'},output:'Existing output files are preserved unless --force is supplied.'});
    process.exit(0);
  }
  const conn=await connection();
  async function request(route,body,raw=false){
    const response=await fetch(`${conn.baseUrl}/api/${route}`,{method:body===undefined?'GET':'POST',headers:{Authorization:`Bearer ${conn.token}`,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
    if(!response.ok){const value=await response.json();throw Object.assign(new Error(value.error?.message||response.statusText),value.error||{});}
    return raw?Buffer.from(await response.arrayBuffer()):response.json();
  }
  const read=()=>request('state');
  switch(command){
    case 'status':{const state=await read();print({project:{id:state.project.id,name:state.project.name,revision:state.project.revision,asset:state.project.asset,layers:state.project.layers.map(l=>({id:l.id,type:l.type,enabled:l.enabled,strokes:l.mask.strokes.length,polygons:l.mask.polygons.length,fills:l.mask.fills?.length||0,profile:profileFor(l),raster:!!l.mask.raster,flows:l.flow.length})),locked:state.project.view.locked},preview:state.preview?{id:state.preview.id,revision:state.preview.project.revision}:null,presentation:{showing:!!state.presentation.project,blackout:state.presentation.blackout,displayId:state.presentation.displayId},history:state.history,displays:state.displays,connectionPath:conn.filename});break;}
    case 'read':print(await read());break;
    case 'library':print(await request('library'));break;
    case 'fog':{
      const [action,zoneId]=args;
      const inspect=shown=>({
        presentationId:shown.fog?.id??null,revision:shown.fog?.revision??null,snapshotId:shown.librarySource?.snapshotId??null,
        zones:(shown.project?.layers||[]).filter(layer=>layer.type==='fog'&&profileFor(layer)==='concealment')
          .map(layer=>({id:layer.id,name:layer.name,nameUk:layer.nameUk,hidden:layer.enabled,anchor:layer.params.zoneAnchor}))
      });
      if(!['list','reset','open','close'].includes(action)||args.length!==((action==='open'||action==='close')?2:1))
        throw new Error('Use fog list | open ZONE_ID | close ZONE_ID | reset');
      const live=inspect((await read()).presentation);
      if(action==='list'){print(live);break;}
      if(!live.presentationId)throw new Error('The current presentation has no fog zones');
      if(action!=='reset'&&!live.zones.some(zone=>zone.id===zoneId))throw new Error('Unknown zone in the current presentation');
      const result=await request('fog-zone',{presentationId:live.presentationId,expectedRevision:live.revision,
        snapshotId:live.snapshotId,zoneId:zoneId??null,hidden:action!=='open'});
      print(inspect(result.presentation));break;
    }
    case 'effect':{
      const [action,layerId]=args;
      if(!['list','on','off'].includes(action)||args.length!==(action==='list'?1:2))throw new Error('Use effect list | on LAYER_ID | off LAYER_ID');
      let shown=(await read()).presentation;
      if(action!=='list'){
        if(!shown.effects)throw new Error('No interactive effects in the current presentation');
        const changed=await request('live-effect',{presentationId:shown.effects.id,expectedRevision:shown.effects.revision,
          snapshotId:shown.librarySource?.snapshotId??null,layerId,enabled:action==='on'});
        shown=changed.presentation;
      }
      print((shown.project?.layers||[]).filter(isLiveEffect).map(({id,name,nameUk,enabled})=>({id,name,nameUk,enabled})));
      break;
    }
    case 'library-action':{
      const packet=JSON.parse(await readFile(required(args[0],'PACKET.json'),'utf8'));
      if(options.bundle){
        if(packet.bundle!==undefined)throw new Error('Supply the bundle in the packet or with --bundle');
        packet.bundle=JSON.parse(await readFile(options.bundle,'utf8'));
      }
      const result=await request('library',packet);
      print({mapId:result.mapId,variantId:result.variantId,revision:result.library.revision,
        draftRevision:result.state?.project.revision,presented:result.state?.presentation.librarySource||null});
      break;
    }
    case 'schema':print(await request('capabilities'));break;
    case 'launch-url':console.log(`${conn.baseUrl}/#token=${conn.token}&mode=editor`);break;
    case 'import':{
      const filename=path.resolve(required(args[0],'IMAGE')),bytes=await readFile(filename);
      const response=await fetch(`${conn.baseUrl}/api/assets`,{method:'POST',headers:{Authorization:`Bearer ${conn.token}`,'Content-Type':'application/octet-stream','X-File-Name':encodeURIComponent(path.basename(filename))},body:bytes});
      const value=await response.json();if(!response.ok)throw Object.assign(new Error(value.error?.message),value.error);print(value);break;
    }
    case 'asset':{
      const id=required(args[0],'ASSET_ID');if(!/^[a-f0-9]{64}$/.test(id))throw new Error('Invalid asset identifier');
      const response=await fetch(`${conn.baseUrl}/media/${id}`,{headers:{Authorization:`Bearer ${conn.token}`}});
      if(!response.ok)throw new Error(`Asset request failed: ${response.status}`);
      print({path:await output(options.out,Buffer.from(await response.arrayBuffer()))});break;
    }
    case 'preview':print(await request('preview',JSON.parse(await readFile(required(args[0],'PACKET.json'),'utf8'))));break;
    case 'apply':{
      required(options.revision,'--revision');const revision=Number(options.revision);if(!Number.isSafeInteger(revision)||revision<0)throw new Error('Invalid revision');
      print(await request('apply',{previewId:required(args[0],'PREVIEW_ID'),expectedRevision:revision,requestId:options['request-id']||randomUUID()}));break;
    }
    case 'undo':case 'redo':print(await request(command,{expectedRevision:(await read()).project.revision}));break;
    case 'export':print({path:await output(args[0],JSON.stringify(await request('bundle'),null,2))});break;
    case 'open':{const state=await read(),bundle=JSON.parse(await readFile(required(args[0],'FILE.zargotamap'),'utf8'));print(await request('import-project',{expectedRevision:state.project.revision,bundle}));break;}
    case 'show':print(await request('present',{displayId:args[0]}));break;
    case 'blackout':if(!['on','off'].includes(args[0]))throw new Error('Use blackout on|off');print(await request('blackout',{blackout:args[0]==='on'}));break;
    case 'capture':{const target=options.target||'editor';if(!['editor','player'].includes(target))throw new Error('Invalid capture target');print({path:await output(options.out,await request(`capture?target=${target}`,undefined,true))});break;}
    case 'demo':print(await request('demo',{expectedRevision:(await read()).project.revision}));break;
    default:throw new Error(`Unknown command: ${command}`);
  }
}catch(error){console.error(JSON.stringify({error:{code:error.code||'COMMAND_FAILED',message:error.message,details:error.details}},null,2));process.exitCode=1;}
