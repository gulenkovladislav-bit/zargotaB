/* The reader shares the bestiary's full-width painting, scroll surface and tab bar. */
window.ZargotaMobileSpellDetail = (() => {
  'use strict';
  const layout = matchMedia('(max-width:820px), (max-height:560px) and (pointer:coarse)');
  const tabs = ['overview', 'learn', 'description'];
  const t = (ru, uk) => window.ZargotaI18n?.getLocale() === 'uk' ? uk : ru;
  const tr = value => window.ZargotaI18n?.translate(value) || value;
  const cleanTitle = text => String(text || '').replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, '').trim();
  const icon = key => '<img alt="" src="images/ui/brush-v2/bonuses/' + key + '.png">';
  const reader = () => document.querySelector('#detail-body .sm-reader');

  function showPainting(entry, src, name, opener) {
    const uk = window.ZargotaI18n?.getLocale() === 'uk';
    const authored = window.ZargotaSpellArtQuotes?.[entry.id];
    const quote = (uk ? entry.artQuoteUk : entry.artQuote) || authored?.[uk ? 1 : 0];
    const dialog = document.createElement('dialog');
    dialog.id = 'sm-painting';
    dialog.setAttribute('aria-labelledby','sm-painting-title');
    dialog.setAttribute('data-zg-i18n-skip','');
    dialog.innerHTML = '<button type="button" autofocus aria-label="' + t('Закрыть картину','Закрити картину') + '">×</button>' +
      '<figure><img src="' + escHTML(src) + '" alt=""><figcaption><h2 id="sm-painting-title">' + escHTML(name) + '</h2>' +
      (quote ? '<blockquote>«' + escHTML(quote) + '»</blockquote>' : '') + '</figcaption></figure>';
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (opener.isConnected && opener.getClientRects().length) opener.focus({preventScroll:true});
    }, {once:true});
    document.body.append(dialog);
    dialog.showModal();
  }

  function resourceRows(entry, useFields) {
    const text = catalogEntryText(entry, entry.cd).trim();
    const marker = /(?:🕒\s*)?(?:восстановление|відновлення)(?:\s+заряд[а-яіїєґ]*)?\s*:\s*/iu.exec(text);
    const capacity = marker ? text.slice(0,marker.index) : text;
    const recovery = marker ? text.slice(marker.index + marker[0].length) : '';
    function row(image, label, value) {
      return '<div class="sm-resource">' + icon(image) + '<em>' + label + '</em><span>' + escHTML(value.trim()) + '</span></div>';
    }
    let html = '';
    if (capacity.trim()) {
      if (/активн[а-яіїєґ]*\s+конструкт|одночасно|одновременно/iu.test(capacity) && !/раз[а-яіїєґ]*\s/iu.test(capacity)) {
        html += row('targets', t('Предел','Межа'), capacity);
      } else if (/заряд/iu.test(capacity) && recovery) {
        html += row('charge', t('Запас','Запас'), capacity);
      } else {
        html += row('recovery', t('Применение','Застосування'), capacity);
      }
    }
    if (recovery) html += row('recovery', t('Восстановление','Відновлення'), recovery);
    if (!html && text) html = row('recovery',t('Применение','Застосування'),text);
    // Promote an explicitly labelled duration, keeping any surrounding use rules.
    const duration = /^(?:длительность|тривалість)(?:\s+(?:эффекта|ефекту))?\s*:?\s*$/iu;
    for (const field of useFields) {
      const heading = cleanTitle(field.heading);
      if (duration.test(heading) && field.body) {
        html += row('duration',t('Длительность','Тривалість'),field.body);
        field.heading = field.body = '';
      } else if (/^(?:использование|використання|застосування)\s*:?$/iu.test(heading)) {
        const lines = field.body.split(/[\n\u2028]+/u);
        const pos = lines.findIndex(line => duration.test(cleanTitle(line)));
        if (pos >= 0 && lines[pos+1]?.trim()) {
          html += row('duration',t('Длительность','Тривалість'),lines[pos+1]);
          lines.splice(pos,2);
          field.body = lines.join('\n').trim();
        }
      }
    }
    return html ? '<div class="sm-resources">' + html + '</div>' : '';
  }

  function properties(entry) {
    function group(label, keys, definitions, draw) {
      const list = definitions.filter(item => keys?.includes(item.key));
      if (!list.length) return '';
      return '<div class="sm-property"><dt>' + label + '</dt><dd>' + list.map(item =>
        '<span>' + draw(item) + escHTML(item.key === 'aoe' ? t('По области','По області') : tr(item.label)) + '</span>'
      ).join('') + '</dd></div>';
    }
    return '<dl>' + group(t('Тип урона','Тип шкоди'), entry.damageTypes, DAMAGE_TYPES, catalogDamageIcon) +
      group(t('Воздействие','Вплив'), entry.categories, CATEGORIES, catalogCategoryIcon) + '</dl>';
  }

  function rule(field, folded) {
    if (!field.heading && !field.body) return '';
    const helper = window.ZargotaSpellDetailContent;
    const heading = cleanTitle(field.heading);
    // Some imported records repeat the section heading on the first line of the body.
    const lines = field.body.split(/\r?\n|\u2028/u);
    if (heading && cleanTitle(lines[0]).toLocaleLowerCase() === heading.toLocaleLowerCase()) lines.shift();
    const paragraphs = helper.paragraphs(lines.join('\n')).map(line => '<p>' + helper.highlight(line) + '</p>').join('');
    if (folded && heading && paragraphs) return '<details><summary>' + escHTML(heading) + '</summary>' + paragraphs + '</details>';
    return '<section class="sm-rule">' + (heading ? '<h3>' + escHTML(heading) + '</h3>' : '') + paragraphs + '</section>';
  }

  function render(entry, initialTab) {
    const host = document.getElementById('detail-body');
    const tx = value => catalogEntryText(entry,value);
    const name = cleanTitle(tx(entry.name)) || t('Без названия','Без назви');
    const src = window.ZargotaSpellArt?.resolve(entry);
    const openArt = t('Рассмотреть картину','Розглянути картину');
    const artLabel = escHTML(openArt + ' — ' + name);
    const picture = src ? '<button type="button" class="bm-art" data-painting aria-label="' + artLabel +
      '"><img src="' + escHTML(src) + '" alt="" decoding="async"></button>' : '';
    const type = SPELL_TYPES.find(item => item.key === entry.spellType);
    const meta = (type ? '<span>' + catalogTypeIcon(type) + escHTML(tr(type.label)) + '</span>' : '') +
      (entry.level != null && entry.level !== '' ? '<span>' + zgBeastBadgeIcon('level') + t('Уровень','Рівень') + ' ' + escHTML(tr(String(entry.level))) + '</span>' : '');
    const fields = window.ZargotaSpellDetailContent.sections(entry, tx, t);
    // Primary rules stay in sight. Each optional or restriction block keeps its own title and body.
    const primaryCount = Number(!!String(entry.effect || '').trim()) + Number(!!String(entry.battle || '').trim());
    const overview = '<header class="bm-hero">' + picture + '<h1>' + escHTML(name) + '</h1></header>' +
      '<div class="bm-meta">' + meta + '</div>' + resourceRows(entry,fields.use) +
      fields.use.slice(0, primaryCount).map(field => rule(field,false)).join('') + properties(entry) +
      fields.use.slice(primaryCount).map(field => rule(field,true)).join('');
    const heading = '<h2 class="bm-name">' + escHTML(name) + '</h2>';
    const learning = (entry.klasse ? rule({heading:t('Классы','Класи'),body:tx(entry.klasse)},false) : '') +
      fields.learn.map(field => rule(field,false)).join('');
    const school = entry.school === 'custom' ? entry.schoolCustom : entry.school;
    const description = (src ? '<button type="button" data-painting class="sm-inspect"><img alt="" loading="lazy" src="' +
      escHTML(src) + '"><span>' + openArt + ' ↗</span></button>' : '') +
      [school,entry.tip].filter(Boolean).map(value => '<p class="sm-note">' + escHTML(tx(value)) + '</p>').join('') +
      fields.description.map(field => rule(field,false)).join('');
    const labels = [t('Обзор','Огляд'),t('Изучение','Вивчення'),t('Описание','Опис')];
    const contents = [overview,heading + (learning || '<p>' + t('Условия изучения не указаны.','Умови вивчення не вказано.') + '</p>'),
      heading + description + '<div class="bm-admin"><button type="button" id="detail-edit-btn">' + t('Редактировать','Редагувати') +
      '</button><button type="button" id="detail-del-btn">' + t('Удалить','Видалити') + '</button></div>'];
    host.innerHTML = '<article class="sm-reader bm-detail" data-zg-i18n-skip><div class="bm-scroll">' +
      tabs.map((key,i) => '<section class="bm-pane" role="tabpanel" aria-labelledby="sm-tab-' + key + '" id="sm-pane-' + key + '" hidden>' + contents[i] + '</section>').join('') +
      '</div><nav role="tablist" aria-label="' + t('Разделы заклинания','Розділи закляття') + '">' +
      tabs.map((key,i) => '<button type="button" role="tab" id="sm-tab-' + key + '" aria-controls="sm-pane-' + key + '" data-tab="' + key + '">' +
        labels[i] + '</button>').join('') + '</nav></article>';
    const card = host.firstElementChild, scroll = card.querySelector('.bm-scroll');
    const positions = new Map();
    const buttons = Array.from(card.querySelectorAll('[role=tab]'));
    function select(key) {
      if (card.dataset.tab === key) return;
      positions.set(card.dataset.tab, scroll.scrollTop);
      card.dataset.tab = key;
      for (const button of buttons) {
        const active = button.dataset.tab === key;
        button.setAttribute('aria-selected',String(active));
        button.tabIndex = active ? 0 : -1;
        document.getElementById(button.getAttribute('aria-controls')).hidden = !active;
      }
      scroll.scrollTop = positions.get(key) || 0;
    }
    buttons.forEach((button,i) => {
      button.onclick = () => select(button.dataset.tab);
      button.onkeydown = event => {
        const next = {ArrowRight:(i+1)%3,ArrowLeft:(i+2)%3,Home:0,End:2}[event.key];
        if (next === undefined) return;
        event.preventDefault(); select(tabs[next]); buttons[next].focus();
      };
    });
    card.querySelectorAll('[data-painting]').forEach(button => {button.onclick = () => showPainting(entry,src,name,button);});
    card.querySelector('#detail-edit-btn').onclick = () => openEdit(entry.id);
    card.querySelector('#detail-del-btn').onclick = () => deleteEntry(entry.id);
    select(tabs.includes(initialTab) ? initialTab : tabs[0]);
  }

  layout.addEventListener('change', () => {
    if (document.getElementById('page-detail')?.classList.contains('active')) openDetail(detailId);
  });
  return {layout,render,selectedTab:() => reader()?.dataset.tab};
})();
