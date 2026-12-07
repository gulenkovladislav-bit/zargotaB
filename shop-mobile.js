/* Mobile presentation of the existing arena shop catalog. */
window.ZargotaMobileShop = (() => {
  const layout = matchMedia('(max-width:820px)');
  const text = (ru, uk) => window.ZargotaI18n?.getLocale() === 'uk' ? uk : ru;
  const size = () => innerHeight >= 730 ? 6 : innerHeight >= 500 ? 4 : 2;
  let facet = '', expanded = false;
  const art = path => '<img alt="" src="images/'+path+'">';
  const categoryIcons = {
    weapon:'sword', armor:'armor', potion:'potion', food:'rations', magic:'spellbook',
    tool:'toolkit', mount:'boots', property:'key', service:'gloves', material:'gemstone',
    contraband:'coin-pouch', other:'scroll'
  };
  const categoryArt = key => art('ui/item-icons/'+(categoryIcons[key] || 'scroll')+'.png');
  const facets = [
    ['category','Категория','Категорія','ui/item-icons/coin-pouch.png'],
    ['rarity','Редкость','Рідкість','ui/item-icons/gemstone.png'],
    ['price','Цена','Ціна','ui/coins/gold-sm.webp']
  ];
  function propertyMarkup(item, localize) {
    let icon = '';
    const properties = [];
    const field = (label, value) => { if (value) properties.push(label+' '+value); };
    let range = '';
    if (item.range) {
      const distance = localize(item,item.range).split('/').pop().trim();
      const label = text('Дальность','Дальність');
      range = '<span class="ms-range" title="'+label+'"><img src="images/ui/brush-v2/bonuses/range.png" alt="'+label+'"> '+escHTML(distance)+'</span>';
    }
    if (item.damage || item.damageFormula) {
      icon = zgDamageIconMarkup(item.damageType);
      field(text('Урон','Шкода'), [item.damage || item.damageFormula, localize(item,item.damageType).toLocaleLowerCase()].filter(Boolean).join(' '));
      return '<span class="ms-damage">'+icon+escHTML(properties.join(' · '))+'</span>'+range;
    } else if (Number(item.defense)>0) {
      icon = art('ui/stats/armor.png');
      field(text('Защита','Захист'), '+'+item.defense);
      const effect=localize(item,item.effect);
      const parts=effect.split('·').map(part=>part.trim());
      if (parts.length>1 && /(?:AC|КЗ|КБ)/i.test(parts[0])) properties.push(parts.slice(1).join(' · '));
      else if (effect && !/^[+−-]?\d+\s*(?:AC|КЗ|КБ)$/i.test(effect)) properties.push(effect);
    } else if (item.capacityKg) {
      field(text('Груз','Вантаж'), item.capacityKg+' кг');
    } else if (item.effect) {
      const effect=localize(item,item.effect);
      const parts=effect.split('·').map(part=>part.trim());
      if(parts.length>1 && /^(короткое действие|коротка дія)$/i.test(parts[0])) parts.push(parts.shift());
      properties.push(parts.join(' · '));
    }
    return range + (range && properties.length ? ' · ' : '') + icon + escHTML(properties.filter(Boolean).join(' · '));
  }

  function card(item,index,options) {
    const label=options.name(item), property=propertyMarkup(item,options.itemText);
    return '<article><button class="ms-item" data-view="'+index+'">'+
      '<span class="ms-art">'+options.visual(item,true)+'<strong>'+escHTML(label)+'</strong></span>'+
      (property?'<small class="ms-property">'+property+'</small>':'')+'</button>'+
      '<footer>'+options.price(item.price)+'<button data-add="'+index+'" aria-label="'+
      escHTML(text('Добавить','Додати')+' · '+label)+'">+</button></footer></article>';
  }
  function render(host, options) {
    const {state, items, pageItems, pages, categories, rarities, bands, count, categoryFields,
      advanced, currency, tools, visual, translate, add, basket} = options;
    if (!host.querySelector('.ms-view')) { facet=''; expanded=false; }
    const chips = [];
    if(state.filter) chips.push(translate(categories.find(c=>c.key===state.filter)?.label || state.filter));
    if(state.rarity) chips.push(translate(rarities.find(c=>c.key===state.rarity)?.label || state.rarity));
    if(state.priceBand) chips.push(translate(bands.find(c=>c.id===state.priceBand)?.label || state.priceBand));
    const tabs = facets.map(([key,ru,uk,img])=>'<button data-facet="'+key+'" aria-pressed="'+(facet===key)+'">'+art(img)+text(ru,uk)+'</button>').join('');
    function choice(key,label,selected,img,color) {
      return '<button data-choice="'+escHTML(key)+'" aria-pressed="'+selected+'">'+(img||'')+
        (color?'<i style="background:'+color+'"></i>':'')+escHTML(translate(label))+'</button>';
    }
    let panel='';
    if(facet==='category') {
      const list=expanded?categories:categories.slice(0,4);
      panel=choice('','Все',!state.filter,art('ui/item-icons/scroll.png'))+list.map(c=>{
        return choice(c.key,c.label,c.key===state.filter,categoryArt(c.key));
      }).join('')+(list.length<categories.length?'<button data-expand>'+art('ui/item-icons/toolkit.png')+text('Ещё…','Ще…')+'</button>':'');
      panel='<div class="ms-choices">'+panel+'</div>';
    } else if(facet==='rarity') {
      panel='<div class="ms-choices">'+choice('','Любая',!state.rarity)+rarities.map(r=>choice(r.key,r.label,state.rarity===r.key,'',r.color)).join('')+'</div>';
    } else if(facet==='price') {
      panel='<div class="ms-choices">'+bands.map(b=>choice(b.id,b.label,state.priceBand===b.id)).join('')+'</div>';
      if(state.priceBand==='custom') panel+='<div class="ms-limits">'+advanced()+'</div>';
    }
    const cards=pageItems.map((item,index)=>card(item,index,options)).join('');
    const nav='<nav class="ms-sections"><button aria-current="page" data-section="showcase">'+text('Витрина','Вітрина')+
      '</button><button data-section="loadouts">'+text('Комплекты','Комплекти')+'</button><button data-section="economy">'+text('Экономика','Економіка')+'</button></nav>';
    const extras=facet ? '<details class="ms-extra"><summary>'+text('Другие параметры','Інші параметри')+'</summary><div data-extra></div></details>' : '';
    const basketIcon='<svg viewBox="0 0 32 32" width="29" height="29" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13h26l-3 13H7zM7 13l7-9m4 0 7 9M11 17l1 5m4-5v5m5-5-1 5"/></svg>';
    host.innerHTML='<section class="ms-view"><header><button data-back aria-label="'+text('Назад','Назад')+'">‹</button><h1>'+text('Товары Зарготы','Товари Зарготи')+'</h1><button data-cart aria-label="'+text('Корзина','Кошик')+'">'+basketIcon+(count?'<small>'+count+'</small>':'')+'</button></header>'+nav+
      '<div class="ms-browser-tools"><input type="search" class="ms-search" value="'+escHTML(state.search)+'" placeholder="'+text('Поиск товара','Пошук товару')+'" aria-label="'+text('Поиск товара','Пошук товару')+'">'+
      '<div class="ms-filters"><button data-toggle aria-expanded="'+!!facet+'">'+art('ui/bestiary/catalog/filters.webp')+text('Фильтры','Фільтри')+'<small>'+escHTML(chips.join(' · ') || text('Категория · Редкость · Цена','Категорія · Рідкість · Ціна'))+'</small>⌄</button>'+
      (facet?'<div class="ms-panel"><nav>'+tabs+'</nav>'+panel+extras+'<footer><button data-reset>'+text('Сбросить','Скинути')+'</button><button data-done>'+text('Показать товары','Показати товари')+'</button></footer></div>':'')+'</div></div>'+
      '<div class="ms-grid" style="--rows:'+size()/2+'">'+(cards||'<p>'+text('Товары не найдены','Товари не знайдено')+'</p>')+'</div>'+
      '<nav class="ms-pager"><button data-page="-1" aria-label="'+text('Назад','Назад')+'" '+(state.page<=1?'disabled':'')+'>‹</button><output>'+state.page+' / '+pages+'</output><button data-page="1" aria-label="'+text('Вперёд','Вперед')+'" '+(state.page>=pages?'disabled':'')+'>›</button></nav></section>';
    const view=host.querySelector('.ms-view');
    view.querySelector('.ms-search').oninput=e=>zgShopSetSearch(e.target.value);
    const extra=view.querySelector('.ms-extra');
    if(extra) extra.ontoggle=()=>{
      const content=extra.querySelector('[data-extra]');
      if(extra.open && !content.childElementCount) content.innerHTML=categoryFields()+advanced()+currency()+tools()+
        '<button data-section="quest">'+text('Квестовые вещи ГМ','Квестові речі ГМ')+'</button>';
    };
    view.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      const d=b.dataset;
      if('toggle' in d || 'done' in d) {facet=facet?'':'category';renderShopPage();}
      else if('section' in d) zgShopSetTab(d.section);
      else if('back' in d) renderArenaHub();
      else if('cart' in d) basket();
      else if('facet' in d) {facet=d.facet;renderShopPage();}
      else if('expand' in d){expanded=true;renderShopPage();}
      else if('choice' in d){if(facet==='category')zgShopSetFilter(d.choice);else zgShopSetBrowseFilter(facet==='price'?'priceBand':'rarity',d.choice);}
      else if('reset' in d){state.filter='';zgShopResetBrowseFilters();}
      else if('view' in d) zgShopView(pageItems[d.view].id);
      else if('add' in d) add(pageItems[d.add]);
      else if('page' in d){state.page+=Number(d.page);renderShopPage();}
    };
  }
  document.addEventListener('pointerdown',e=>{
    if(facet && document.querySelector('#page-arena.active .ms-panel') && !e.target.closest('.ms-filters')) {
      facet='';document.querySelector('.ms-panel')?.remove();document.querySelector('.ms-filters [data-toggle]')?.setAttribute('aria-expanded','false');
    }
  });
  let lastSize=size(),lastLayout=layout.matches;
  window.addEventListener('resize',()=>{
    if(lastSize===size()&&lastLayout===layout.matches)return;
    lastSize=size();lastLayout=layout.matches;
    if(document.querySelector('#page-arena.active #shop-page-inner:not([style*="display: none"])')?.offsetHeight) renderShopPage();
  });
  return {layout,size,render};
})();
