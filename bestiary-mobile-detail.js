/* The catalog owns the creature record, its editor and its portrait viewer. */
(function () {
  'use strict';

  const layout = window.matchMedia('(max-width: 820px), (max-height: 560px) and (pointer: coarse)');
  const tabs = ['overview', 'skills', 'loot', 'description'];

  function render(host, beast, meta, initialTab) {
    const uk = window.ZargotaI18n?.getLocale() === 'uk';
    const t = (ru, ua) => uk ? ua : ru;
    const tr = value => window.ZargotaI18n?.translate(value) || value;
    const content = value => escHTML(beastEntryText(beast, value));
    const name = content(beast.name || meta.ui.unnamed);
    const labels = [t('Обзор', 'Огляд'), t('Умения', 'Уміння'), t('Добыча', 'Здобич'), t('Описание', 'Опис')];
    const metadata = [
      [zgBeastTypeIcon(meta.type.key, 'mini'), tr(meta.type.label)],
      [zgBeastThreatIcon(meta.threat.key), tr(meta.threat.label)],
      [zgBeastBadgeIcon('level'), beastLevelLabel(beast.level)],
      [zgBeastBadgeIcon('size'), tr(meta.size.label)]
    ].map(([icon,label]) => '<span>' + icon + escHTML(label) + '</span>').join('');

    const derived = [
      ['hp', t('Здоровье', 'Здоров’я'), beast.hp],
      ['armor', t('Защита', 'Захист'), beast.ac],
      ['speed', t('Скорость', 'Швидкість'), beast.speed],
      ['initiative', t('Инициатива', 'Ініціатива'), beast.initiative]
    ].map(([key,label,value]) => {
      const icon = zgStatIcon(key);
      return '<div class="bm-vital bm-' + key + '"><dt>' + label + '</dt><dd>' + icon + '<b>' + content(value ?? '—') + '</b></dd></div>';
    }).join('');

    const modifiers = [
      ['str','str','СИЛ','СИЛ'], ['int','int','ИНТ','ІНТ'], ['dex','dex','ЛОВ','СПР'],
      ['wis','per','ВОС','СПС'], ['con','con','ВЫН','ВИТ'], ['cha','cha','ХАР','ХАР']
    ].map(([prop,icon,ru,ua]) => {
      const value = beast[prop];
      const modifier = value == null || value === '' ? '—' : (Number(value) > 0 && !String(value).startsWith('+') ? '+' : '') + value;
      return '<div><dt>' + zgStatIcon(icon) + t(ru,ua) + '</dt><dd>' + escHTML(modifier) + '</dd></div>';
    }).join('');

    const defenses = [
      [t('Уязвимость','Вразливість'), beast.vulnerabilities],
      [t('Сопротивление','Опір'), beast.resistances],
      [t('Иммунитет','Імунітет'), beast.immunities]
    ].filter(([,values]) => values?.length).map(([label,values]) =>
      '<div><dt>' + label + '</dt><dd>' + values.map(content).join(' · ') + '</dd></div>'
    ).join('');

    const focus = (value, fallback) => value != null && value !== '' && Number.isFinite(+value) ? Math.max(0, Math.min(100, +value)) : fallback;
    const art = beast.portrait === 'images/beasts/beast_1775678137839.5496.png' && beast.portraitFocusX == null && beast.portraitFocusY == null
      ? 'images/ui/bestiary/raw-skeleton/overview.webp' : beast.portrait;
    const portrait = art
      ? '<button type="button" class="bm-art" aria-label="' + escHTML(meta.ui.imageTitle) + '"><img src="' + escHTML(art) + '" style="object-position:' + focus(beast.portraitFocusX, 50) + '% ' + focus(beast.portraitFocusY, 27) + '%" alt=""></button>'
      : '';
    const section = (key, html) => '<section class="bm-pane" id="bm-pane-' + key + '" aria-labelledby="bm-tab-' + key + '" role="tabpanel" hidden>' + html + '</section>';
    const overview = section('overview', '<header class="bm-hero">' + portrait + '<h1>' + name + '</h1></header>' +
      '<div class="bm-meta">' + metadata + '</div><dl class="bm-vitals">' + derived + '</dl><dl class="bm-modifiers">' + modifiers +
      '</dl>' + (defenses ? '<dl class="bm-defenses">' + defenses + '</dl>' : ''));

    const heading = '<h2 class="bm-name">' + name + '</h2>';
    const loot = (beast.loot || []).map(item => '<div class="bm-loot-item"><b>' + content(item.name || t('Предмет','Предмет')) + '</b>' +
      (item.desc ? '<p>' + content(item.desc) + '</p>' : '') + '</div>').join('');
    const description = [
      [labels[3], beast.description], [t('Роль','Роль'), beast.role], [t('Мировоззрение','Світогляд'), beast.alignment],
      [t('Семейство','Родина'), beast.family], [meta.ui.plan, beast.behavior], [meta.ui.lore, beast.lore], [meta.ui.variants, beast.variants]
    ].filter(([,value]) => value).map(([label,value]) => '<h3>' + escHTML(label) + '</h3><p>' + content(value) + '</p>').join('');
    const admin = '<div class="bm-admin"><button type="button" data-edit>' + meta.ui.edit + '</button><button type="button" data-delete>' + t('Удалить','Видалити') + '</button></div>';
    const nav = tabs.map((key,i) => '<button type="button" role="tab" id="bm-tab-' + key + '" aria-controls="bm-pane-' + key + '" data-tab="' + key + '">' + labels[i] + '</button>').join('');
    host.innerHTML = '<article class="bm-detail" data-zg-i18n-skip><div class="bm-scroll">' + overview + section('skills', '') +
      section('loot', heading + (loot || '<p>' + t('Добыча не указана.', 'Здобич не вказана.') + '</p>')) +
      section('description', heading + beastFieldSketchHtml(beast) + description + admin) + '</div><nav role="tablist" aria-label="' +
      t('Разделы карточки','Розділи картки') + '">' + nav + '</nav></article>';

    const card = host.firstElementChild;
    card.querySelector('.bm-art')?.addEventListener('click', () => openBeastLightbox(art));
    card.querySelector('[data-edit]').onclick = () => openBeastEditor(beast.id);
    card.querySelector('[data-delete]').onclick = () => deleteBeast(beast.id);
    const scroll = card.querySelector('.bm-scroll');
    const positions = new Map();
    const buttons = Array.from(card.querySelectorAll('[role="tab"]'));
    let selected;
    let skillsReady = false;
    function select(key) {
      if (selected === key) return;
      if (selected) positions.set(selected, scroll.scrollTop);
      if (key === 'skills' && !skillsReady) {
        card.querySelector('#bm-pane-skills').appendChild(window.ZGBestiaryMobileSkills.render(beast));
        skillsReady = true;
      }
      selected = key;
      card.dataset.tab = key;
      buttons.forEach(button => {
        const active = button.dataset.tab === key;
        button.setAttribute('aria-selected', String(active));
        button.tabIndex = active ? 0 : -1;
        card.querySelector('#' + button.getAttribute('aria-controls')).hidden = !active;
      });
      scroll.scrollTop = positions.get(key) || 0;
    }
    buttons.forEach((button,i) => {
      button.onclick = () => select(button.dataset.tab);
      button.onkeydown = event => {
        const next = {ArrowRight:(i+1)%4, ArrowLeft:(i+3)%4, Home:0, End:3}[event.key];
        if (next === undefined) return;
        event.preventDefault();
        buttons[next].focus();
        select(tabs[next]);
      };
    });
    select(tabs.includes(initialTab) ? initialTab : 'overview');
  }
  layout.addEventListener('change', () => {
    if (beastView === 'detail' && viewingBeastId != null) openBeastDetail(viewingBeastId);
  });
  window.ZGBestiaryMobileDetail = {layout, render};
})();
