import { fogControls, fogCommand, patchWithFogMap } from './fog-controls.mjs';
import { patchHTML } from './dom.mjs';
import { getLocale, localName, t } from './i18n.mjs';
import { icon } from './icons.mjs';

const copy = {
  ru: {
    title:'Библиотека карт', create:'Сохранить как новую карту', close:'Закрыть библиотеку', search:'Найти карту или этап', details:'Подпись и название этапа',
    savedElsewhere:'Этот этап уже изменился в библиотеке. Открой его заново или сохрани черновик как новую карту.',
    empty:'Сохрани первую карту', emptyHint:'Загрузи локацию в редактор и сохрани её здесь вместе с сеткой и эффектами.',
    noMatch:'Таких карт пока нет', reset:'Сбросить поиск', stages:'Этапы', add:'Добавить этап',
    editMap:'Изменить название и подпись карты', editStage:'Изменить название и подпись этапа',
    open:'Открыть в редакторе', replace:'Обновить из черновика', up:'Переместить этап выше', down:'Переместить этап ниже',
    play:'На ТВ', live:'На ТВ', playStage:'Показать этап на ТВ', stage:'Этап', first:'Начало', draft:'Черновик',
    formCreate:'Новая карта', formAdd:'Новый этап', formMap:'Подпись карты', formStage:'Подпись этапа',
    name:'Название', caption:'Подпись', variantName:'Название первого этапа', translation:'Добавить перевод на украинский',
    save:'Сохранить', saved:'Сохранено в библиотеке', shown:'Сейчас на экране игроков', opened:'Этап открыт в редакторе',
    openQuestion:'Открыть этап в редакторе?', openText:'После открытия этапа кнопка «Отменить» вернёт текущий черновик. Чтобы оставить его в библиотеке, сохрани копию.',
    saveFirst:'Сохранить копию и открыть', replaceQuestion:'Обновить сохранённый этап?', replaceText:'В этом этапе сохранятся изображение, эффекты и сетка из текущего черновика. Название и подпись сохранятся.',
    update:'Обновить этап', conflict:'Карта или библиотека изменилась. Проверь обновлённые данные и повтори действие.',
    staleForm:'Карта или библиотека изменилась. Закрой эту форму и проверь данные перед сохранением.',
    blankName:'Введи название.', loading:'Загрузка библиотеки…', retry:'Повторить',
    preview:'Заверши предпросмотр ИИ для работы с черновиком.', needsDraft:'Сначала загрузи карту в редактор.',
    inspect:'Рассмотреть изображение', closeImage:'Закрыть изображение', previous:'Назад', next:'Далее',
    previousImage:'Предыдущее изображение', nextImage:'Следующее изображение', onScreen:'Экран игроков', dark:'Экран затемнён',
    previousLive:'Показать предыдущий этап', nextLive:'Показать следующий этап', liveChanged:'Показ изменился. Проверь текущий этап.',
  },
  uk: {
    title:'Бібліотека мап', create:'Зберегти як нову мапу', close:'Закрити бібліотеку', search:'Знайти мапу або етап', details:'Підпис і назва етапу',
    savedElsewhere:'Цей етап уже змінився в бібліотеці. Відкрий його знову або збережи чернетку як нову мапу.',
    empty:'Збережи першу мапу', emptyHint:'Завантаж локацію в редактор і збережи її тут разом із сіткою та ефектами.',
    noMatch:'Таких мап поки немає', reset:'Скинути пошук', stages:'Етапи', add:'Додати етап',
    editMap:'Змінити назву й підпис мапи', editStage:'Змінити назву й підпис етапу',
    open:'Відкрити в редакторі', replace:'Оновити з чернетки', up:'Перемістити етап вище', down:'Перемістити етап нижче',
    play:'На ТБ', live:'На ТБ', playStage:'Показати етап на ТБ', stage:'Етап', first:'Початок', draft:'Чернетка',
    formCreate:'Нова мапа', formAdd:'Новий етап', formMap:'Підпис мапи', formStage:'Підпис етапу',
    name:'Назва', caption:'Підпис', variantName:'Назва першого етапу', translation:'Додати переклад російською',
    save:'Зберегти', saved:'Збережено в бібліотеці', shown:'Зараз на екрані гравців', opened:'Етап відкрито в редакторі',
    openQuestion:'Відкрити етап у редакторі?', openText:'Після відкриття етапу кнопка «Скасувати» поверне поточну чернетку. Щоб залишити її в бібліотеці, збережи копію.',
    saveFirst:'Зберегти копію й відкрити', replaceQuestion:'Оновити збережений етап?', replaceText:'У цьому етапі збережуться зображення, ефекти й сітка з поточної чернетки. Назва й підпис збережуться.',
    update:'Оновити етап', conflict:'Мапа або бібліотека змінилася. Перевір оновлені дані та повтори дію.',
    staleForm:'Мапа або бібліотека змінилася. Закрий цю форму й перевір дані перед збереженням.',
    blankName:'Введи назву.', loading:'Завантаження бібліотеки…', retry:'Повторити',
    preview:'Заверши попередній перегляд ШІ для роботи з чернеткою.', needsDraft:'Спочатку завантаж мапу в редактор.',
    inspect:'Роздивитися зображення', closeImage:'Закрити зображення', previous:'Назад', next:'Далі',
    previousImage:'Попереднє зображення', nextImage:'Наступне зображення', onScreen:'Екран гравців', dark:'Екран затемнено',
    previousLive:'Показати попередній етап', nextLive:'Показати наступний етап', liveChanged:'Показ змінився. Перевір поточний етап.',
  },
};
const label = key => copy[getLocale()][key];
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const caption = item => getLocale()==='uk' ? (item.captionUk || item.caption) : item.caption;

function action(key, text, glyph, {small=false, disabled=false, primary=false, hint=text}={}) {
  return `<button type="button" data-library-action="${key}" class="${small?'icon-button quiet':''} ${primary?'primary':''}" title="${esc(hint)}" aria-label="${esc(text)}" ${disabled?'disabled':''}>${icon(glyph,16)}${small?'':`<span>${esc(text)}</span>`}</button>`;
}

export function createLibraryUI({api, getState, getDisplay, setDisplay, toast, onCatalog,showOnly=()=>false}) {
  const dialog=document.createElement('dialog'), formDialog=document.createElement('dialog');
  dialog.id='map-library'; dialog.setAttribute('aria-labelledby','library-title');
  formDialog.id='library-form-dialog'; formDialog.setAttribute('aria-labelledby','library-form-title');
  const imageDialog=document.createElement('dialog');
  imageDialog.id='library-image-dialog'; imageDialog.setAttribute('aria-labelledby','library-image-title');
  document.body.append(dialog,formDialog,imageDialog);
  let library=null, mapId='', variantId='', query='', busy=false, fetching=null, form=null;
  let notice='', failed=false;
  let openRequest=0;

  function sourceNames(source=getState().draftLibrarySource) {
    const map=source && library?.maps.find(item=>item.id===source.mapId);
    const stage=map?.variants.find(item=>item.id===source.variantId);
    return stage ? localName(map)+' · '+localName(stage) : '';
  }
  function homeCards() {
    const maps=library?.maps || [];
    if(!maps.length)return '';
    // Put the starting collection alongside the most recently added cards.
    const cards=[maps[0],...maps.slice(1).reverse()].slice(0,3);
    return '<div class="home-cards" role="group" aria-label="'+esc(t('libraryTitle'))+'">'+cards.map(map=>
      `<button data-saved-map="${esc(map.id)}" title="${esc(localName(map))}">${artwork(map.variants[0]?.asset)}<span>${esc(localName(map))}</span></button>`
    ).join('')+'</div>';
  }
  function selectedMap() { return library?.maps.find(item=>item.id===mapId); }
  function selectedVariant() { return selectedMap()?.variants.find(item=>item.id===variantId); }
  function visibleMaps() {
    const needle=query.trim().toLocaleLowerCase();
    return (library?.maps || []).filter(map=>!needle || [map,...map.variants].some(item=>
      [item.name,item.nameUk,item.caption,item.captionUk].some(value=>value?.toLocaleLowerCase().includes(needle))));
  }
  function selectMap(map,stage=null) {
    mapId=map?.id || '';
    const shown=getState().presentation?.librarySource;
    const shownId=shown?.mapId===mapId && shown.variantId;
    variantId=map?.variants.find(v=>v.id===(stage || shownId))?.id || map?.variants[0]?.id || '';
  }
  function normalizeSelection() {
    const visible=visibleMaps();
    if(!visible.some(map=>map.id===mapId))selectMap(visible[0]);
    else if(!selectedVariant())selectMap(selectedMap());
  }
  function captureBlock() {
    const state=getState();
    return state.preview ? label('preview') : state.project.asset ? '' : label('needsDraft');
  }
  function artwork(asset,cls='') {
    if(!asset)return '';
    const url=cls==='library-cover'?api.resolveAsset(asset):api.resolveThumbnail(asset);
    return `<img class="${cls}" src="${esc(url)}" alt="" loading="lazy" decoding="async">`;
  }
  function summary(map) {
    const description=caption(map);
    return `<button type="button" class="library-map" data-library-map="${esc(map.id)}" aria-pressed="${map.id===mapId}" title="${esc(localName(map))}">${artwork(map.variants[0]?.asset)}<span><strong>${esc(localName(map))}</strong>${description?`<small>${esc(description)}</small>`:''}</span></button>`;
  }
  function stageRow(stage,index) {
    const live=getState().presentation?.librarySource;
    const sameStage=live?.mapId===mapId && live.variantId===stage.id;
    const outdated=sameStage && live.snapshotId!==stage.snapshotId;
    const showing=sameStage && !outdated && !getState().presentation?.blackout;
    const name=localName(stage), note=caption(stage);
    const playLabel=outdated?t('updateTV'):label('playStage');
    const edit=!showOnly()&&stage.id===variantId?action('open',label('open'),'folder',{primary:true,disabled:!!getState().preview}):'';
    return `<li class="library-stage ${stage.id===variantId?'selected':''}"><button type="button" class="library-stage-select" data-library-stage="${esc(stage.id)}" aria-pressed="${stage.id===variantId}"><span class="library-order">${String(index+1).padStart(2,'0')}</span>${artwork(stage.asset,'library-stage-thumb')}<span class="library-stage-text"><strong>${esc(name)}</strong>${note?`<small>${esc(note)}</small>`:''}</span></button>${edit}<button type="button" data-library-present="${esc(stage.id)}" class="library-play ${showing?'showing':''}" aria-label="${esc(playLabel+' · '+name)}" title="${esc(playLabel+' · '+name)}">${icon(showing?'check':'screen',15)}${esc(outdated?t('updateTV'):label(showing?'live':'play'))}</button></li>`;
  }
  function stepButton(kind,direction,target,available=true) {
    const previous=direction==='previous';
    const text=label(direction);
    const description=label(direction+(kind==='live'?'Live':'Image'))+(target?' · '+localName(target):'');
    return `<button type="button" data-library-step="${kind}-${direction}" data-target="${esc(target?.id)}" aria-label="${esc(description)}" title="${esc(description)}" aria-disabled="${!target||!available}">${previous?icon('up',14):''}<span>${esc(text)}</span>${previous?'':icon('down',14)}</button>`;
  }
  function livePosition() {
    const presentation=getState().presentation, source=presentation?.librarySource;
    const map=source && library?.maps.find(item=>item.id===source.mapId);
    const index=map?.variants.findIndex(stage=>stage.id===source.variantId)??-1;
    return index<0 ? null : {map,index,presentation};
  }
  function liveControls() {
    const live=livePosition();
    if(!live)return '';
    const {map,index,presentation}=live, dark=presentation.blackout;
    const available=!dark && !presentation.calibrating;
    const name=localName(map)+' · '+localName(map.variants[index]);
    return `<div id="library-live" role="group" aria-label="${esc(label('onScreen'))}">
      <div class="library-live-stage" aria-live="polite" aria-atomic="true">${icon(dark?'moon':'screen',16)}<span><small>${esc(label(dark?'dark':'onScreen'))}</small><strong title="${esc(name)}">${esc(name)}</strong></span></div>
      ${stepButton('live','previous',map.variants[index-1],available)}${stepButton('live','next',map.variants[index+1],available)}</div>`;
  }
  function renderImage() {
    const map=selectedMap(), stage=selectedVariant();
    if(!stage?.asset){imageDialog.close();return;}
    const index=map.variants.indexOf(stage), name=localName(stage);
    patchHTML(imageDialog,`<header><div><p>${esc(localName(map))}</p><h2 id="library-image-title" aria-live="polite">${esc(name)}</h2></div>${action('close-image',label('closeImage'),'close',{small:true})}</header>
      <img class="library-full-image" src="${esc(api.resolveAsset(stage.asset))}" alt="${esc(name)}">
      <footer>${stepButton('image','previous',map.variants[index-1])}<span>${index+1} / ${map.variants.length}</span>${stepButton('image','next',map.variants[index+1])}</footer>`);
  }
  function detail(map) {
    const stage=selectedVariant(), block=captureBlock(), index=map.variants.indexOf(stage);
    return `<div class="library-hero">${artwork(stage?.asset,'library-cover')}<div class="library-hero-text"><h3>${esc(localName(map))}</h3>${caption(map)?`<p>${esc(caption(map))}</p>`:''}</div><div class="library-hero-actions">${action('inspect',label('inspect'),'fit',{disabled:!stage?.asset})}${showOnly()?'':action('edit-map',label('editMap'),'edit',{small:true})}</div></div>
      <div class="library-stage-heading"><h3>${esc(label('stages'))}<span>${map.variants.length}</span></h3>${showOnly()?'':action('add',label('add'),'plus',{disabled:!!block,hint:block||label('add')})}</div>
      <ol class="library-stages">${map.variants.map(stageRow).join('')}</ol>
      ${stage&&!showOnly()?`<div class="library-stage-tools">${action('replace',label('replace'),'save',{disabled:!!block,hint:block||label('replace')})}<span class="library-tool-gap"></span>${action('edit-stage',label('editStage'),'edit',{small:true})}${action('up',label('up'),'up',{small:true,disabled:index<=0})}${action('down',label('down'),'down',{small:true,disabled:index===map.variants.length-1})}</div>`:''}`;
  }
  function feedback(message='',error=false) {
    notice=message;failed=error;
    const el=dialog.querySelector('.library-notice');
    if(el){el.textContent=message;el.classList.toggle('error',error);}
  }
  function render() {
    if(!dialog.open)return;
    normalizeSelection();
    const map=selectedMap(), visible=visibleMaps(), state=getState(), block=captureBlock();
    const screens=(state.displays||[]).map(display=>`<option value="${esc(display.id)}" ${String(display.id)===getDisplay()?'selected':''}>${esc(display.id==='preview'?t('windowPreview'):display.label||t(display.primary?'primaryDisplay':'externalDisplay'))} · ${display.width}×${display.height}</option>`).join('');
    const fallback=library?(query && !visible.length ? [label('noMatch'),action('reset',label('reset'),'search')] : [label('empty'),esc(label('emptyHint'))]) : [label('title'),fetching?esc(label('loading')):action('reload',label('retry'),'library')];
    patchWithFogMap(dialog,`<div class="library-head"><div class="library-heading">${icon('library',23)}<h2 id="library-title">${esc(label('title'))}</h2></div>${showOnly()?'':action('create',label('create'),'plus',{disabled:!!block||!library,hint:block||label('create')})}${action('close',label('close'),'close',{small:true})}</div>
      <div class="library-body"><aside class="library-nav"><label class="library-search">${icon('search',15)}<input type="search" id="library-search" aria-label="${esc(label('search'))}" placeholder="${esc(label('search'))}" value="${esc(query)}"></label><div class="library-maps">${visible.map(summary).join('')}</div></aside>
      <section class="library-detail">${map?detail(map):`<div class="library-empty">${icon('library',43)}<h3>${esc(fallback[0])}</h3><div>${fallback[1]}</div></div>`}</section></div>
      <footer class="library-footer-wrap">${showOnly()?'':`<div id="library-fog-controls">${fogControls(state.presentation,api.resolveAsset)}</div>`}${liveControls()}<div class="library-footer">${showOnly()?'':`<span class="library-draft">${icon('brush',14)}<span>${esc(label('draft'))} · <strong>${esc(localName(state.project)||t('stageEmpty'))}</strong></span></span>`}<span class="library-notice ${failed?'error':''}" role="status" aria-live="polite">${esc(notice)}</span><label class="library-display">${icon('screen',15)}<select aria-label="${esc(t('display'))}" id="library-display">${screens||`<option value="">${esc(t('windowPreview'))}</option>`}</select></label></div></footer>`);
    if(imageDialog.open)renderImage();
  }
  async function refresh() {
    if(fetching)return fetching;
    let readRevision;
    const reading=api.library().then(next=>{
      readRevision=next.revision;
      if(!library||next.revision>library.revision){library=next;onCatalog?.();}
    }).catch(error=>feedback(errorText(error),true));
    fetching=reading;
    await reading;fetching=null;render();
    if(dialog.open && readRevision!==undefined && getState().libraryRevision>library.revision)await refresh();
  }
  function sync() {
    if(dialog.open)render();
    if(library && getState().libraryRevision>library.revision)void refresh();
  }
  async function open(requestedMapId,requestedVariantId) {
    if(busy||formDialog.open||imageDialog.open||(dialog.open&&!requestedMapId))return;
    const request=++openRequest;
    notice='';failed=false;
    await refresh();
    if(request!==openRequest||busy||formDialog.open||imageDialog.open)return;
    query='';
    const source=(showOnly() && getState().presentation.librarySource) || getState().draftLibrarySource;
    const requested=library?.maps.find(map=>map.id===(requestedMapId||source?.mapId));
    if(requested)selectMap(requested,requestedMapId?requestedVariantId:source?.variantId);
    if(!dialog.open)dialog.showModal();
    render();dialog.querySelector('#library-search')?.focus();
  }
  function errorText(error,formError=false) {
    const code=error?.code || '';
    if(code==='PRESENTATION_CHANGED')return label('liveChanged');
    if(/CONFLICT|REVISION|NOT_FOUND/.test(code))return label(formError?'staleForm':'conflict');
    if(code==='LOCKED_DISPLAY_CHANGE')return t('displayMismatch');
    if(code==='PREVIEW_ACTIVE')return label('preview');
    if(/NO_MAP|NO_IMAGE|NO_ASSET/.test(code))return label('needsDraft');
    return t('errorAction');
  }
  async function apply(body, revision=library.revision) {
    const result=await api.libraryAction({...body,expectedRevision:revision});
    if(result?.library && (!library||result.library.revision>=library.revision)){library=result.library;onCatalog?.();}
    return result;
  }
  async function saveDraft() {
    if(formDialog.open || dialog.open || busy)return;
    await locked(async()=>{
      const {project,preview,draftLibrarySource:source}=getState();
      if(preview||!project.asset){toast(captureBlock(),true);return;}
      await refresh();
      if(!library)throw new Error('CATALOG_UNAVAILABLE');
      const current=getState();
      if(current.project.revision!==project.revision || current.preview ||
        current.draftLibrarySource?.mapId!==source?.mapId ||
        current.draftLibrarySource?.variantId!==source?.variantId ||
        current.draftLibrarySource?.snapshotId!==source?.snapshotId) {
        throw Object.assign(new Error('REVISION_CONFLICT'),{code:'REVISION_CONFLICT'});
      }
      if(!source){showForm('create');return;}
      const stage=library.maps.find(map=>map.id===source.mapId)?.variants.find(item=>item.id===source.variantId);
      if(stage?.snapshotId!==source.snapshotId){toast(label('savedElsewhere'),true);return;}
      try {
        await apply({op:'variant.replace',mapId:source.mapId,variantId:source.variantId,
          expectedDraftRevision:project.revision,expectedSnapshotId:source.snapshotId});
      } catch(error) {
        if(error.code==='LIBRARY_REVISION_CONFLICT') {
          await refresh();
          const updated=library.maps.find(map=>map.id===source.mapId)?.variants.find(item=>item.id===source.variantId);
          if(updated?.snapshotId!==source.snapshotId){toast(label('savedElsewhere'),true);return;}
        }
        throw error;
      }
      toast(label('saved')+' · '+sourceNames());
    });
  }
  function formField(key,text,value,other=false) {
    const fullKey=other?key+'Other':key, isCaption=key==='caption';
    const name=esc(fullKey);
    const input=isCaption?`<textarea name="${name}" maxlength="2000" rows="2">${esc(value)}</textarea>`:`<input type="text" name="${name}" maxlength="160" value="${esc(value)}" ${other?'':'required'}>`;
    return `<label class="library-field"><span>${esc(text)}</span>${input}</label>`;
  }
  const choices={create:'map.create',add:'variant.add','edit-map':'map.edit','edit-stage':'variant.edit',open:'variant.open',replace:'variant.replace'};
  function showForm(kind,afterOpen=null) {
    const map=selectedMap(), stage=selectedVariant(), draft=getState().project;
    const isUk=getLocale()==='uk';
    const first={name:copy.ru.first,nameUk:copy.uk.first};
    const nextNumber=(map?.variants.length||0)+1;
    const next={name:copy.ru.stage+' '+nextNumber,nameUk:copy.uk.stage+' '+nextNumber};
    const defaults=kind==='create'?draft:kind==='add'?next:kind==='edit-map'?map:stage;
    form={kind,afterOpen,mapId,variantId,revision:library.revision,draftRevision:draft.revision,isUk,defaults,translationsEdited:new Set()};
    const confirmOnly=kind==='open'||kind==='replace';
    const title=label(({create:'formCreate',add:'formAdd','edit-map':'formMap','edit-stage':'formStage',open:'openQuestion',replace:'replaceQuestion'})[kind]);
    const subtitle=confirmOnly?label(kind==='open'?'openText':'replaceText'):kind==='add'||kind==='edit-stage'?localName(map):'';
    const quickCreate=kind==='create'&&!dialog.open;
    const fields=other=>{
      const preferUk=other?!isUk:isUk;
      const value=(obj,key)=>obj?.[preferUk?key+'Uk':key]||obj?.[key]||'';
      const extra=formField('caption',label('caption'),kind==='create'||kind==='add'?'':value(defaults,'caption'),other)
        +(kind==='create'?formField('variantName',label('variantName'),value(first,'name'),other):'');
      return formField('name',label('name'),value(defaults,'name'),other)
        +(quickCreate&&!other?`<details class="library-translation"><summary>${esc(label('details'))}</summary>${extra}</details>`:extra);
    };
    formDialog.innerHTML=`<form><h2 id="library-form-title">${esc(title)}</h2>${subtitle?`<p>${esc(subtitle)}</p>`:''}
      ${confirmOnly?'':`${fields(false)}<details class="library-translation"><summary>${esc(label('translation'))}</summary>${fields(true)}</details>`}
      <p class="library-form-error" role="alert" hidden></p><div class="dialog-actions"><button type="button" data-library-cancel>${esc(t('cancel'))}</button>${kind==='open'&&draft.asset?`<button type="button" data-library-copy>${esc(label('saveFirst'))}</button>`:''}<button type="submit" class="primary" data-library-confirm>${esc(label(kind==='open'?'open':kind==='replace'?'update':'save'))}</button></div></form>`;
    if(!formDialog.open)formDialog.showModal();
    if(confirmOnly)formDialog.querySelector('[data-library-cancel]').focus();
    else {const input=formDialog.querySelector('input');input.focus();input.select();}
  }
  function readFields() {
    const values=new FormData(formDialog.querySelector('form'));
    const body={};
    for(const key of ['name','caption','variantName']) {
      if(!values.has(key))continue;
      const value=String(values.get(key)).trim(), other=String(values.get(key+'Other')).trim();
      if(key!=='caption'&&!value)throw new Error('blankName');
      const originalKey=key==='variantName'?'name':key;
      const defaults=key==='variantName'?{name:copy.ru.first,nameUk:copy.uk.first}:form.defaults;
      const originalRu=defaults?.[originalKey]||'', originalUk=defaults?.[originalKey+'Uk']||originalRu;
      const original=form.isUk?originalUk:originalRu;
      const preserveTranslation=originalRu!==originalUk && (form.kind.startsWith('edit-')||value===original);
      const alternate=form.translationsEdited.has(key+'Other') || preserveTranslation ? other : value;
      body[key]=form.isUk?(alternate||value):value;
      body[key+'Uk']=form.isUk?value:(alternate||value);
    }
    return body;
  }
  function failForm(error) {
    const el=formDialog.querySelector('.library-form-error');
    el.textContent=error.message==='blankName'?label('blankName'):errorText(error,true);el.hidden=false;
  }
  async function submit() {
    const {kind,revision,draftRevision,afterOpen}=form;
    const body={op:choices[kind]};
    if(kind!=='create')body.mapId=form.mapId;
    if(['open','replace','edit-stage'].includes(kind))body.variantId=form.variantId;
    if(['create','add','open','replace'].includes(kind))body.expectedDraftRevision=draftRevision;
    if(kind!=='open'&&kind!=='replace')Object.assign(body,readFields());
    const result=await apply(body,revision);
    formDialog.close();
    if(kind==='open'){dialog.close();toast(label('opened'));return;}
    if(afterOpen){
      // The copy must be durable before replacing the draft in the editor.
      await apply({op:'variant.open',...afterOpen,expectedDraftRevision:draftRevision},result.library.revision);
      dialog.close();toast(label('opened'));return;
    }
    if(kind==='create'||kind==='add'){query='';selectMap(library.maps.find(m=>m.id===result.mapId),result.variantId);}
    if(dialog.open){feedback(label('saved'));render();}
    else toast(label('saved')+' · '+sourceNames());
  }
  async function perform(button) {
    if(button.hasAttribute('data-fog-zone')){await api.setFogZone(fogCommand(button));feedback();render();return;}
    if(button.dataset.libraryStep){
      const live=livePosition();
      if(!live || live.presentation.blackout || live.presentation.calibrating)return;
      const {map,index,presentation}=live;
      const target=map.variants[index+(button.dataset.libraryStep==='live-next'?1:-1)];
      if(!target || target.id!==button.dataset.target)return;
      const following=map.id===mapId && map.variants[index].id===variantId;
      await apply({op:'variant.present',mapId:map.id,variantId:target.id,displayId:presentation.displayId,
        expectedPresentation:{...presentation.librarySource,displayId:String(presentation.displayId)}});
      if(following)variantId=target.id;
      feedback();render();return;
    }
    if(button.dataset.libraryMap){selectMap(library.maps.find(map=>map.id===button.dataset.libraryMap));feedback();render();return;}
    if(button.dataset.libraryStage){variantId=button.dataset.libraryStage;feedback();render();return;}
    if(button.dataset.libraryPresent){
      const id=button.dataset.libraryPresent;
      const display=getState().displays?.find(d=>String(d.id)===getDisplay());
      await apply({op:'variant.present',mapId,variantId:id,displayId:display?.id??null});
      variantId=id;
      if(showOnly()){dialog.close();return;}
      feedback(label('shown')+' · '+localName(selectedVariant()));render();return;
    }
    const key=button.dataset.libraryAction;
    if(key==='inspect'){
      renderImage();imageDialog.showModal();imageDialog.querySelector('[data-library-action="close-image"]').focus();
      return;
    }
    if(key==='close'){dialog.close();return;}
    if(key==='reset'){query='';render();return;}
    if(key==='reload'){feedback();await refresh();return;}
    if(key==='up'||key==='down'){
      const index=selectedMap().variants.findIndex(stage=>stage.id===variantId)+(key==='up'?-1:1);
      await apply({op:'variant.move',mapId,variantId,index});feedback(label('saved'));render();return;
    }
    if(choices[key]){
      const {project,draftLibrarySource:source}=getState();
      const savedStage=library.maps.find(map=>map.id===source?.mapId)?.variants.find(stage=>stage.id===source?.variantId);
      if(key==='open'&&(!project.asset || (source?.savedDraftRevision===project.revision && savedStage?.snapshotId===source.snapshotId))){
        await apply({op:'variant.open',mapId,variantId,expectedDraftRevision:getState().project.revision});
        dialog.close();toast(label('opened'));return;
      }
      showForm(key);
    }
  }
  async function locked(work,button=null) {
    if(busy)return;
    busy=true;button?.setAttribute('aria-busy','true');
    try{await work();}
    catch(error){
      if(formDialog.open)failForm(error);
      else if(dialog.open)feedback(errorText(error),true);
      else toast(errorText(error),true);
      await refresh();
    } finally{busy=false;button?.removeAttribute('aria-busy');}
  }
  dialog.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(button&&!button.disabled&&button.getAttribute('aria-disabled')!=='true')void locked(()=>perform(button),button);
  });
  function stepImage(offset) {
    const map=selectedMap(), index=map?.variants.findIndex(stage=>stage.id===variantId)??-1;
    const next=index>=0 && map.variants[index+offset];
    if(next){variantId=next.id;render();}
  }
  imageDialog.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button || button.getAttribute('aria-disabled')==='true')return;
    if(button.dataset.libraryAction==='close-image')imageDialog.close();
    else if(button.dataset.libraryStep)stepImage(button.dataset.libraryStep==='image-next'?1:-1);
  });
  imageDialog.addEventListener('keydown',event=>{
    if(event.altKey||event.metaKey||event.ctrlKey||event.shiftKey)return;
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      event.preventDefault();stepImage(event.key==='ArrowRight'?1:-1);
    }
  });
  imageDialog.addEventListener('close',()=>imageDialog.replaceChildren());
  dialog.addEventListener('input',event=>{if(event.target.id==='library-search'){query=event.target.value;render();}});
  dialog.addEventListener('change',event=>{if(event.target.id==='library-display'){setDisplay(event.target.value);render();}});
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  formDialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  formDialog.addEventListener('input',event=>{if(event.target.closest('details'))form.translationsEdited.add(event.target.name);});
  formDialog.addEventListener('click',event=>{
    if(busy)return;
    if(event.target.closest('[data-library-cancel]'))formDialog.close();
    if(event.target.closest('[data-library-copy]'))showForm('create',{mapId:form.mapId,variantId:form.variantId});
  });
  formDialog.addEventListener('submit',event=>{
    event.preventDefault();void locked(submit,formDialog.querySelector('[type=submit]'));
  });
  return {open,sync,saveDraft,refresh,sourceNames,homeCards,isOpen:()=>dialog.open||formDialog.open||imageDialog.open};
}
