(function(w){
 'use strict';
 function open(config={}){
  const model=w.ZargotaToyLayouts,uk=config.lang==='uk',t=(ru,ua)=>uk?ua:ru;
  const names={knight:['Рыцарь','Лицар'],wizard:['Волшебник','Чарівник'],villager:['Житель','Житель'],mother:['Жительница с ребёнком','Жителька з дитиною'],other:['Житель','Житель'],minion:['Дух','Дух'],archer:['Лучник','Лучник'],spearman:['Копейщик','Списник'],house:['Домик','Будиночок'],barricade:['Баррикада','Барикада'],haystack:['Стог сена','Стіг сіна'],ruin:['Разрушенный дом','Зруйнований дім'],decoration:['Декорация','Декорація']};
  const name=o=>(names[o.kind]||names.decoration)[uk?1:0],make=(tag,cls,text)=>{const e=document.createElement(tag);e.className=cls||'';if(text!=null)e.textContent=text;return e;};
  const beforeFocus=document.activeElement,host=config.parent||document.body,root=make('section','zg-toy-layout-editor');root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label',t('Редактор локаций игры с мамой','Редактор локацій гри з мамою'));root.tabIndex=-1;
  let saved=model.normalizeMap(config.layouts||{}),stageId=config.stageId||'meadow',layout,selected='',tool='',drag=null,closed=false,serial=Date.now(),history={},future={};
  let previewAspect=Math.max(.5,Math.min(5,config.previewAspect||model.previewAspect||w.innerWidth/Math.max(260,w.innerHeight-208)));
  const initialAspect=previewAspect;
  const defaults=id=>model.defaults(id,previewAspect);
  let cameraMode=stageId!=='finale';
  const nodes=new Map();
  const header=make('header','zg-tle-header'),title=make('strong','',t('Игра с мамой · локации','Гра з мамою · локації')),stageSelect=make('select');stageSelect.setAttribute('aria-label',t('Локация','Локація'));
  for(const stage of [...w.ZargotaToyCampaign.stages,w.ZargotaToyCampaign.finaleStage].filter(Boolean)){const option=make('option','',stage.name[uk?1:0]);option.value=stage.id;stageSelect.append(option);}header.append(title,stageSelect);
  const button=(parent,text,fn,cls='')=>{const b=make('button',cls,text);b.type='button';b.onclick=fn;parent.append(b);return b;};
  const cameraModeButton=button(header,t('Расстановка','Розташування'),()=>{cameraMode=!cameraMode;render();});
  const undo=button(header,t('Отменить','Скасувати'),()=>travel(false)),redo=button(header,t('Повторить','Повторити'),()=>travel(true));
  button(header,t('Экспорт','Експорт'),exportFile);button(header,t('Импорт','Імпорт'),()=>importInput.click());
  if(config.onTest)button(header,t('Сохранить и играть','Зберегти й грати'),()=>{if(persist()){close();config.onTest(stageId);}},'is-primary');
  button(header,t('Закрыть','Закрити'),close);
  const body=make('div','zg-tle-body'),palette=make('aside','zg-tle-palette'),center=make('div','zg-tle-center'),inspector=make('aside','zg-tle-inspector');
  const instructions=make('p','zg-tle-instructions'),board=make('div','zg-tle-board');board.tabIndex=0;board.setAttribute('aria-label',t('Поле редактора. Перетаскивай объекты; стрелки двигают выбранный объект.','Поле редактора. Перетягуй об’єкти; стрілки рухають вибраний об’єкт.'));
  board.style.aspectRatio=String(previewAspect);board.style.setProperty('--preview-aspect',String(previewAspect));
  const area=make('div','zg-tle-area');board.append(area);
  const areaMove=make('button','zg-tle-area-move',t('Переместить поле','Перемістити поле'));areaMove.type='button';areaMove.dataset.edge='move';area.append(areaMove);
  for(const edge of ['top','right','bottom','left']){const handle=make('button','zg-tle-area-handle');handle.type='button';handle.dataset.edge=edge;handle.setAttribute('aria-label',({top:t('Верхняя граница','Верхня межа'),bottom:t('Нижняя граница','Нижня межа'),left:t('Левая граница','Ліва межа'),right:t('Правая граница','Права межа')})[edge]);area.append(handle);}
  const exit=make('span','zg-tle-exit',t('Выход жителей','Вихід жителів'));board.append(exit);
  const info=make('p','zg-tle-save');info.setAttribute('role','status');
  const warning=make('p','zg-tle-warning');warning.setAttribute('role','status');
  center.append(instructions,board,warning,info);body.append(palette,center,inspector);root.append(header,body);host.append(root);
  const importInput=make('input');importInput.type='file';importInput.accept='.json,application/json';importInput.hidden=true;root.append(importInput);
  const imageInput=make('input');imageInput.type='file';imageInput.accept='image/png,image/jpeg,image/webp';imageInput.hidden=true;root.append(imageInput);
  const cameraEditor=w.ZargotaToyCameraEditor.create({host:center,aspect:previewAspect,lang:config.lang,onChange(camera){record();if(camera)layout.camera=camera;else delete layout.camera;changed();}});
  function record(){(history[stageId]||=[]).push(model.copy(layout));if(history[stageId].length>50)history[stageId].shift();future[stageId]=[];}
  function persist(patches={[stageId]:layout}){
   try{
    if(arguments.length===0&&JSON.stringify(layout)===JSON.stringify(saved[stageId]||defaults(stageId)))return true;
    const clean={};for(const [id,v] of Object.entries(patches))clean[id]=v==null?null:model.normalize(v);
    if(config.onSave)config.onSave(clean);else model.save(clean);
    for(const [id,v] of Object.entries(clean)){if(v==null)delete saved[id];else saved[id]=v;}
    info.classList.remove('is-error');info.textContent=config.onSave?t('Сохранено в эпизоде.','Збережено в епізоді.'):t('Сохранено в этой тестовой вкладке. Для переноса в эпизод используй экспорт и импорт.','Збережено в цій тестовій вкладці. Для перенесення в епізод скористайся експортом та імпортом.');return true;
   }catch{info.classList.add('is-error');info.textContent=t('Не удалось сохранить. Изменения остаются открытыми; экспортируй файл, чтобы их не потерять.','Не вдалося зберегти. Зміни залишаються відкритими; експортуй файл, щоб їх не втратити.');return false;}
  }
  function changed(){layout=model.normalize(layout);persist();render();}
  function travel(forward){const from=forward?future:history,to=forward?history:future;if(!from[stageId]?.length)return;(to[stageId]||=[]).push(model.copy(layout));layout=from[stageId].pop();selected='';changed();}
  function switchStage(id){if(layout&&!persist()){stageSelect.value=stageId;return;}stageId=id;stageSelect.value=id;layout=model.upgradeLayout(id,saved[id]||defaults(id));selected='';tool='';render();}
  function field(label,input,parent=inspector){const line=make('label','zg-tle-field'),text=make('span','',label);line.append(text,input);parent.append(line);input.setAttribute('aria-label',label);return input;}
  function numeric(label,value,min,max,change,parent=inspector,step=1){const input=make('input');input.type='number';Object.assign(input,{min,max,step,value});field(label,input,parent);input.onchange=()=>{if(input.value===''||!Number.isFinite(Number(input.value))){input.value=value;return;}record();change(Math.max(min,Math.min(max,Number(input.value))));changed();};return input;}
  function check(label,value,change,parent=inspector){const input=make('input');input.type='checkbox';input.checked=value;field(label,input,parent);input.onchange=()=>{record();change(input.checked);changed();};return input;}
  function freePosition(kind){const b=layout.bounds;for(let y=b.top+5;y<=b.bottom-3;y+=12)for(let x=b.left+8;x<=b.right-3;x+=9)if(layout.objects.every(o=>model.isProp(o)&&!o.blocking||Math.hypot((o.x-x)*1.6,o.y-y)>12))return {x,y};return {x:50,y:50};}
  function newObject(kind,pos={x:50,y:50},image){return {id:'edit-'+kind+'-'+(++serial).toString(36),kind,...pos,hp:kind==='house'||kind==='barricade'||kind==='spearman'?3:kind==='minion'||kind==='archer'?2:1,delay:0,radius:kind==='house'?5:4,size:kind==='house'?18:kind==='barricade'?16:10,rotation:0,blocking:kind!=='decoration'&&kind!=='ruin',...(stageId==='finale'&&kind==='minion'?{entry:{x:pos.x,y:pos.y<50?-7:107}}:{}),...(image?{image}:{})};}
  function add(kind,pos,image){if(layout.objects.length>=80)return;record();const o=newObject(kind,pos,image);layout.objects.push(o);selected=o.id;tool='';changed();board.focus();}
  function remove(){const o=layout.objects.find(o=>o.id===selected);if(!o||['knight','wizard'].includes(o.kind))return;record();layout.objects=layout.objects.filter(o=>o.id!==selected);selected='';changed();board.focus();}
  function paintPalette(){
   palette.replaceChildren(make('h3','',t('Границы поля','Межі поля')));
   const b=layout.bounds,boundsFields=make('div','zg-tle-bounds-fields');palette.append(boundsFields);
   for(const [edge,label,min,max] of [['top',t('Верх, %','Верх, %'),2,b.bottom-20],['bottom',t('Низ, %','Низ, %'),b.top+20,98],['left',t('Слева, %','Ліворуч, %'),2,b.right-20],['right',t('Справа, %','Праворуч, %'),b.left+20,98]])numeric(label,b[edge],min,max,v=>layout.bounds[edge]=v,boundsFields,1);
   palette.append(make('p','zg-tle-note',t('Тяни края рамки. Меньше «Верх» — больше места сверху. Фигурки за новой границей сдвинутся внутрь.','Тягни краї рамки. Менше «Верх» — більше місця згори. Фігурки за новою межею посунуться всередину.')),make('h3','',t('Добавить на поле','Додати на поле')));
   for(const kind of (stageId==='finale'?['villager','mother','minion','haystack','ruin']:['villager','mother','minion','archer','spearman','house','barricade','haystack','ruin'])){const b=button(palette,names[kind][uk?1:0],()=>{tool=tool===kind?'':kind;render();});b.setAttribute('aria-pressed',String(tool===kind));b.disabled=layout.objects.length>=80;}
   button(palette,t('Своя картинка…','Власна картинка…'),()=>imageInput.click());
   palette.append(make('h3','',t('Состав','Склад')));
   numeric(stageId==='finale'?t('Места для жителей','Місця для жителів'):t('Количество жителей','Кількість жителів'),layout.objects.filter(model.isResident).length,0,Math.min(20,80-layout.objects.filter(o=>!model.isResident(o)).length),count=>{count=Math.round(count);
    const residents=layout.objects.filter(model.isResident);while(residents.length>count){const last=residents.pop();layout.objects=layout.objects.filter(o=>o.id!==last.id);}
    while(residents.length<count){const o=newObject('villager',freePosition('villager'));layout.objects.push(o);residents.push(o);}
   },palette);
   if(stageId!=='meadow'&&stageId!=='finale'){
    check(t('Переносить выживших жителей','Переносити вцілілих жителів'),layout.inheritResidents,v=>layout.inheritResidents=v,palette);
    check(t('Переносить живых духов','Переносити живих духів'),layout.inheritSpirits,v=>layout.inheritSpirits=v,palette);
    palette.append(make('p','zg-tle-note',t('При переносе состав определяется предыдущим боем, а здесь задаются места. Без переноса на этапе появляется заданный здесь новый состав.','При перенесенні склад визначає попередній бій, а тут задаються місця. Без перенесення на етапі з’являється заданий тут новий склад.')));
   }
   if(stageId==='finale')palette.append(make('p','zg-tle-note',t('Рыцарь, волшебник и духи: конечные позиции. Жители: начало отхода. Начало пути настраивается в свойствах фигурки.','Лицар, чарівник і духи: кінцеві позиції. Жителі: початок відступу. Початок шляху налаштовується у властивостях фігурки.')));
   if(stageId==='meadow')check(t('Показывать вступление','Показувати вступ'),layout.opening,v=>layout.opening=v,palette);
   button(palette,t('Вернуть исходную расстановку','Повернути початкове розташування'),()=>{record();layout=defaults(stageId);selected='';if(persist({[stageId]:null}))render();},'zg-tle-reset');
  }
  function paintInspector(){
   inspector.replaceChildren();const o=layout.objects.find(o=>o.id===selected);
   if(!o){inspector.append(make('h3','',t('Выбери объект','Обери об’єкт')),make('p','',t('Перетащи фигурку или предмет мышью. Для точного положения используй координаты.','Перетягни фігурку або предмет мишею. Для точного розташування скористайся координатами.')));return;}
   inspector.append(make('h3','',name(o)));
   numeric('X',o.x,model.isProp(o)?0:layout.bounds.left,model.isProp(o)?100:layout.bounds.right,v=>o.x=v,inspector,.1);
   numeric('Y',o.y,model.isProp(o)?0:layout.bounds.top,model.isProp(o)?100:layout.bounds.bottom,v=>o.y=v,inspector,.1);
   if(stageId==='finale'&&['knight','wizard','minion'].includes(o.kind)){
    numeric(t('Начало пути X','Початок шляху X'),o.entry?.x??o.x,-15,115,v=>o.entry={x:v,y:o.entry?.y??o.y},inspector,.1);
    numeric(t('Начало пути Y','Початок шляху Y'),o.entry?.y??o.y,-15,115,v=>o.entry={x:o.entry?.x??o.x,y:v},inspector,.1);
   }
   if(stageId!=='finale'&&!model.isProp(o))numeric(t('Здоровье','Здоров’я'),o.hp,1,12,v=>o.hp=v);
   if(stageId!=='finale'&&model.isResident(o))numeric(t('Мешкает ходов','Зволікає ходів'),o.delay,0,8,v=>o.delay=v);
   if(model.isProp(o)||model.isStructure(o)){
    numeric(t('Размер изображения','Розмір зображення'),o.size,2,40,v=>o.size=v);
    numeric(t('Поворот, °','Поворот, °'),o.rotation,-180,180,v=>o.rotation=v);
    if(model.isProp(o)){check(t('Преграждает путь','Перегороджує шлях'),o.blocking,v=>o.blocking=v);numeric(t('Радиус препятствия','Радіус перешкоди'),o.radius,.5,15,v=>o.radius=v,inspector,.5);}
   }
   if(!['knight','wizard'].includes(o.kind)){
    button(inspector,t('Дублировать','Дублювати'),()=>{if(layout.objects.length>=80)return;record();const dupe={...o,id:'edit-'+o.kind+'-'+(++serial).toString(36),...freePosition(o.kind)};layout.objects.push(dupe);selected=dupe.id;changed();});
    button(inspector,t('Удалить объект','Видалити об’єкт'),remove);
   }
   inspector.append(make('p','zg-tle-note',t('Стрелки — сдвиг. Delete — удалить. Ctrl/⌘ Z — отменить.','Стрілки — зсув. Delete — видалити. Ctrl/⌘ Z — скасувати.')));
  }
  function position(node,o){node.style.left=o.x+'%';node.style.top=o.y+'%';node.style.setProperty('--angle',o.rotation+'deg');}
  function paintObjects(){
   const stage=[...w.ZargotaToyCampaign.stages,w.ZargotaToyCampaign.finaleStage].filter(Boolean).find(s=>s.id===stageId);Object.assign(board.style,model.background(stage,layout.camera,previewAspect));paintArea();
   for(const o of layout.objects){let node=nodes.get(o.id);if(!node){node=make('button','zg-tle-object');node.type='button';node.dataset.id=o.id;const img=make('img');img.alt='';img.draggable=false;node.append(img);board.append(node);nodes.set(o.id,node);node.onclick=e=>{if(e.detail===0){selected=o.id;render();board.focus();}};}
    node.dataset.kind=o.kind;node.dataset.selected=String(selected===o.id);node.setAttribute('aria-label',name(o)+' · X '+o.x.toFixed(1)+' · Y '+o.y.toFixed(1));node.title=name(o);node.querySelector('img').src=model.picture(o);position(node,o);
    node.style.width=(model.isProp(o)||model.isStructure(o)?o.size*Math.sqrt(previewAspect/1.6)/previewAspect:o.kind==='knight'||o.kind==='wizard'||o.kind==='minion'||model.isDefender(o)?6:4.8)+'%';
   }
   for(const [id,node] of nodes)if(!layout.objects.some(o=>o.id===id)){node.remove();nodes.delete(id);}
  }
  function paintArea(){const b=layout.bounds;Object.assign(area.style,{left:b.left+'%',top:b.top+'%',width:(b.right-b.left)+'%',height:(b.bottom-b.top)+'%'});exit.style.left=(b.left+2)+'%';exit.style.top=((b.top+b.bottom)/2)+'%';}
  function render(){
   previewAspect=config.previewAspects?.[stageId==='finale'?'finale':'battle']||(stageId==='finale'?w.innerWidth/Math.max(260,w.innerHeight):initialAspect);previewAspect=Math.max(.5,Math.min(5,previewAspect));board.style.aspectRatio=String(previewAspect);board.style.setProperty('--preview-aspect',String(previewAspect));
   root.classList.toggle('is-camera',cameraMode);board.hidden=cameraMode;area.hidden=cameraMode;palette.hidden=cameraMode;inspector.hidden=cameraMode;cameraEditor.root.hidden=!cameraMode;cameraModeButton.textContent=cameraMode?t('Расстановка','Розташування'):t('Фон и кадр','Тло й кадр');
   cameraEditor.set([...w.ZargotaToyCampaign.stages,w.ZargotaToyCampaign.finaleStage].filter(Boolean).find(s=>s.id===stageId),layout.camera,previewAspect);
   paintPalette();paintInspector();paintObjects();undo.disabled=!history[stageId]?.length;redo.disabled=!future[stageId]?.length;
   instructions.textContent=cameraMode?t('Фон целиком. Золотая рамка — то, что увидит игрок.','Тло цілком. Золота рамка — те, що побачить гравець.'):tool?t('Нажми на поле, чтобы поставить: ','Натисни на поле, щоб поставити: ')+names[tool][uk?1:0]:t('Перетаскивай объекты. Изменения сохраняются после каждого действия.','Перетягуй об’єкти. Зміни зберігаються після кожної дії.');
   const solid=layout.objects.filter(o=>!model.isProp(o)||o.blocking);let overlap=false;
   for(let i=0;i<solid.length;i++)for(let j=i+1;j<solid.length;j++)if(Math.hypot((solid[i].x-solid[j].x)*1.6,solid[i].y-solid[j].y)<(solid[i].radius||3)+(solid[j].radius||3))overlap=true;
   warning.textContent=overlap?t('Есть пересекающиеся объекты. Разведи их, чтобы фигурки не застревали.','Є об’єкти, що перетинаються. Розведи їх, щоб фігурки не застрягали.'):'';
  }
  const point=e=>{const r=board.getBoundingClientRect();return {x:(e.clientX-r.left)*100/r.width,y:(e.clientY-r.top)*100/r.height};};
  board.onpointerdown=e=>{
   if(e.button!==0||closed)return;const edge=e.target.closest('[data-edge]')?.dataset.edge;if(edge){e.preventDefault();drag={edge,pointer:e.pointerId,start:point(e),before:model.copy(layout)};board.setPointerCapture(e.pointerId);return;}const node=e.target.closest('.zg-tle-object');if(tool){if(layout.objects.length<80)add(tool,point(e));return;}if(!node){selected='';render();return;}
   e.preventDefault();selected=node.dataset.id;const o=layout.objects.find(o=>o.id===selected),p=point(e);drag={id:o.id,start:{x:o.x,y:o.y},offset:{x:o.x-p.x,y:o.y-p.y},pointer:e.pointerId,moved:false,before:model.copy(layout)};
   board.setPointerCapture(e.pointerId);paintInspector();paintObjects();board.focus();
  };
  board.onpointermove=e=>{if(!drag||e.pointerId!==drag.pointer)return;if(drag.edge){const p=point(e),b=drag.before.bounds,next={...b},dx=p.x-drag.start.x,dy=p.y-drag.start.y;if(drag.edge==='move'){const x=Math.max(2-b.left,Math.min(98-b.right,dx)),y=Math.max(2-b.top,Math.min(98-b.bottom,dy));next.left+=x;next.right+=x;next.top+=y;next.bottom+=y;}else{const edge=drag.edge,delta=['left','right'].includes(edge)?dx:dy;next[edge]=Math.max(edge==='right'?b.left+20:edge==='bottom'?b.top+20:2,Math.min(edge==='left'?b.right-20:edge==='top'?b.bottom-20:98,b[edge]+delta));}for(const k of Object.keys(next))next[k]=Math.round(next[k]*10)/10;layout.bounds=next;drag.moved=JSON.stringify(next)!==JSON.stringify(b);paintArea();return;}const o=layout.objects.find(o=>o.id===drag.id),p=point(e),prop=model.isProp(o);o.x=Math.round(Math.max(prop?0:layout.bounds.left,Math.min(prop?100:layout.bounds.right,p.x+drag.offset.x))*10)/10;o.y=Math.round(Math.max(prop?0:layout.bounds.top,Math.min(prop?100:layout.bounds.bottom,p.y+drag.offset.y))*10)/10;drag.moved=o.x!==drag.start.x||o.y!==drag.start.y;position(nodes.get(o.id),o);};
  function finishDrag(e,cancel){if(!drag||e.pointerId!==drag.pointer)return;const d=drag;drag=null;if(board.hasPointerCapture(d.pointer))board.releasePointerCapture(d.pointer);if(cancel){layout=d.before;render();return;}if(d.moved){(history[stageId]||=[]).push(d.before);future[stageId]=[];changed();}else render();}
  board.onpointerup=e=>finishDrag(e,false);board.onpointercancel=e=>finishDrag(e,true);board.onlostpointercapture=e=>{if(drag)finishDrag(e,true);};
  root.onkeydown=e=>{
   if(e.key==='Tab'){const all=Array.from(root.querySelectorAll('button:not(:disabled),input:not([hidden]),select,[tabindex="0"]'));const first=all[0],last=all[all.length-1];if(e.shiftKey&&(document.activeElement===first||document.activeElement===root)){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}return;}
   if(e.key==='Escape'){if(tool){tool='';render();}else close();return;}
   const edge=e.target.dataset?.edge;if(edge&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();record();const amount=(e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1)*(e.shiftKey?5:1),b=layout.bounds;if(edge==='move'){const keys=e.key==='ArrowLeft'||e.key==='ArrowRight'?['left','right']:['top','bottom'];const d=Math.max(2-b[keys[0]],Math.min(98-b[keys[1]],amount));keys.forEach(k=>b[k]+=d);}else{b[edge]=Math.max(edge==='right'?b.left+20:edge==='bottom'?b.top+20:2,Math.min(edge==='left'?b.right-20:edge==='top'?b.bottom-20:98,b[edge]+amount));}changed();return;}
   if(e.target.matches('input,select,textarea'))return;
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();travel(e.shiftKey);return;}
   if(cameraMode)return;
   if(['Delete','Backspace'].includes(e.key)){e.preventDefault();remove();return;}
   const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key],o=layout.objects.find(o=>o.id===selected);
   if(delta&&o){e.preventDefault();record();o.x+=delta[0]*(e.shiftKey?5:1);o.y+=delta[1]*(e.shiftKey?5:1);changed();board.focus();}
  };
  stageSelect.onchange=()=>switchStage(stageSelect.value);
  async function importFile(file){try{const patches=model.parse(await file.text());if(closed)return;if(!Object.keys(patches).length)throw Error('empty');const previous=Object.fromEntries(Object.keys(patches).map(id=>[id,model.copy(id===stageId?layout:saved[id]||defaults(id))]));if(persist(patches)){for(const [id,value] of Object.entries(previous)){(history[id]||=[]).push(value);future[id]=[];}layout=model.upgradeDefenders(stageId,saved[stageId]||defaults(stageId));selected='';render();}}catch{info.classList.add('is-error');info.textContent=t('Не удалось импортировать: нужен JSON расстановок этой мини-игры. Текущая карта сохранена.','Не вдалося імпортувати: потрібен JSON розташувань цієї мінігри. Поточну карту збережено.');}}
  importInput.onchange=()=>{const file=importInput.files[0];if(file)importFile(file);importInput.value='';};
  imageInput.onchange=()=>{
   const file=imageInput.files[0];imageInput.value='';if(!file)return;
   if(file.size>1000000||!['image/png','image/jpeg','image/webp'].includes(file.type)){info.textContent=t('Выбери PNG, JPG или WebP до 1 МБ.','Обери PNG, JPG або WebP до 1 МБ.');return;}
   const reader=new FileReader();reader.onload=()=>{if(!closed&&model.imageSafe(reader.result))add('decoration',freePosition('decoration'),reader.result);};reader.readAsDataURL(file);
  };
  function exportFile(){const data=Object.fromEntries(model.stageIds.map(id=>[id,id===stageId?layout:saved[id]||defaults(id)]));const url=URL.createObjectURL(new Blob([model.serialize(data)],{type:'application/json'})),link=make('a');link.href=url;link.download='zargota-toy-layouts.json';root.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function close(){if(closed)return;if(root.contains(document.activeElement))document.activeElement.blur?.();if(!persist())return;closed=true;root.remove();beforeFocus?.focus?.();config.onClose?.();}
  // Disposal by the owning screen never recreates UI or writes into another episode.
  function dispose(){if(closed)return;closed=true;root.remove();}
  switchStage(model.stageIds.includes(stageId)?stageId:'meadow');root.focus();return dispose;
 }
 w.ZargotaToyLayoutEditor={open};
})(window);
