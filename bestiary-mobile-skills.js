(() => {
  'use strict';

  const actions = [
    {key: 'long', field: 'longActionsPerTurn', icon: 'long-action', ru: 'Длинное', uk: 'Довга'},
    {key: 'short', field: 'shortActionsPerTurn', icon: 'short-action', ru: 'Короткое', uk: 'Коротка'},
    {key: 'reaction', field: 'reactionsPerRound', icon: 'free-action', ru: 'Реакция', uk: 'Реакція'}
  ];
  const categoryUk = {
    damage: 'Шкода', aoe: 'Область', control: 'Контроль', defense: 'Захист', heal: 'Зцілення',
    buff: 'Посилення', debuff: 'Послаблення', move: 'Рух', info: 'Інформація', illusion: 'Ілюзії',
    support: 'Допоміжні', summon: 'Заклик', transform: 'Перетворення', necro: 'Некромантія',
    curse: 'Прокляття', risk: 'Ризик'
  };
  const controlStatuses = new Set(['stun','freeze','paralyze','restrain','prone','fear','blind','charm','dominate','confusion']);

  function el(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = value;
    return node;
  }

  function icon(src, label = '') {
    const img = el('img');
    img.src = src;
    img.alt = label;
    if (label) img.title = label;
    img.decoding = 'async';
    return img;
  }

  function kindOf(item, attack) {
    if (item.actionType) return item.actionType;
    if (attack) return 'long';
    // Legacy traits encode their activation in a parenthesized leading rubric.
    const rubric = /^\s*\(([^)]+)\)/.exec(item.desc || '');
    if (rubric) {
      if (/реакци[яию]|реакці[яїю]/i.test(rubric[1])) return 'reaction';
      if (/коротк\S* (?:действ|ді)/i.test(rubric[1])) return 'short';
      if (/(?:долг|длинн|довг)\S* (?:действ|ді)/i.test(rubric[1])) return 'long';
    }
    return 'trait';
  }

  function categoryKeys(b, item, attack) {
    const keys = new Set(Array.isArray(item.categories) ? item.categories : []);
    if (item.damage || item.damageTypes?.length) keys.add('damage');
    for (const status of Array.isArray(item.statuses) ? item.statuses : []) {
      const key = window.zgNormalizeStatusKey?.(status);
      if (controlStatuses.has(key)) keys.add('control');
      if (key === 'regen') keys.add('heal');
      if (key === 'shield') keys.add('defense');
    }
    if (!attack && String(b.id) === '1775862664419' &&
      item.name === 'Чёрный Узел' && item.desc?.includes('(ядро)')) {
      keys.add('control');
      if (b.traits.some(trait => trait?.name === 'Пока активен:' && trait.desc?.includes('лечение делится'))) keys.add('heal');
    }
    if (!attack && String(b.id) === '1775678137839.5496') {
      if (item.name === 'Сомкнуть строй' && item.desc?.includes('Перемещается на 2 клетки')) keys.add('move');
      if (item.name === 'Подставить кости' && item.desc?.includes('становится новой целью')) keys.add('defense');
    }
    return CATEGORIES.filter(category => keys.has(category.key));
  }

  const paintings = new Map([
    ['1775678137839.5496', new Map([['Ржавый тесак','raw-skeleton/cleaver'], ['Сомкнуть строй','raw-skeleton/formation'], ['Подставить кости','raw-skeleton/intercept']])],
    ['1775862664419', new Map([['Чёрный Узел','witch/knot'], ['Иглы судьбы','witch/needles'], ['Разрыв узла','witch/rupture'], ['Развязывание','witch/unbind']])]
  ]);
  function artwork(beast, item) {
    if (item.image || item.iconAsset) return item.image || item.iconAsset;
    const key = paintings.get(String(beast.id))?.get(item.name);
    return key ? 'images/ui/bestiary/' + key + '.webp' : '';
  }

  function skillArt(beast, entry) {
    const slot = el('span', 'bm-skills-art');
    const actionIcon = actions.find(action => action.key === entry.kind)?.icon || 'innate';
    function emblem() {
      slot.classList.add('is-emblem');
      slot.replaceChildren(icon('images/ui/combat-generated/' + actionIcon + '.png'));
    }
    const src = artwork(beast, entry.item);
    if (src) {
      const brush = /^images\/ui\/catalog\/(categories|damage)\/([a-z]+)\.png(?:\?.*)?$/.exec(src);
      if (brush) slot.classList.add('is-emblem', 'is-brush-icon');
      const painting = icon(brush ? catalogBrushIconPath(brush[1], brush[2]) : src);
      painting.addEventListener('error', emblem, {once:true});
      slot.append(painting);
    } else emblem();
    return slot;
  }

  function scrollParent(element) {
    for (let p = element.parentElement; p; p = p.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
    }
    return document.scrollingElement;
  }

  function animateFrom(node, y) {
    if (!node.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    node.animate([{transform: 'translateY(' + y + 'px)'}, {transform: 'translateY(0)'}],
      {duration: 210, easing: 'cubic-bezier(.2,.8,.2,1)'});
  }

  function render(beast) {
    const uk = window.ZargotaI18n?.getLocale() === 'uk';
    const local = (ru, ua) => uk ? ua : ru;
    const rawText = value => beastEntryText(beast, value);
    const panel = el('div', 'bm-skills');
    panel.dataset.zgI18nSkip = '';
    const header = el('header','bm-skills-head');
    header.append(el('h2','',rawText(beast.name) || local('Умения','Уміння')));
    const budget = el('div', 'bm-skills-budget');
    const picker = el('select', 'bm-skills-filter');
    const list = el('div', 'bm-skills-list');
    const detail = el('div', 'bm-skills-detail');
    detail.hidden = true;
    const entries = [];
    for (const [items, attack] of [[beast.attacks, true], [beast.traits, false]]) {
      for (const value of Array.isArray(items) ? items : []) {
        if (!value) continue;
        const item = typeof value === 'string' ? {name: value} : value;
        const previous = entries[entries.length - 1];
        // Two legacy records complete the rules of the Witch's knot.
        if (!attack && String(beast.id) === '1775862664419' && previous?.item.name === 'Чёрный Узел' &&
            ['Пока активен:', 'Если одна умирает:'].includes(item.name) && item.desc) {
          previous.continuation.push(item);
        } else {
          entries.push({item, attack, kind: kindOf(item, attack), continuation: []});
        }
      }
    }
    const titleFor = entry => rawText(entry.item.name) || (entry.attack ? local('Атака','Атака') : local('Черта','Риса'));
    const categoryName = cat => uk ? categoryUk[cat.key] : cat.label;

    actions.forEach(action => {
      const chip = el('div', 'bm-skills-counter');
      const name = uk ? action.uk : action.ru;
      const count = beast[action.field] ?? 1;
      const unit = action.key === 'reaction' ? local('за раунд','за раунд') : local('за ход','за хід');
      chip.title = name + ' · ' + count + ' ' + unit;
      chip.setAttribute('aria-label', chip.title);
      chip.append(icon('images/ui/combat-generated/' + action.icon + '.png'), el('span', '', name), el('b', '', count));
      budget.append(chip);
    });
    const filters = [['all',local('Все умения','Усі вміння')],['long',local('Длинные действия','Довгі дії')],
      ['short',local('Короткие действия','Короткі дії')],['reaction',local('Реакции','Реакції')],['trait',local('Черты','Риси')]];
    for (const [key, label] of filters) {
      if (key === 'all' || entries.some(row => row.kind === key)) picker.add(new Option(label, key));
    }
    picker.setAttribute('aria-label',local('Фильтр умений','Фільтр умінь'));
    picker.hidden = picker.length < 2;

    function actionSummary(entry) {
      const action = actions.find(a => a.key === entry.kind);
      if (!action) return '';
      const cost = entry.item[entry.kind + 'ActionCost'] ?? entry.item.actionCost ?? 1;
      const name = (uk ? action.uk : action.ru) + (entry.kind === 'reaction' ? '' : local(' действие',' дія'));
      return name + (Number(cost) === 1 ? '' : ' × ' + cost);
    }

    function open(entry, button) {
      const parent = scrollParent(panel);
      const top = parent.scrollTop;
      const buttonY = button.getBoundingClientRect().top;
      const item = entry.item;
      const close = el('button', 'bm-skills-close', local('‹  К умениям','‹  До вмінь'));
      close.type = 'button';
      const hero = el('header','bm-skill-hero');
      hero.append(skillArt(beast, entry), el('h3','',titleFor(entry)));
      detail.replaceChildren(close, hero);
      const tags = el('div','bm-skills-tags');
      const activation = actionSummary(entry);
      if (activation) tags.append(el('span','bm-skill-action',activation));
      for (const cat of categoryKeys(beast, item, entry.attack)) {
        const tag = el('span');
        tag.append(icon(catalogBrushIconPath('categories', cat.key)), document.createTextNode(categoryName(cat)));
        tags.append(tag);
      }
      if (tags.children.length) detail.append(tags);
      const rows = [
        [local('Попадание','Влучання'), item.toHit], [local('Урон','Шкода'), item.damage],
        [local('Дистанция','Відстань'), item.range], [local('Ограничение','Обмеження'), item.cd]
      ];
      const fields = el('dl');
      rows.forEach(([name, value]) => {
        if (value != null && value !== '') fields.append(el('dt','',name), el('dd','',rawText(value)));
      });
      if (Array.isArray(item.damageTypes) && item.damageTypes.length) {
        const types = el('dd','bm-skill-damage-types');
        item.damageTypes.forEach(value => {
          const key = zgDamageAssetKey(value);
          const type = el('span');
          if (key) type.append(icon(catalogBrushIconPath('damage', key)));
          type.append(document.createTextNode(rawText(value)));
          types.append(type);
        });
        fields.append(el('dt','',local('Тип урона','Тип шкоди')), types);
      }
      if (Array.isArray(item.statuses) && item.statuses.length) {
        fields.append(el('dt','',local('Состояния','Стани')), el('dd','',item.statuses.map(rawText).join(' · ')));
      }
      if (fields.children.length) detail.append(fields);
      if (item.desc) {
        // In legacy text the first parenthesis is a separate activation or timing note.
        const text = rawText(item.desc);
        const rubric = /^\(([^)]+)\)\s*\n/.exec(text);
        if (rubric) {
          const note = rubric[1].split(/,\s*/).filter(part =>
            !activation || !/^(?:(?:короткое|долгое|длинное) действие|(?:коротка|довга) дія|реакция|реакція)$/i.test(part)
          ).join(' · ');
          if (note) detail.append(el('p','bm-skill-note',note));
        }
        const prose = rubric ? text.slice(rubric[0].length) : text;
        if (prose) detail.append(el('p','bm-skill-rule',prose));
      }
      for (const part of entry.continuation) {
        detail.append(el('h4','',rawText(part.name)), el('p','bm-skill-rule',rawText(part.desc)));
      }
      list.hidden = true;
      header.hidden = true;
      budget.hidden = true;
      detail.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      parent.scrollTop = 0;
      animateFrom(detail, buttonY - detail.getBoundingClientRect().top);
      close.focus({preventScroll:true});
      function collapse() {
        const y = detail.getBoundingClientRect().top;
        detail.hidden = true;
        detail.replaceChildren();
        detail.onkeydown = null;
        list.hidden = false;
        header.hidden = false;
        budget.hidden = false;
        button.setAttribute('aria-expanded','false');
        parent.scrollTop = top;
        animateFrom(button, y - button.getBoundingClientRect().top);
        button.focus({preventScroll:true});
      }
      close.onclick = collapse;
      detail.onkeydown = event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); collapse(); }
      };
    }

    function fillList() {
      list.replaceChildren();
      const visible = entries.filter(row => picker.value === 'all' || picker.value === row.kind);
      list.classList.toggle('is-short', visible.length > 0 && visible.length <= 3);
      for (const entry of visible) {
        const btn = el('button', 'bm-skills-row');
        btn.type = 'button';
        btn.setAttribute('aria-expanded','false');
        const copy = el('span','bm-skills-copy');
        copy.append(el('b','',titleFor(entry)));
        const hint = entry.item.damage || entry.item.cd;
        if (hint) copy.append(el('small','',rawText(hint)));
        else if (actionSummary(entry)) copy.append(el('small','',actionSummary(entry)));
        btn.append(skillArt(beast, entry));
        btn.append(copy);
        const badges = el('span','bm-skills-badges');
        for (const cat of categoryKeys(beast, entry.item, entry.attack)) {
          badges.append(icon(catalogBrushIconPath('categories', cat.key), categoryName(cat)));
        }
        const arrow = el('span','bm-skills-chevron','›');
        arrow.setAttribute('aria-hidden','true');
        btn.append(badges, arrow);
        btn.onclick = () => open(entry, btn);
        list.append(btn);
      }
      if (!visible.length) list.append(el('p','bm-skills-empty', local('Умений пока нет.','Умінь поки немає.')));
    }
    picker.onchange = fillList;
    fillList();
    header.append(picker);
    panel.append(header, budget, list, detail);
    return panel;
  }

  window.ZGBestiaryMobileSkills = {render};
})();
