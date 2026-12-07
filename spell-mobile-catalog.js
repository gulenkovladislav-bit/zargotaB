const mobileSpellCatalog = (() => {
  const mobile = matchMedia('(max-width:820px)');
  let page = 0, previousQuery = '', book = 'kodex';
  const byId = id => document.getElementById(id);
  const uk = () => window.ZargotaI18n?.getLocale() === 'uk';
  const local = (ru, ua) => uk() ? ua : ru;

  function previewIcons(entry) {
    function row(heading, tags, icon) {
      const symbols = tags.map(tag => {
        const label = tag.key === 'aoe' ? local('По области', 'По області') : tag.label;
        return '<span role="img" aria-label="' + escHTML(label) + '" title="' + escHTML(label) + '">' + icon(tag) + '</span>';
      }).join('');
      return '<span class="sc-property"><span>' + heading + '</span><span class="sc-symbols">' +
        (symbols || '—') + '<small hidden></small></span></span>';
    }
    const damage = DAMAGE_TYPES.filter(tag => entry.damageTypes?.includes(tag.key));
    const impact = CATEGORIES.filter(tag => entry.categories?.includes(tag.key));
    return row(local('Тип урона','Тип шкоди'), damage, catalogDamageIcon) +
      row(local('Воздействие','Вплив'), impact, catalogCategoryIcon);
  }

  const effects = {
    damage:['Наносит урон цели.','Завдає цілі шкоди.'],aoe:['Действует по области.','Діє по області.'],
    control:['Ограничивает действия или движение цели.','Обмежує дії або рух цілі.'],
    defense:['Помогает защититься от угрозы.','Допомагає захиститися від загрози.'],
    heal:['Восстанавливает здоровье.','Відновлює здоров’я.'],buff:['Усиливает возможности цели.','Посилює можливості цілі.'],
    debuff:['Ослабляет возможности цели.','Послаблює можливості цілі.'],move:['Меняет положение или способ передвижения.','Змінює положення або спосіб пересування.'],
    info:['Помогает получить сведения.','Допомагає здобути відомості.'],illusion:['Меняет восприятие цели.','Змінює сприйняття цілі.'],
    support:['Даёт вспомогательный эффект.','Дає допоміжний ефект.'],summon:['Призывает существо или сущность.','Прикликає істоту або сутність.'],
    transform:['Меняет форму или свойства цели.','Змінює форму або властивості цілі.'],necro:['Воздействует магией смерти.','Діє магією смерті.'],
    curse:['Накладывает проклятие.','Накладає прокляття.'],risk:['Применение связано с риском.','Застосування пов’язане з ризиком.']
  };
  const damageNames = {
    fire:['Огненный урон','Вогняна шкода'],cold:['Урон холодом','Шкода холодом'],elec:['Урон электричеством','Шкода електрикою'],
    necro:['Некротический урон','Некротична шкода'],holy:['Святой урон','Свята шкода'],psych:['Психический урон','Психічна шкода'],
    poison:['Урон ядом','Шкода отрутою'],pierce:['Колющий урон','Колюча шкода'],slash:['Рубящий урон','Рубана шкода'],
    blunt:['Дробящий урон','Дробильна шкода'],acid:['Урон кислотой','Шкода кислотою'],radiant:['Лучевой урон','Променева шкода'],
    chaos:['Урон хаосом','Шкода хаосом'],sound:['Звуковой урон','Звукова шкода']
  };

  function bookName(type) {
    return type && ({kodex: local('Боевой кодекс','Бойовий кодекс'), folio: local('Фолиант','Фоліант'), obrad: local('Кровавый обрядник','Кривавий обрядник')})[type.key];
  }

  function showLegend(card) {
    const entry = entries.find(item => String(item.id) === card.dataset.id);
    if (!entry || byId('sc-legend') || !card.closest('#page-catalog.active')) return;
    const tip = document.createElement('div');
    tip.id = 'sc-legend';
    tip.setAttribute('role','tooltip');
    let order = 0;
    function rowsFor(heading, keys, definitions, icon, labels) {
      const tags = definitions.filter(tag => keys?.includes(tag.key));
      if (!tags.length) return '';
      const rows = tags.map(tag => '<li style="--i:'+order+++'">'+icon(tag)+'<span>'+
        escHTML(labels[tag.key] ? local(...labels[tag.key]) : tag.label)+'</span></li>');
      return '<section><h3>'+heading+'</h3><ul>'+rows.join('')+'</ul></section>';
    }
    const list = rowsFor(local('Тип урона','Тип шкоди'),entry.damageTypes,DAMAGE_TYPES,catalogDamageIcon,damageNames) +
      rowsFor(local('Воздействие','Вплив'),entry.categories,CATEGORIES,catalogCategoryIcon,effects);
    const type = SPELL_TYPES.find(type => type.key === entry.spellType);
    const source = type ? catalogTypeIcon(type,'sc-legend-book') + escHTML(bookName(type)) + ' · ' : '';
    const level = local('Уровень','Рівень') + ' ' + escHTML(entry.level);
    const name = escHTML(card.querySelector('strong').textContent);
    tip.innerHTML = '<header><h2>'+name+'</h2><p>'+source+level+'</p></header>' +
      (list || '<p>'+local('Свойства не указаны','Властивості не вказано')+'</p>');
    tip.classList.toggle('sc-legend-dense', order >= 8);
    document.body.append(tip);
    tip.style.setProperty('--last', Math.max(0, order - 1));
    card.setAttribute('aria-describedby',tip.id);
  }

  const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)');
  let press, heldCard;
  function cancelPress() {
    if (press) clearTimeout(press.timer);
    press = null;
    const tip = byId('sc-legend');
    if (tip && !tip.classList.contains('sc-leaving')) {
      if (reducedMotion.matches) tip.remove();
      else {
        tip.classList.add('sc-leaving');
        tip.animate([{opacity:1},{opacity:0}], {duration:150,fill:'forwards'}).finished.then(() => tip.remove());
      }
    }
    heldCard?.removeAttribute('aria-describedby');
  }
  document.addEventListener('pointerdown', event => {
    cancelPress();
    heldCard = null;
    const card = event.target.closest('.sc-art')?.closest('.sc-card');
    if (!card || !event.isPrimary || event.button !== 0) return;
    press = {id:event.pointerId, x:event.clientX, y:event.clientY, timer:setTimeout(() => {
      heldCard = card;
      showLegend(card);
    }, 500)};
  });
  document.addEventListener('pointermove', event => {
    if (!heldCard && press?.id === event.pointerId && Math.hypot(event.clientX-press.x,event.clientY-press.y)>10) cancelPress();
  });
  for (const name of ['pointerup','pointercancel','scroll']) document.addEventListener(name,cancelPress,true);
  window.addEventListener('blur',cancelPress);
  document.addEventListener('contextmenu', event => {
    if (event.target.closest('.sc-art')) event.preventDefault();
  });
  document.addEventListener('click', event => {
    if (heldCard && event.detail && event.target.closest('.sc-card') === heldCard) {
      heldCard = null;
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },true);
  document.addEventListener('keydown',event => {
    const card = event.target.closest('.sc-card');
    if (event.key === 'Escape') cancelPress();
    if (card && event.key === 'ContextMenu') {event.preventDefault();cancelPress();heldCard = card;showLegend(card);}
  });

  document.addEventListener('focusout',cancelPress);

  const fitSymbols = new ResizeObserver(entries => {
    for (const {target, contentRect} of entries) {
      const icons = target.querySelectorAll('[role="img"]');
      const counter = target.lastElementChild;
      let visible = icons.length;
      icons.forEach(icon => { icon.hidden = false; });
      counter.hidden = true;
      while (visible && target.scrollWidth > Math.ceil(contentRect.width)) {
        icons[--visible].hidden = true;
        counter.textContent = '+' + (icons.length - visible);
        counter.hidden = false;
      }
    }
  });

  function card(entry) {
    const name = catalogEntryText(entry,entry.name).replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u,'');
    const type = SPELL_TYPES.find(type => type.key === entry.spellType);
    const artwork = spellArtworkMarkup(entry, false, true);
    const picture = artwork || catalogTypeIcon(type);
    const typeName = bookName(type);
    const emblem = artwork && type ? '<span class="sc-book-mark" role="img" aria-label="'+escHTML(typeName)+'" title="'+escHTML(typeName)+'">'+catalogTypeIcon(type, 'sc-book-art')+'</span>' : '';
    const level = escHTML(entry.level === 'Абсолют' ? '✦' : entry.level);
    const badge = '<span class="sc-level" aria-label="'+local('Уровень','Рівень')+' '+escHTML(entry.level)+'">'+level+'</span>';
    return '<button type="button" class="spell-card sc-card" data-id="'+escHTML(String(entry.id))+'"><span class="sc-art">'+picture+badge+emblem+'</span><strong'+catalogEntrySkipAttr(entry)+'>'+escHTML(name)+'</strong><span class="sc-types">'+previewIcons(entry)+'</span></button>';
  }

  function render(filtered) {
    if (!mobile.matches) return false;
    const main = byId('page-catalog').querySelector('.catalog-main');
    const activeBook = fType === 'all' ? book : fType;
    const books = [['kodex','Кодексы','Кодекси'],['folio','Фолианты','Фоліанти'],['obrad','Обрядники','Обрядники']];
    byId('sc-title').textContent = local('Заклинания','Заклинання');
    byId('sc-count').textContent = local('Всего записей','Усього записів')+' · '+entries.length;
    byId('sc-books').innerHTML = books.map(([key,ru,ua]) => '<button type="button" data-book="'+key+'" aria-pressed="'+(activeBook===key)+'">'+local(ru,ua)+'</button>').join('');
    byId('search-input').placeholder = local('Найти заклинание…','Знайти заклинання…');
    byId('sc-filter').textContent = local('Фильтры','Фільтри')+' ›';
    byId('sc-hint').textContent = local('Уровень · Воздействие · Урон','Рівень · Вплив · Шкода');
    const query = JSON.stringify([activeBook,fSearch,fLevel,fCats,fDmg]);
    if (query !== previousQuery) page = 0;
    previousQuery = query;
    const records = filtered.filter(entry => entry.spellType === activeBook);
    const size = innerHeight >= 730 ? 6 : innerHeight >= 530 ? 4 : 2;
    const pages = Math.max(1,Math.ceil(records.length/size));
    page = Math.max(0,Math.min(page,pages-1));
    fitSymbols.disconnect();
    byId('cards-grid').innerHTML = records.slice(page*size,(page+1)*size).map(card).join('') ||
      '<p>'+local('Ничего не найдено','Нічого не знайдено')+'</p>';
    byId('cards-grid').querySelectorAll('.sc-symbols').forEach(row => fitSymbols.observe(row));
    main.style.setProperty('--sc-rows',size/2);
    byId('empty-state').style.display = 'none';
    byId('sc-pages').querySelector('output').textContent = (page+1)+' / '+pages;
    byId('sc-prev').disabled = page===0;
    byId('sc-next').disabled = page===pages-1;
    return true;
  }
  function turnGrid(direction) {
    if (reducedMotion.matches) return;
    const grid = byId('cards-grid');
    grid.getAnimations().forEach(animation => animation.cancel());
    grid.animate([
      {opacity:0.55,transform:'translateX('+direction*9+'px)'},
      {opacity:1,transform:'translateX(0)'}
    ], {duration:210,easing:'cubic-bezier(.2,.7,.25,1)'});
  }

  document.addEventListener('click',event => {
    const tab = event.target.closest('#sc-books button');
    if (tab && tab.getAttribute('aria-pressed') !== 'true') {
      const tabs = Array.from(tab.parentElement.children);
      const direction = Math.sign(tabs.indexOf(tab) - tabs.findIndex(button => button.getAttribute('aria-pressed') === 'true'));
      book = tab.dataset.book;
      setFType(document.querySelector('#filter-type-pills [data-val="'+book+'"]'));
      turnGrid(direction);
    }
    if (event.target.closest('#sc-trigger')) {
      const trigger = byId('sc-trigger');
      trigger.setAttribute('aria-expanded',String(trigger.getAttribute('aria-expanded') !== 'true'));
    }
    if (event.target.closest('#sc-prev,#sc-next')) {
      const direction = event.target.closest('#sc-prev') ? -1 : 1;
      page += direction;
      renderCatalog();
      turnGrid(direction);
    }
    if (!event.target.closest('.filter-block')) byId('sc-trigger')?.setAttribute('aria-expanded','false');
  });
  let timer;
  window.addEventListener('resize',() => {
    clearTimeout(timer);
    timer = setTimeout(() => {if(byId('page-catalog')?.classList.contains('active')) renderCatalog();},100);
  });
  return {render};
})();
