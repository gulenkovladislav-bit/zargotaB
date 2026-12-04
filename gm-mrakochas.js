// Bundled witness of the source record for file:// tables without a loaded Bestiary.
// Keep creature mechanics in step with data.json; enrich only untouched stock prose.
(function (w) {
  const source = {
    "id": 1778219958329,
    "name": "Мракочас",
    "type": "cursed",
    "size": "medium",
    "level": 7,
    "alignment": "Проклятие / Одержимость",
    "role": "Охотник / Преследователь / Ужас локации",
    "threat": "settlement",
    "description": "Сухое тело, длинные лапы-крылья, кожа как старый пергамент. На потолке он выглядит как трещина.\n\nПОВЕДЕНИЕ:\n\nНе атакует сразу.\nСледит.\nСлушает.\nПугает ритмом — и только потом прыгает.",
    "lore": "Говорят, он всё ещё чинит часы.\nПросто теперь ему нужны не детали.\nА время других людей.",
    "hp": 55,
    "ac": 13,
    "initiative": 6,
    "speed": "9 (лазание 9)",
    "str": 5,
    "dex": 6,
    "con": 5,
    "int": 0,
    "wis": 4,
    "cha": -2,
    "immunities": [
      "Страх",
      "Очарование"
    ],
    "resistances": [
      "Психический",
      "Яд"
    ],
    "vulnerabilities": [],
    "attacks": [
      {
        "name": "Когти Мракочаса",
        "damage": "2d4 + 5 рубящий",
        "toHit": "1d20 + ЛОВ vs AC",
        "range": "",
        "cd": "",
        "actionType": "long",
        "longActionCost": 2,
        "damageTypes": [
          "Рубящий"
        ],
        "statuses": [],
        "desc": "2 атаки"
      },
      {
        "name": "Крыловый бросок",
        "damage": "2d6 + 5 дробящий",
        "toHit": "1d20 + СИЛ vs AC",
        "range": "",
        "cd": "перезарядка 4-6",
        "actionType": "long",
        "longActionCost": 1,
        "damageTypes": [
          "Дробящий"
        ],
        "statuses": [],
        "desc": "✘ провал СИЛ (Сл 13) - опрокинут"
      },
      {
        "name": "Звон в голове",
        "damage": "",
        "toHit": "",
        "range": "",
        "cd": "1/сцена",
        "actionType": "long",
        "longActionCost": 1,
        "damageTypes": [],
        "statuses": [],
        "desc": "ВОС (Сл 12)\n✘ провал - Ошеломлён до конца следующего хода"
      }
    ],
    "traits": [
      {
        "name": "Бессмертие Проклятого",
        "desc": "При 0 HP:\nне умирает\nсворачивается в кокон из лап-крыльев на 1d4 часов"
      },
      {
        "name": "Паучий бег",
        "desc": "Передвигается по стенам и потолкам без штрафов"
      },
      {
        "name": "Молчаливая тень",
        "desc": "На стене/потолке:\nпомеха на обнаружение\n+2 к Скрытности"
      },
      {
        "name": "Сердечный ритм",
        "desc": "В радиусе 6 клеток слышен:\n«тук-тук-тук… пауза…»"
      },
      {
        "name": "ВОС (Сл 12)",
        "desc": "✘ провал - помеха на Восприятие до конца сцены"
      },
      {
        "name": "Рывок в тень",
        "desc": "(реакция)\nПри попадании по нему:\nперемещается на 3 клетки по стене/потолку"
      },
      {
        "name": "УЛЬТИМАТИВНАЯ СПОСОБНОСТЬ:",
        "desc": "Полуночный Бег"
      },
      {
        "name": "(1/схватка)",
        "desc": ""
      },
      {
        "name": "Когда часы в доме останавливаются:",
        "desc": ""
      },
      {
        "name": "скорость удваивается",
        "desc": "- +2 к урону когтей\n- атаки по существам с часами/маятниками/ритмом: крит при попадании"
      },
      {
        "name": "Пока эффект активен:",
        "desc": "он почти не стоит на месте"
      },
      {
        "name": "НЕБОЕВОЕ:",
        "desc": ""
      },
      {
        "name": "Чует механизмы и ритм",
        "desc": "- Может открывать старые механические замки\n- Иногда «говорит» с часами\n- В старом доме может появиться где угодно"
      }
    ],
    "loot": [],
    "behavior": "",
    "portrait": "",
    "family": "Искажённые",
    "variants": "",
    "arenaSetId": "",
    "longActionsPerTurn": 1,
    "shortActionsPerTurn": 1,
    "reactionsPerRound": 1,
    "portraitFocusX": 50,
    "portraitFocusY": 50
  };
  const id = String(source.id);
  const art = 'images/beasts/mrakochas.webp';
  const behavior = 'Сначала дайте услышать неровное тиканье. Герман замирает в стыке стены и потолка и ждёт, пока кто-нибудь пройдёт под ним.\nПокажите путь по балкам. Чтобы сменить этаж, он цепляется за стену лестничного пролёта. При попадании используйте «Рывок в тень».\nВскрытие последнего тайника позволяет ему ночью выйти за остранитовым маятником. «Полуночный бег» срабатывает отдельно, когда в доме перестают тикать часы.';
  const behaviorUk = 'Спершу дайте почути нерівне цокання. Герман завмирає на стику стіни й стелі та чекає, поки хтось пройде під ним.\nПокажіть шлях по балках. Щоб перейти між поверхами, він чіпляється за стіну сходового прольоту. Після влучання використайте «Ривок у тінь».\nВідкриття останньої схованки дає йому змогу вночі вийти за остранитовим маятником. «Опівнічний біг» спрацьовує окремо, коли в будинку перестають цокати годинники.';
  const rhythm = {name:'Сердечный ритм', desc:'В радиусе 6 клеток слышны три удара и пауза. Проверка Восприятия (Сл 12). При провале — помеха на Восприятие до конца сцены.'};
  const midnight = {name:'Полуночный бег', desc:'Один раз за схватку, когда часы в доме перестают тикать. Скорость и лазание удваиваются до 18, когти наносят на 2 больше урона. Попадание по цели с часами, маятником или ритмом становится критическим.'};
  const translations = new Map([
    [behavior, behaviorUk],
    [rhythm.desc,'У радіусі 6 клітинок чути три удари й паузу. Перевірка Сприйняття (Ск 12). У разі невдачі — перешкода на Сприйняття до кінця сцени.'],
    [midnight.name,'Опівнічний біг'],
    [midnight.desc,'Один раз за сутичку, коли годинники в будинку перестають цокати. Швидкість і лазіння подвоюються до 18, а кігті завдають на 2 більше шкоди. Влучання в ціль із годинником, маятником або ритмом стає критичним.']
  ]);

  function enhance(beast) {
    if (String(beast?.id) !== id || beast.mrakochasPreparation === 1) return false;
    if (!beast.portrait) beast.portrait = art;
    if (!beast.behavior) beast.behavior = behavior;
    // Older stock split a single ultimate into five headings. Preserve authored
    // variants (including edited descriptions), attacks, stats and inventories.
    if (JSON.stringify(beast.traits) === JSON.stringify(source.traits)) {
      const old=beast.traits;
      beast.traits=[...old.slice(0,3), {...rhythm},old[5],{...midnight},old[12]];
    }
    beast.mrakochasPreparation = 1;
    return true;
  }

  function fallback(ref) {
    if (String(ref)!==id) return null;
    const beast=JSON.parse(JSON.stringify(source));
    enhance(beast);
    return beast;
  }
  w.ZargotaMrakochas={enhance,fallback,translate:(beast,value)=>String(beast?.id)===id && translations.get(value)};
})(window);
