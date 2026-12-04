// The browser and external agents share one transaction service; no shadow state.
export async function connect(){
  const args=new URLSearchParams(location.hash.slice(1)),token=args.get('token');
  if(!token)throw Object.assign(new Error('CONNECTION_REQUIRED'),{code:'CONNECTION_REQUIRED'});
  const mode=args.get('mode')==='player'?'player':'editor',listeners=new Set();let snapshot,chain=Promise.resolve();
  async function request(route,body,method){
    const response=await fetch(`/api/${route}`,{method:method||(body===undefined?'GET':'POST'),headers:{Authorization:`Bearer ${token}`,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
    const value=await response.json();if(!response.ok)throw Object.assign(new Error(value.error?.message||'REQUEST_FAILED'),value.error||{});
    const state=value.state||(value.project&&value.presentation?value:null);
    if(state){update(state);return value.state?{...value,state:snapshot}:snapshot;}
    return value;
  }
  function update(next){if(snapshot&&next.epoch===snapshot.epoch&&Number.isFinite(next.sequence)&&next.sequence<snapshot.sequence)return;snapshot=next;for(const listener of listeners)listener(next);}
  function serial(fn){const work=chain.then(fn);chain=work.catch(()=>{});return work;}
  await request('state');
  const events=new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
  events.onmessage=e=>{try{update(JSON.parse(e.data));}catch(error){console.error('State update failed',error);}};
  let clockStart=performance.now(),serverTime=(Date.now()-snapshot.epoch)/1000;
  const api={mode,
    read:()=>request('state'),
    setLanguage:locale=>serial(()=>request('language',{locale})),
    onChange(callback){listeners.add(callback);return()=>listeners.delete(callback);},
    execute(commands,options={}){return serial(async()=>{
      const current=await request('state');
      if(current.preview)throw Object.assign(new Error('PREVIEW_ACTIVE'),{code:'PREVIEW_ACTIVE'});
      if(options.guard&&!options.guard(current.project))throw Object.assign(new Error('EDIT_CONFLICT'),{code:'EDIT_CONFLICT'});
      const resolved=typeof commands==='function'?commands(current.project):commands;
      if(!resolved.length)return current;
      const preview=await request('preview',{expectedRevision:current.project.revision,commands:resolved,visible:false});
      const result=await request('apply',{previewId:preview.previewId,expectedRevision:preview.baseRevision,requestId:crypto.randomUUID()});return result.state;
    });},
    undo:expectedRevision=>serial(async()=>{
      const current=await request('state');
      if(current.preview)throw Object.assign(new Error('PREVIEW_ACTIVE'),{code:'PREVIEW_ACTIVE'});
      return request('undo',{expectedRevision:expectedRevision ?? current.project.revision});
    }),
    redo:()=>serial(async()=>request('redo',{expectedRevision:(await request('state')).project.revision})),
    cancelPreview:()=>request('cancel-preview',{}),
    acceptPreview:()=>serial(async()=>{const current=await request('state');if(!current.preview)throw new Error('PREVIEW_EXPIRED');return(await request('apply',{previewId:current.preview.id,expectedRevision:current.project.revision,requestId:crypto.randomUUID()})).state;}),
    async importImage(file){const response=await fetch('/api/assets',{method:'POST',headers:{Authorization:`Bearer ${token}`,'X-File-Name':encodeURIComponent(file.name||'image'),'Content-Type':'application/octet-stream'},body:file});const data=await response.json();if(!response.ok)throw Object.assign(new Error(data.error?.code||'IMPORT_FAILED'),data.error||{});return data;},
    save:()=>serial(()=>request('save',{})),open:()=>serial(()=>request('open',{})),
    demo:()=>serial(async()=>request('demo',{expectedRevision:(await request('state')).project.revision})),
    newProject:()=>serial(async()=>request('new',{expectedRevision:(await request('state')).project.revision})),
    importProject:bundle=>serial(async()=>request('import-project',{expectedRevision:(await request('state')).project.revision,bundle})),
    exportProject:()=>request('bundle'),
    library:()=>request('library'),
    libraryAction:packet=>serial(()=>request('library',packet)),
    beginRehearsal:expectedDraftRevision=>serial(()=>request('rehearsal',{expectedDraftRevision})),
    startRehearsal:packet=>serial(()=>request('start-rehearsal',packet)),
    setFogZone:packet=>serial(()=>request('fog-zone',packet)),
    setLiveEffect:packet=>serial(()=>request('live-effect',packet)),
    present:(displayId,expectedDraftRevision)=>serial(()=>request('present',{displayId,expectedDraftRevision})),
    blackout:blackout=>serial(async()=>request('blackout',{blackout:typeof blackout==='function'?blackout((await request('state')).presentation.blackout):blackout})),
    calibrate:calibrating=>serial(async()=>request('calibrate',{calibrating:typeof calibrating==='function'?calibrating((await request('state')).presentation.calibrating):calibrating})),
    measureDisplay:(rulerId,measuredMm)=>serial(()=>request('calibrate-display',{rulerId,measuredMm})),
    closePresentation:()=>request('close-presentation',{}),
    displays:async()=>(await request('state')).displays,
    resolveAsset:asset=>`${asset.src}?token=${encodeURIComponent(token)}`,
    resolveThumbnail:asset=>`${asset.src}?size=thumbnail&token=${encodeURIComponent(token)}`,
    time:()=>serverTime+(performance.now()-clockStart)/1000,
    dispose(){events.close();listeners.clear();}
  };
  return api;
}
