/* Storefront on the player sheet and purchase approval on the in-person table. */
(function(w) {
  'use strict';
  const pc=()=>w.ZargotaPersistentCharacters;
  const uk=()=>w.ZargotaI18n?.getLocale()==='uk';
  const t=(ru,ua)=>uk()?ua:ru;
  const label=o=>uk()&&o.nameUk||o.name;
  const money=w.ZargotaShopOrders;
  const coinNames={pl:['Платина','Платина'],zl:['Золото','Золото'],sr:['Серебро','Срібло'],md:['Медь','Мідь']};
  const drafts=new Map();
  let dialog,body,status,screen,busy=false,frame=0,badge;
  function el(tag,text,cls){
    const n=document.createElement(tag);
    if(text!=null)n.append(text);
    if(cls)n.className=cls;
    return n;
  }
  function button(text,click,cls){
    const b=el('button',text,cls);b.type='button';b.addEventListener('click',click);return b;
  }
  function modal(title,mode){
    dialog?.close();const d=dialog=el('dialog',null,'zshop');
    d.setAttribute('aria-label',title);d.setAttribute('data-zg-i18n-skip','');
    d.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
    d.addEventListener('close',()=>{d.remove();if(d===dialog){screen=null;dialog=null;}});
    screen=mode;const header=el('header'),close=button('×',()=>d.close());
    close.setAttribute('aria-label',t('Закрыть','Закрити'));header.append(el('h2',title),close);
    body=el('section');status=el('p',null,'zshop-status');status.setAttribute('role','status');
    d.append(header,body,status);document.body.append(d);d.showModal();
  }
  function coinIcon(key){
    const img=el('img');img.src=w.ZG_COIN_ASSETS[key].src;img.alt='';img.width=28;img.height=28;
    return img;
  }
  function price(unit,quoted,unknown=t('Цена у мастера','Ціну визначає майстер')){
    if(unit==null)return el('span',unknown,'zshop-price-note');
    const parts=quoted||money.coinsFor(unit),group=el('span',null,'zshop-price');
    for(const key of Object.keys(money.coinValues)){
      const count=Number(parts[key]||0);
      if(!count&&(unit!==0||key!=='md'))continue;
      const token=el('span',null,'zshop-coin'),name=t(...coinNames[key]);
      token.dataset.coin=key;token.title=name;
      token.append(coinIcon(key),el('span',count),el('span',' '+name,'zshop-sr'));
      group.append(token);
    }
    return group;
  }
  function totalValue(lines){
    if(lines.some(l=>l.unit==null))return null;
    const n=lines.reduce((n,l)=>n+l.unit*l.qty,0);
    return Number.isSafeInteger(n)?n:null;
  }
  function paintSum(node,lines,unknown=t('Уточнит мастер','Уточнить майстер')){
    if(lines.length&&lines.every(l=>l.unit!=null)&&totalValue(lines)==null)unknown=t('Слишком большая сумма','Завелика сума');
    node.replaceChildren(el('span',t('Итого','Разом')),price(totalValue(lines),null,unknown));
  }
  function footer(parent,lines){
    const f=el('footer'),total=el('b',null,'zshop-total');paintSum(total,lines);
    f.append(total);parent.append(f);return f;
  }
  function row(parent,item,description){
    const r=el('div',null,'zshop-row'),copy=el('div',null,'zshop-copy');
    if(item.image && /^(?:images\/|assets\/|https?:\/\/)/.test(item.image)){
      const img=el('img');img.alt='';img.loading='lazy';img.src=item.image;r.append(img);
    }
    copy.append(el('strong',label(item)));if(description)copy.append(el('small',description));
    r.append(copy);parent.append(r);return r;
  }
  function priceEditor(item,line,onChange){
    const fields=el('fieldset',null,'zshop-price-editor');
    fields.append(el('legend',t('Цена за штуку','Ціна за одиницю')));
    const group=el('div'),inputs=[];
    fields.append(group);
    const initial=line.price||money.coinsFor(line.unit);
    for(const [key,rate] of Object.entries(money.coinValues)){
      const name=t(...coinNames[key]),field=el('label'),input=el('input');
      input.type='number';input.inputMode='numeric';input.min='0';input.max=String(Math.floor(Number.MAX_SAFE_INTEGER/rate));input.step='1';input.placeholder='—';
      input.dataset.coin=key;input.setAttribute('aria-label',name+' · '+label(item));
      if(initial?.[key]>0||(line.unit===0&&key==='md'))input.value=initial[key]||0;
      inputs.push(input);field.append(coinIcon(key),el('span',name),input);group.append(field);
    }
    group.addEventListener('input',()=>{
      const parts={};let valid=true;
      for(const input of inputs){
        if(!input.validity.valid)valid=false;
        if(input.value!=='')parts[input.dataset.coin]=input.valueAsNumber;
      }
      line.unit=valid?money.copper(parts):null;
      line.price=line.unit==null?null:parts;
      onChange();
    });
    return fields;
  }
  function failure(reason){
    if(reason==='insufficient-funds')return t('У героя не хватает монет. Измени цену или состав корзины.','Герою бракує монет. Зміни ціну або склад кошика.');
    if(reason==='pending')return t('Сначала разбери уже отправленную корзину.','Спершу розглянь уже надісланий кошик.');
    if(reason==='unknown-item')return t('Товар исчез из каталога. Убери его из заявки.','Товар зник із каталогу. Прибери його із заявки.');
    if(reason==='changed-since')return t('Заявка изменилась. Открой её снова.','Заявка змінилася. Відкрий її знову.');
    return t('Не удалось сохранить. Проверь связь и повтори.','Не вдалося зберегти. Перевір зв’язок і повтори.');
  }
  async function send(id,command,success){
    if(busy)return;
    const current=dialog;busy=true;current.inert=true;status.textContent=t('Сохраняем…','Зберігаємо…');
    let result;try{result=await pc().shopWrite(id,command);}catch(_){result={ok:false};}
    busy=false;current.inert=false;if(current!==dialog)return;
    if(result?.ok){status.textContent='';success();}else status.textContent=failure(result?.reason);
    refresh();
  }
  function stockOf(rows,lookup){
    const stock=new Map();
    rows.forEach(r=>{
      const d=lookup(r);if(!d||stock.has(r.key))return;
      const image=w.ZargotaItemIcons?.imageSources?.(d.image,d.imageThumb,d)?.thumb||d.imageThumb||d.image;
      const quoted=r.price||d.price,unit=money.copper(quoted);
      stock.set(r.key,{key:r.key,name:d.name||d.label,nameUk:d.nameUk||d.labelUk||'',unit,price:unit==null?null:quoted,
        image:/^(images\/|assets\/|https?:\/\/)/.test(image||'')?image:''});
    });
    return [...stock.values()];
  }
  function invite(place,rows,lookup){
    const stock=stockOf(rows,lookup);
    modal(label(place),{kind:'invite',uid:pc().tableIdentity().uid});
    if(!stock.length){body.append(el('p',t('Добавь товары в эту лавку.','Додай товари до цієї крамниці.')));return;}
    body.append(el('p',t('Кому открыть лавку?','Кому відкрити крамницю?')));
    const targets=w.ZargotaGmTable.targets().filter(h=>h.shared);
    if(!targets.length)body.append(el('p',t('На столе нет подключённых листов игроков.','На столі немає підключених аркушів гравців.')));
    targets.forEach(h=>{
      const b=button(h.name,()=>send(h.id,{type:'open',id:crypto.randomUUID(),name:place.name,nameUk:place.nameUk||'',stock},()=>{
        dialog.close();w.showToast?.(t('Лавка открыта','Крамницю відкрито')+' · '+h.name);
      }));b.disabled=!h.ready;body.append(b);
    });
  }
  function pickStock(rows,save){
    const catalog=w.ZargotaGmStatusLibrary.preparationCatalog('items',''),known=new Set(rows.map(r=>r.key)),selected=new Set();
    modal(t('Добавить товары','Додати товари'),{kind:'stock',uid:pc().tableIdentity().uid});
    const search=el('input');search.type='search';search.placeholder=t('Найти товар','Знайти товар');search.setAttribute('aria-label',search.placeholder);
    const list=el('div',null,'zshop-stock-list'),apply=button('',()=>{if(save([...selected]))dialog.close();else status.textContent=failure();},'zshop-primary');
    function draw(){
      const query=search.value.trim().toLowerCase();list.replaceChildren();
      catalog.filter(r=>!known.has(r.key)&&[r.label,r.labelUk].join(' ').toLowerCase().includes(query)).forEach(r=>{
        const b=button(selected.has(r.key)?'✓':'+',()=>{if(selected.has(r.key))selected.delete(r.key);else selected.add(r.key);mark();});
        function mark(){b.textContent=selected.has(r.key)?'✓':'+';b.setAttribute('aria-pressed',String(selected.has(r.key)));update();}
        b.setAttribute('aria-label',(uk()&&r.labelUk)||r.label);mark();
        const line=el('div',null,'zshop-row');line.append(el('strong',(uk()&&r.labelUk)||r.label),b);list.append(line);
      });update();
    }
    function update(){apply.textContent=t('Добавить','Додати')+' · '+selected.size;apply.disabled=!selected.size;}
    search.addEventListener('input',draw);body.append(search,list,apply);draw();
  }
  function openStorefront(id){
    if(openPlayer(id))return;
    const identity=pc()?.tableIdentity();
    modal(t('Лавка','Крамниця'),{kind:'guide',uid:identity?.uid});
    body.append(el('p',identity?.role==='admin'
      ?t('На карте открой торговую точку, нажми «Открыть игроку лавку» и выбери героя.','На мапі відкрий торгову точку, натисни «Відкрити гравцеві крамницю» й вибери героя.')
      :t('Для покупки войди по коду игрока и открой его инвентарь. Код выдаёт мастер.','Для покупки увійди за кодом гравця й відкрий його інвентар. Код видає майстер.')));
  }
  function openPlayer(id){
    const s=pc()?.shopState(id);
    if(s?.role!=='player'&&pc()?.tableIdentity().role!=='player')return false;
    modal(t('Лавка','Крамниця'),{kind:'player',id,uid:pc().tableIdentity().uid,sheet:s?.sheetId});
    drawPlayer(s);
    return true;
  }
  function drawPlayer(s){
    const v=s?.visit;
    dialog.querySelector('h2').textContent=v?label(v):t('Лавка','Крамниця');
    dialog.setAttribute('aria-label',dialog.querySelector('h2').textContent);
    if(!v){
      body.replaceChildren(el('p',s?t('Лавка пока закрыта. Попроси мастера открыть тебе лавку на карте.','Крамницю поки зачинено. Попроси майстра відкрити тобі крамницю на мапі.'):t('Ожидаем подключения листа игрока.','Очікуємо на підключення аркуша гравця.')));
      status.textContent='';screen.visit=undefined;return;
    }
    const order=s.request,key=[s.uid,s.sheetId,v.id].join('/');
    let cart=drafts.get(key);if(!cart){cart=new Map();drafts.set(key,cart);}
    screen.visit=v.id;screen.request=order?.id;screen.result=v.result?.id;
    body.replaceChildren();status.textContent='';
    const byKey=new Map(v.stock.map(item=>[item.key,item]));
    if(order){
      body.append(el('h3',t('Корзина у мастера','Кошик у майстра')));
      const lines=order.lines.map(l=>({...l,unit:byKey.get(l.key)?.unit}));
      lines.forEach(l=>{
        const d=byKey.get(l.key);if(!d)return;
        const detail=el('span','× '+l.qty+' · ','zshop-caption');detail.append(price(l.unit,d.price));row(body,d,detail);
      });footer(body,lines);return;
    }
    if(v.result){
      const result=v.result;
      const receipt=el('div',null,'zshop-receipt');
      receipt.append(el('strong',result.approved?t('Покупка получена','Покупку отримано'):t('Мастер отклонил корзину','Майстер відхилив кошик')));
      if(result.approved){
        receipt.append(price(totalValue(result.lines)));
        result.lines.forEach(l=>{
          const d=byKey.get(l.key);if(!d)return;
          const line=el('small',label(d)+' × '+l.qty+' · ','zshop-caption');line.append(price(l.unit,l.price));receipt.append(line);
        });
      }
      body.append(receipt);
    }
    const list=el('div');body.append(list);
    const f=footer(body,[]),total=f.querySelector('b');
    const submit=button(t('Отправить корзину мастеру','Надіслати кошик майстру'),()=>{
      const lines=[...cart].map(([key,qty])=>({key,qty}));
      send(screen.id,{type:'submit',id:crypto.randomUUID(),visitId:v.id,lines},()=>{drafts.delete(key);drawPlayer(pc().shopState(screen.id));});
    },'zshop-primary');f.append(submit);
    function totals(){
      const lines=[...cart].map(([key,qty])=>({qty,unit:byKey.get(key).unit}));
      paintSum(total,lines);submit.disabled=!lines.length;
    }
    v.stock.forEach(item=>{
      const r=row(list,item,price(item.unit,item.price)),qty=el('output'),less=button('−',()=>change(-1)),more=button('+',()=>change(1));
      less.setAttribute('aria-label',t('Убрать','Прибрати')+' · '+label(item));more.setAttribute('aria-label',t('Добавить','Додати')+' · '+label(item));
      function paint(){const n=cart.get(item.key)||0;qty.textContent=n;less.disabled=n===0;more.disabled=n>=999;}
      function change(step){const n=(cart.get(item.key)||0)+step;if(n)cart.set(item.key,n);else cart.delete(item.key);paint();totals();}
      r.append(less,qty,more);paint();
    });totals();
  }
  function review(hero){
    const s=pc().shopState(hero.id),req=s?.request,v=s?.visit;if(!req||!v)return;
    modal(hero.name+' · '+label(v),{kind:'review',id:hero.id,request:req.id,uid:s.uid,sheet:s.sheetId});
    const stock=new Map(v.stock.map(item=>[item.key,item]));
    const lines=req.lines.map(l=>({...l,unit:stock.get(l.key).unit,price:stock.get(l.key).price}));
    const list=el('div');body.append(list);
    let total,ok;
    function paintTotal(){
      status.textContent='';
      paintSum(total,lines,t('Укажи цену','Вкажи ціну'));ok.disabled=!lines.length||totalValue(lines)==null;
    }
    function decide(type){send(hero.id,{type,visitId:v.id,requestId:req.id,lines},()=>{dialog.close();w.showToast?.(type==='approve'?t('Покупка передана герою','Покупку передано герою'):t('Корзина отклонена','Кошик відхилено'));});}
    lines.forEach(line=>{
      const item=stock.get(line.key),card=el('article',null,'zshop-review-card');list.append(card);
      const original=el('span',t('В лавке','У крамниці')+' ','zshop-caption');original.append(price(item.unit,item.price));
      const r=row(card,item,original),qty=el('span','× '+line.qty,'zshop-qty');
      const remove=button('×',()=>{lines.splice(lines.indexOf(line),1);card.remove();paintTotal();});
      remove.setAttribute('aria-label',t('Убрать','Прибрати')+' · '+label(item));r.append(qty,remove);
      card.append(priceEditor(item,line,paintTotal));
    });
    const f=footer(body,lines);total=f.querySelector('b');ok=button(t('Подтвердить и передать','Підтвердити й передати'),()=>decide('approve'),'zshop-primary');
    f.append(ok,button(t('Отклонить','Відхилити'),()=>decide('decline')));paintTotal();
  }
  function sync(){
    frame=0;const id=pc()?.tableIdentity();if(!id)return;
    const table=id.role==='admin'&&document.body.classList.contains('zg-irl-table-view');
    if(screen && (id.uid!==screen.uid || (screen.kind!=='player'&&screen.kind!=='guide'&&!table)))dialog.close();
    if(screen?.kind==='player'||screen?.kind==='review'){
      const s=pc().shopState(screen.id);
      if(screen.kind==='player'){
        if(id.role!=='player'||(screen.sheet&&s?.sheetId&&s.sheetId!==screen.sheet))dialog.close();
        else if(!busy&&(s?.sheetId!==screen.sheet||screen.visit!==s?.visit?.id||screen.request!==s?.request?.id||screen.result!==s?.visit?.result?.id)){
          screen.sheet=s?.sheetId;drawPlayer(s);
        }
      }else if(!s?.visit||s.sheetId!==screen.sheet||s.uid!==screen.uid)dialog.close();
      else if(!busy && screen.kind==='review'&&s.request?.id!==screen.request)dialog.close();
    }
    const pending=table?pc().tableHeroes().filter(h=>h.character.pendingShop):[];
    if(!pending.length){badge?.remove();badge=null;return;}
    if(!badge){badge=button('',()=>{
      const queue=pc().tableHeroes().filter(h=>h.character.pendingShop);
      if(queue.length===1)return review(queue[0]);
      modal(t('Корзины игроков','Кошики гравців'),{kind:'queue',uid:id.uid});
      queue.forEach(h=>body.append(button(h.name,()=>review(h))));
    },'zshop-badge');document.body.append(badge);}
    const caption=pending.length===1?t('Корзина','Кошик')+' · '+pending[0].name:t('Корзины игроков','Кошики гравців')+' · '+pending.length;
    if(badge.textContent!==caption)badge.textContent=caption;
  }
  function refresh(){if(!frame)frame=requestAnimationFrame(sync);}
  w.ZargotaLiveShop={invite,pickStock,openPlayer,openStorefront,refresh};
  document.addEventListener('zargota:localechange',refresh);
})(window);
