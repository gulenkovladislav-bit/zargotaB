/* Encounter dressing from lore/session-recaps/2026-09-28-road-to-morelesye.md.
   The map is a reconstruction. Only the GM's local table receives this folder. */
(function (w) {
  'use strict';
  const art = 'images/maps/cedar-bridge-camp.webp';
  const loreArt = 'images/ui/character-lore/';
  function documentCard(id, kind, title, titleUk, text, textUk, icon) {
    const doc = {kind, title, titleUk, text, textUk, paper: 'parchment'};
    return {key: 'document:cedar-' + id, _special: 'document', label: title, labelUk: titleUk,
      description: text, descriptionUk: textUk, iconPath: icon,
      ability: {name: title, nameUk: titleUk, kind, iconAsset: icon}, document: doc};
  }
  function person(id, name, nameUk, role, roleUk, text, textUk) {
    return {key: 'person:cedar-' + id, _special: 'person', label: name, labelUk: nameUk,
      description: text, descriptionUk: textUk, iconPath: '',
      ability: {name, nameUk, relation: role, relationUk: roleUk, description: text, descriptionUk: textUk,
        lastKnownPlace: 'Лагерь у переправы', lastKnownPlaceUk: 'Табір біля переправи'}};
  }
  function item(id, name, nameUk, description, descriptionUk, image) {
    return {id: 'cedar-' + id, _item: true, category: 'other', cat: 'other', name, nameUk,
      label: name, labelUk: nameUk, desc: description, descUk: descriptionUk, description, descriptionUk, image};
  }
  const map = documentCard('map', 'place', 'Переправа у кедрового пня', 'Переправа біля кедрового пня',
    'Лагерь на дороге к Морелесью.', 'Табір на дорозі до Морелісся.', art);
  const resume = documentCard('encounter', 'note', 'На чём остановились', 'Де зупинилися',
    'Дымовая стрела выгнала отряд из пня. Лупоглазик раскусил колбу с молниями. Вротик держит пленника с двумя колбами. Он собирался толкнуть его к главарю. По Вротику выстрелили из арбалета, Мелисса атаковала, Лин’Ин выпустила искры. Исход этих действий ещё предстоит определить.',
    'Димова стріла вигнала загін із пня. Лупоглазик розкусив колбу з блискавками. Вротік тримає полоненого з двома колбами. Він збирався штовхнути його до ватажка. У Вротіка вистрілили з арбалета, Мелісса атакувала, Лін’Ін випустила іскри. Наслідки цих дій ще належить визначити.', loreArt + 'notes.webp');
  const bounty = documentCard('bounty', 'note', 'Награды за розыск', 'Винагороди за розшук',
    'За Вротика обещаны 500 золотых. За его брата Скифа — ещё 500. Среди показанных объявлений о розыске Мелиссы не было.',
    'За Вротіка обіцяють 500 золотих. За його брата Скіфа — ще 500. Серед показаних оголошень про розшук Мелісси не було.', loreArt + 'notes.webp');
  const letter = documentCard('letter', 'note', 'О письме барона Берегозору', 'Про лист барона до Берегозора',
    'Отряд прочёл письмо барона. Он требует от Берегозора снять торговые ограничения.',
    'Загін прочитав лист барона. Він вимагає від Берегозора зняти торговельні обмеження.', loreArt + 'notes.webp');
  const leader = person('leader', 'Главарь Рваной Сети', 'Ватажок Рваної Сітки', 'Главарь банды', 'Ватажок банди',
    'Возглавляет подростков из Рваной Сети. Ему около шестнадцати.', 'Очолює підлітків із Рваної Сітки. Йому близько шістнадцяти.');
  const hostage = person('hostage', 'Пленник с колбами', 'Полонений із колбами', 'Участник Рваной Сети', 'Учасник Рваної Сітки',
    'Во время схватки его удерживал Вротик. При нём красная и зелёно-фиолетовая колбы.', 'Під час сутички його тримав Вротік. При ньому червона й зелено-фіолетова колби.');
  map.document.image = art;
  map.document.map = {version: 1, image: art, pins: [
    {id: 'camp', x: .74, y: .31, name: 'Кедровый пень', nameUk: 'Кедровий пень',
      description: 'Эстерос устроил здесь лагерь.', descriptionUk: 'Естерос облаштував тут табір.',
      people: [leader.key, hostage.key], documents: [resume.key, bounty.key]},
    {id: 'bridge', x: .41, y: .55, name: 'Мост', nameUk: 'Міст', description: 'Неподалёку Мелисса и Лин’Ин обнаружили гонца.',
      descriptionUk: 'Неподалік Мелісса й Лін’Ін знайшли гінця.', documents: [letter.key]},
    {id: 'thicket', x: .16, y: .38, name: 'Чаща', nameUk: 'Хащі', description: 'Встреча с чащеблёками завершилась мирно.',
      descriptionUk: 'Зустріч із чащебльоками завершилася мирно.'}
  ]};
  w.ZargotaCedarCamp = {templates: [map, resume, leader, hostage, bounty, letter], items: [
    item('red-vial', 'Красная колба', 'Червона колба', 'Одна из колб пленника.', 'Одна з колб полоненого.', 'images/ui/item-icons/road-red-vial.webp'),
    item('green-violet-vial', 'Зелёно-фиолетовая колба', 'Зелено-фіолетова колба', 'Вторая колба пленника.', 'Друга колба полоненого.', 'images/ui/item-icons/road-green-violet-vial.webp'),
    item('gate-amulet', 'Амулет с воротами', 'Амулет із воротами', 'Появился рядом с Эстеросом после видения Мора.', 'З’явився поруч з Естеросом після видіння Мора.', 'images/ui/item-icons/road-gate-amulet.webp')
  ]};
})(window);
