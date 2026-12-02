// The aliases belong to the GM dossiers. The lighthouse holds the real Keeper.
(function (w) {
  'use strict';
  const mapKey = 'document:morelesye-lighthouse-v1';
  const link = (id, label, labelUk) => ({id, label, labelUk});
  const roster = link('gang-roster', 'Весь отряд «Щепотка Ночи»', 'Увесь загін «Щіпка Ночі»');
  const essa = link('morelesye-essa', 'Эсса Личико · облик Хранителя', 'Есса Личико · подоба Хранителя');
  const brandur = link('morelesye-brandur', 'Брандур Погребённый · Салмир Толкач', 'Брандур Похований · Салмір Штовхач');
  const tenril = link('morelesye-tenril', 'Тенриль Склизь · разведчик', 'Тенріль Слизь · розвідник');
  const seller = link('morelesye-shopkeeper', 'Подменный лавочник · Риван Горм', 'Підставний крамар · Ріван Горм');
  const watch = link('morelesye-gang-watch', 'Остальные наёмники и новая стража', 'Решта найманців і нова варта');
  const patron = link('morelesye-gniloslav', 'Куратор контракта · Гнилослав', 'Куратор контракту · Гнилослав');
  const captive = link('morelesye-garda', 'Пленник маяка · настоящий Гарда', 'Полонений маяка · справжній Гарда');
  const salmir = link('morelesye-salmir', 'Салмир · кому отдаст ключ', 'Салмір · кому віддасть ключ');
  const tail = link('morelesye-tail', 'Слежка от таверны и дом Тенриля', 'Стеження від шинку й дім Тенріля');
  const attack = link('morelesye-delmaris', 'Если начался «Гнев Дельмариса»', 'Якщо почався «Гнів Дельмаріса»');
  const members = [essa, brandur, tenril, seller, watch, patron];
  const byPlace = {
    tavern: [tail, tenril, watch],
    elder: [essa, brandur, tail],
    shop: [seller],
    lighthouse: [captive, watch],
    'cursed-house': [salmir],
    obelisk: [attack],
    'south-road': [watch]
  };
  const byFloor = {'hall-common':[brandur, salmir, watch], 'hall-office':[essa], 'hall-archive':[]};
  const bySpot = {
    barracks: [brandur, salmir], 'keepers-stairs': [brandur], 'guards-table': [watch],
    'audience-door': [watch], 'keepers-desk': [essa], wine: [essa]
  };
  function links(pinId, floorId, spotId) {
    const local = (pinId === 'elder' && (bySpot[spotId] || byFloor[floorId])) || byPlace[pinId] || [];
    return [...local, roster];
  }

  const coverKey = 'person:morelesye-uller';
  const legacyCover = {
    name: 'Уллер, сын Маты', nameUk: 'Уллер, син Мати',
    relation: 'Помощник торговца пряностями', relationUk: 'Помічник торговця прянощами',
    description: 'Носит свёртки и бумаги. Когда к нему обращаются, останавливается и отвечает кивком.',
    descriptionUk: 'Носить згортки й папери. Коли до нього звертаються, зупиняється й відповідає кивком.',
    lastKnownPlace: 'У складов на пути к маяку', lastKnownPlaceUk: 'Біля складів дорогою до маяка',
    image: 'images/npcs/morelesye-uller.webp'
  };
  function build(snapshot) {
    if (snapshot.mapKey !== mapKey || !snapshot.map) return null;
    const key = coverKey, templates = snapshot.state.templates;
    const contact = templates.find(entry => entry.key === key);
    if (!contact || contact._special !== 'person' || contact.archived) return null;
    const {image, ...fields} = legacyCover;
    const ability = contact.ability || {};
    if (contact.iconPath !== image || ability.iconAsset !== image ||
        Object.keys(ability).some(field => field !== 'iconAsset' && !(field in fields)) ||
        !Object.keys(fields).every(field => ability[field] === fields[field])) return null;
    if (contact.label !== fields.name || contact.labelUk !== fields.nameUk ||
        contact.description !== fields.description || contact.descriptionUk !== fields.descriptionUk ||
        Object.keys(contact).some(field => !['key','_special','ability','iconPath','label','labelUk','description','descriptionUk','archived'].includes(field))) return null;

    const isCover = row => (row.key || row) === key;
    const lighthouse = snapshot.map.document.map.pins.find(pin => pin.id === 'lighthouse');
    const oldRow = lighthouse?.people?.find(isCover);
    const defaultRow = oldRow && (typeof oldRow === 'string' || Object.keys(oldRow).length === 1);
    const assignedElsewhere = templates.some(entry => entry.document?.map?.pins?.some(pin => {
      const legacyPin = entry.key === mapKey && pin.id === 'lighthouse' && defaultRow;
      return (!legacyPin && pin.people?.some(isCover)) ||
        pin.plans?.some(plan => plan.spots?.some(spot => spot.people?.some(isCover)));
    }));
    if (!defaultRow && assignedElsewhere) return null;
    const patch = {format:'zargota-gm-map-patch', version:1, mapKey};
    if (defaultRow) patch.removeReferences = [{from:'lighthouse',group:'people',keys:[key]}];
    if (!assignedElsewhere) patch.people = [{key, archived:true}];
    return patch;
  }
  w.ZargotaMorelesyeGang = {mapKey, members, links, build};
})(window);
