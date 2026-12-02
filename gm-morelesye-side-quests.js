// The same delivery quest has a local chapter on each settlement map.
// Source and spoiler boundaries: GLOBAL_LORE.md, prep.morelesye.grenn-and-fish.
(function (w) {
  'use strict';

  function step(id, pinId, name, nameUk, description, descriptionUk) {
    return {id, pinId, name, nameUk, description, descriptionUk};
  }

  const daughter = {
    id: 'tomas-daughter-of-the-sea', name: 'Томас Гренн · Дочь моря', nameUk: 'Томас Ґренн · Донька моря',
    steps: [
      step('two-notices', 'notice-board', 'Два объявления о ночлеге', 'Два оголошення про нічліг',
        'Один листок ведёт к зелёной двери Феаны у моря. Другой предлагает комнаты у леса за 5 медяков в ночь. О цене можно договориться, печь гости топят сами. Пусть каждый решит, где ночевать.',
        'Один аркуш скеровує до зелених дверей Феани біля моря. На другому пропонують кімнати біля лісу за 5 мідяків за ніч. Про ціну можна домовитися, піч гості розпалюють самі. Нехай кожен вирішить, де ночувати.'),
      step('daughters-room', 'tomas-house', 'Кукла у зеркала', 'Лялька біля дзеркала',
        'Днём Томас ставит чай. Молодой гостье он охотно уступит маленькую комнату. На столике у зеркала сидит фарфоровая кукла с трещиной на щеке. Если спросят, чья она, хозяин скажет, что её оставила дочь.',
        'Удень Томас подає чай. Молодій гості він охоче віддасть маленьку кімнату. На столику біля дзеркала сидить порцелянова лялька з тріщиною на щоці. Якщо спитають, чия вона, господар скаже, що її залишила донька.'),
      step('family-graves', 'graveyard', 'Два соседних надгробия', 'Два сусідні надгробки',
        'Если герои задержатся у семейных могил, они прочтут два имени: Марилена Гренн и Элин Гренн. Первая могила старше. Томас потерял жену в шторм шесть лет назад, а семнадцатилетнюю дочь — полгода назад. О месте её гибели в деревне ходят лишь слухи.',
        'Якщо герої затримаються біля родинних могил, вони прочитають два імені: Марілена Ґренн та Елін Ґренн. Перша могила давніша. Томас втратив дружину під час шторму шість років тому, а сімнадцятирічну доньку — пів року тому. Де вона загинула, селяни напевне не знають.'),
      step('cellar-book', 'tomas-house', 'Пометки на полях', 'Нотатки на берегах',
        'В подвале под лампой лежит кожаный фолиант. Кто раскроет его, найдёт пометки Томаса о возвращении утонувшей души. В описании обряда не сходятся детали. Рядом коробочка с ракушками и бусинами. У героев есть повод расспросить хозяина ещё засветло.',
        'У підвалі під лампою лежить фоліант у шкіряній палітурці. Хто його розгорне, знайде нотатки Томаса про повернення душі потопельниці. В описі обряду є розбіжності. Поруч коробочка з мушлями й намистинами. Герої можуть розпитати господаря ще завидна.'),
      step('night-guest', 'tomas-house', 'Предложение на ночь', 'Частування на ніч',
        'Вечером Томас предлагает настойку для согрева. Спросите, кто выпьет. Спасбросок Телосложения от сна делает только выпивший. Если выбранная Томасом гостья уснёт, он попытается унести её к морю. Если она останется в сознании, он попробует обмануть её или оглушить. Дайте гостье возможность поднять тревогу.',
        'Увечері Томас пропонує настоянку, щоб зігрітися. Спитайте, хто вип’є. Ряткидок Статури проти сну робить лише той, хто випив. Якщо обрана Томасом гостя засне, він спробує винести її до моря. Якщо вона лишиться при тямі, він спробує її обдурити чи оглушити. Дайте гості можливість здійняти тривогу.'),
      step('shore-choice', 'docks', 'Вниз к воде', 'Униз до води',
        'Доки отмечают спуск к воде. Если Томасу удалось унести гостью, он достаёт на берегу чёрный стеклянный глаз. Если его остановят, он признается, что надеялся вернуть дочь. Если никто не вмешается, он утопит гостью, а утром будет стоять у моря. Сработает ли обряд, неизвестно.',
        'Доки позначають спуск до води. Якщо Томасові вдалося винести гостю, на березі він дістає чорне скляне око. Якщо його зупинять, він зізнається, що сподівався повернути доньку. Якщо ніхто не втрутиться, він утопить гостю, а вранці стоятиме біля моря. Чи подіє обряд, невідомо.')
    ]
  };

  // Upgrade only the old, unedited house stages. The existing pin-only route
  // still works when a master uses a different floor or has removed a spot.
  const houseStops = {
    'daughters-room': 'mirror-doll',
    'cellar-book': 'cellar-stairs',
    'night-guest': 'evening-table'
  };

  // Exact earlier RU/UK copies. Never replace a GM's translation, title or destination.
  const earlierCopy = {
    'grub-midnight/commission': [
      'Дайте прочесть объявление о работе от 15 золотых. Из-за доски видны заколоченные окна дома. За разрешением и ключом стражник Салмир Толкач пошлёт к Хранителю.',
      'Дайте прочитати оголошення про роботу від 15 золотих. За дошкою видно забиті вікна будинку. По дозвіл на ключ вартовий Салмір Штовхач пошле до Хранителя.'],
    'grub-midnight/archive': [
      'С разрешением Хранителя Салмир отдаст ключ. Если герои ищут Аркариуса по листку с верстака, Гердлин может допустить их к журналу в архиве. Прочитав его, они узнают про гроб с цепями и часы-приманку.',
      'З дозволу Хранителя Салмір віддасть ключ. Якщо герої шукають Аркаріуса за аркушем із верстака, Гердлін може допустити їх до щоденника в архіві. Прочитавши його, вони дізнаються про труну з ланцюгами й годинник-принаду.'],
    'grub-midnight/bait': [
      'Ночью над могилой Аркариуса можно услышать тиканье (Восприятие 14). Если могилу откроют, на запястье мага найдут остранитовые часы, при нём — ключ от ритуального гроба. Эти часы поведут Германа за собой. Заранее решите, кто их понесёт.',
      'Уночі над могилою Аркаріуса можна почути цокання (Сприйняття 14). Якщо могилу відкриють, на зап’ястку мага знайдуть остранитовий годинник, при ньому — ключ від обрядової труни. За цим годинником Герман піде слідом. Заздалегідь домовтеся, хто його понесе.'],
    'morelesye-lighthouse-inquiry/grub-offer': [
      'Если герои приняли условия, Салмир может выдать ключ. В самом доме историю продолжает задание «Мракочас». Верните партию к переговорам после её решения. Если отказались от работы, остаются свидетели и дорога к маяку.',
      'Якщо герої пристали на умови, Салмір може видати ключ. У самому будинку історію продовжує завдання «Морокочас». Поверніться до перемовин, коли загін владнає цю справу. У разі відмови залишаються свідки й дорога до маяка.'],
    'tomas-daughter-of-the-sea/night-guest': [
      'Если гости остались, вечером Томас предлагает настойку для согрева. Сначала спросите, кто её берёт. Только выпивший делает спасбросок Телосложения от сна. При отказе или удачном броске гость остаётся в сознании и может позвать остальных.',
      'Якщо гості лишилися ночувати, увечері Томас пропонує настоянку, щоб зігрітися. Спершу спитайте, хто її бере. Лише той, хто випив, робить ряткидок Статури проти сну. Якщо відмовився або встояв, може покликати інших.'],
    'tomas-daughter-of-the-sea/shore-choice': [
      'Если Томас сумел унести гостью из дома, у воды он достаёт чёрный стеклянный глаз. Доки отмечают спуск на берег. Если его остановят, он признается, что надеялся вернуть дочь. Герои решают, позвать ли стражу, остаться с ним или уйти. Успех обряда неизвестен.',
      'Якщо Томасові вдалося винести гостю з дому, біля води він дістає чорне скляне око. Доки позначають спуск на берег. Якщо його зупинять, він зізнається, що сподівався повернути доньку. Герої вирішують, чи кликати варту, залишитися з ним або піти. Чи подіє обряд, невідомо.'],
    'cursed-house/ground/front-door': [
      'Снаружи на ставнях брус, цепь и замок (Сл 14). Ключ у Салмира Толкача. Он отдаст его с разрешения Берегозора.',
      'Знадвору на віконницях брус, ланцюг і замок (Ск 14). Ключ у Салміра Штовхача. Він віддасть його з дозволу Берегозора.'],
    'elder/hall-common/barracks': [
      'Вдоль стены четыре койки. Здесь часто бывает Салмир Толкач. Если Хранитель разрешил открыть дом часовщика, у Салмира можно получить ключ.',
      'Уздовж стіни чотири ліжка. Тут часто буває Салмір Штовхач. Якщо Хранитель дозволив відчинити дім годинникаря, у Салміра можна взяти ключ.']
  };
  function reviewedDescription(path, saved, current) {
    const old = earlierCopy[path];
    if (!old || !saved || saved.name !== current.name || saved.nameUk !== current.nameUk ||
        saved.description !== old[0] || saved.descriptionUk !== old[1] ||
        (current.description === old[0] && current.descriptionUk === old[1])) return null;
    return {description:current.description, descriptionUk:current.descriptionUk};
  }

  function buildQuestReview(snapshot) {
    const map = snapshot.map?.document.map;
    if (!map || snapshot.mapKey !== w.ZargotaMorelesyeSideQuests.mapKey) return null;
    const quests = [], places = [];
    for (const quest of [...(w.ZargotaMorelesyeQuests?.quests || []), daughter, ...(w.ZargotaTownHall?.map.quests || [])]) {
      const previous = map.quests?.find(row => row.id === quest.id);
      if (!previous) continue;
      const steps = [];
      for (const step of quest.steps) {
        const saved = previous.steps.find(row => row.id === step.id);
        const copy = reviewedDescription(quest.id + '/' + step.id, saved, step);
        if (!copy || saved.pinId !== step.pinId) continue;
        const pin = map.pins.find(row => row.id === saved.pinId);
        if (!pin) continue;
        const floor = pin.plans?.find(row => row.id === saved.floorId);
        if (saved.floorId && !floor || saved.spotId && !floor?.spots?.some(row => row.id === saved.spotId)) continue;
        steps.push({...saved, ...copy});
      }
      if (steps.length) quests.push({id:quest.id, steps});
    }
    for (const place of [...(w.ZargotaGrubFloorPlans?.places || []), ...(w.ZargotaTownHall?.places || [])]) {
      const pin = map.pins.find(row => row.id === place.id);
      if (!pin?.plans) continue;
      const plans = [];
      for (const plan of place.plans) {
        const floor = pin.plans.find(row => row.id === plan.id && row.image === plan.image);
        if (!floor?.spots) continue;
        const spots = [];
        for (const spot of plan.spots) {
          const saved = floor.spots.find(row => row.id === spot.id);
          const copy = reviewedDescription([pin.id, floor.id, spot.id].join('/'), saved, spot);
          if (copy) spots.push({id:spot.id, ...copy});
        }
        if (spots.length) plans.push({id:plan.id, spots});
      }
      if (plans.length) places.push({id:pin.id, plans});
    }
    if (!quests.length && !places.length) return null;
    const patch = {format:'zargota-gm-map-patch', version:1, mapKey:snapshot.mapKey};
    if (quests.length) patch.map = {quests};
    if (places.length) patch.places = places;
    return patch;
  }

  function buildTomasRooms(snapshot, packet = w.ZargotaTomasRooms) {
    const map = snapshot.map?.document.map;
    if (!map || !packet || packet.mapKey !== snapshot.mapKey) return null;
    const house = map.pins.find(pin => pin.id === 'tomas-house');
    const source = packet.places.find(place => place.id === 'tomas-house').plans[0];
    const existing = house?.plans?.find(plan => plan.id === source.id);
    const floor = house && (existing || source);
    const patch = {format:packet.format, version:packet.version, mapKey:packet.mapKey};
    if (house && !existing) {
      // Floor contacts have their own one-time migration for both new and saved plans.
      const spots = source.spots.map(({people, ...spot}) => spot);
      patch.places = [{id:house.id, plans:[{...source, spots}]}];
      const owned = new Set(snapshot.state.templates.map(entry => entry.key));
      const documents = (packet.documents || []).filter(entry => !owned.has(entry.key));
      if (documents.length) patch.documents = documents;
    }
    const previous = map.quests?.find(quest => quest.id === daughter.id);
    const steps = [];
    for (const original of daughter.steps) {
      if (!map.pins.some(pin => pin.id === original.pinId)) continue;
      const spotId = houseStops[original.id];
      const canLink = floor?.image === source.image && floor.spots?.some(spot => spot.id === spotId);
      if (previous) {
        const stored = previous.steps.find(step => step.id === original.id);
        const saved = stored && {...stored, ...reviewedDescription(daughter.id + '/' + original.id, stored, original)};
        if (!canLink || !saved || saved.floorId || saved.spotId ||
            !Object.keys(original).every(field => saved[field] === original[field])) continue;
      }
      steps.push(canLink ? {...original, floorId:floor.id, spotId} : original);
    }
    if (steps.length) {
      patch.map = {quests:[previous ? {id:daughter.id, steps} : {...daughter, steps}]};
    }
    return patch.places || patch.map ? patch : null;
  }

  function buildTownHall(snapshot, packet = w.ZargotaTownHall) {
    const map = snapshot.map?.document.map;
    const hall = map?.pins.find(pin => pin.id === 'elder');
    if (!hall || !packet || packet.mapKey !== snapshot.mapKey) return null;
    const plans = packet.places.find(pin => pin.id === hall.id).plans;
    const savedPlans = hall.plans || [];
    const additions = plans.filter(plan => !savedPlans.some(saved => saved.id === plan.id));
    const available = [...savedPlans, ...additions];
    const patch = {format:packet.format, version:packet.version, mapKey:packet.mapKey};

    function hasHallTarget(floorId, spotId) {
      const saved = available.find(plan => plan.id === floorId);
      return saved && plans.some(plan => plan.id === floorId && plan.image === saved.image) &&
        (!spotId || saved.spots?.some(spot => spot.id === spotId));
    }
    if (additions.length) {
      const owned = new Set(snapshot.state.templates.map(row => row.key));
      const newDocuments = (packet.documents || []).filter(row => !owned.has(row.key));
      const knownDocuments = new Set([...snapshot.state.templates.filter(row => row._special === 'document'),
        ...newDocuments].map(row => row.key));
      const installable = additions.map(plan => ({...plan, spots:(plan.spots || []).map(spot => {
        const {people, ...entry} = spot;
        if (entry.documents) entry.documents = entry.documents.filter(row => knownDocuments.has(row.key));
        if (entry.destinationFloorId && !hasHallTarget(entry.destinationFloorId, entry.destinationSpotId)) {
          delete entry.destinationFloorId;
          delete entry.destinationSpotId;
        }
        return entry;
      })}));
      patch.places = [{id:hall.id, plans:installable}];
      const referenced = new Set(installable.flatMap(plan =>
        (plan.spots || []).flatMap(spot => (spot.documents || []).map(row => row.key))));
      const documents = newDocuments.filter(row => referenced.has(row.key));
      if (documents.length) patch.documents = documents;
    }

    const quests = [];
    for (const quest of packet.map.quests) {
      if (map.quests?.some(saved => saved.id === quest.id)) continue;
      const steps = quest.steps.filter(step => map.pins.some(pin => pin.id === step.pinId)).map(step => {
        if (!step.floorId || hasHallTarget(step.floorId, step.spotId)) return step;
        const {floorId, spotId, ...atPlace} = step;
        return atPlace;
      });
      if (steps.length) quests.push({...quest, steps});
    }
    // Existing chapters keep their exact content and order. Only move an unchanged
    // village-level lead when its specific mark is available on the matching artwork.
    const links = [
      [w.ZargotaMorelesyeSideQuests, 'pluviy-fish-deliveries', 'keepers-account', 'hall-office', 'keepers-desk'],
      [w.ZargotaMorelesyeQuests, 'grub-midnight', 'archive', 'hall-archive', 'journal-case']
    ];
    for (const [source, questId, stepId, floorId, spotId] of links) {
      const original = source?.quests.find(q => q.id === questId)?.steps.find(s => s.id === stepId);
      const stored = map.quests?.find(q => q.id === questId)?.steps.find(s => s.id === stepId);
      const saved = stored && original && {...stored, ...reviewedDescription(questId + '/' + stepId, stored, original)};
      if (!original || !saved || saved.floorId || saved.spotId || !hasHallTarget(floorId, spotId)) continue;
      const fields = Object.keys(original);
      if (Object.keys(saved).length === fields.length && fields.every(field => original[field] === saved[field])) {
        quests.push({id:questId, steps:[{...original, floorId, spotId}]});
      }
    }
    if (quests.length) patch.map = {quests};
    return patch.map || patch.places ? patch : null;
  }

  function buildFloorPeople(snapshot, upgradeLegacy = false) {
    const map = snapshot.map?.document.map;
    const packets = [w.ZargotaTownHall, w.ZargotaTomasRooms];
    if (!map || packets.some(packet => !packet || packet.mapKey !== snapshot.mapKey)) return null;

    const owned = new Map(snapshot.state.templates.map(entry => [entry.key, entry]));
    const newCards = new Map(packets.flatMap(packet => (packet.people || []).map(person => [person.key, person])));
    const people = new Map();
    function contactsForSpot(spot, saved) {
      if (!saved || saved.name !== spot.name || saved.nameUk !== spot.nameUk || saved.action !== spot.action) return [];
      if (Object.prototype.hasOwnProperty.call(saved, 'people')) {
        // The first token layout stored bare keys. Only upgrade its exact, unmoved cast.
        const previous = saved.people || [], source = spot.people || [];
        if (!upgradeLegacy || saved.x !== spot.x || saved.y !== spot.y || previous.length !== source.length ||
            !previous.every((row, index) => row.key === source[index].key && Object.keys(row).length === 1)) return [];
        return source.filter(row => owned.get(row.key)?._special === 'person' && Number.isFinite(row.x) && Number.isFinite(row.y));
      }
      return (spot.people || []).filter(({key}) => {
        if (owned.has(key)) return owned.get(key)._special === 'person';
        if (!newCards.has(key)) return false;
        people.set(key, newCards.get(key));
        return true;
      });
    }

    const places = [];
    for (const sourcePlace of packets.flatMap(packet => packet.places)) {
      const savedPlace = map.pins.find(pin => pin.id === sourcePlace.id);
      if (!savedPlace?.plans) continue;
      const plans = [];
      for (const source of sourcePlace.plans) {
        const saved = savedPlace.plans.find(plan => plan.id === source.id && plan.image === source.image);
        if (!saved?.spots) continue;
        const spots = [];
        for (const spot of source.spots) {
          const contacts = contactsForSpot(spot, saved.spots.find(entry => entry.id === spot.id));
          if (contacts.length) spots.push({id:spot.id, people:contacts});
        }
        if (spots.length) plans.push({id:source.id, spots});
      }
      if (plans.length) {
        const addition = {id:sourcePlace.id, plans};
        const newResidents = new Set(plans.flatMap(plan => plan.spots.flatMap(spot =>
          spot.people.filter(row => people.has(row.key)).map(row => row.key))));
        if (newResidents.size) addition.people = [...newResidents].map(key => ({key}));
        places.push(addition);
      }
    }
    if (upgradeLegacy) {
      for (const card of newCards.values()) {
        const saved = owned.get(card.key);
        if (card.image && saved?._special === 'person' && !saved.iconPath && !saved.ability?.iconAsset &&
            saved.ability?.name === card.name && saved.ability.nameUk === card.nameUk) {
          people.set(card.key, {key:card.key, image:card.image});
        }
      }
    }
    if (!places.length && !people.size) return null;
    const patch = {format:'zargota-gm-map-patch', version:1, mapKey:snapshot.mapKey, places};
    if (people.size) patch.people = [...people.values()];
    return patch;
  }

  const fish = {id: 'pluviy-fish-deliveries', name: 'Плувий · Куда пропала рыба?', nameUk: 'Плувій · Куди поділася риба?'};
  w.ZargotaEbgSideQuests = {
    mapKey: 'document:ebg-map-v1',
    quests: [{...fish, steps: [
      step('publican', 'tavern', 'Просьба Плувия', 'Прохання Плувія',
        'В «Сладком Кайфе» Плувий жалуется: двенадцать дней из Морелесья нет ни рыбы, ни ракушек. Обычно оттуда снабжают полдолины. Ему нужно узнать, что случилось. За вести он может предложить 10 серебряных, если герои с ним договорятся.',
        'У «Солодкому Кайфі» Плувій скаржиться: дванадцять днів із Морелісся немає ані риби, ані мушель. Зазвичай звідти постачають пів долини. Він хоче знати, що сталося. За звістку може запропонувати 10 срібних, якщо герої з ним домовляться.'),
      step('report-back', 'tavern', 'Ответ трактирщику', 'Відповідь шинкареві',
        'Когда отряд вернётся, Плувий спросит, есть ли у рыбаков улов и пойдёт ли обоз. Пусть герои расскажут, что видели и что ещё предстоит выяснить. Сверьтесь с условиями, о которых они договорились перед дорогой.',
        'Коли загін повернеться, Плувій спитає, чи мають рибалки улов і чи вирушить обоз. Нехай герої розкажуть, що бачили й що ще треба з’ясувати. Пригадайте, про яку плату вони домовилися перед дорогою.')
    ]}]
  };

  w.ZargotaMorelesyeSideQuests = {
    mapKey: 'document:morelesye-lighthouse-v1',
    roomsQuestId: daughter.id,
    buildTomasRooms,
    buildTownHall,
    buildFloorPeople,
    buildQuestReview,
    quests: [daughter, {...fish, steps: [
      step('morning-catch', 'fish-market', 'Утренний улов', 'Ранковий улов',
        'До полудня на прилавках ещё бьётся рыба. Если герои ищут груз для Плувия, дайте им взглянуть на доску весовщика. Местные покупки записаны, а строка вывоза в долину пуста. Теперь есть о чём спросить на пристани.',
        'До полудня на прилавках іще тріпоче риба. Якщо герої розшукують вантаж для Плувія, покажіть їм дошку вагаря. Місцеві покупки записано, а рядок про відправку в долину порожній. Тепер є про що спитати на пристані.'),
      step('ask-at-wharf', 'docks', 'Сети на пристани', 'Сіті на пристані',
        'Остарх иногда помогает чинить сети. Если его застали здесь, он может рассказать, что Гарда в последнее время нанимает чужаков. За приказами об отправке груза придётся обратиться к Хранителю. Остарху неизвестно, кто перехватил поставки.',
        'Остарх іноді допомагає лагодити сіті. Якщо застали його тут, він розповість, що останнім часом Гарда наймає чужинців. Про розпорядження щодо вантажів доведеться питати Хранителя. Хто перехопив постачання, Остарх не знає.'),
      step('keepers-account', 'elder', 'Вопрос Хранителю', 'Запитання до Хранителя',
        'Каземиру можно показать письмо барона или объяснить, зачем пришли. Хранитель на приёме ссылается на туман и охрану маяка. Мастеру: вывоз морепродуктов и фолиантов пресекла «Щепотка Ночи». Для Плувия важно, какую часть этого герои сумели подтвердить.',
        'Каземірові можна показати лист барона або пояснити, чому прийшли. На прийомі Хранитель посилається на туман і охорону маяка. Майстру: вивезення морепродуктів і фоліантів зупинила «Щіпка Ночі». Для Плувія важить, що саме героям вдалося підтвердити.')
    ]}]
  };
})(window);
