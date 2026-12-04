/* Mobile lore uses the existing character, family and journal storage. */
(function(w){
 'use strict';
 var current=null, views={}, focusBack=null, draft=null, fameImages={}, artFocus=null;
 var art='images/ui/character-lore/';
 var stopPathMist=null;
 function clearPathMist(){if(stopPathMist){stopPathMist();stopPathMist=null;}}
 function t(ru,uk){return w.ZargotaI18n&&w.ZargotaI18n.getLocale()==='uk'?uk:ru;}
 function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
 function c(){return (w.characters||[]).find(function(x){return String(x.id)===String(current);});}
 function v(){return views[current]||(views[current]={tab:'about',page:0,query:'',region:'',relation:'',kind:''});}
 function title(x){return w.characterEntryText?w.characterEntryText(c(),String(x||'')):String(x||'');}
 function localized(entry,field){var value=t('ru','uk')==='uk'&&entry[field+'Uk']!=null?entry[field+'Uk']:entry[field];return title(value);}
 function paragraphs(value){return String(value||'').trim().split(/\n\s*\n/).filter(Boolean).map(function(p){return '<p>'+esc(p)+'</p>';}).join('');}
 function lifeStates(){return [['alive',t('В живых','Живий / жива')],['dead',t('Умер(ла)','Помер(ла)')],['unknown',t('Неизвестно','Невідомо')],['undead',t('Нежить','Нежить')]];}
 function lifeStatus(p){return lifeStates().some(function(s){return s[0]===p.lifeStatus;})?p.lifeStatus:p.dead===true?'dead':'unknown';}
 function lifeName(p){return lifeStates().find(function(s){return s[0]===lifeStatus(p);})[1];}
 function lifeBadge(p){return '<span class="zgml-life-badge" data-life="'+lifeStatus(p)+'">'+esc(lifeName(p))+'</span>';}

 function safeImage(value){return /^(?:https?:\/\/|(?:\/?(?:images|assets)\/)|data:image\/(?:png|jpe?g|webp);base64,)[^"'<>]*$/i.test(String(value||''))?String(value):'';}
 var paths={plus:'M12 4v16M4 12h16',search:'M10 3a7 7 0 1 0 0 14a7 7 0 1 0 0-14M15 15l6 6',filter:'M3 5h18l-7 8v6l-4 2v-8Z',tree:'M12 3v8M4 11h16M4 11v7M12 11v7M20 11v7M9 2h6v4H9ZM1 18h6v4H1ZM9 18h6v4H9ZM17 18h6v4h-6Z',pen:'M4 20l4-1L21 6l-4-4L4 15ZM14 5l4 4M4 15l4 4',globe:'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M2 12h20M12 2c-6 6-6 14 0 20c6-6 6-14 0-20',shield:'M12 2L3 6v7c0 5 9 9 9 9s9-4 9-9V6ZM8 15V9h8v6M10 15v-3h4v3',person:'M12 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4 22v-3a8 8 0 0 1 16 0v3',road:'M5 22l5-10V3M19 22l-5-10V3M8 7l4-4l4 4'};
 paths.pin='M12 22s8-8 8-13a8 8 0 1 0-16 0c0 5 8 13 8 13ZM12 6a3 3 0 1 0 0 6a3 3 0 1 0 0-6Z';
 function icon(key){return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[key]+'"/></svg>';}
 function btn(action,label,body,extra){return '<button type="button" data-zgml="'+action+'" aria-label="'+esc(label)+'" '+(extra||'')+'>'+(body||esc(label))+'</button>';}
 function levels(){return [['',t('Не определено','Не визначено')],['wary',t('Настороженность','Настороженість')],['distrust',t('Недоверие','Недовіра')],['dislike',t('Неприязнь','Неприязнь')],['hostile',t('Враждебность','Ворожість')],['hate',t('Ненависть','Ненависть')],['neutral',t('Нейтрально','Нейтрально')],['warm',t('Расположение','Прихильність')],['trust',t('Доверие','Довіра')],['friendship',t('Дружба','Дружба')],['close',t('Близость','Близькість')],['kinship',t('Родство','Спорідненість')]];}
 function relationshipColor(key){return ({wary:'#d7a375',distrust:'#e49361',dislike:'#e27665',hostile:'#e35b72',hate:'#e33939',neutral:'#b3b5b7',warm:'#78cb78',trust:'#42cec1',friendship:'#65b9ee',close:'#659ff1',kinship:'#bb88ec'})[key]||'#a9a4a0';}
 function relationshipBadge(p,editable){var text=esc(levelName(p.relationshipLevel)),extra='class="zgml-relationship-badge" style="--relation-color:'+relationshipColor(p.relationshipLevel)+'"';return editable?btn('relationship',t('Изменить отношения','Змінити стосунки'),text,extra):'<span '+extra+'>'+text+'</span>';}
 function levelName(key){var found=levels().find(function(x){return x[0]===key;});return found?found[1]:levels()[0][1];}
 function family(x){return (x.family||[]).filter(function(p){return p&&!p.grantTemplateId;});}
 function people(x){x=x||c();return (x.family||[]).concat(x.contacts||[]).filter(function(x){return x&&typeof x==='object';});}
 function records(){var list=(c().journalEntries||[]).filter(function(x){return x&&!x.deletedAt;}).map(function(x){return {key:String(x.journalId),entry:x};});
  ['notes','battleEcho'].forEach(function(field){if(c()[field])list.push({key:'legacy:'+field,entry:{title:field==='notes'?t('Мои заметки','Мої нотатки'):t('Эхо сражений','Відлуння боїв'),text:String(c()[field]),kind:'note'},field:field});});return list;
 }
 function kind(x){if(x.kind==='map')return 'place';if(['letter','note','place','image','quest','announcement'].indexOf(x.kind)>=0)return x.kind;return safeImage(x.image||x.art||x.cover)?'image':'note';}
 function kindName(k){return {announcement:t('Объявление','Оголошення'),letter:t('Письмо','Лист'),note:t('Запись','Запис'),image:t('Изображение','Зображення'),place:t('Карта / место','Мапа / місце'),quest:t('Задание','Завдання')}[k]||t('Запись','Запис');}
 function image(url,cls,attributes){url=safeImage(url);return url?'<img class="'+(cls||'')+'" src="'+esc(url)+'" alt="" decoding="async"'+(attributes||'')+'>':'';}
 function portrait(p,context){var attrs=w.ZargotaPortrait?w.ZargotaPortrait.attributes(p,context||(p===c()?'lore':'person')):'';return image(p.portrait||p.image,'',attrs)||'<span class="zgml-silhouette">'+(p.icon?esc(p.icon):icon('person'))+'</span>';}
 function ageLabel(x){
  var raw=String(x.age==null?'':x.age).trim(),match=raw.match(/^(\d+)\s*(?:лет|год|года|років|роки|рік)?$/i);
  if(!raw)return t('Возраст не указан','Вік не вказано');
  if(!match)return title(raw);
  var n=Number(match[1]),last=n%10,teen=n%100>=11&&n%100<=14;
  return n+' '+(teen?t('лет','років'):last===1?t('год','рік'):last>=2&&last<=4?t('года','роки'):t('лет','років'));
 }
 function portraitQuote(x){
  var custom=x.portraitQuote;
  if(custom&&typeof custom==='object')return String(custom[t('ru','uk')]||'');
  if(x.campaignKey==='esteros'||String(x.id)==='1776463717210')return t('Я всё ещё замечаю цветы у болотной тропы. Значит, не всё во мне привыкло к гнили.','Я досі помічаю квіти край болотної стежки. Отже, не все в мені звикло до гнилі.');
  if(x.campaignKey==='evan'||String(x.id)==='1776627463516')return t('Если уж судьба ставит на меня, я хотя бы хочу видеть кости.','Якщо вже доля ставить на мене, я хоча б хочу бачити кості.');
  if(x.campaignKey==='melissa'||String(x.id)==='1776626039651')return t('Я слышу, когда лесу больно. Труднее объяснить это тем, кто привык к тишине.','Я чую, коли лісові боляче. Важче пояснити це тим, хто звик до тиші.');
  if(x.campaignKey==='vrotik'||String(x.id)==='1778221131899')return t('Чужих голосов у меня хватит на целый город. Вот бы среди них найти слова для себя.','Чужих голосів у мене вистачить на ціле місто. От би серед них знайти слова для себе.');
  if(x.campaignKey==='lin-yin'||String(x.id)==='1778221143711')return t('Я привыкла замечать трещины раньше других. Особенно в том, что они называют истиной.','Я звикла помічати тріщини раніше за інших. Особливо в тому, що вони називають істиною.');
  return '';
 }
 function closeArt(restore){var viewer=document.getElementById('zgml-art-viewer');if(viewer){viewer.close();viewer.remove();}if(restore&&artFocus&&artFocus.isConnected)artFocus.focus({preventScroll:true});artFocus=null;}
 function artMarkup(){var x=c(),quote=portraitQuote(x);return btn('art-close',t('Закрыть портрет','Закрити портрет'),'<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6 6L18 18M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>','autofocus')+'<figure><img src="'+esc(safeImage(x.portrait||x.image))+'" alt="'+esc(title(x.name))+'" draggable="false"><figcaption><h2 id="zgml-art-title">'+esc(title(x.name))+'</h2>'+(quote?'<blockquote>«'+esc(quote)+'»</blockquote>':'')+'</figcaption></figure>';}
 function showArt(){
  if(!safeImage(c().portrait||c().image))return;
  closeArt(false);artFocus=document.activeElement;
  var viewer=document.createElement('dialog');viewer.id='zgml-art-viewer';viewer.setAttribute('data-zg-i18n-skip','');viewer.setAttribute('aria-labelledby','zgml-art-title');viewer.innerHTML=artMarkup();
  viewer.addEventListener('cancel',function(ev){ev.preventDefault();closeArt(true);});
  viewer.addEventListener('keydown',function(ev){ev.stopPropagation();if(ev.key==='Escape'){ev.preventDefault();closeArt(true);}else if(ev.key==='Tab'){ev.preventDefault();viewer.querySelector('button').focus({preventScroll:true});}});
  (w.ZargotaGmTable?.portal()||document.body).appendChild(viewer);if(w.ZargotaGmTable)w.ZargotaGmTable.presentDialog(viewer);else viewer.showModal();
 }
 function fameValue(x){return w.ZargotaFameMap.level(x);}
 function renownStyle(x){return '--zgml-renown:'+(fameValue(x)/10).toFixed(3);}
 function fameTitle(n){return w.ZargotaFameMap.title(n,t('ru','uk'));}
 function fameCard(x){var n=fameValue(x);return '<section class="zgml-renown-map"><header><div><small>'+t('Слава','Слава')+'</small><h2>'+esc(fameTitle(n))+'</h2></div><span class="zgml-renown-value">'+n+'<small> / 10</small></span>'+(canMaster()?btn('fame',t('Изменить славу','Змінити славу'),icon('pen'),'class="zgml-renown-edit"'):'')+'</header><canvas data-fame-level="'+n+'" role="img" aria-label="'+esc(t('Карта славы: ','Мапа слави: ')+fameTitle(n))+'"></canvas><div class="zgml-renown-steps" aria-hidden="true">'+Array.from({length:10},function(_,i){return '<span class="'+(i<n?'is-lit':'')+'"><i></i></span>';}).join('')+'</div></section>';}
 function about(){var x=c(),path=x.narrativePath||{};return '<div class="zgml-about">'+
  '<section class="zgml-portrait">'+btn('portrait',t('Рассмотреть портрет','Роздивитися портрет'),portrait(x),'class="zgml-portrait-open"'+(safeImage(x.portrait||x.image)?'':' disabled'))+'<div><h2>'+esc(title(x.name))+'</h2><span class="zgml-race">'+esc(title(x.race))+'</span><span class="zgml-age">'+esc(ageLabel(x))+'</span>'+(x.klasse?'<span class="zgml-class">'+esc(title(x.klasse))+'</span>':'')+'</div></section>'+
  btn('path',t('Путь персонажа','Шлях персонажа'),'<span class="zgml-path-symbol">'+icon('road')+'</span><span><small>'+(path.title&&offeredPaths(path).length?t('Открыт выбор пути','Відкрито вибір шляху'):t('Путь персонажа','Шлях персонажа'))+'</small><strong>'+esc(path.title||(offeredPaths(path).length?t('Пора выбрать путь','Час обрати шлях'):mistTitle()))+'</strong></span>','class="zgml-path zgml-frame"')+
  '<div class="zgml-fame-story"><div class="zgml-fame">'+fameCard(x)+'</div>'+
  '<section class="zgml-chronicle"><header><h2>'+t('Моя история','Моя історія')+'</h2>'+btn('tree',t('Древо связей','Дерево зв’язків'),icon('tree')+'<span>'+t('Связи','Зв’язки')+'</span>','class="zgml-story-tree"')+'</header>'+
  btn('story',t('Моя история','Моя історія'),'<span class="zgml-story-preview">'+esc(localized(x,'biography')||t('Добавьте историю своего героя','Додайте історію свого героя'))+'</span>','class="zgml-chronicle-open"')+'</section></div></div>';}
 function showStory(){draft={type:'story-view'};var x=c();dialog(t('Моя история','Моя історія'),'<section class="zgml-story-full">'+paragraphs(localized(x,'biography')||t('История пока не записана.','Історію поки не записано.'))+'</section><div class="zgml-story-actions">'+btn('biography',t('Изменить историю','Змінити історію'),icon('pen')+' '+t('Редактировать','Редагувати'))+btn('tree',t('Древо связей','Дерево зв’язків'),icon('tree')+' '+t('Связи','Зв’язки'))+'</div>');}
 function editStory(){var x=c(),locale=t('ru','uk');draft={type:'story',locale:locale,biographyShown:localized(x,'biography')};form(t('Моя история','Моя історія'),field('biography',t('Моя история','Моя історія'),draft.biographyShown,true));}

 function fameDialog(){var value=draft.value;dialog(t('Слава','Слава'),'<div class="zgml-fame-editor"><h2>'+esc(fameTitle(value))+'</h2><div class="zgml-fame-stepper">'+btn('fame-minus',t('Уменьшить славу','Зменшити славу'),'−',value>0?'':'disabled')+'<output aria-live="polite">'+value+'<small> / 10</small></output>'+btn('fame-plus',t('Увеличить славу','Збільшити славу'),'+',value<10?'':'disabled')+'</div><p class="zgml-save-error" role="alert"></p>'+btn('fame-save',t('Сохранить','Зберегти'),t('Сохранить','Зберегти'))+'</div>');}
 async function saveFame(){var d=draft,x=c();if(!d||d.type!=='fame'||d.saving||!x||!canMaster())return;var field=d.field;if(field!=='fameLevel')return;var existed=Object.prototype.hasOwnProperty.call(x,field),before=x[field],written=d.value;
  d.saving=true;x[field]=written;var panel=document.getElementById('zgml-dialog');panel.setAttribute('aria-busy','true');panel.querySelectorAll('button').forEach(function(b){b.disabled=true;});
  var result;try{result=await w.saveChars({reason:'character-fame'});}catch(error){result={ok:false};}d.saving=false;
  if(!result||result.ok===false){if(x[field]===written){if(existed)x[field]=before;else delete x[field];}refresh();if(draft===d){fameDialog();document.querySelector('#zgml-dialog .zgml-save-error').textContent=t('Не удалось сохранить. Попробуйте ещё раз.','Не вдалося зберегти. Спробуйте ще раз.');document.getElementById('zgml-dialog').removeAttribute('aria-busy');}return;}
  if(draft===d)close();refresh();
 }
 function select(name,label,options,value){return '<label><span>'+esc(label)+'</span><select name="'+name+'" data-zgml-filter="'+name+'">'+options.map(function(x){return '<option value="'+esc(x[0])+'"'+(String(value)===String(x[0])?' selected':'')+'>'+esc(x[1])+'</option>';}).join('')+'</select></label>';}
 // UI aliases preserve existing region values; this does not rename places in stored lore.
 var regionChoices=[['Большая Земля','Велика Земля'],['Левашлак','Левошлаг'],['Корневая долина','Коренева долина'],['Вереземье','Верхзем’я']];
 function regionKey(value){var v=String(value||'').trim().toLocaleLowerCase().replace(/[’']/g,'');var aliases=[['большая земля','велика земля'],['левашлак','левошлак','левошлаг'],['корневая долина','коренева долина'],['вереземье','верхземье','верхземя']];var i=aliases.findIndex(function(a){return a.includes(v);});return i<0?v:String(i);}
 function regionOptions(){
  var result=regionChoices.map(function(a){return [a[0],t(a[0],a[1])];});
  people().forEach(function(p){
   ['region','lastKnownPlace'].forEach(function(field){
    var value=String(p[field]||p[field+'Uk']||'').trim();
    if(value&&!result.some(function(a){return regionKey(a[0])===regionKey(value);}))result.push([value,localized(p,field)||value]);
   });
  });
  return [['',t('Все места','Усі місця')]].concat(result);
 }
 function filterDialog(){draft={type:'filters'};var s=v(),groups=s.tab==='people'?[['region',t('Регион или место','Регіон або місце'),regionOptions()],['relation',t('Отношения','Стосунки'),[['',t('Все отношения','Усі стосунки')],['unknown',levels()[0][1]]].concat(levels().slice(1))]]:[['kind',t('Тип записи','Тип запису'),[['',t('Все записи','Усі записи')],['letter',t('Письма','Листи')],['note',t('Заметки','Нотатки')],['image',t('Изображения','Зображення')],['place',t('Места','Місця')],['quest',t('Задания','Завдання')]]]];dialog(t('Фильтры','Фільтри'),groups.map(function(g){return '<fieldset class="zgml-filter-options"><legend>'+g[1]+'</legend>'+g[2].map(function(o){return btn('filter-choice',o[1],esc(o[1]),'data-filter="'+g[0]+'" data-value="'+esc(o[0])+'" aria-pressed="'+(s[g[0]]===o[0])+'"');}).join('')+'</fieldset>';}).join('')+btn('close',t('Показать','Показати')));}

 function tools(){var s=v(),isPeople=s.tab==='people',add=btn('add',isPeople?t('Добавить человека','Додати людину'):t('Оставить запись','Залишити запис'),icon(isPeople?'plus':'pen')),filter=btn('filters',t('Фильтры','Фільтри'),icon('filter'),'aria-haspopup="dialog" class="'+((isPeople&&(s.region||s.relation)||!isPeople&&s.kind)?'is-filtered':'')+'"');return '<div class="zgml-tools">'+(isPeople?'<label class="zgml-search">'+icon('search')+'<input type="search" data-zgml-search placeholder="'+t('Найти человека','Знайти людину')+'" aria-label="'+t('Поиск людей','Пошук людей')+'" value="'+esc(s.query)+'"></label>'+filter+add:add+'<h2>'+t('Письма и записи','Листи й записи')+'</h2>'+filter)+'</div>';}

 function list(){var s=v();if(s.tab==='people')return people().filter(function(p){return (!s.region||[p.region||p.regionUk,p.lastKnownPlace||p.lastKnownPlaceUk].some(function(place){return regionKey(place)===regionKey(s.region);}))&&(!s.relation||(s.relation==='unknown'?!p.relationshipLevel:p.relationshipLevel===s.relation))&&(!s.query||['name','relation','region','lastKnownPlace','note','knownInfo'].map(function(k){return localized(p,k);}).join(' ').toLocaleLowerCase().includes(s.query.trim().toLocaleLowerCase()));});return records().filter(function(r){return !s.kind||kind(r.entry)===s.kind;});}
 function personCard(p){return btn('person',localized(p,'name')||t('Без имени','Без імені'),'<div class="zgml-person-art">'+portrait(p)+'</div><div class="zgml-person-copy"><strong>'+esc(localized(p,'name')||t('Без имени','Без імені'))+'</strong><div class="zgml-person-meta"><small>'+esc(localized(p,'relation'))+'</small>'+relationshipBadge(p,false)+'</div></div>','class="zgml-person zgml-frame" data-life="'+lifeStatus(p)+'" data-key="'+esc(p.id)+'"');}

 function unread(entry){if(entry.updatedBy!=='gm')return false;try{return Number(localStorage.getItem('zg-lore-read:'+current+':'+entry.journalId)||0)<Number(entry.updatedAt||entry.createdAt||1);}catch(e){return false;}}
 function recordCard(r){var x=r.entry,k=kind(x),src=k==='note'?art+'handwritten-note-v1.webp':safeImage(x.image||x.art||x.cover)||({announcement:art+'notes.webp',letter:art+'letter.webp',image:'images/map-vtt-2048.webp',place:'images/map-vtt-2048.webp',quest:art+'notes.webp'})[k];return btn('record',localized(x,'title')||kindName(k),(unread(x)?'<span class="zgml-unread">'+t('Новое','Нове')+'</span>':'')+'<div class="zgml-record-art">'+image(src)+'</div><strong>'+esc(localized(x,'title')||kindName(k))+'</strong><small>'+kindName(k)+'</small>','class="zgml-record zgml-frame" '+(w.ZargotaGmTable?.isOpen()?'draggable="true" ':'')+'data-key="'+esc(r.key)+'"');}
 function empty(){var s=v(),filtered=s.tab==='people'?(s.query.trim()||s.region||s.relation):s.kind;return '<div class="zgml-empty">'+icon(s.tab==='people'?'person':'pen')+'<p>'+(filtered?t('Ничего не найдено','Нічого не знайдено'):s.tab==='people'?t('Здесь появятся ваши знакомства','Тут з’являться ваші знайомства'):t('Сохраните первое письмо или запись','Збережіть перший лист або запис'))+'</p>'+btn(filtered?'reset-filters':'add',filtered?t('Сбросить поиск и фильтры','Скинути пошук і фільтри'):t('Добавить','Додати'),filtered?'':icon('plus')+' '+t('Добавить','Додати'))+'</div>';}
 function grid(){var s=v(),all=list(),size=4,count=Math.max(1,Math.ceil(all.length/size));s.page=Math.min(s.page,count-1);return '<div class="zgml-cards '+(s.tab==='people'?'zgml-people':'zgml-records')+'">'+(all.length?all.slice(s.page*size,(s.page+1)*size).map(s.tab==='people'?personCard:recordCard).join(''):empty())+'</div><footer class="zgml-pages">'+btn('prev',t('Назад','Назад'),'‹',s.page?'':'disabled')+'<span aria-live="polite">'+(s.page+1)+' / '+count+'</span>'+btn('next',t('Далее','Далі'),'›',s.page<count-1?'':'disabled')+'</footer>';}
 function markup(){var s=v(),x=c(),renown=fameValue(x);return '<section class="zgml-sheet" data-zg-i18n-skip data-renown="'+renown+'" style="'+renownStyle(x)+'"><header class="zgml-header">'+btn('back',t('Назад','Назад'),'‹')+'<h1>'+t('Лор','Лор')+'</h1>'+btn('menu',t('Меню персонажа','Меню персонажа'),'⋯')+'</header><nav class="zgml-tabs" aria-label="'+t('Разделы лора','Розділи лору')+'">'+[['about',t('Обо мне','Про мене')],['people',t('Люди','Люди')],['letters',t('Письма','Листи')]].map(function(a){return btn('tab',a[1],esc(a[1]),'data-tab="'+a[0]+'" aria-pressed="'+(s.tab===a[0])+'"');}).join('')+'</nav><div class="zgml-content '+(s.tab==='about'?'is-about':'')+'">'+(s.tab==='about'?about():tools()+'<div class="zgml-results">'+grid()+'</div>')+'</div></section>';}
 function render(x){if(String(current)!==String(x.id))close();current=x.id;return markup();}
 function animatePage(selector, direction) {
  var panel = document.querySelector(selector);
  if (!panel || !panel.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (panel._loreTransition) panel._loreTransition.cancel();
  panel._loreTransition = panel.animate([
   {opacity: .55, transform: 'translateX(' + (direction * 10) + 'px)'},
   {opacity: 1, transform: 'translateX(0)'}
  ], {duration: 180, easing: 'cubic-bezier(.2,.75,.25,1)'});
 }
 function refresh(onlyResults){var root=document.querySelector(onlyResults?'.zgml-results':'.zgml-sheet');if(!root||!c())return;if(onlyResults)w.ZargotaMobileSheet.updateMarkup(root,grid());else w.ZargotaMobileSheet.updateMarkup(root.parentElement,markup());}
 function close(force){closeArt(false);if(draft&&draft.saving&&!force)return;clearPathMist();var d=document.getElementById('zgml-dialog');if(d)d.remove();draft=null;if(focusBack&&focusBack.isConnected)focusBack.focus({preventScroll:true});focusBack=null;}
 function active(on){var page=document.getElementById('page-characters');on=!!on&&w.charView==='sheet'&&page&&page.classList.contains('active');document.body.classList.toggle('zg-lore-view',!!on);if(!on)close(true);}
 function dialog(heading,body,wide){clearPathMist();var d=document.getElementById('zgml-dialog');if(!d){focusBack=document.activeElement;d=document.createElement('dialog');d.id='zgml-dialog';d.setAttribute('data-zg-i18n-skip','');d.setAttribute('aria-labelledby','zgml-dialog-title');(w.ZargotaGmTable?.portal()||document.body).appendChild(d);d.addEventListener('click',function(ev){var menu=d.querySelector('.zgml-settings[open]');if(menu&&!menu.contains(ev.target))menu.open=false;if(ev.target===d){var r=d.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)close();}});d.addEventListener('cancel',function(ev){ev.preventDefault();var menu=d.querySelector('.zgml-settings[open]');if(menu){menu.open=false;menu.querySelector('summary').focus();}else close();});}d.className=wide?'zgml-wide':draft&&draft.type==='story-view'?'zgml-story-dialog':'';if(!draft||!draft.saving)d.removeAttribute('aria-busy');d.innerHTML='<header><h2 id="zgml-dialog-title">'+esc(heading)+'</h2>'+btn('close',t('Закрыть','Закрити'),'×')+'</header><div class="zgml-dialog-body">'+body+'</div>';if(draft&&draft.type==='story-view'){var actions=d.querySelector('.zgml-story-actions');if(actions)d.appendChild(actions);}settings(d);if(!d.open){if(w.ZargotaGmTable)w.ZargotaGmTable.presentDialog(d);else d.showModal();}}
 function settings(d){
  var actions=Array.from(d.querySelectorAll('[data-zgml=person-note]:not(.zgml-note-pencil),[data-zgml=edit-person],[data-zgml=remove-person],[data-zgml=edit-record],[data-zgml=remove-record],[data-zgml=edit-path],[data-zgml=prepare-paths],[data-zgml=offer-paths],[data-zgml=hide-paths]'));
  if(!actions.length)return;
  var menu=document.createElement('details');menu.className='zgml-settings';
  menu.innerHTML='<summary aria-label="'+t('Настройки','Налаштування')+'" title="'+t('Настройки','Налаштування')+'">'+w.ZargotaMobileSheet.settingsIcon()+'</summary><div class="zgml-settings-content"></div>';
  var originals=new Set();actions.forEach(function(action){var parent=action.closest('details');if(parent)originals.add(parent);menu.lastElementChild.appendChild(action);});
  originals.forEach(function(el){el.remove();});d.querySelector('header').insertBefore(menu,d.querySelector('header [data-zgml=close]'));
 }
 function field(name,label,value,area){return '<label>'+esc(label)+(area?'<textarea name="'+name+'" rows="4">'+esc(value)+'</textarea>':'<input name="'+name+'" value="'+esc(value)+'" maxlength="200">')+'</label>';}
 function form(heading,body){dialog(heading,'<form id="zgml-form"><div class="zgml-form-fields">'+body+'</div><footer><p class="zgml-save-error" role="alert"></p>'+btn('close',t('Отмена','Скасувати'))+'<button type="submit">'+t('Сохранить','Зберегти')+'</button></footer></form>');}
 function group(label, fields) {
  return '<fieldset><legend>' + esc(label) + '</legend>' + fields + '</fieldset>';
 }
 function upload() {
  return '<div class="zgml-upload-preview">' + uploadPreview() + '</div>' +
   '<label class="zgml-upload"><span>' + icon('plus') + t('Выбрать изображение','Вибрати зображення') +
   '</span><input type="file" data-zgml-upload accept="image/png,image/jpeg,image/webp"><small data-upload-state aria-live="polite"></small></label>';
 }
 function uploadPreview(){return draft&&safeImage(draft.image)?image(draft.image)+btn('remove-image',t('Убрать изображение','Прибрати зображення')):'';}
 function refreshUpload(){var preview=document.querySelector('.zgml-upload-preview');if(preview)preview.innerHTML=uploadPreview();}
 function canMaster(){var p=w.ZargotaPersistentCharacters;if(!p||!p.usesCharacter(current))return true;var s=p.status();return s.account&&s.account.role==='admin';}
 function editPerson(id, addRelative) {
  var person = people().find(function(item){return String(item.id) === String(id);}) || {};
  var isRelative=addRelative||family(c()).includes(person);
  var parents = [['root', title(c().name)]].concat(family(c())
   .filter(function(item){return String(item.id) !== String(id);})
   .map(function(item){return [item.id, localized(item,'name') || '—'];}));
  draft = {type:'person', relative:isRelative, key:id, locale:t('ru','uk'), shown:{}, image:person.portrait || person.image || ''};
  ['name','relation','region','lastKnownPlace','knownInfo','note'].forEach(function(k){draft.shown[k]=localized(person,k);});
  var identity = field('name', t('Имя','Ім’я'), draft.shown.name) +
   field('relation', t('Кто этот человек','Хто ця людина'), draft.shown.relation) + upload();
  var connection = '<div class="zgml-pair">' + field('region', t('Регион','Регіон'), draft.shown.region) +
   (canMaster()?select('relationshipLevel', t('Отношения','Стосунки'), levels(), person.relationshipLevel || ''):'') + '</div>' +
   (isRelative?select('parentId', t('Связан с','Пов’язаний із'), parents, person.parentId || 'root'):'');
  connection+=field('lastKnownPlace',t('Последнее известное место','Останнє відоме місце'),draft.shown.lastKnownPlace);
  var notes = field('knownInfo', t('Что мне известно','Що мені відомо'), draft.shown.knownInfo, true) +
   field('note', t('Мои заметки','Мої нотатки'), draft.shown.note, true);
  form(person.id ? t('Изменить знакомство','Змінити знайомство') : (isRelative?t('Новый родственник','Новий родич'):t('Новое знакомство','Нове знайомство')),
   group(t('Человек','Людина'), identity) + group(t('Связи','Зв’язки'), connection) + group(t('Записи','Записи'), notes));
 }
 function rememberTree(){var el=document.querySelector('.zgml-tree-scroll');if(el){var state=v().tree||(v().tree={scale:1});state.left=el.scrollLeft;state.top=el.scrollTop;}}
 function showPerson(id,fromTree){
  var p=people().find(function(x){return String(x.id)===String(id);});if(!p)return;
  var back=fromTree||(draft&&draft.key===id&&draft.fromTree);if(fromTree)rememberTree();draft={type:'person-detail',key:id,fromTree:back};
  var note=localized(p,'note'),place=localized(p,'lastKnownPlace');
  dialog(localized(p,'name')||t('Знакомство','Знайомство'),(back?btn('tree-return',t('К древу связей','До дерева зв’язків'),'‹ '+t('К связям','До зв’язків'),'class="zgml-return-tree"'):'')+
   '<div class="zgml-person-detail zgml-person-a" data-life="'+lifeStatus(p)+'"><div class="zgml-detail-portrait">'+portrait(p,'detail')+'</div>'+
   (localized(p,'relation')?'<p class="zgml-person-relation">'+esc(localized(p,'relation'))+'</p>':'')+
   '<p class="zgml-person-location">'+icon('pin')+'<span><small>'+t('Последнее известное место','Останнє відоме місце')+'</small>'+esc(place||t('Неизвестно','Невідомо'))+'</span></p>'+
   '<div class="zgml-relationship-row"><span>'+t('Отношения','Стосунки')+'</span>'+relationshipBadge(p,canMaster())+'</div><div class="zgml-relationship-picker" hidden></div><p class="zgml-relationship-error" role="status"></p>'+
   (localized(p,'knownInfo')?'<section class="zgml-person-known"><h3>'+t('Известно','Відомо')+'</h3>'+paragraphs(localized(p,'knownInfo'))+'</section>':'')+
   '<div class="zgml-person-note'+(!note?' is-empty':'')+'">'+btn('person-note',t('Редактировать личную заметку','Редагувати особисту нотатку'),icon('pen'),'class="zgml-note-pencil"')+(note?paragraphs(note):'')+'</div></div>'+
   '<details><summary>'+t('Управление контактом','Керування контактом')+'</summary>'+btn('edit-person',t('Редактировать','Редагувати'))+btn('remove-person',t('Удалить связь','Видалити зв’язок'))+'</details>');
  var d=document.getElementById('zgml-dialog');d.classList.add('zgml-contact-dialog');if(w.ZargotaGmTable?.isOpen()||w.matchMedia('(min-width:900px)').matches)d.classList.add('is-desktop-contact');
  // Existing life-state controls remain available in the settings menu.
  var menu=d.querySelector('.zgml-settings-content');if(menu){menu.insertAdjacentHTML('beforeend',btn('life-picker',t('Изменить статус','Змінити статус'),lifeBadge(p)+' ⌄','class="zgml-life-open" aria-expanded="false"')+'<p class="zgml-life-error" role="alert"></p><div class="zgml-life-options" hidden></div>');}
 }
 function showRelationshipPicker(){if(!canMaster()||draft?.type!=='person-detail')return;var p=people().find(function(x){return String(x.id)===String(draft.key);}),box=document.querySelector('.zgml-relationship-picker');if(!p||!box)return;box.hidden=!box.hidden;var dialog=box.closest('#zgml-dialog');dialog.classList.toggle('is-choosing-relationship',!box.hidden);dialog.querySelector('[data-zgml=relationship]').setAttribute('aria-expanded',String(!box.hidden));if(!box.hidden)dialog.querySelector('.zgml-dialog-body').scrollTop=0;var choices=levels(),order=['','neutral','wary','warm','distrust','trust','dislike','friendship','hostile','close','hate','kinship'];box.innerHTML=order.map(function(key){return choices.find(function(a){return a[0]===key;});}).map(function(a){return btn('relationship-set',a[1],esc(a[1]),'data-level="'+a[0]+'" style="--relation-color:'+relationshipColor(a[0])+'" aria-pressed="'+((p.relationshipLevel||'')===a[0])+'"');}).join('');}
 async function saveRelationship(key){if(!canMaster()||draft?.type!=='person-detail'||draft.saving||!levels().some(function(a){return a[0]===key;}))return;var d=draft,p=people().find(function(x){return String(x.id)===String(d.key);});if(!p)return;var old=p.relationshipLevel;d.saving=true;p.relationshipLevel=key;try{await persist();d.saving=false;showPerson(d.key,d.fromTree);}catch(_){if(old===undefined)delete p.relationshipLevel;else p.relationshipLevel=old;d.saving=false;var error=document.querySelector('.zgml-relationship-error');if(error)error.textContent=t('Не удалось сохранить отношения. Повторите.','Не вдалося зберегти стосунки. Повторіть.');}}
 function showLifePicker(){if(!draft||draft.type!=='person-detail'||draft.saving)return;var p=people().find(function(x){return String(x.id)===String(draft.key);}),box=document.querySelector('.zgml-life-options');if(!p||!box)return;box.hidden=!box.hidden;document.querySelector('.zgml-life-open').setAttribute('aria-expanded',String(!box.hidden));box.innerHTML=lifeStates().map(function(s){return btn('life-set',s[1],esc(s[1]),'data-life="'+s[0]+'" aria-pressed="'+(lifeStatus(p)===s[0])+'"');}).join('');}
 async function saveLifeStatus(value){var d=draft,x=c();if(!d||d.type!=='person-detail'||d.saving||!lifeStates().some(function(s){return s[0]===value;}))return;var p=people().find(function(p){return String(p.id)===String(d.key);});if(!p)return;if(p.lifeStatus===value&&p.dead===(value==='dead')){showPerson(d.key,d.fromTree);return;}var charId=x.id,id=p.id,existed=Object.prototype.hasOwnProperty.call(p,'lifeStatus'),before=p.lifeStatus,hadDead=Object.prototype.hasOwnProperty.call(p,'dead'),beforeDead=p.dead,writtenDead=value==='dead';d.saving=true;p.lifeStatus=value;p.dead=writtenDead;
  var panel=document.getElementById('zgml-dialog');panel.setAttribute('aria-busy','true');panel.querySelectorAll('button').forEach(function(b){b.disabled=true;});
  var result;try{result=await w.saveChars({reason:'character-relation-status'});}catch(error){result={ok:false};}
  var live=(w.characters||[]).find(function(ch){return String(ch.id)===String(charId);}),entry=live&&people(live).find(function(p){return String(p.id)===String(id);});
  d.saving=false;
  if(!result||result.ok===false){if(entry&&entry.lifeStatus===value&&entry.dead===writtenDead){if(existed)entry.lifeStatus=before;else delete entry.lifeStatus;if(hadDead)entry.dead=beforeDead;else delete entry.dead;}if(String(current)===String(charId))refresh();if(draft===d){showPerson(d.key,d.fromTree);document.querySelector('.zgml-life-error').textContent=t('Не удалось сохранить. Попробуйте ещё раз.','Не вдалося зберегти. Спробуйте ще раз.');}return;}
  if(String(current)===String(charId))refresh();if(draft===d){showPerson(d.key,d.fromTree);document.getElementById('zgml-dialog').removeAttribute('aria-busy');}
 }
 function tree(reset){rememberTree();var state=v().tree||(v().tree={scale:1}),all=family(c()),seen=new Set();if(reset)state={scale:1};v().tree=state;
  function node(p){var id=String(p.id);seen.add(id);var children=all.filter(function(x){return String(x.parentId||'root')===id&&!seen.has(String(x.id));});return '<li>'+btn('person',localized(p,'name')||'—',portrait(p,'thumb')+'<strong>'+esc(localized(p,'name')||'—')+'</strong><small>'+esc(localized(p,'relation'))+'</small>'+lifeBadge(p),'data-key="'+esc(id)+'" data-life="'+lifeStatus(p)+'"')+(children.length?'<ul>'+children.map(node).join('')+'</ul>':'')+'</li>';}
  var roots=all.filter(function(p){return !p.parentId||p.parentId==='root'||!all.some(function(x){return String(x.id)===String(p.parentId);});}),branches=roots.map(node).join('');all.forEach(function(p){if(!seen.has(String(p.id)))branches+=node(p);});draft={type:'tree'};
  dialog(t('Древо связей','Дерево зв’язків'),'<div class="zgml-tree-tools">'+(canMaster()?btn('relative-add',t('Добавить родственника','Додати родича'),icon('plus')):'')+btn('tree-out',t('Уменьшить древо','Зменшити дерево'),'−')+btn('tree-center',t('К персонажу','До персонажа'),t('К персонажу','До персонажа'))+btn('tree-in',t('Увеличить древо','Збільшити дерево'),'+')+'</div><p class="zgml-tree-hint">'+t('Перемещайте древо пальцем. Нажмите на близкого, чтобы открыть его карточку.','Переміщуйте дерево пальцем. Натисніть на близьку людину, щоб відкрити її картку.')+'</p><div class="zgml-tree-scroll" tabindex="0" aria-label="'+t('Древо связей. Можно перемещать и увеличивать.','Дерево зв’язків. Можна переміщувати та збільшувати.')+'"><div class="zgml-tree" style="zoom:'+state.scale+'"><div class="zgml-tree-root">'+portrait(c(),'thumb')+'<strong>'+esc(title(c().name))+'</strong></div>'+(branches?'<ul>'+branches+'</ul>':'<p>'+t('Здесь появятся члены семьи.','Тут з’являться члени родини.')+'</p>')+'</div></div>',true);
  var viewport=document.querySelector('.zgml-tree-scroll');viewport.scrollLeft=state.left==null?(viewport.scrollWidth-viewport.clientWidth)/2:state.left;viewport.scrollTop=state.top||0;bindTreePan(viewport);updateTreeZoomButtons();
 }
 function updateTreeZoomButtons(){var state=v().tree;document.querySelector('[data-zgml=tree-out]').disabled=state.scale<=.65;document.querySelector('[data-zgml=tree-in]').disabled=state.scale>=1.5;}
 function zoomTree(delta){var viewport=document.querySelector('.zgml-tree-scroll'),canvas=viewport&&viewport.querySelector('.zgml-tree');if(!canvas)return;var state=v().tree,old=state.scale,next=Math.max(.65,Math.min(1.5,Math.round((old+delta)*100)/100)),cx=(viewport.scrollLeft+viewport.clientWidth/2)/old,cy=(viewport.scrollTop+viewport.clientHeight/2)/old;state.scale=next;canvas.style.zoom=next;viewport.scrollLeft=cx*next-viewport.clientWidth/2;viewport.scrollTop=cy*next-viewport.clientHeight/2;rememberTree();updateTreeZoomButtons();}
 function bindTreePan(viewport){var drag=null,suppressClick=false;viewport.addEventListener('pointerdown',function(e){if(e.button!==0||e.isPrimary===false)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop,moved:false};});viewport.addEventListener('pointermove',function(e){if(!drag||drag.id!==e.pointerId)return;var dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.hypot(dx,dy)<6)return;if(!drag.moved){drag.moved=true;viewport.setPointerCapture(e.pointerId);viewport.classList.add('is-dragging');}e.preventDefault();viewport.scrollLeft=drag.left-dx;viewport.scrollTop=drag.top-dy;});function finish(e){if(!drag||e.pointerId!==drag.id)return;if(drag.moved)suppressClick=true;drag=null;viewport.classList.remove('is-dragging');rememberTree();setTimeout(function(){suppressClick=false;},0);}viewport.addEventListener('pointerup',finish);viewport.addEventListener('pointercancel',finish);viewport.addEventListener('click',function(e){if(suppressClick){e.preventDefault();e.stopPropagation();}},true);viewport.addEventListener('scroll',rememberTree,{passive:true});}
 function recordByKey(key){return records().find(function(r){return r.key===String(key);});}
 document.addEventListener('dragstart',function(ev){
  var card=ev.target.closest('.zg-gm-sheet-host .zgml-record[draggable="true"]');
  if(!card)return;
  var r=recordByKey(card.dataset.key);if(!r){ev.preventDefault();return;}
  var doc=structuredClone(r.entry),label=doc.title||kindName(kind(doc));
  ['id','journalId','createdAt','updatedAt','updatedBy','grantTemplateId','deletedAt'].forEach(function(k){delete doc[k];});
  w.ZargotaTableObjects.beginSheetDrag(ev,current,null,{_special:'document',label:label,labelUk:doc.titleUk,
   document:doc,iconPath:card.querySelector('img')?.getAttribute('src')||art+'notes.webp'},{unit:'manual',duration:0});
 });
 function canRemoveRecord(r){return r&&(r.entry.updatedBy!=='gm'||canMaster());}
 function confirmRecord(key){
  var record=recordByKey(key);if(!canRemoveRecord(record))return;
  draft={type:'remove-record',key:key};
  dialog(t('Удалить запись?','Видалити запис?'),'<p>'+esc(localized(record.entry,'title')||kindName(kind(record.entry)))+'</p>'+btn('close',t('Отмена','Скасувати'))+btn('confirm-delete',t('Удалить','Видалити')));
 }
 document.addEventListener('contextmenu',function(event){
  if(!c()||v().tab!=='letters'||!event.target.closest('.zgml-results'))return;
  event.preventDefault();event.stopPropagation();
  var card=event.target.closest('[data-zgml="record"]');
  if(card){confirmRecord(card.dataset.key);return;}
  var removable=list().filter(canRemoveRecord);if(!removable.length)return;
  draft={type:'select-record'};
  dialog(t('Какую запись удалить?','Який запис видалити?'),removable.map(function(r){
   var name=localized(r.entry,'title')||kindName(kind(r.entry));
   return btn('choose-remove-record',name,esc(name),'data-key="'+esc(r.key)+'"');
  }).join(''));
 });
 function editRecord(key){var r=recordByKey(key),x=r?r.entry:{};if(x.updatedBy==='gm'&&!canMaster())return;draft={type:'record',key:key,field:r&&r.field,image:safeImage(x.image||x.art||x.cover)};form(r?t('Изменить запись','Змінити запис'):t('Новая запись','Новий запис'),(r&&r.field?'':field('title',t('Заголовок','Заголовок'),x.title)+select('kind',t('Тип','Тип'),(['note','letter','place','image'].concat(x.kind&&['note','letter','place','image'].indexOf(x.kind)<0?[x.kind]:[])).map(function(k){return [k,kindName(k)];}),x.kind||'note')+upload())+field('text',t('Текст','Текст'),x.text,true));}
 function recordMarkup(x){if(isFolded(x))return foldedDocument(x);var src=safeImage(x.image||x.art||x.cover);return (src?btn('zoom',t('Открыть изображение','Відкрити зображення'),image(src),'class="zgml-entry-image" data-image="'+esc(src)+'"'):'<div class="zgml-paper-symbol">'+(kind(x)==='letter'?'<span class="zgml-letter-seal" aria-hidden="true"></span>':image(art+(kind(x)==='note'?'handwritten-note-v1.webp':'notes.webp')))+'</div>')+'<article class="zgml-document paper-'+(['dark','gray'].includes(x.paper)?x.paper:'parchment')+' kind-'+kind(x)+'">'+(x.sender?'<small>'+esc(x.sender)+'</small>':'')+'<p class="zgml-entry-text">'+esc(localized(x,'text'))+'</p></article>';}
 function isFolded(x){return ['letter','note','announcement'].includes(kind(x));}
 function paperText(entry,field){
  var uk=t('ru','uk')==='uk',preferred=entry[uk?field+'Uk':field],fallback=entry[uk?field:field+'Uk'];
  return title(String(preferred||'').trim()||String(fallback||'').trim());
 }
 function foldedDocument(x){
  var src=safeImage(x.image||x.art||x.cover),paper=['dark','gray'].includes(x.paper)?x.paper:'parchment';
  var attachment=src?btn('zoom',t('Открыть изображение','Відкрити зображення'),image(src),'class="zgml-entry-image" data-image="'+esc(src)+'"'):'';
  var type=kind(x),heading=paperText(x,'title')||kindName(type),body=paperText(x,'text');
  var poster=type==='announcement'&&src,signature=x.sender?'<footer>'+esc(x.sender)+'</footer>':'';
  var writing=poster?'<img class="zgml-poster-art" src="'+esc(src)+'" alt="'+esc(heading)+'">'+(body||signature?'<div class="zgml-poster-caption"><p>'+esc(body)+'</p>'+signature+'</div>':''):'<h3>'+esc(heading)+'</h3>'+attachment+'<p>'+esc(body||t('В документе пока нет текста.','У документі поки немає тексту.'))+'</p>'+signature;
  var parcel=type==='letter'?'<span class="zgml-sealed-envelope">'+'<i class="zgml-inner-pocket"></i><i class="zgml-folded-insert"></i>'+image(art+'bare-envelope.webp','zgml-envelope-base')+image(art+'bare-envelope.webp','zgml-envelope-lid')+
   '<i class="zgml-linen-wrap"></i>'+

   ['left','right','chip'].map(piece=>image(art+'raven-wax.webp','zgml-wax '+piece)).join('')+'</span>':image(art+(kind(x)==='note'?'handwritten-note-v1.webp':'notes.webp'));
  return '<div class="zgml-note-stage kind-'+type+'"><article class="zgml-note-leaf paper-'+paper+(poster?' zgml-poster':'')+'"><div class="zgml-note-writing">'+writing+'</div></article><div class="zgml-note-parcel" aria-hidden="true">'+parcel+'</div></div>';
 }
 function showMapImage(entry,src){
  var title=localized(entry,'title')||t('Карта','Карта');
  var surface='<span class="zgml-map-surface">'+image(src)+'</span>';
  var folds=['left','right'].map(function(side){return '<span aria-hidden="true" class="zgml-map-wing wing-'+side+'">'+surface+'</span>';}).join('');
  dialog(title,'<div class="zgml-map-stage"><div class="zgml-map-paper"><div class="zgml-map-fold">'+surface+folds+'</div></div></div>',true);
  var viewer=document.getElementById('zgml-dialog');
  viewer.classList.add('zgml-map-viewer');
  viewer.querySelector('header').insertAdjacentHTML('afterbegin',btn('return-record',t('Описание карты','Опис карти'),'ⓘ'));
  var stage=viewer.querySelector('.zgml-map-stage'), paper=stage.firstElementChild;
  var points=new Map(),scale=1,x=0,y=0;
  function gesture(){
   var [a,b]=points.values();return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}:{x:a.x,y:a.y,d:0};
  }
  function move(previous,next,factor){
   var rect=stage.getBoundingClientRect(),cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
   var newScale=Math.max(1,Math.min(5,scale*factor)),ratio=newScale/scale;
   var limitX=Math.max(0,(paper.offsetWidth*newScale-rect.width)/2),limitY=Math.max(0,(paper.offsetHeight*newScale-rect.height)/2);
   x=Math.max(-limitX,Math.min(limitX,next.x-cx-(previous.x-cx-x)*ratio));
   y=Math.max(-limitY,Math.min(limitY,next.y-cy-(previous.y-cy-y)*ratio));
   scale=newScale;paper.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')';
  }
  stage.onpointerdown=function(e){
   if(e.button!==0||points.size>=2)return;
   stage.setPointerCapture(e.pointerId);points.set(e.pointerId,{x:e.clientX,y:e.clientY});
  };
  stage.onpointermove=function(e){
   if(!points.has(e.pointerId))return;
   var previous=gesture();points.set(e.pointerId,{x:e.clientX,y:e.clientY});
   var next=gesture();move(previous,next,previous.d?next.d/previous.d:1);
  };
  stage.onlostpointercapture=stage.onpointerup=stage.onpointercancel=function(e){points.delete(e.pointerId);};
  stage.onwheel=function(e){e.preventDefault();var at={x:e.clientX,y:e.clientY};move(at,at,Math.exp(-e.deltaY*.002));};
  stage.onkeydown=function(e){if(['+','=','-'].includes(e.key)){e.preventDefault();var r=stage.getBoundingClientRect(),at={x:r.left+r.width/2,y:r.top+r.height/2};move(at,at,e.key==='-'?.8:1.25);}};
  stage.tabIndex=0;
 }
 function showRecord(key,details){var r=recordByKey(key);if(!r)return;try{w.ZargotaSound?.[kind(r.entry)==='letter'?'letterOpened':'playerDeliveryReceived']?.();}catch(_){}var x=r.entry,src=safeImage(x.image||x.art||x.cover);try{localStorage.setItem('zg-lore-read:'+current+':'+x.journalId,String(x.updatedAt||x.createdAt||1));}catch(e){}refresh(true);draft={type:'record-detail',key:key};if(kind(x)==='place'&&src&&!details){showMapImage(x,src);return;}dialog(localized(x,'title')||kindName(kind(x)),recordMarkup(x)+((x.updatedBy!=='gm'||canMaster())?'<details><summary>'+t('Действия','Дії')+'</summary>'+btn('edit-record',t('Редактировать','Редагувати'))+btn('remove-record',t('Удалить','Видалити'))+'</details>':''));var opened=document.getElementById('zgml-dialog');if(opened){if(isFolded(x))opened.classList.add('zgml-folded-reader');opened.classList.add('zgml-opening',kind(x)==='letter'?'zgml-opening-letter':kind(x)==='place'?'zgml-opening-map':'zgml-opening-note');}}
 function offeredPaths(p){return Array.isArray(p.offers)?p.offers:[];}
 function mistTitle(){return t('Пути в тумане','Шляхи в тумані');}
 function pathDraftKey(){return 'zg-lore-path-drafts-v1:'+current;}
 function readPathDrafts(){
  var raw=localStorage.getItem(pathDraftKey());
  return raw===null?offeredPaths(c().narrativePath||{}):JSON.parse(raw);
 }
 function optionFields(option){
  return '<fieldset class="zgml-option-fields"><legend>'+t('Возможный путь','Можливий шлях')+'</legend>'+
   field('optionTitle',t('Название','Назва'),option.title)+field('optionDescription',t('Что ждёт героя','Що чекає на героя'),option.description,true)+
   '<label>'+t('Изображение пути (ссылка или путь к файлу)','Зображення шляху (посилання або шлях до файлу)')+
   '<input name="optionImage" value="'+esc(option.image||'')+'"></label></fieldset>';
 }
 function preparePaths(){
  var options;
  try{options=readPathDrafts();if(!Array.isArray(options))throw Error();}catch(e){showPath(t('Не удалось прочитать черновик.','Не вдалося прочитати чернетку.'));return;}
  draft={type:'path-options'};
  form(t('Подготовить пути','Підготувати шляхи'),'<p>'+t('Черновик хранится в этом браузере мастера. Оставьте название пустым, чтобы убрать вариант.','Чернетка зберігається в цьому браузері майстра. Залиште назву порожньою, щоб прибрати варіант.')+'</p>'+
   (options.length?options:[{},{}]).map(optionFields).join('')+btn('more-options',t('Добавить вариант','Додати варіант')));
 }
 var trioArt=['mist-vision-arch.webp','mist-vision-ferry.webp','mist-vision-pass.webp'];
 function pathCloud(offers,visions,presentation){
  // Unrevealed paths are visual previews only. Published offers supply their own art.
  visions=Array.isArray(visions)?visions:[];
  var count=offers.length||visions.length||3,rows=[],cards=[];
  for(var i=0;i<count;i++){
   var option=offers[i],fallback=art+(count===3?trioArt[i]:'mist-path-'+(1+i%3)+'.webp');
   if(!offers.length&&c().campaignKey==='lin-yin'&&count===3)fallback=art+'lin-in-visions-v1/0'+(i+1)+'.webp';
   if(!offers.length)fallback=w.ZargotaPathDetails?.artPath(c().campaignKey,visions[i]?.id)||fallback;
   var label=option?localized(option,'title'):t('Неизвестный путь','Невідомий шлях')+' '+(i+1);
   var picture=image(safeImage(option?.image)||(!offers.length&&safeImage(visions[i]?.image))||fallback,'zgml-vision-photo',' data-fallback="'+fallback+'"');
   cards.push(btn('focus-path',label,'<span class="zgml-vision-art">'+picture+'</span>'+
    (option?'<span class="zgml-vision-label">'+esc(label)+'</span>':''),
    'class="zgml-vision" data-index="'+i+'" aria-pressed="false"'));
   if(cards.length===2||(i===0&&count%2===1)||i===count-1){
    rows.push('<div class="zgml-path-row">'+cards.join('')+'</div>');cards=[];
   }
  }
  return '<section class="zgml-path-stage"'+(presentation==='crossroads'?' data-layout="crossroads"':'')+'><div class="zgml-path-land" aria-hidden="true">'+
   '<img class="zgml-road-painting" src="'+art+'mist-crossroads.webp" width="941" height="1672" alt=""><div class="zgml-path-horizon"></div></div>'+
   '<canvas class="zgml-ground-mist" aria-hidden="true"></canvas><div class="zgml-path-gallery" data-count="'+count+'" data-locked="'+!offers.length+'">'+rows.join('')+
   '</div><div class="zgml-path-crossroads"><div class="zgml-path-inspect" hidden>'+
   btn('preview-choice',t('Рассмотреть путь','Роздивитися шлях'))+'</div></div></section>';
 }
 function bindPathCloud(gallery,offers){
  var buttons=Array.from(gallery.querySelectorAll('.zgml-vision')),pinned=null;
  var stage=gallery.parentElement,horizon=stage.querySelector('.zgml-path-horizon');
  var inspect=gallery.parentElement.querySelector('.zgml-path-inspect');
  gallery.addEventListener('click',function(event){
   var button=event.target.closest('.zgml-vision');if(!button)return;
   pinned=pinned===button?null:button;
   gallery.classList.toggle('has-selection',!!pinned);
   var echo=pinned&&horizon.querySelector('[data-index="'+pinned.dataset.index+'"]');
   if(pinned&&!echo){
    echo=pinned.querySelector('img').cloneNode();
    echo.className='zgml-horizon-photo';
    echo.dataset.index=pinned.dataset.index;
    horizon.appendChild(echo);
    echo.getBoundingClientRect();
   }
   for(var layer of horizon.children)layer.classList.toggle('is-visible',layer===echo);
   var side=pinned?(Number(pinned.dataset.index)%3-1):0;
   stage.style.setProperty('--road-pan',side*1.1+'%');
   stage.style.setProperty('--road-zoom',pinned?'1.035':'1');
   buttons.forEach(function(item){item.setAttribute('aria-pressed',String(item===pinned));});
   for(var row of gallery.children)row.classList.toggle('is-expanded',!!pinned&&row.contains(pinned));
   inspect.hidden=!pinned||!offers.length;
   if(pinned)inspect.firstElementChild.dataset.index=pinned.dataset.index;
  });
  gallery.addEventListener('error',function(event){
   var photo=event.target;
   if(photo.dataset.fallback&&photo.getAttribute('src')!==photo.dataset.fallback)photo.src=photo.dataset.fallback;
  },true);
 }
 function enterCrossroads(panel,origin){
  if(!origin||!origin.width||!panel.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  var stage=panel.querySelector('.zgml-path-stage'),painting=stage.querySelector('.zgml-road-painting');
  var aperture=panel.querySelector('.zgml-dialog-body');
  var area=aperture.getBoundingClientRect(),end=painting.getBoundingClientRect();
  if(!end.width||!end.height||!area.height)return;
  var scale=Math.max(origin.width/end.width,origin.height/end.height);
  // Match the banner's cover crop and its 76% vertical focal point.
  var x=origin.left+(origin.width-end.width*scale)/2-end.left;
  var y=origin.top+(origin.height-end.height*scale)*.76-end.top;
  var travel={duration:1200,easing:'cubic-bezier(.31,.04,.17,1)'};
  // Expand a soft aperture from the pressed card. The permanent landscape
  // feather stays on the stage, so finishing the reveal cannot expose an edge.
  var initialWidth=origin.width*1.36,initialHeight=origin.height*1.52;
  var left=origin.left-area.left+(origin.width-initialWidth)/2;
  var top=origin.top-area.top+(origin.height-initialHeight)/2;
  aperture.style.maskImage='radial-gradient(ellipse closest-side,#000 38%,rgba(0,0,0,.8) 58%,rgba(0,0,0,.3) 78%,transparent 100%)';
  aperture.style.maskRepeat='no-repeat';
  var reveal=aperture.animate([
   {maskPosition:left+'px '+top+'px',maskSize:initialWidth+'px '+initialHeight+'px'},
   {maskPosition:-area.width*1.7+'px '+(-area.height*1.7)+'px',maskSize:area.width*4.4+'px '+area.height*4.4+'px'}
  ],travel);
  reveal.onfinish=reveal.oncancel=function(){aperture.style.removeProperty('mask-image');aperture.style.removeProperty('mask-repeat');};
  painting.animate([{transform:'translate('+x+'px,'+y+'px) scale('+scale+')'},{transform:'none'}],travel);
  panel.animate([{backgroundColor:'rgba(6,6,6,0)'},{backgroundColor:getComputedStyle(panel).backgroundColor}],travel);
  panel.querySelector('header').animate([{opacity:0},{opacity:1}],{delay:610,duration:460,fill:'backwards'});
  stage.querySelectorAll('.zgml-vision-art').forEach(function(vision,i){
   vision.animate([{opacity:0,transform:'translateY(16px) scale(.94)'},{opacity:.94,transform:'none'}],
    {delay:460+Math.min(i,3)*120,duration:710,fill:'backwards',easing:'ease-out'});
  });
 }
 function showPath(message,origin){
  var p=c().narrativePath||{},offers=offeredPaths(p),master=canMaster();
  draft={type:'path-view'};
  var body=p.title||p.description||p.development?'<section class="zgml-current-path">'+(p.title?'<h3>'+esc(p.title)+'</h3>':'')+paragraphs(p.description)+(p.development?'<h3>'+t('Особенности и развитие','Особливості та розвиток')+'</h3>'+paragraphs(p.development):'')+'</section>':'';
  var displayCloud=offers.length||!p.title;
  if(displayCloud)body=pathCloud(offers,p.visions,p.presentation||(p.visions?.length?'crossroads':''))+body;
  if(master){
   body+=btn('edit-path',t('Настроить путь','Налаштувати шлях'))+btn('prepare-paths',t('Подготовить пути','Підготувати шляхи'));
   try{var saved=readPathDrafts();if(saved.length&&JSON.stringify(saved)!==JSON.stringify(offers))body+=btn('offer-paths',t('Открыть игроку варианты','Відкрити гравцеві варіанти'));}catch(e){}
   if(offers.length)body+=btn('hide-paths',t('Закрыть выбор','Закрити вибір'));
  }
  dialog(displayCloud?mistTitle():t('Путь персонажа','Шлях персонажа'),body+'<p class="zgml-save-error" role="alert">'+esc(message||'')+'</p>');
  if(displayCloud){
   var panel=document.getElementById('zgml-dialog');
   panel.classList.add('zgml-path-overlay');
   if(p.presentation==='crossroads'||p.visions?.length)panel.classList.add('zgml-crossroads-overlay');
   if(!offers.length){
    var status=document.createElement('small');
    status.className='zgml-path-status';
    status.textContent=t('Выбор пока закрыт','Вибір поки закритий');
    panel.querySelector('h2').appendChild(status);
   }
   var customPreview=!offers.length&&w.ZargotaPathDetails?.mount(panel.querySelector('.zgml-path-stage'),p.visions);
   if(!customPreview)bindPathCloud(panel.querySelector('.zgml-path-gallery'),offers);
   stopPathMist=w.ZargotaPathMist?.mount(panel.querySelector('.zgml-ground-mist'));
   enterCrossroads(panel,origin);
  }
 }
 async function savePath(next){
  var hero=c(),old=hero.narrativePath,session=draft;
  if(!session||session.saving)return;
  session.saving=true;
  var dialogEl=document.getElementById('zgml-dialog');dialogEl.setAttribute('aria-busy','true');
  hero.narrativePath=next;
  try{await persist();}catch(e){
   if(hero.narrativePath===next){if(old===undefined)delete hero.narrativePath;else hero.narrativePath=old;}
   if(draft===session)showPath(t('Не удалось сохранить путь. Повторите попытку.','Не вдалося зберегти шлях. Спробуйте ще раз.'));
   refresh();return;
  }
  if(draft===session)showPath();
 }
 async function persist(){var result=await w.saveChars({reason:'character-mobile-lore'});if(result&&result.ok===false)throw Error('save');refresh();}
 document.addEventListener('click',function(ev){var b=ev.target.closest('[data-zgml]');if(!b||!c())return;var a=b.dataset.zgml,s=v(),key=b.dataset.key;
  if(a==='portrait')showArt();else if(a==='art-close')closeArt(true);else if(a==='close')close();else if(a==='back')w.zgCharBack();else if(a==='menu')w.ZargotaMobileSheet.openMenu();
  else if(a==='tab'){
   if(s.tab===b.dataset.tab)return;
   var tabs=['about','people','letters'], direction=Math.sign(tabs.indexOf(b.dataset.tab)-tabs.indexOf(s.tab));
   close();s.tab=b.dataset.tab;s.page=0;refresh();animatePage('.zgml-content',direction);
  }
  else if(a==='reset-filters'){s.query='';s.region='';s.relation='';s.kind='';s.page=0;refresh();}
  else if(a==='remove-image'&&draft){draft.image='';draft.imageRemoved=true;draft.uploadToken={};draft.loading=false;var file=document.querySelector('[data-zgml-upload]');if(file){file.value='';file.nextElementSibling.textContent='';}refreshUpload();}
  else if(a==='return-record'&&draft)showRecord(draft.key,true);
  else if(a==='filters')filterDialog();
  else if(a==='filter-choice'&&draft?.type==='filters'){
   s[b.dataset.filter]=b.dataset.value;s.page=0;
   b.closest('fieldset').querySelectorAll('[data-filter]').forEach(function(option){option.setAttribute('aria-pressed',String(option===b));});
   refresh(true);
   var trigger=document.querySelector('.zgml-tools [data-zgml=filters]');
   if(trigger)trigger.classList.toggle('is-filtered',!!(s.tab==='people'?(s.region||s.relation):s.kind));
  }else if(a==='prev'||a==='next'){s.page=Math.max(0,s.page+(a==='next'?1:-1));refresh(true);animatePage('.zgml-cards',a==='next'?1:-1);}
  else if(a==='relative-add')editPerson(null,true);else if(a==='tree'||a==='tree-return')tree();else if(a==='tree-center')tree(true);else if(a==='tree-in'||a==='tree-out')zoomTree(a==='tree-in'?.15:-.15);else if(a==='life-picker')showLifePicker();else if(a==='life-set')saveLifeStatus(b.dataset.life);else if(a==='person')showPerson(key,!!b.closest('.zgml-tree'));else if(a==='record')showRecord(key);else if(a==='add'){if(s.tab==='people')editPerson();else editRecord();}
  else if(a==='relationship')showRelationshipPicker();else if(a==='relationship-set')saveRelationship(b.dataset.level);
  else if(a==='person-note'){var p=people().find(function(p){return String(p.id)===String(draft.key);});if(p){draft={type:'person-note',key:p.id,locale:t('ru','uk')};form(t('Заметка','Нотатка')+' · '+localized(p,'name'),field('note',t('Моя заметка','Моя нотатка'),localized(p,'note'),true));}}
  else if(a==='edit-person')editPerson(draft.key);else if(a==='edit-record')editRecord(draft.key);
  else if(a==='story')showStory();
  else if(a==='biography'||a==='goal')editStory();
  else if(a==='fame'&&canMaster()){draft={type:'fame',field:'fameLevel',value:fameValue(c())};fameDialog();}
  else if((a==='fame-plus'||a==='fame-minus')&&draft&&draft.type==='fame'&&!draft.saving&&canMaster()){draft.value=Math.max(0,Math.min(10,draft.value+(a==='fame-plus'?1:-1)));fameDialog();document.querySelector('[data-zgml="'+a+'"]')?.focus({preventScroll:true});}
  else if(a==='fame-save')saveFame();
  else if(a==='prepare-paths'&&canMaster())preparePaths();
  else if(a==='more-options'&&canMaster()){b.insertAdjacentHTML('beforebegin',optionFields({}));b.previousElementSibling.querySelector('input').focus();}
  else if((a==='offer-paths'||a==='hide-paths')&&canMaster()){
   var next=Object.assign({},c().narrativePath);
   if(a==='offer-paths'){try{next.offers=readPathDrafts();}catch(e){showPath(t('Черновик недоступен','Чернетка недоступна'));return;}if(!next.offers.length)return;}
   else{
    try{if(localStorage.getItem(pathDraftKey())===null)localStorage.setItem(pathDraftKey(),JSON.stringify(offeredPaths(next)));}catch(e){showPath(t('Не удалось сохранить черновик.','Не вдалося зберегти чернетку.'));return;}
    delete next.offers;
   }
   savePath(next);
  }
  else if(a==='preview-choice'){
   var option=offeredPaths(c().narrativePath||{})[Number(b.dataset.index)];if(!option)return;
   draft={type:'path-choice',option:option};
   dialog(option.title,paragraphs(option.description)+btn('choose-path',t('Выбрать этот путь','Обрати цей шлях'))+btn('path',t('Назад','Назад')));
  }
  else if(a==='choose-path'&&draft?.type==='path-choice'){
   var p=c().narrativePath||{},option=draft.option;
   if(!offeredPaths(p).includes(option)){showPath();return;}
   var next=Object.assign({},p,{title:option.title,description:option.description,development:''});delete next.offers;
   savePath(next);
  }
  else if(a==='path')showPath(null,b.matches('.zgml-path')?b.getBoundingClientRect():null);else if(a==='edit-path'&&canMaster()){var p=c().narrativePath||{};draft={type:'path'};form(t('Путь персонажа','Шлях персонажа'),field('title',t('Название пути','Назва шляху'),p.title)+field('description',t('История пути','Історія шляху'),p.description,true)+field('development',t('Особенности, условия и развитие','Особливості, умови та розвиток'),p.development,true));}
  else if(a==='choose-remove-record')confirmRecord(key);
  else if(a==='remove-record')confirmRecord(draft.key);
  else if(a==='remove-person'){draft={type:a,key:draft.key};dialog(t('Удаление','Видалення'),'<p>'+t('Удалить эту запись?','Видалити цей запис?')+'</p>'+btn('close',t('Отмена','Скасувати'))+btn('confirm-delete',t('Удалить','Видалити')));}
  else if(a==='confirm-delete'){if(draft.type==='remove-person'){var p=people().find(function(x){return String(x.id)===String(draft.key);});var field=(c().contacts||[]).includes(p)?'contacts':'family';c()[field]=c()[field].filter(function(x){return x!==p;});(c().family||[]).forEach(function(x){if(String(x.parentId)===String(draft.key))x.parentId=p&&p.parentId||'root';});}else{var r=recordByKey(draft.key);if(r){if(r.field)c()[r.field]='';else if(r.entry.updatedBy!=='gm'||canMaster()){r.entry.deletedAt=Date.now();r.entry.updatedAt=Date.now();}else return;}}persist().then(close).catch(function(){dialog(t('Не сохранено','Не збережено'),'<p>'+t('Не удалось сохранить. Изменения остаются в памяти; попробуйте ещё раз.','Не вдалося зберегти. Зміни залишаються в пам’яті; спробуйте ще раз.')+'</p>'+btn('retry-save',t('Повторить сохранение','Повторити збереження')));});}
  else if(a==='retry-save')persist().then(close).catch(function(){});
  else if(a==='zoom'){var mapRecord=draft&&recordByKey(draft.key);if(mapRecord&&kind(mapRecord.entry)==='place'){showMapImage(mapRecord.entry,b.dataset.image);return;}dialog(t('Изображение','Зображення'),'<div class="zgml-zoom-tools">'+btn('return-record',t('К записи','До запису'),'‹ '+t('К записи','До запису'))+btn('zoom-out',t('Уменьшить','Зменшити'),'−')+btn('zoom-in',t('Увеличить','Збільшити'),'+')+'</div><div class="zgml-image-scroll">'+image(b.dataset.image)+'</div>',true);}
  else if(a==='zoom-in'||a==='zoom-out'){var img=document.querySelector('.zgml-image-scroll img'),scale=Math.max(1,Math.min(4,Number(img.dataset.scale||1)+(a==='zoom-in'?.5:-.5)));img.dataset.scale=scale;img.style.width=scale*100+'%';img.style.maxWidth='none';}
 });
 document.addEventListener('input',function(ev){if(ev.target.matches('[data-zgml-search]')){v().query=ev.target.value;v().page=0;refresh(true);}});
 document.addEventListener('change',function(ev){var el=ev.target;if(el.matches('.zgml-filters select')){v()[el.name]=el.value;v().page=0;refresh(true);}if(el.matches('[data-zgml-upload]')){
  var f=el.files[0],d=draft,msg=el.nextElementSibling;if(!d)return;
  var token={};d.uploadToken=token;d.loading=false;if(!f)return;
  if(!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>10*1024*1024){msg.textContent=t('Выберите PNG, JPG или WebP до 10 МБ.','Оберіть PNG, JPG або WebP до 10 МБ.');return;}
  d.loading=true;msg.textContent=t('Подготовка изображения…','Підготовка зображення…');
  var url=URL.createObjectURL(f),im=new Image();
  function valid(){return draft===d&&d.uploadToken===token&&el.isConnected;}
  im.onload=function(){try{
   if(!valid())return;
   var canvas=document.createElement('canvas'),ratio=Math.min(1,1200/Math.max(im.width,im.height));canvas.width=Math.max(1,Math.round(im.width*ratio));canvas.height=Math.max(1,Math.round(im.height*ratio));canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);
   var encoded=canvas.toDataURL('image/webp',.8);
   while(encoded.length>290000&&Math.max(canvas.width,canvas.height)>160){var small=document.createElement('canvas');small.width=Math.max(1,Math.round(canvas.width*.75));small.height=Math.max(1,Math.round(canvas.height*.75));small.getContext('2d').drawImage(canvas,0,0,small.width,small.height);canvas=small;encoded=canvas.toDataURL('image/webp',.7);}
   if(encoded.length>290000)throw Error('image-too-large');
   d.image=encoded;d.imageRemoved=false;refreshUpload();msg.textContent=t('Изображение готово','Зображення готове');
  }catch(error){if(valid())msg.textContent=t('Не удалось подготовить изображение. Выберите другой файл.','Не вдалося підготувати зображення. Оберіть інший файл.');}
  finally{if(d.uploadToken===token)d.loading=false;URL.revokeObjectURL(url);}};
  im.onerror=function(){if(valid()){d.loading=false;msg.textContent=t('Не удалось открыть изображение','Не вдалося відкрити зображення');}URL.revokeObjectURL(url);};im.src=url;
 }});
 document.addEventListener('submit',async function(ev){if(ev.target.id!=='zgml-form')return;ev.preventDefault();var f=ev.target,d=draft,x=c(),data=new FormData(f),get=function(k){return String(data.get(k)||'').trim();},error=f.querySelector('.zgml-save-error');if(!d||!x)return;if(d.loading){error.textContent=t('Дождитесь подготовки изображения','Зачекайте на підготовку зображення');return;}
  if(d.type==='person'){if(!get('name')){error.textContent=t('Укажите имя','Укажіть ім’я');return;}var p=people().find(function(x){return String(x.id)===String(d.key);}),parent=get('parentId'),walk=parent,visited=new Set();while(walk&&walk!=='root'){if(walk===String(d.key)||visited.has(walk)){error.textContent=t('Такая связь замкнёт дерево в круг. Выберите другого человека.','Такий зв’язок замкне дерево в коло. Оберіть іншу людину.');return;}visited.add(walk);var ancestor=people().find(function(x){return String(x.id)===walk;});walk=ancestor&&String(ancestor.parentId||'root');}if(!p){p={id:'person-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7),dir:'other'};var collection=d.relative?'family':'contacts';(x[collection]||(x[collection]=[])).push(p);d.key=p.id;v().query='';v().region='';v().relation='';v().page=Math.floor((people().length-1)/4);}['name','relation','region','lastKnownPlace','knownInfo','note'].forEach(function(k){if(get(k)!==(d.shown&&d.shown[k]))p[d.locale==='uk'?k+'Uk':k]=get(k);if(!p[k]&&get(k))p[k]=get(k);});if(d.relative)p.parentId=get('parentId');if(canMaster())p.relationshipLevel=get('relationshipLevel');p.portrait=d.image||'';if(d.imageRemoved)delete p.image;}
  else if(d.type==='person-note'){var p=people().find(function(p){return String(p.id)===String(d.key);});if(!p)return;p[d.locale==='uk'?'noteUk':'note']=get('note');}
  else if(d.type==='field')x[d.field]=get('text');
  else if(d.type==='story'){if(get('biography')!==d.biographyShown)x[d.locale==='uk'?'biographyUk':'biography']=get('biography');}
  else if(d.type==='path-options'){
   if(!canMaster())return;
   var options=Array.from(f.querySelectorAll('.zgml-option-fields'),function(row){return {title:row.querySelector('input').value.trim(),description:row.querySelector('textarea').value.trim(),image:row.querySelector('[name=optionImage]').value.trim()};}).filter(function(o){return o.title;});
   try{localStorage.setItem(pathDraftKey(),JSON.stringify(options));}catch(e){error.textContent=t('Не удалось сохранить черновик.','Не вдалося зберегти чернетку.');return;}
   showPath();return;
  }
  else if(d.type==='path'){if(!canMaster())return;x.narrativePath=Object.assign({},x.narrativePath,{title:get('title'),description:get('description'),development:get('development')});}
  else if(d.type==='record'){var r=recordByKey(d.key);if(r&&r.entry.updatedBy==='gm'&&!canMaster())return;if(d.field)x[d.field]=get('text');else{if(!get('title')){error.textContent=t('Укажите заголовок','Укажіть заголовок');return;}var entry=r&&r.entry;if(!entry){entry={journalId:'journal-lore-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7),createdAt:Date.now(),updatedBy:'local'};(x.journalEntries||(x.journalEntries=[])).push(entry);d.key=entry.journalId;v().kind='';v().page=Math.floor((x.journalEntries.filter(function(r){return r&&!r.deletedAt;}).length-1)/4);}entry.title=get('title');entry.text=get('text');entry.kind=get('kind');entry.image=d.image||'';if(d.imageRemoved){delete entry.art;delete entry.cover;}entry.updatedAt=Date.now();}}
  var submit=f.querySelector('[type=submit]');submit.disabled=true;try{await persist();close();}catch(err){error.textContent=t('Не удалось сохранить. Попробуйте ещё раз.','Не вдалося зберегти. Спробуйте ще раз.');submit.disabled=false;}
 });
 document.addEventListener('load',function(ev){var img=ev.target;if(img.matches&&img.matches('.zgml-fame-art')){fameImages[img.getAttribute('src')]=true;img.parentElement.classList.add('has-art');}},true);
 document.addEventListener('error',function(ev){var img=ev.target;if(img.matches&&img.matches('.zgml-fame-art')){fameImages[img.getAttribute('src')]=false;img.hidden=true;img.parentElement.classList.remove('has-art');}},true);
 function refreshOpenPaper(){
  var dialog=document.getElementById('zgml-dialog'),writing=dialog?.querySelector('.zgml-note-writing');
  var entry=recordByKey(draft.key)?.entry;
  if(!writing||!entry)return;
  var heading=paperText(entry,'title')||kindName(kind(entry));
  dialog.querySelector('#zgml-dialog-title').textContent=heading;
  dialog.querySelector('[data-zgml="close"]').setAttribute('aria-label',t('Закрыть','Закрити'));
  var template=document.createElement('template');
  template.innerHTML=foldedDocument(entry);
  writing.replaceChildren(...template.content.querySelector('.zgml-note-writing').childNodes);
 }
 document.addEventListener('zargota:localechange',function(){if(!c())return;refresh();if(draft&&!draft.saving){if(draft.type==='fame')fameDialog();else if(draft.type==='path-view')showPath();else if(draft.type==='record-detail')refreshOpenPaper();else if(draft.type==='tree')tree();else if(draft.type==='story-view')showStory();else if(draft.type==='person-detail')showPerson(draft.key,draft.fromTree);}var viewer=document.getElementById('zgml-art-viewer');if(viewer){w.ZargotaMobileSheet.updateMarkup(viewer,artMarkup());}});
 document.addEventListener('DOMContentLoaded',function(){var entry=w.ZG_APP_CHANGELOG?.[0];if(entry){entry.notes+=' Записки раскрываются в центре экрана со звуком бумаги. В списке людей оставлены имя, роль и крупная метка отношений; описание и разделительная линия убраны; открытая карточка на компьютере стала компактнее, выбор отношений — кнопкой без стрелки.';entry.notesUk+=' Нотатки розгортаються в центрі екрана зі звуком паперу. У списку людей залишено ім’я, роль і велику позначку стосунків; опис і розділювальну лінію прибрано; відкрита картка на комп’ютері стала компактнішою, вибір стосунків — кнопкою без стрілки.';entry.notes+=' Отрицательные и положительные отношения разделены по колонкам. Выбор отношений компактный: портрет и описание временно сворачиваются, после выбора возвращаются.';entry.notesUk+=' Негативні та позитивні стосунки розділено за колонками. Вибір стосунків компактний: портрет і опис тимчасово згортаються, після вибору повертаються.';entry.notes+=' Карточки людей: крупный портрет, последнее известное место и цветные отношения, изменяемые мастером. Пустая личная заметка свёрнута до карандаша.';entry.notesUk+=' Картки людей: великий портрет, останнє відоме місце й кольорові стосунки, які змінює майстер. Порожню особисту нотатку згорнуто до олівця.';}});
 w.ZargotaMobileLore={previewMarkup:recordMarkup,render:render,setActive:active,refresh:refresh};
})(window);
