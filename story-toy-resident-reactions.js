(function (w) {
  'use strict';

  // Voices belong to the household toy story, not to world canon.
  // Presentation owns timing; this module only responds to observed battle events.
  const lines = {
    fear: [
      ['Не убивайте… пожалуйста.', 'Не вбивайте… будь ласка.'],
      ['Не надо. Прошу вас.', 'Не треба. Прошу вас.'],
      ['Подождите… я не успеваю!', 'Зачекайте… я не встигаю!']
    ],
    motherFear: [
      ['Тише, родной… я тебя держу.', 'Тихіше, рідний… я тебе тримаю.'],
      ['Не смотри туда. Держись за меня.', 'Не дивись туди. Тримайся за мене.']
    ],
    grief: [
      ['Вставай… слышишь? Вставай.', 'Вставай… чуєш? Вставай.'],
      ['Нет… пожалуйста, нет.', 'Ні… будь ласка, ні.'],
      ['Неужели никто не поможет?..', 'Невже ніхто не допоможе?..'],
      ['Я не могу… я не могу смотреть.', 'Я не можу… я не можу дивитися.']
    ],
    coverLost: [
      ['Здесь тоже нельзя… куда нам?', 'Тут теж не можна… куди нам?']
    ],
    archerThreat: [
      ['Не подпускайте их.', 'Не підпускайте їх.'],
      ['Не подходи…', 'Не підходь…']
    ],
    archerEngage: [
      ['Только бы попасть.', 'Аби тільки влучити.'],
      ['Дыши. Не торопись.', 'Дихай. Не поспішай.']
    ],
    spearmanThreat: [
      ['Дальше не пройдёшь.', 'Далі не пройдеш.'],
      ['Назад. Не подходи.', 'Назад. Не підходь.']
    ],
    spearmanEngage: [
      ['Не дам пройти.', 'Не дам пройти.'],
      ['Держу… пока держу.', 'Тримаю… поки тримаю.']
    ],
    defenderWound: [
      ['Я ещё стою.', 'Я ще стою.'],
      ['Только не сейчас…', 'Тільки не зараз…']
    ],
    defenderGrief: [
      ['Я же был рядом…', 'Я ж був поруч…'],
      ['Нет… держись.', 'Ні… тримайся.'],
      ['Не успел…', 'Не встиг…']
    ],
    minionSummon: [
      ['Холодно…', 'Холодно…'],
      ['Пусто…', 'Порожньо…']
    ],
    minionApproach: [
      ['Ближе…', 'Ближче…'],
      ['Не уйдёшь…', 'Не втечеш…']
    ],
    minionAttack: [
      ['Тише…', 'Тихіше…'],
      ['Замри…', 'Завмри…']
    ],
    minionWound: [
      ['Трещит…', 'Тріщить…'],
      ['Ещё…', 'Ще…']
    ]
  };
  const active = entity => entity?.status === 'active' && entity.hp > 0;
  const exposed = entity => active(entity) && !entity.houseId && !entity.sheltered;
  const resident = entity => exposed(entity) && entity.team === 'civilian';
  const defender = entity => exposed(entity) && entity.team === 'knight' && ['archer','spearman'].includes(entity.kind);
  const minion = entity => exposed(entity) && entity.team === 'wizard' && entity.kind === 'minion';
  const human = entity => resident(entity) || defender(entity);
  const secondary = entity => human(entity) || minion(entity);
  const enemy = entity => exposed(entity) && entity.team === 'wizard';
  const fallbackDistance = (a, b, aspect = 1.6) => Math.hypot((a.x - b.x) * aspect, a.y - b.y) / Math.sqrt(aspect / 1.6);

  function create(options = {}) {
    const distance = options.distance || fallbackDistance, locale = options.lang === 'uk' ? 1 : 0;
    const usedLines = new Set(), seenDeaths = new Set();
    let opened = false, lastTurn = null, ordinaryUsed = false, griefCount = 0;
    const enabled = state => state && !state.practice && ['meadow','approach','village','outskirts'].includes(options.stageId || state.stageId);
    const find = (state, id) => state?.entities?.find(entity => entity.id === id);
    const metric = (a, b, state) => distance(a, b, state.fieldAspect || 1.6);
    function round(state) {
      if (state.turn !== lastTurn) { lastTurn = state.turn; ordinaryUsed = false; griefCount = 0; }
    }
    function nearest(state, point, radius, predicate = human, excludeId) {
      return (state.entities || []).filter(entity => predicate(entity) && entity.id !== excludeId)
        .map(entity => ({entity, distance: metric(entity, point, state)}))
        .filter(candidate => candidate.distance <= radius)
        .sort((a, b) => a.distance - b.distance || a.entity.id.localeCompare(b.entity.id))[0]?.entity;
    }
    function say(speaker, pool, kind) {
      if (!secondary(speaker)) return [];
      const line = lines[pool].find(pair => !usedLines.has(pair[0]));
      if (!line) return [];
      usedLines.add(line[0]);
      return [{speakerId: speaker.id, text: line[locale], kind}];
    }
    function ordinary(speaker, pool, kind) {
      if (ordinaryUsed) return [];
      const result = say(speaker, pool, kind);
      if (result.length) ordinaryUsed = true;
      return result;
    }
    function fear(speaker, pool) {
      if (!human(speaker) || ordinaryUsed) return [];
      if (defender(speaker)) return ordinary(speaker, speaker.kind + 'Threat', 'threat');
      let result = speaker.kind === 'mother' && !pool ? say(speaker, 'motherFear', 'fear') : [];
      if (!result.length) result = say(speaker, pool || 'fear', 'fear');
      if (result.length) ordinaryUsed = true;
      return result;
    }
    function opening(state) {
      if (!enabled(state) || opened) return [];
      opened = true; round(state);
      // Only a visible pursuer close enough to be noticed prompts the first plea.
      const pairs = (state.entities || []).filter(enemy).map(pursuer => {
        const speaker = nearest(state, pursuer, 48);
        return speaker ? {speaker, distance: metric(speaker, pursuer, state)} : null;
      }).filter(Boolean).sort((a, b) => a.distance - b.distance);
      return fear(pairs[0]?.speaker);
    }
    function react(event, before, after) {
      const state = after || event?.state || before;
      if (!event || !enabled(state)) return [];
      round(state);
      if (event.type === 'fall') {
        const fallen = find(state, event.targetId);
        if (!fallen || !(fallen.team === 'civilian' || fallen.team === 'knight' && ['archer','spearman'].includes(fallen.kind)) || fallen.status !== 'fallen' || fallen.hp > 0 || seenDeaths.has(fallen.id)) return [];
        seenDeaths.add(fallen.id);
        // Fear never consumes a grief response. Distant/hidden people do not narrate a death.
        if (griefCount >= 2) return [];
        const witness = nearest(state, fallen, 42, human, fallen.id);
        const response = say(witness, defender(witness) ? 'defenderGrief' : 'grief', 'grief');
        if (response.length) griefCount++;
        return response;
      }
      if (ordinaryUsed) return [];
      if (event.type === 'move') {
        const actor = find(state, event.actorId), from = event.from || find(before, event.actorId);
        if (!exposed(actor) || !from) return [];
        if (enemy(actor)) {
          const witness = nearest(state, actor, 24);
          if (witness && metric(witness, from, state) - metric(witness, actor, state) >= 5) return fear(witness);
          const target = nearest(state, actor, 24, entity => exposed(entity) && ['civilian','knight'].includes(entity.team));
          return minion(actor) && target && metric(target, from, state) - metric(target, actor, state) >= 5 ? ordinary(actor, 'minionApproach', 'threat') : [];
        }
        if (defender(actor)) {
          const target = nearest(state, actor, actor.kind === 'archer' ? 40 : 24, enemy);
          return target && metric(target, from, state) - metric(target, actor, state) >= 5 ? fear(actor) : [];
        }
        return [];
      }
      if (event.type === 'summon') {
        const pursuer = find(state, event.targetId);
        return minion(pursuer) ? ordinary(pursuer, 'minionSummon', 'threat') : [];
      }
      if (event.type === 'shoot' || event.type === 'strike') {
        const actor = find(state, event.actorId), target = find(state, event.targetId);
        if (!exposed(target) || !exposed(actor) || actor.team === target.team) return [];
        if (defender(actor) && target.team === 'wizard') return ordinary(actor, actor.kind + 'Engage', 'engage');
        return minion(actor) && ['civilian','knight'].includes(target.team) ? ordinary(actor, 'minionAttack', 'engage') : [];
      }
      if (event.type === 'hit') {
        const speaker = find(state, event.targetId), prior = find(before, event.targetId);
        if (!secondary(speaker) || !prior || speaker.hp >= prior.hp) return [];
        if (defender(speaker)) return ordinary(speaker, 'defenderWound', 'wounded');
        if (minion(speaker)) return ordinary(speaker, 'minionWound', 'wounded');
        return fear(speaker);
      }
      if (event.type === 'house-destroyed' && !event.burned) {
        const speaker = find(state, event.residentId);
        return resident(speaker) ? fear(speaker, 'coverLost') : [];
      }
      return [];
    }
    return {opening, react};
  }
  w.ZargotaToyResidentReactions = {create};
})(typeof window === 'undefined' ? globalThis : window);
