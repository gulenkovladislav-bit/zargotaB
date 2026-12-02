(function(w){
  'use strict';
  const t=(ru,uk)=>w.ZargotaI18n?.getLocale()==='uk'?uk:ru;
  const local=(o,k)=>t(o[k]||'',o[k+'Uk']||o[k]||'');
  let active=null,activeMap=null,refreshActive=null;
  function refresh(flags){if(active&&activeMap?.refreshOnFlags&&refreshActive)refreshActive(flags);}
  function destinations(map,scenes,flags,options){
    options=options||{};
    const visited=options.visitedScenes||{}, current=options.currentSceneId;
    const available=(map?.destinations||[]).map(d=>w.ZargotaI18n?.getLocale()==='uk'&&d.geometryUk?Object.assign({},d,d.geometryUk):d).filter(d=>(!d.requires||!!flags?.[d.requires])&&(!d.revealAfterScenes?.length||d.revealAfterScenes.some(id=>visited[id]||id===current)||visited[d.sceneId]||d.sceneId===current)&&(d.landmark||d.nodeId||scenes.some(s=>s.id===d.sceneId))&&
      [d.x,d.y,d.width,d.height].every(Number.isFinite)&&d.x>=0&&d.y>=0&&d.width>0&&d.height>0&&d.x+d.width<=100&&d.y+d.height<=100);
    if(!map.progressiveReveal||!current)return available;
    const origin=available.find(d=>d.sceneId===current)||available.find(d=>visited[d.sceneId]);
    if(!origin)return available;
    const next=available.filter(d=>d.progressiveRoute&&!visited[d.sceneId]&&d.sceneId!==current).sort((a,b)=>Math.hypot(a.x-origin.x,a.y-origin.y)-Math.hypot(b.x-origin.x,b.y-origin.y))[0];
    return available.filter(d=>!d.progressiveRoute||visited[d.sceneId]||d.sceneId===current||d===next);
  }
  // Small shoreline-like changes in curvature, stable for each named place.
  function contour(id){
    const seed=Array.from(String(id||'')).reduce((s,c)=>s+c.charCodeAt(0),0),points=[];
    for(let i=0;i<24;i++){const a=i*Math.PI/12,r=1+.045*Math.sin(i*2.3+seed)+.025*Math.cos(i*4.1+seed);points.push([50+46*r*Math.cos(a),50+44*r*Math.sin(a)]);}
    const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2],first=mid(points[23],points[0]);
    return 'M '+first.join(' ')+' '+points.map((p,i)=>'Q '+p.join(' ')+' '+mid(p,points[(i+1)%24]).join(' ')).join(' ')+' Z';
  }
  // These little woodcut signs sit on the city plan like a cartographer's key.
  function itinerarySign(marker){
    const drawings={
      origin:'M3 24V12l4-3 4 3v12m10 0V12l4-3 4 3v12M5 8l2-5 2 5m14 0 2-5 2 5M11 15l5-6 5 6m-10 2h10M14 24v-4a2 2 0 0 1 4 0v4M2 25h28M7 14v2m18-2v2',
      stop:'M3 23h26M8 20v-7h13v7M6 12l2-4h13l2 4H6Zm5 2v3h3v-3m3 0v3h3M7 19H5v-3m16 2h3l4-3m-3-1 4-1M10 19a2.6 2.6 0 1 1-.1 0m10 0a2.6 2.6 0 1 1-.1 0',
      home:'M3 16l13-11 13 11m-23-1v10h20V15M10 11l6-5 6 5M14 25v-7h4v7M9 18v3m14-3v3M21 8V5h3v6M3 26h26'
    };
    const ns='http://www.w3.org/2000/svg';
    const sign=document.createElementNS(ns,'svg'),drawing=document.createElementNS(ns,'path');
    sign.setAttribute('viewBox','0 0 32 32');sign.setAttribute('aria-hidden','true');
    drawing.setAttribute('d',drawings[marker]||'M16 6l8 10-8 10-8-10z');
    sign.append(drawing);
    return sign;
  }
  // The centre panel carries both outer leaves. Rotating each one about its shared
  // edge keeps the engraving continuous as the accordion opens or closes.
  function paperFold(dialog, board, art){
    art.draggable=false;
    dialog.addEventListener('dragstart',event=>event.preventDefault());
    const motion=w.matchMedia('(prefers-reduced-motion: reduce)');
    const layer=document.createElement('div'), spine=document.createElement('div');
    layer.className='zg-paper-fold';
    layer.setAttribute('aria-hidden','true');
    spine.className='zg-paper-spine';
    for(const side of ['left','middle','right']){
      const panel=document.createElement('div');
      panel.className='zg-paper-panel is-'+side;
      spine.append(panel);
    }
    layer.append(spine);
    board.append(layer);
    let position=0, frame=0, previous=0, closing=null, disposed=false;
    function fit(){
      Object.assign(layer.style,{left:art.offsetLeft+'px',top:art.offsetTop+'px',
        width:art.offsetWidth+'px',height:art.offsetHeight+'px'});
    }
    const observer=new ResizeObserver(fit);
    observer.observe(art);
    observer.observe(board);
    const ease=n=>{n=Math.max(0,Math.min(1,n));return n*n*(3-2*n);};
    function pose(){
      const rest=1-ease(position);
      spine.style.transform='translateY('+7*rest+'%) rotateX('+(-17*rest)+'deg) rotateZ('+(-4*rest)+'deg) scale('+(1-.31*rest)+') rotateY('+57*rest+'deg)';
      spine.style.setProperty('--left-fold',(-110*(1-ease(position/.88)))+'deg');
      spine.style.setProperty('--right-fold',(-119*(1-ease((position-.09)/.91)))+'deg');
      spine.style.setProperty('--fold-shadow',rest);
    }
    function tick(now){
      const elapsed=Math.max(0,now-previous);
      previous=now;
      position=motion.matches?(closing?0:1):Math.max(0,Math.min(1,position+elapsed*(closing?-1/630:1/930)));
      pose();
      if(closing && position===0){frame=0;closing();return;}
      if(!closing && position===1){frame=0;layer.hidden=true;board.classList.remove('is-paper-folding');return;}
      frame=requestAnimationFrame(tick);
    }
    function animate(){
      if(disposed)return;
      fit();
      layer.style.setProperty('--paper-art','url('+JSON.stringify(art.currentSrc||art.src)+')');
      board.classList.add('is-paper-folding');
      layer.hidden=false;
      pose();
      if(!frame){previous=performance.now();frame=requestAnimationFrame(tick);}
    }
    function loaded(){
      if(disposed||closing)return;
      if(motion.matches||!art.naturalWidth){position=1;board.classList.remove('is-paper-folding');return;}
      animate();
    }
    layer.hidden=true;
    if(art.complete)loaded();
    else{
      if(!motion.matches)board.classList.add('is-paper-folding');
      art.addEventListener('load',loaded,{once:true});
      art.addEventListener('error',loaded,{once:true});
    }
    return {
      close(done){
        if(closing)return;
        closing=done;
        if(disposed||motion.matches||!art.naturalWidth||position===0){done();return;}
        animate();
      },
      dispose(){
        disposed=true;
        cancelAnimationFrame(frame);
        observer.disconnect();
        art.removeEventListener('load',loaded);
        art.removeEventListener('error',loaded);
        board.classList.remove('is-paper-folding');
        layer.remove();
      }
    };
  }
  function close(animated){
    if(!active)return;
    const old=active;
    function finish(){if(!old.open)return;if(active===old){active=null;activeMap=null;refreshActive=null;}old.close();}
    // Engine teardown and replacement must stay synchronous; user dismissal folds the paper.
    if(animated!==true||w.matchMedia?.('(prefers-reduced-motion: reduce)').matches){finish();return;}
    if(old.dataset.closing)return;
    old.dataset.closing='true';old.setAttribute('aria-busy','true');
    if(old.paperFold){old.paperFold.close(finish);return;}
    const board=old.querySelector('.zg-travel-board');
    if(!board?.animate){finish();return;}
    const fold=board.animate([{opacity:1,transform:'perspective(1400px) rotateX(0deg) scale(1)'},{opacity:.85,transform:'perspective(1400px) rotateX(6deg) scale(.98,.72)',offset:.45},{opacity:0,transform:'perspective(1400px) rotateX(18deg) scale(.92,.06)'}],{duration:430,easing:'cubic-bezier(.4,0,.6,1)',fill:'forwards'});
    old.animate([{opacity:1},{opacity:0}],{duration:430,easing:'ease-in',fill:'forwards'});
    fold.finished.then(finish,finish);
  }
  function open(map,scenes,travel,sound,options){
    options=options||{};
    const itinerary=map.mode==='itinerary';
    const places=destinations(map,scenes,options.flags,options);if(!local(map,'image')||!places.length)return false;
    close();const trigger=document.activeElement,dialog=document.createElement('dialog');active=dialog;activeMap=map;
    dialog.className='zg-story-travel-map'+(map.mode==='inspect'?' zg-story-memory-map':'');if(itinerary)dialog.classList.add('zg-story-itinerary');dialog.setAttribute('aria-label',local(map,'title')||t('Карта','Мапа'));
    const header=document.createElement('header'),title=document.createElement('strong'),back=document.createElement('button');
    title.textContent=local(map,'title');back.type='button';back.textContent=t('Закрыть карту','Закрити мапу');back.onclick=()=>close(true);header.append(title,back);
    const board=document.createElement('div');board.className='zg-travel-board';
    const art=document.createElement('img');art.src=local(map,'image');art.alt=local(map,'title');art.onload=()=>{if(art.naturalWidth&&art.naturalHeight)board.style.setProperty('--map-aspect',art.naturalWidth/art.naturalHeight);};board.append(art);
    const status=document.createElement('p');status.setAttribute('role','status');status.textContent=options.travelLocked?t('Карта для осмотра. Путь продолжается через деревню.','Мапа для огляду. Шлях пролягає далі через село.'):map.mode==='inspect'?t('Выберите место, чтобы вспомнить о нём.','Оберіть місце, щоб згадати про нього.'):options.inspect?t('План корпусов. Закройте карту, чтобы продолжить разговор.','План корпусів. Закрийте мапу, щоб продовжити розмову.'):t('Выберите корпус на карте. Tab — сменить корпус, Enter — перейти.','Оберіть корпус на мапі. Tab — змінити корпус, Enter — перейти.');
    if(itinerary)status.textContent=options.inspect?'':local(map,'instruction');
    let busy=false;const rendered=new Map();
    function addPlace(d){const b=document.createElement('button');b.type='button';b.className='zg-travel-destination';b.setAttribute('data-destination-id',d.id);rendered.set(d.id,b);b.style.cssText=`left:${d.x}%;top:${d.y}%;width:${d.width}%;height:${d.height}%`;
      const here=!!d.sceneId&&d.sceneId===options.currentSceneId&&!(itinerary&&d.entryId),visited=!itinerary&&!!d.sceneId&&!!options.visitedScenes?.[d.sceneId];
      if(itinerary&&(d.landmark||options.inspect))b.setAttribute('aria-disabled','true');
      if(visited)b.setAttribute('data-visited','true');
      if(d.marker)b.setAttribute('data-marker',d.marker);
      if(here){b.setAttribute('data-current','true');b.setAttribute('aria-current','location');b.setAttribute('aria-disabled','true');}
      // Keep labels outside the decorative outline; never clip the whole button.
      if(!itinerary){
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),shape=document.createElementNS('http://www.w3.org/2000/svg','path');
        svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');
        shape.setAttribute('d',d.outline||contour(d.id));shape.setAttribute('pathLength','1000');shape.setAttribute('vector-effect','non-scaling-stroke');svg.append(shape);b.append(svg);
      }
      const label=document.createElement('span');label.textContent=local(d,'name');b.append(label);b.setAttribute('aria-label',local(d,'name'));
      if(d.marker||here||visited){
        const mark=document.createElement('i');mark.className='zg-travel-marker';mark.setAttribute('aria-hidden','true');
        if(itinerary){mark.append(itinerarySign(d.marker));label.prepend(mark);}
        else{mark.textContent=here?'•':visited?'×':d.marker==='search'?'?':'↩';b.append(mark);}
      }
      const caption=local(d,'name')+(itinerary&&local(d,'description')?' · '+local(d,'description'):'')+(here?' · '+t('Я тут','Я тут'):visited?' · '+(options.travelLocked?t('Уже посещено','Вже відвідано'):t('Уже посещено · можно вернуться','Вже відвідано · можна повернутися')):'');b.setAttribute('aria-label',caption);
      b.onmouseenter=b.onfocus=()=>{status.textContent=caption;};
      b.onclick=()=>{if(dialog.dataset?.closing)return;if(here||options.inspect||d.landmark){status.textContent=caption;return;}if(busy)return;busy=true;const ok=travel(d);if(ok!==false){if(map.mode!=='inspect')close();else busy=false;}else{busy=false;status.textContent=t('Переход сейчас недоступен. Закончите разговор и попробуйте снова.','Перехід зараз недоступний. Завершіть розмову й спробуйте знову.');}};board.append(b);
    }
    places.forEach(addPlace);
    refreshActive=flags=>{const available=destinations(map,scenes,flags,options),ids=new Set(available.map(d=>d.id));rendered.forEach((b,id)=>{if(!ids.has(id)){b.remove();rendered.delete(id);}});available.forEach(d=>{if(!rendered.has(d.id))addPlace(d);});};
    let audio=null;
    dialog.append(header,board,status);dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!options.host?.classList.contains('in-dialogue'))close(true);}else if(!options.host?.classList.contains('in-dialogue'))e.stopPropagation();});
    dialog.addEventListener('close',()=>{dialog.paperFold?.dispose();dialog.getAnimations?.({subtree:true}).forEach(a=>a.cancel());if(audio){audio.pause();audio.src='';}if(active===dialog){active=null;activeMap=null;}if(!active||active.parentNode!==options.host)options.host?.classList.remove('has-memory-map');dialog.remove();if(!active&&trigger?.isConnected)trigger.focus();if(options.onClose)options.onClose();});
    if(options.host){options.host.append(dialog);options.host.classList.add('has-memory-map');dialog.show();}else{document.body.append(dialog);dialog.showModal();}back.focus();
    if(itinerary)dialog.paperFold=paperFold(dialog,board,art);
    if(sound===true){try{audio=new Audio(map.sound||'assets/stories/audio/mixkit-paper-slide-1530.wav');audio.volume=Number.isFinite(map.volume)?Math.max(0,Math.min(1,map.volume)):.45;audio.play().catch(()=>{});}catch(e){}}
    return true;
  }
  function transition(map,from,to){
    const places=map?.destinations||[],target=places.find(d=>d.sceneId===to),origin=places.find(d=>d.sceneId===from);
    if(!target||!origin||from===to)return null;
    const fallback=target.marker==='search'||origin.marker==='search'?60:0;
    const minutes=Math.max(0,Math.min(1440,Math.round(Number(target.travelMinutes??map.travelMinutes??fallback)||0)));
    if(!minutes)return null;
    return {minutes,color:'black',text:map.travelCaption||(minutes===60?'Час спустя':minutes+' мин. спустя'),textUk:map.travelCaptionUk||(minutes===60?'Годину потому':minutes+' хв потому'),holdSeconds:2.8,soundRate:target.travelSound||map.travelSound?1:.65,sound:target.travelSound??map.travelSound??'assets/stories/audio/runnigfoot.mp3'};
  }
  // Kept with the item, so exported episodes retain their own destination settings.
  function edit(item,data,host,save){
    if(!item.travelMap)return;
    const fold=document.createElement('details'),summary=document.createElement('summary');summary.textContent=t('Карта-путеводитель · переходы','Мапа-путівник · переходи');fold.append(summary);host.append(fold);
    function update(fn){save(d=>{const record=(d.storyItems||[]).find(i=>i.itemId===item.itemId)||(d.player?.inventoryItems||[]).find(i=>i.itemId===item.itemId);if(!record)return;fn(record.travelMap);(d.player?.inventoryItems||[]).filter(i=>i.itemId===item.itemId).forEach(i=>i.travelMap=JSON.parse(JSON.stringify(record.travelMap)));});}
    function field(label,value,change,number){const l=document.createElement('label'),input=document.createElement('input');l.textContent=label;input.type=number?'number':'text';input.value=value??'';if(number){input.min=0;input.max=100;input.step=.1;}input.onchange=()=>{if(!number||input.checkValidity())change(number?Number(input.value):input.value);};l.append(input);fold.append(l);return input;}
    const img=field(t('Изображение карты','Зображення мапи'),item.travelMap.image,v=>update(m=>m.image=v));w.ZargotaStoryAssets?.attach(img,'image');
    field(t('Надпись перехода · RU (пусто — время пути)','Напис переходу · RU (порожньо — час у дорозі)'),item.travelMap.travelCaption,v=>update(m=>m.travelCaption=v));
    field(t('Надпись перехода · UK (пусто — время пути)','Напис переходу · UK (порожньо — час у дорозі)'),item.travelMap.travelCaptionUk,v=>update(m=>m.travelCaptionUk=v));
    (item.travelMap.destinations||[]).forEach((d,index)=>{
      field(t('Название · RU','Назва · RU'),d.name,v=>update(m=>m.destinations[index].name=v));field(t('Название · UK','Назва · UK'),d.nameUk,v=>update(m=>m.destinations[index].nameUk=v));
      const label=document.createElement('label');label.textContent=t('Локация','Локація');const select=document.createElement('select');(data.scenes||[]).forEach(s=>{const opt=document.createElement('option');opt.value=s.id;opt.textContent=local(s.scene||s,'name')||s.id;select.append(opt);});select.value=d.sceneId;select.onchange=()=>update(m=>m.destinations[index].sceneId=select.value);label.append(select);fold.append(label);
      if(d.sceneId&&d.nodeId){const label=document.createElement('label');label.textContent=t('Диалог после посещения','Діалог після відвідування');const select=document.createElement('select');[['',t('Обычный диалог','Звичайний діалог')]].concat((data.nodes||[]).map(n=>[n.id,local(n,'title')||n.id])).forEach(([id,title])=>{const opt=document.createElement('option');opt.value=id;opt.textContent=title;select.append(opt);});select.value=d.visitedNodeId||'';select.onchange=()=>update(m=>m.destinations[index].visitedNodeId=select.value);label.append(select);fold.append(label);}
      if(d.sceneId){const minutes=field(t('Время пути · минуты (0 — без экрана перехода)','Час у дорозі · хвилини (0 — без екрана переходу)'),d.travelMinutes??item.travelMap.travelMinutes??60,v=>update(m=>m.destinations[index].travelMinutes=v),true);minutes.max=1440;minutes.step=1;const audio=field(t('Звук дороги · необязательно','Звук дороги · необов’язково'),d.travelSound||'',v=>update(m=>m.destinations[index].travelSound=v));w.ZargotaStoryAssets?.attach(audio,'audio');}
      [['x','X'],['y','Y'],['width',t('Ширина','Ширина')],['height',t('Высота','Висота')]].forEach(([key,name])=>field(name+' %',d[key],v=>update(m=>m.destinations[index][key]=v),true));
    });
  }
  w.ZargotaStoryTravelMap={open,close,refresh,isOpen:map=>!!active&&!active.dataset?.closing&&(!map||activeMap===map),destinations,transition,edit,paperFold};
})(window);
