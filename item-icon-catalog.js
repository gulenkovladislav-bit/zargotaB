(function (global) {
  'use strict';

  var BASE = 'images/ui/item-icons/';
  var DEFINITIONS = [
    ['sword','Меч','Оружие'],['dagger','Кинжал','Оружие'],['axe','Топор','Оружие'],['bow','Лук','Оружие'],
    ['crossbow','Арбалет','Оружие'],['spear','Копьё','Оружие'],['hammer','Молот','Оружие'],['pickaxe','Кирка','Инструменты'],
    ['staff','Посох','Магия'],['wand','Жезл','Магия'],['shield','Щит','Снаряжение'],['armor','Доспех','Снаряжение'],
    ['helmet','Шлем','Снаряжение'],['boots','Сапоги','Снаряжение'],['gloves','Перчатки','Снаряжение'],['bracer','Наручи','Снаряжение'],
    ['cloak','Плащ','Снаряжение'],['mask','Маска','Снаряжение'],['ring','Кольцо','Украшения'],['amulet','Амулет','Украшения'],
    ['gemstone','Самоцвет','Магия'],['magic-crystal','Магический кристалл','Магия'],['spellbook','Книга магии','Документы'],['scroll','Свиток','Документы'],
    ['map-case','Карты и письма','Документы'],['key','Ключ','Инструменты'],['coin-pouch','Монеты','Разное'],['toolkit','Набор инструментов','Инструменты'],
    ['lantern','Фонарь','Инструменты'],['tinderbox','Огниво','Инструменты'],['rope','Верёвка','Инструменты'],['chain','Цепь','Инструменты'],
    ['hook','Крюк','Инструменты'],['net','Сеть','Инструменты'],['waterskin','Бурдюк','Провиант'],['rations','Провиант','Провиант'],
    ['meal-pack','Походный рацион','Провиант'],['potion','Зелье','Расходники'],['vial','Флакон','Расходники'],['bandage','Бинты','Расходники'],
    ['herbs','Травы','Материалы'],['material-pouch','Материалы','Материалы'],['weapon-oil','Масло для оружия','Расходники'],['bomb','Бомба','Расходники'],
    ['candle','Свеча','Разное'],['arrows','Стрелы','Боеприпасы'],['bolas','Боласы','Оружие'],['whistle','Свисток','Инструменты'],
    ['instrument','Лютня','Инструменты'],['drum','Барабан','Инструменты'],['flute','Флейта','Инструменты'],['backpack','Рюкзак','Разное'],
    ['crowbar','Лом','Инструменты'],
    ['hero-evan-hardened-baguette','Затвердевший батон','Герои'],['hero-evan-bread-pendant','Кулон-батон','Герои'],
    ['hero-evan-charred-robe','Обугленная ряса','Герои'],['hero-evan-pilgrim-sack','Мешок Евангелия','Герои'],
    ['hero-esteros-torn-clothes','Порванная одежда Эстероса','Герои'],['hero-esteros-animal-grimoire','Гримуар Эстероса','Герои'],
    ['hero-esteros-large-potatoes','Большая картошка Эстероса','Герои'],['hero-esteros-coin-sack','Мешок с монетами Эстероса','Герои'],
    ['hero-esteros-rat-teeth-claws','Зубы и когти крысы','Герои'],['hero-esteros-swamp-mushrooms','Болотные грибы Эстероса','Герои'],
    ['hero-esteros-staff-fragment','Обломок посоха Эстероса','Герои'],['hero-esteros-dead-white-squirrels','Белки Эстероса','Герои'],
    ['hero-linyin-tel-moss-flower','Тель-Мох Лин’Ин','Герои'],['hero-linyin-human-phrases-book','Книга человеческих фраз','Герои'],
    ['hero-linyin-disappointment-tea-flask','Фляга Лин’Ин','Герои'],['hero-linyin-mysterious-metal-box','Металлическая шкатулка Лин’Ин','Герои'],
    ['hero-linyin-charred-clue-page','Обгорелая страница Лин’Ин','Герои']
  ];
  var catalog = DEFINITIONS.map(function (entry) {
    return { key:entry[0], label:entry[1], group:entry[2], path:BASE + entry[0] + '.png' };
  });
  var byKey = Object.create(null);
  catalog.forEach(function (entry) { byKey[entry.key] = entry; });

  // Saved inventory snapshots and shared links can contain any of these asset paths.
  var paintedPaths = new Map();
  var itemPaintings = new Map();
  var appBase = global.document && /^https?:/.test(global.document.baseURI) ? new URL('.', global.document.baseURI) : null;
  function registerPainting(name, aliases) {
    var folder = BASE + 'campaign-oil-v1/';
    var art = {full:folder + name + '.webp', thumb:folder + 'thumbs/' + name + '.webp'};
    [art.full, art.thumb].concat(aliases).forEach(function (path) { paintedPaths.set(path, art); });
  }
  [
    ['esteros-animal-grimoire', 'grimoire'],
    ['esteros-coin-sack', 'coin-pouch'],
    ['esteros-dead-white-squirrels', 'squirrels'],
    ['esteros-large-potatoes', 'large-potato'],
    ['esteros-rat-teeth-claws', 'rat-remains'],
    ['esteros-staff-fragment', 'staff-fragment'],
    ['esteros-swamp-mushrooms', 'mushrooms'],
    ['esteros-torn-clothes', 'rags'],
    ['evan-bread-pendant', 'bread-pendant'],
    ['evan-charred-robe', 'robe'],
    ['evan-hardened-baguette', 'baguette'],
    ['evan-pilgrim-sack', 'pilgrim-sack'],
    ['linyin-charred-clue-page', 'charred-page'],
    ['linyin-disappointment-tea-flask', 'tea-flask'],
    ['linyin-human-phrases-book', 'phrasebook'],
    ['linyin-mysterious-metal-box', 'locked-box'],
    ['linyin-tel-moss-flower', 'tel-moss']
  ].forEach(function (row) {
    registerPainting(row[1], [BASE + 'hero-' + row[0] + '.png', 'images/character-items/' + row[0] + '.png']);
  });
  [
    ['esteros-crab-claw', 'crab-claw'],
    ['evan-gloves', 'tanned-gloves'],
    ['linin-library-robe', 'library-mantle'],
    ['linin-lying-quill', 'lie-quill'],
    ['melissa-dishes', 'dishes'],
    ['melissa-hive', 'hive'],
    ['melissa-honey', 'honey'],
    ['melissa-mortar', 'mortar'],
    ['melissa-pollen', 'pollen'],
    ['melissa-seeds', 'seeds'],
    ['melissa-shovel', 'shovel'],
    ['vrotik-berry', 'berry'],
    ['vrotik-cloak', 'travel-cloak'],
    ['vrotik-coin', 'strange-coin'],
    ['vrotik-dagger', 'broken-dirk'],
    ['vrotik-queens-eye', 'queens-eye'],
    ['vrotik-raw-meat', 'squirrel-meat'],
    ['vrotik-rest', 'rest-pack'],
    ['vrotik-roast', 'roast'],
    ['vrotik-sack', 'travel-sack']
  ].forEach(function (row) {
    registerPainting(row[1], ['images/items/personal/' + row[0] + '.jpg']);
  });
  [
    'sword', 'bow', 'shield', 'armor', 'helmet', 'boots',
    'gloves', 'ring', 'amulet', 'gemstone', 'spellbook', 'scroll',
    'key', 'coin-pouch', 'toolkit', 'lantern', 'rope', 'rations',
    'potion'
  ].forEach(function (key) {
    registerPainting('inventory-' + key, [BASE + key + '.png']);
  });
  registerPainting('axe', [BASE + 'axe.png']);
  registerPainting('traveler-backpack', [BASE + 'backpack.png']);
  registerPainting('guard-spear', [BASE + 'spear.png', 'images/shop/road-guard-spear.png', 'images/shop/thumbs/road-guard-spear.jpg']);
  registerPainting('waterskin', [BASE + 'waterskin.png', 'images/shop/leather-waterskin.png', 'images/shop/thumbs/leather-waterskin.jpg']);

  var shopIconAliases = {
    'stormproof-tinderbox': 'tinderbox',
    'weatherproof-map-case': 'map-case',
    'food-smoked-tide-pack': 'meal-pack',
    'delayed-step-crystal': 'magic-crystal',
    'minor-ward-candle': 'candle',
    'mirror-sand-vial': 'vial',
    'focus-wand-01': 'wand',
    'focus-bracer-closed-circle': 'bracer',
    'resin-bandage': 'bandage',
    'bitter-beast-herbs': 'herbs',
    'faceless-mask': 'mask',
    'road-mentor-staff': 'staff',
    'lore-goods-10': 'instrument',
    'lore-goods-11': 'drum',
    'lore-goods-12': 'flute',
    'lore-goods-13': 'crowbar',
    'lore-goods-14': 'hook',
    'lore-goods-20': 'bolas',
    'swamp-tracker-cloak': 'cloak',
    'packbreaker-whistle': 'whistle',
    'watch-smith-hammer': 'hammer',
    'mine-guard-war-pick': 'pickaxe',
    'ammunition-arrow-01': 'arrows',
    'seven-knot-binding-chain': 'chain',
    'peacekeeper-weighted-net': 'net',
    'red-thread-weapon-oil': 'weapon-oil',
    'scalecracker-clay-bomb': 'bomb',
    'poison-06': 'material-pouch',
    'wanderer-dagger': 'dagger',
    'heavy-crossbow': 'crossbow'
  };
  [
    'trail-ridge-tent', 'caravan-party-tent', 'waxed-rain-tarp',
    'wool-travel-bedroll', 'iron-expedition-canteen', 'charcoal-water-filter',
    'ceramic-camp-water-jug', 'iron-camp-cooking-pot', 'folding-camp-stove',
    'tin-mess-kit', 'stormproof-tinderbox', 'shuttered-camp-lantern',
    'hemp-rope-coil', 'folding-field-shovel', 'compact-camp-hatchet',
    'travel-repair-roll', 'weatherproof-map-case', 'wooden-pack-frame',
    'insect-smoke-coils', 'barley-small-beer', 'smoked-dark-ale',
    'orchard-apple-cider', 'heather-mead', 'moreles-red-wine',
    'upperland-white-wine', 'spiced-plum-wine', 'salt-coast-rum',
    'guild-grain-spirit', 'juniper-bitter-spirit', 'miner-pepper-tincture',
    'apothecary-blue-absinthe', 'food-moreles-eel', 'food-lighthouse-stew',
    'food-smoked-tide-pack', 'food-village-mystery-stew', 'food-onion-road-cakes',
    'food-third-song-pie', 'food-travelling-troupe-ration', 'food-honeyed-singer-pears',
    'lore-goods-01',
    'delayed-step-crystal', 'watcher-glass-eye', 'levitation-seed',
    'true-contour-ash', 'minor-ward-candle', 'second-voice-coin',
    'slow-fall-drop', 'ether-glue-vial', 'paper-scout-moth',
    'spell-siphon-sponge', 'emberglass-node', 'moon-salt-cluster',
    'ether-silk-spool', 'basilisk-shed-scale', 'deadwood-heart-shard',
    'storm-copper-filament', 'mirror-sand-vial', 'dream-resin-lump',
    'grave-silver-filings', 'living-rune-clay', 'remedy-mint-stomach-salt',
    'remedy-clear-bell-drops', 'remedy-ginger-lift', 'remedy-free-shore-balm',
    'remedy-three-knot-bandage', 'remedy-quiet-pain-extract', 'remedy-silver-seam-salve',
    'remedy-steady-voice-tincture', 'mobility-01', 'mobility-02',
    'mobility-03', 'mobility-04', 'mobility-05',
    'mobility-06', 'mobility-07', 'mobility-08',
    'mobility-09', 'mobility-10', 'mobility-11',
    'mobility-12',
    'border-watch-leather-coat', 'marsh-trapper-leather-armor', 'mounted-scout-leather-cuirass',
    'caravan-guard-studded-vest', 'river-patrol-studded-coat', 'city-catcher-studded-jack',
    'militia-chain-shirt', 'road-company-chainmail', 'harbor-watch-chain-hauberk',
    'scout-short-chain-shirt', 'stablehand-outfit', 'guild-scribe-outfit-v2',
    'shield-01', 'shield-02', 'shield-03',
    'shield-04', 'shield-05', 'cuirass-01',
    'cuirass-02', 'cuirass-03', 'cuirass-04',
    'ring-01', 'ring-02', 'ring-03',
    'ring-04', 'ring-05', 'amulet-06',
    'amulet-07', 'amulet-08', 'amulet-09',
    'amulet-10', 'charm-11', 'charm-12',
    'charm-13', 'charm-14', 'charm-15',
    'spell-form-ring-directed', 'spell-form-bracers-concentration', 'spell-form-gloves-touch',
    'spell-form-amulet-area',
    'artifact-02', 'artifact-05', 'artifact-06',
    'prosthesis-01', 'prosthesis-02', 'prosthesis-03',
    'prosthesis-04', 'prosthesis-05', 'prosthesis-06',
    'prosthesis-07', 'transport-horse-01', 'transport-horse-02',
    'transport-horse-03', 'transport-horse-04', 'transport-wagon-01',
    'transport-wagon-02', 'transport-wagon-03', 'transport-wagon-04',
    'transport-stagecoach-seven-bells', 'transport-stagecoach-red-knot', 'transport-stagecoach-deaf-run',
    'transport-carriage-quiet-lantern', 'transport-carriage-soft-axle', 'transport-carriage-four-seals',
    'transport-cart-stone-vein', 'transport-cart-wide-rut', 'transport-cart-folding-wall',
    'transport-boat-01', 'transport-boat-02', 'transport-boat-03',
    'transport-boat-04', 'saddle-road-glupishche', 'saddle-root-courier',
    'saddle-lesorubka-pack', 'saddle-upper-watch-cavalry', 'saddle-kazad-mountain',
    'saddle-levoshlak-marsh', 'trained-animal-01', 'trained-animal-02',
    'trained-animal-03',
    'scroll-finger-heat', 'scroll-saving-touch', 'scroll-memory-beacon',
    'scroll-fire-projectile', 'scroll-invisibility', 'scroll-mending',
    'scroll-energy-protection', 'scroll-remove-curse', 'scroll-magical-message',
    'scroll-source-discharge', 'scroll-patience-seal', 'scroll-animate-weapon',
    'scroll-sun-shines', 'scroll-heaven-piercing-spear', 'scroll-ice-storm',
    'focus-staff-01', 'focus-staff-02', 'focus-staff-03',
    'focus-staff-04', 'focus-wand-01', 'focus-wand-02',
    'focus-wand-03', 'focus-wand-04', 'focus-scepter-01',
    'focus-scepter-02', 'focus-scepter-03', 'focus-scepter-04',
    'focus-staff-mirror-bastion', 'focus-staff-root-step', 'focus-staff-source-fork',
    'focus-staff-ray-of-hope', 'focus-wand-false-face', 'focus-wand-intercept-hook',
    'focus-wand-silent-line', 'focus-bracer-reverse-impulse', 'focus-bracer-closed-circle',
    'focus-bracer-six-veins', 'focus-glove-conducting-seam', 'focus-glove-divided-sign',
    'focus-glove-silent-count',
    'resin-bandage', 'cold-moss-salve', 'thunder-root-draught',
    'quiet-mind-tea', 'march-bark', 'firefly-oil-capsule',
    'return-chalk', 'armorer-resin-patch', 'bowstring-oil',
    'road-guard-caltrops', 'clay-noise-popper', 'track-dust',
    'smith-caustic-salt', 'glue-web-bundle', 'upperland-warming-coal',
    'bitter-beast-herbs', 'silence-wax', 'fisher-slip-grease',
    'reserve-breath-seal', 'runic-mending-stitch', 'potion-01',
    'potion-02', 'potion-03', 'potion-04',
    'potion-05', 'potion-06', 'potion-07',
    'potion-08', 'potion-09', 'potion-10',
    'potion-11', 'potion-12', 'potion-13',
    'potion-14', 'potion-15', 'potion-16',
    'healing-amplifier-apothecary-ring', 'healing-amplifier-healer-gloves', 'spell-damage-amulet-storm-diversion',
    'spell-damage-wristband-charcoal-trail',
    'faceless-mask', 'frontier-ranger-bow', 'shepherd-sling',
    'road-mentor-staff', 'forestry-guild-axe', 'monster-hunter-boar-spear',
    'mushroom-gatherer-outfit', 'city-messenger-outfit', 'dockworker-outfit',
    'night-watch-gambeson', 'stone-trail-boots', 'lore-goods-05',
    'sealed-smoke-pot', 'artifact-01', 'artifact-03',
    'artifact-04', 'artifact-07', 'artifact-08',
    'artifact-09', 'artifact-10', 'artifact-11',
    'artifact-12', 'lore-goods-02', 'lore-goods-03',
    'lore-goods-04', 'lore-goods-06', 'lore-goods-07',
    'lore-goods-08', 'lore-goods-09', 'lore-goods-10',
    'lore-goods-11', 'lore-goods-12', 'lore-goods-13',
    'lore-goods-14', 'lore-goods-15', 'lore-goods-16',
    'lore-goods-17', 'quiet-hive-honeybread', 'lore-goods-19',
    'lore-goods-20',
    'road-brigandine', 'quiet-hive-shield', 'swamp-tracker-cloak',
    'levoshlak-antidote', 'clear-eye-tonic', 'upperland-rations',
    'smokeless-lantern', 'healer-kit', 'consecrated-salt',
    'runic-ward', 'pack-cart', 'kazad-drom-steel',
    'spell-category-ring-control', 'spell-category-bracers-protection', 'spell-category-gloves-healing',
    'spell-category-amulet-summon', 'spell-category-belt-movement', 'spell-damage-gorget-funeral-breath',
    'service-01', 'service-02', 'service-03',
    'service-04', 'service-05', 'service-06',
    'service-07', 'service-08', 'service-09',
    'service-10', 'service-11', 'service-12',
    'service-bath-laundry', 'service-road-meal-packing', 'service-expedition-check',
    'service-last-rest-night-door', 'necromancy-01', 'necromancy-02',
    'necromancy-03', 'necromancy-04', 'necromancy-05',
    'necromancy-06',
    'packbreaker-whistle', 'folding-gardener-brazier', 'last-breath-mirror-lantern',
    'fault-frequency-tuning-fork', 'ash-turn-cloak', 'true-angle-monocle',
    'hunter-token-cassette', 'black-market-01', 'black-market-02',
    'black-market-03', 'black-market-04', 'black-market-05',
    'black-market-06', 'black-market-07', 'black-market-08',
    'black-market-09', 'black-market-10', 'black-market-11',
    'black-market-12', 'black-market-13', 'black-market-14',
    'black-market-15', 'forbidden-good-01', 'forbidden-good-02',
    'forbidden-good-03', 'forbidden-good-04', 'forbidden-good-05',
    'forbidden-good-06', 'forbidden-good-07', 'forbidden-good-08',
    'forbidden-good-09', 'forbidden-good-10', 'forbidden-good-11',
    'forbidden-good-12', 'thief-gear-01', 'thief-gear-02',
    'thief-gear-03', 'thief-gear-04', 'thief-gear-05',
    'thief-gear-06',
    'field-brotherhood-war-sickle', 'watch-smith-hammer', 'mine-guard-war-pick',
    'short-chain-morningstar', 'harbor-watch-batons', 'coastal-hundred-longsword',
    'caravan-guard-falchion', 'gate-guard-berdiche', 'reed-village-war-flail',
    'guild-duelist-estoc', 'narrow-shore-throwing-hammer', 'port-throwing-knives',
    'marsh-hunter-darts', 'steppe-guest-composite-bow', 'herbalist-blowgun',
    'deepwater-hunter-harpoon', 'tide-guard-trident', 'barracks-pattern-halberd',
    'white-iron-ritual-blade', 'weapon-greatbow-01', 'weapon-heavy-crossbow-01',
    'weapon-ninth-answer', 'weapon-mountain-echo', 'weapon-moonless-tide',
    'weapon-root-pledge-axe', 'weapon-stone-verdict-axe', 'weapon-quiet-boundary-bow',
    'weapon-thunder-slope-bow', 'weapon-ebb-thread-bow', 'dagger-ropewright',
    'dagger-road-guard', 'dagger-silent-debt', 'dagger-glass-ebb',
    'ammunition-arrow-01', 'ammunition-bolt-01', 'field-reagent-case',
    'mirror-foil-sheet', 'curse-binding-seal', 'memory-track-dust',
    'seven-knot-binding-chain',
    'peacekeeper-weighted-net', 'polar-grounding-stakes', 'reverse-name-nails',
    'charcoal-resin-weapon-oil', 'white-iron-weapon-oil', 'copper-storm-weapon-oil',
    'cold-iron-weapon-oil', 'frost-edge-weapon-oil', 'hunter-salt-weapon-oil',
    'clear-contour-weapon-oil', 'red-thread-weapon-oil', 'limeburst-flask',
    'funeral-chime-grenade', 'lodestone-sand-bomb', 'anchor-smoke-vial',
    'countercurrent-jar', 'scalecracker-clay-bomb', 'whistling-beast-lure',
    'peacekeeper-bola', 'shock-salt-packet', 'ammunition-arrow-02',
    'ammunition-arrow-03', 'ammunition-arrow-04', 'ammunition-bolt-02',
    'ammunition-bolt-03', 'ammunition-bolt-04', 'poison-01',
    'poison-02', 'poison-03', 'poison-04',
    'poison-05', 'poison-06', 'poison-07',
    'poison-08', 'poison-09', 'poison-10',
    'poison-11', 'poison-12', 'minor-healing-potion',
    'safe-room-key',
    'smuggler-hand-crossbow', 'weapon-dead-calm-axe', 'weapon-through-argument-crossbow',
    'dagger-moreles-throwing-leaf', 'siege-weapon-01', 'siege-weapon-02',
    'siege-weapon-03', 'siege-weapon-04', 'lore-goods-18',
    'wanderer-dagger', 'moreles-sabre', 'heavy-crossbow'
  ].forEach(function (slug) {
    var aliases = ['images/shop/' + slug + '.png', 'images/shop/thumbs/' + slug + '.jpg'];
    if (shopIconAliases[slug]) aliases.push(BASE + shopIconAliases[slug] + '.png');
    if (slug === 'spell-damage-amulet-storm-diversion') {
      aliases.push(BASE + 'campaign-oil-v1/' + slug + '-v2.webp', BASE + 'campaign-oil-v1/thumbs/' + slug + '-v2.webp');
    }
    registerPainting(slug, aliases);
  });

  function assetPath(path) {
    if (!path || path.startsWith('data:') || path.startsWith('blob:')) return;
    if (appBase && path.startsWith(appBase.href)) path = path.slice(appBase.href.length);
    else if (appBase && path.startsWith(appBase.pathname) && !path.startsWith('//')) path = path.slice(appBase.pathname.length);
    return path.replace(/^\.\//, '').split(/[?#]/, 1)[0];
  }

  // Several village finds used the same stock icon. Only upgrade a saved copy of that find.
  function registerItemPainting(id, previous, full, thumb) {
    var art = {full:full, thumb:thumb};
    itemPaintings.set(id, {art:art, previous:previous, previousArt:paintedPaths.get(previous)});
    paintedPaths.set(full, art);
    paintedPaths.set(thumb, art);
  }

  function paintingAt(path, entry) {
    var key = assetPath(path);
    if (!key) return;
    var art = paintedPaths.get(key);
    if (entry && (key === entry.previous || (art && art === entry.previousArt))) return entry.art;
    return art;
  }

  function imageSources(image, thumbnail, item) {
    image = String(image || '');
    thumbnail = String(thumbnail || '');
    var entry = item && itemPaintings.get(item.definitionId || item.catalogItemId || item.id || item.key);
    var fullArt = paintingAt(image || thumbnail, entry);
    var smallArt = thumbnail && thumbnail !== image ? paintingAt(thumbnail, entry) : fullArt;
    return {
      full: fullArt ? fullArt.full : image || thumbnail,
      thumb: smallArt ? smallArt.thumb : thumbnail || image
    };
  }

  var legacy = {
    '📦':'backpack','🗃️':'toolkit','⚔️':'sword','⚔':'sword','🗡️':'dagger','🏹':'bow','🪓':'axe','🔨':'hammer','🔱':'spear',
    '🛡️':'shield','🛡':'shield','🧥':'armor','🥋':'armor','⛑️':'helmet','🧤':'gloves','👢':'boots','🧣':'cloak',
    '💍':'ring','📿':'amulet','💎':'gemstone','🔮':'magic-crystal','📖':'spellbook','📜':'scroll','🗺️':'map-case','🔑':'key','🗝️':'key',
    '💰':'coin-pouch','🪙':'coin-pouch','🧰':'toolkit','🏮':'lantern','🏮️':'lantern','🕯️':'candle','🪢':'rope','🔗':'chain',
    '🪝':'hook','🕸️':'net','🧪':'potion','⚗️':'vial','🩹':'bandage','🌿':'herbs','🌱':'herbs','💣':'bomb',
    '🍞':'rations','🥖':'rations','🧀':'rations','🍎':'rations','🍇':'rations','🍄':'herbs','🍷':'vial','🍺':'vial','🍯':'rations',
    '🪶':'arrows','🪕':'instrument','🎺':'instrument','🪈':'flute','🎻':'instrument','🥁':'drum','💀':'mask','☠️':'mask','🦴':'material-pouch','🪨':'material-pouch'
  };

  function esc(value) {
    return String(value == null ? '' : value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function keyFromValue(value) {
    var raw = String(value || '');
    if (byKey[raw]) return raw;
    var art = /^art:([a-z0-9-]+)$/.exec(raw);
    if (art && byKey[art[1]]) return art[1];
    var path = /(?:^|\/)item-icons\/([a-z0-9-]+)\.png(?:[?#].*)?$/.exec(raw);
    if (path && byKey[path[1]]) return path[1];
    return legacy[raw] || '';
  }
  function guessKey(item) {
    item = item || {};
    var explicit = keyFromValue(item.icon || item.iconKey || '');
    if (explicit) return explicit;
    var category = String(item.category || item.cat || '').toLowerCase();
    var slot = String(item.slot || '').toLowerCase();
    var hay = [item.name,item.title,item.type,item.description,item.desc,item.effects,item.effect].join(' ').toLowerCase();
    var rules = [
      [/арбалет|crossbow/,'crossbow'],[/лук|bow/,'bow'],[/кинжал|нож|стилет|dagger/,'dagger'],[/копь|пик|трезуб|spear/,'spear'],[/молот|булав|дубин|hammer|mace/,'hammer'],[/топор|секир|axe/,'axe'],
      [/кирк|pickaxe/,'pickaxe'],[/посох|staff/,'staff'],[/жезл|wand/,'wand'],[/щит|shield/,'shield'],[/шлем|helmet/,'helmet'],[/перчат|рукавиц|glove/,'gloves'],[/сапог|ботин|boot/,'boots'],
      [/плащ|мант|cloak/,'cloak'],[/наруч|bracer/,'bracer'],[/маск|mask/,'mask'],[/кольц|ring/,'ring'],[/амулет|кулон|ожерел|amulet/,'amulet'],[/кристалл|самоцвет|gem/,'magic-crystal'],
      [/гримуар|книга|book/,'spellbook'],[/свиток|scroll/,'scroll'],[/карт|письм|документ|map/,'map-case'],[/ключ|key/,'key'],[/монет|coin/,'coin-pouch'],[/фонар|lantern/,'lantern'],
      [/огнив|tinder/,'tinderbox'],[/вер[её]в|канат|rope/,'rope'],[/цеп|chain/,'chain'],[/крюк|багор|hook/,'hook'],[/сеть|net/,'net'],[/бурдюк|waterskin/,'waterskin'],
      [/зель|эликсир|настой|potion/,'potion'],[/флакон|vial/,'vial'],[/бинт|bandage/,'bandage'],[/трав|герб|herb/,'herbs'],[/бомб|гранат|bomb/,'bomb'],[/стрел|боеприпас|arrow/,'arrows'],
      [/свист|whistle/,'whistle'],[/лютн|instrument/,'instrument'],[/барабан|drum/,'drum'],[/флейт|flute/,'flute'],[/рюкзак|сумк|pack/,'backpack'],[/рацион|провиант|еда|хлеб|пирог|food/,'rations']
    ];
    for (var index = 0; index < rules.length; index += 1) if (rules[index][0].test(hay)) return rules[index][1];
    if (/head/.test(slot)) return 'helmet';
    if (/glove|hand/.test(slot) && category !== 'weapon') return 'gloves';
    if (/boot|feet|leg/.test(slot)) return 'boots';
    if (/cloak/.test(slot)) return 'cloak';
    if (/amulet/.test(slot)) return 'amulet';
    if (/ring/.test(slot)) return 'ring';
    if (category === 'weapon') return 'sword';
    if (/armor|clothing/.test(category)) return 'armor';
    if (category === 'shield') return 'shield';
    if (/consumable|food/.test(category)) return 'potion';
    if (/material/.test(category)) return 'material-pouch';
    if (/tool/.test(category)) return 'toolkit';
    if (/artifact|magic/.test(category)) return 'magic-crystal';
    return 'backpack';
  }
  function resolveKey(valueOrItem) {
    return typeof valueOrItem === 'object' && valueOrItem ? guessKey(valueOrItem) : (keyFromValue(valueOrItem) || 'backpack');
  }
  function valueFor(valueOrItem) { return 'art:' + resolveKey(valueOrItem); }
  function pathFor(valueOrItem) { return BASE + resolveKey(valueOrItem) + '.png'; }
  function markup(valueOrItem, options) {
    options = options || {};
    var item = typeof valueOrItem === 'object' && valueOrItem ? valueOrItem : null;
    var source = imageSources(item && item.image, item && item.imageThumb, item).thumb || imageSources(pathFor(valueOrItem)).thumb;
    var label = item && (item.name || item.title) || byKey[resolveKey(valueOrItem)].label || 'Предмет';
    return '<img src="' + esc(source) + '" alt="' + esc(options.alt === false ? '' : label) + '" loading="' + (options.eager ? 'eager' : 'lazy') + '" decoding="async" style="width:100%;height:100%;object-fit:' + (options.fit || 'contain') + ';display:block;' + esc(options.style || '') + '">';
  }

  global.ZargotaItemIcons = {
    catalog:catalog,
    imageSources:imageSources,
    registerItemPainting:registerItemPainting,
    byKey:byKey,
    resolveKey:resolveKey,
    valueFor:valueFor,
    pathFor:pathFor,
    markup:markup
  };
})(typeof window !== 'undefined' ? window : globalThis);
