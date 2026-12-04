(function (w) {
  'use strict';
  // Ask the same validator as a click. A stored interception charge alone is
  // not an unused active turn when there is nobody in striking distance.
  function ready(state, core) {
    if (!state || state.practice || state.phase !== 'player' || state.role !== 'wizard') return [];
    const targets = [...state.entities, ...(state.houses || [])];
    return state.entities.filter(e => core.controlled(state, e)).flatMap(actor => {
      const actions = [], check = action => core.check(state, { actorId: actor.id, ...action }).ok;
      if (core.actionAvailable(state, actor, 'move')) {
        const range = core.moveRange(state, actor), aspect = state.fieldAspect || core.rules.aspect, scale = core.metricScale(aspect);
        const canMove = Array.from({ length: 16 }, (_, i) => i * Math.PI / 8).some(angle => {
          const requested = { x: actor.x + Math.cos(angle) * range * scale / aspect, y: actor.y + Math.sin(angle) * range * scale };
          const point = core.resolveMove(state, actor.id, requested);
          return point && core.distance(actor, point, state.fieldAspect) > .1 && check({ type: 'move', ...point });
        });
        if (canMove) actions.push('move');
      }
      const types = actor.kind === 'minion' ? ['strike'] : ['cast', 'summon', ...core.availableSkills(state, actor)];
      for (const type of types) {
        if (!core.actionAvailable(state, actor, type)) continue;
        let legal = targets.some(target => check({ type, targetId: target.id }));
        if (!legal && type === 'summon' && (!state.necromancy || state.deployment)) {
          const bounds = core.fieldBounds(state);
          for (let x = bounds.left; !legal && x <= bounds.right; x += 6) {
            for (let y = bounds.top; !legal && y <= bounds.bottom; y += 6) legal = check({ type: state.deployment ? 'deploy' : type, x, y });
          }
        }
        if (legal) actions.push(type);
      }
      return actions.length ? [{ id: actor.id, actions }] : [];
    });
  }
  w.ZargotaToyTurnReadiness = { ready };
})(typeof window === 'undefined' ? globalThis : window);
