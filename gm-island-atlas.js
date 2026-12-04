/* Island atlas navigation within the active GM desk. */
(function (w) {
  'use strict';
  const settlements = new Map([
    ['cedar-crossing', 'document:cedar-map'],
    ['wo_mnnjp8ua_ooigte', 'document:morelesye-lighthouse-v1'],
    ['wo_mnp96z25_n7fgv2', 'document:ebg-map-v1']
  ]);
  let view = null;
  let tracked = null;

  function desk() {
    if (!document.body.classList.contains('zg-irl-table-view')) return null;
    const table = document.querySelector('#page-gm-table.active .zg-irl-table');
    const session = w.zgIrlSessionRead?.();
    if (!table || !session?.active) return null;
    const identity = w.ZargotaPersistentCharacters?.tableIdentity();
    const offlineMaster = (!identity || identity.role === 'visitor') && !identity?.enabled && !identity?.uid;
    if (identity?.loading || (identity?.role !== 'admin' && !offlineMaster)) return null;
    return { table, owner: identity?.uid || 'local', session: session.id };
  }

  function current() {
    const active = desk();
    return !!view && active?.table === view.table && active.owner === view.owner &&
      active.session === view.session;
  }

  function dispose() {
    view?.controller.dispose();
    view=null;
    tracked=null;
  }

  function back() {
    if (!current()) return w.ZargotaMapWorkspace.close();
    const key=w.ZargotaMapWorkspace.currentMapKey();
    const placeId=Array.from(settlements.keys()).find(id=>settlements.get(id)===key);
    if (w.ZargotaMapWorkspace.showLocal(undefined,view.controller.questFor(placeId))) return;
    const table=view.table;
    w.ZargotaMapWorkspace.close();
    const library=w.ZargotaGmStatusLibrary;
    library.open();
    const shelf=table.querySelector('.gms-library');
    if (!shelf?.querySelector('[data-gms-atlas]')) shelf?.querySelector('[data-gms-kind="maps"]')?.click();
    shelf?.querySelector('[data-gms-atlas]')?.focus({preventScroll:true});
  }

  function context() {
    const locale = w.ZargotaI18n?.getLocale() === 'uk' ? 'uk' : 'ru';
    const library = w.ZargotaGmStatusLibrary;
    const locations=[], quests=new Map();
    const master=w.ZargotaPersistentCharacters?.tableIdentity()?.role==='admin';
    const seeds=[w.ZargotaMorelesyeQuests,w.ZargotaMorelesyeSideQuests,w.ZargotaEbgSideQuests];
    for(const [placeId,key] of settlements){
      if(!w.ZargotaAtlasPlaces.some(place=>place.id===placeId))continue;
      const map=library.preparedMap(key)?.document?.map;
      if(!map)continue;
      locations.push(placeId);
      if(!master)continue;
      // Before the first visit, authored routes can be selected from the island.
      // Saved route titles and local destinations take priority on subsequent visits.
      const available=new Map((map.quests||[]).map(q=>[q.id,q]));
      for(const seed of seeds)if(seed?.mapKey===key){
        for(const q of seed.quests)if(!available.has(q.id))available.set(q.id,q);
      }
      for(const q of available.values()){
        if(!q.steps.some(step=>map.pins.some(pin=>pin.id===step.pinId)))continue;
        if(!quests.has(q.id))quests.set(q.id,{id:q.id,name:q.name,nameUk:q.nameUk,places:[]});
        quests.get(q.id).places.push(placeId);
      }
    }
    const routes=[...quests.values()].filter(q=>q.places.length>1);
    if(tracked&&(tracked.owner!==view.owner||tracked.session!==view.session||!routes.some(q=>q.id===tracked.id)))tracked=null;
    view.controller.setContext(locale, locations, routes, tracked?.id||'');
  }

  function trackQuest(key,id){
    const active=desk();
    if(!active||!Array.from(settlements.values()).includes(key))return;
    tracked=id?{id,owner:active.owner,session:active.session}:null;
  }

  function editingPlace() {
    if (!w.ZargotaMapWorkspace.isEditing()) return false;
    w.showToast?.(w.ZargotaI18n?.getLocale() === 'uk'
      ? 'Завершіть редагування точки, щоб перейти до іншої мапи.'
      : 'Завершите редактирование точки, чтобы перейти к другой карте.');
    return true;
  }

  function open() {
    const active=desk(), workspace=w.ZargotaMapWorkspace;
    if (view && !current()) workspace.close();
    if (!active) return false;
    if (editingPlace()) return false;
    w.ZargotaGmStatusLibrary.close();
    if (!view) {
      const host=document.createElement('div');
      host.className='gm-atlas-surface';
      workspace.showAtlas(host);
      view={...active,host,controller:w.ZargotaAtlasView(host,{openPlace,close:back,
        selectQuest(id){
          if(tracked&&tracked.id!==id)workspace.clearAtlasQuest(tracked.id);
          tracked=id?{id,owner:view.owner,session:view.session}:null;
        }})};
    } else workspace.showAtlas(view.host);
    context();
    view.controller.focusAfterVisit();
    return true;
  }

  function openPlace(id,questId) {
    if (!current() || !settlements.has(id) || editingPlace()) return false;
    const map=w.ZargotaGmStatusLibrary.preparedMap(settlements.get(id));
    if (map) return w.ZargotaMapWorkspace.showLocal(map,questId);
    context();
    return false;
  }

  document.addEventListener('zargota:localechange', () => {
    if (view) current() ? context() : w.ZargotaMapWorkspace.close();
  });
  w.addEventListener('pagehide', () => { if(view)w.ZargotaMapWorkspace.close(); });
  new MutationObserver(() => {
    if (view && !current()) w.ZargotaMapWorkspace.close();
  }).observe(document.body, {attributes:true,attributeFilter:['class']});
  w.ZargotaGmIslandAtlas={open,back,dispose,trackQuest,escape:event=>view?.controller.escape(event)};
})(window);
