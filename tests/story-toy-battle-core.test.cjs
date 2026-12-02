const test = require('node:test');
const assert = require('node:assert/strict');
require('../story-toy-battle-core.js');
const core = globalThis.ZargotaToyBattleCore;
const unit = (state, id) => state.entities.find(e => e.id === id);
const copy = value => JSON.parse(JSON.stringify(value));
test('aim inside a portrait approaches the near rim without flipping across its centre',()=>{
  const s=core.create('wizard',1,true);s.entities=s.entities.filter(e=>['wizard','knight'].includes(e.id));
  Object.assign(unit(s,'wizard'),{x:65,y:50,bodyRadius:4});Object.assign(unit(s,'knight'),{x:50,y:50,bodyRadius:4});
  let last=null;
  for(let x=49;x<=51;x+=.05){
    const p=core.planMove(s,'wizard',{x,y:50});assert(p.complete);
    if(last)assert(core.distance(p,last,s.fieldAspect)<1e-6,'crossing portrait centre must not send the route to its far side');
    assert.equal(core.check(s,{type:'move',actorId:'wizard',...p}).ok,true);last=p;
  }
});
test('continuous pointer sweep keeps its bypass side and invalidates history when bodies move',()=>{
  const s=core.create('wizard',1,true);s.entities=s.entities.filter(e=>['wizard','knight'].includes(e.id));
  Object.assign(unit(s,'wizard'),{x:65,y:50,bodyRadius:4});Object.assign(unit(s,'knight'),{x:50,y:50,bodyRadius:4});
  let previous=null;
  for(let y=48;y<=52;y+=.1){
    const p=core.planMove(s,'wizard',{x:40,y},previous);assert(p.fullPath[1].y<50,'no top/bottom branch flip at equal path lengths');
    assert.equal(core.check(s,{type:'move',actorId:'wizard',...p}).ok,true);
    if(previous)assert(core.distance(p,previous,s.fieldAspect)<.25);
    previous=p;
  }
  unit(s,'knight').y=30;
  const p=core.planMove(s,'wizard',{x:40,y:52},previous);assert.notEqual(p.routeKey,previous.routeKey);assert.equal(p.fullPath.length,2);
});
function freeze(value) {
  if (value && typeof value === 'object') { Object.freeze(value); Object.values(value).forEach(freeze); }
  return value;
}
function action(state, type, actorId, options = {}) {
  const result = core.act(state, { type, actorId, ...options });
  assert.equal(result.error, null, `${type}: ${result.error}`);
  return result.state;
}

// Convert a distance in the rules into the board percentages for a pixel angle.
function atRange(origin, range, angle, aspect) {
  const scale = Math.sqrt(aspect / core.rules.aspect);
  return { x: origin.x + Math.cos(angle) * range * scale / aspect, y: origin.y + Math.sin(angle) * range * scale };
}

test('direct approach stops at measured token edges with the same pixel gap on wide and tall fields', () => {
  for (const aspect of [3, .8]) for (const angle of [0, Math.PI / 2, Math.PI / 4]) {
    const state = core.create('knight', 1, true, aspect), actor = unit(state, 'knight'), target = unit(state, 'minion');
    const height = 600, width = height * aspect, pixelsPerUnit = height / 100 * Math.sqrt(aspect / 1.6);
    state.contactGap = 2 / pixelsPerUnit;
    Object.assign(actor, { x: 40, y: 40, bodyRadius: 21 / pixelsPerUnit });
    Object.assign(target, atRange(actor, 16, angle, aspect), { bodyRadius: 30 / pixelsPerUnit });
    state.entities = [actor, target];
    const before = copy(state); freeze(state);
    const resolved = core.resolveMove(state, actor.id, target);
    assert.ok(resolved, `approach, aspect ${aspect}, angle ${angle}`);
    const pixelSeparation = Math.hypot((target.x - resolved.x) * width / 100, (target.y - resolved.y) * height / 100);
    assert.ok(Math.abs(pixelSeparation - 53) < 1e-6, '21px + 30px bodies leave exactly 2px between their edges');
    assert.equal(core.check(state, { type: 'move', actorId: actor.id, ...resolved }).error, null);
    assert.equal(core.act(state, { type: 'move', actorId: actor.id, x: target.x, y: target.y }).error, 'occupied', 'act never silently changes the requested coordinates');
    const result = core.act(state, { type: 'move', actorId: actor.id, ...resolved });
    assert.equal(result.error, null); assert.deepEqual(result.events.find(e => e.type === 'move').to, resolved);
    assert.deepEqual(state, before, 'resolving and performing movement preserve the source state');
  }
});

test('resolved straight movement stops at the first body even when another target lies beyond it', () => {
  for (const aspect of [3, .8]) for (const angle of [0, Math.PI / 2, Math.PI / 4]) {
    const state = core.create('knight', 1, true, aspect), actor = unit(state, 'knight'), blocker = unit(state, 'minion'), target = unit(state, 'minion2');
    state.contactGap = .25;
    Object.assign(actor, { x: 30, y: 30, bodyRadius: 1.5 });
    Object.assign(blocker, atRange(actor, 10, angle, aspect), { bodyRadius: 2 });
    Object.assign(target, atRange(actor, 22, angle, aspect), { bodyRadius: 2.5 });
    state.entities = [actor, target, blocker];
    const resolved = core.resolveMove(state, actor.id, target);
    assert.ok(resolved); assert.ok(Math.abs(core.distance(actor, resolved, aspect) - 6.25) < 1e-7);
    assert.equal(core.check(state, { type: 'move', actorId: actor.id, ...resolved }).error, null);
    assert.equal(core.check(state, { type: 'move', actorId: actor.id, ...atRange(actor, 17, angle, aspect) }).error, 'path-blocked');
  }
});

test('a touching figure can leave or move tangentially but cannot cross through its neighbour', () => {
  for (const aspect of [3, .8]) {
    const state = core.create('knight', 1, true, aspect), actor = unit(state, 'knight'), target = unit(state, 'minion');
    state.contactGap = .5;
    Object.assign(actor, { x: 40, y: 40, bodyRadius: 2 });
    Object.assign(target, atRange(actor, 5.5, 0, aspect), { bodyRadius: 3 }); state.entities = [actor, target];
    for (const angle of [Math.PI, Math.PI / 2]) {
      const destination = atRange(actor, 5, angle, aspect), resolved = core.resolveMove(state, actor.id, destination);
      assert.ok(resolved); assert.ok(core.distance(resolved, destination, aspect) < 1e-7);
      assert.equal(core.check(state, { type: 'move', actorId: actor.id, ...resolved }).error, null);
    }
    assert.equal(core.resolveMove(state, actor.id, atRange(actor, 20, 0, aspect)), null, 'an inward ray may not jump across the neighbour');
    assert.ok(core.check(state, { type: 'move', actorId: actor.id, ...atRange(actor, 20, 0, aspect) }).error);
  }
});

test('diagonal withdrawal slides along the touching rim without crossing it or ignoring a second body', () => {
  for (const aspect of [3, .8]) {
    const state = core.create('wizard', 1, true, aspect), actor = unit(state, 'minion'), knight = unit(state, 'knight');
    state.entities = [actor, knight]; state.contactGap = .2;
    Object.assign(actor, {x: 50, y: 50, bodyRadius: 2});
    Object.assign(knight, atRange(actor, 5.2, -Math.PI * .8, aspect), {bodyRadius: 3});
    const request = atRange(actor, 12, -Math.PI / 2, aspect), resolved = core.resolveMove(state, actor.id, request);
    assert.ok(resolved, 'upward departure is possible while touching the knight to the upper left');
    assert.ok(resolved.y < actor.y); assert.ok(resolved.x > actor.x, 'slides to the open side');
    assert.equal(core.check(state, {type: 'move', actorId: actor.id, ...resolved}).error, null);
    const result = core.act(state, {type: 'move', actorId: actor.id, ...resolved});
    assert.equal(result.error, null); assert.deepEqual(result.events[0].to, resolved);
    const wall = {...knight, id: 'second', bodyRadius: 1, ...atRange(actor, 7, Math.atan2((resolved.y-actor.y), (resolved.x-actor.x)*aspect), aspect)};
    state.entities.push(wall);
    const capped = core.resolveMove(state, actor.id, request);
    if (capped) { assert.ok(core.distance(actor, capped, aspect) < core.distance(actor, resolved, aspect)); assert.equal(core.check(state, {type:'move', actorId:actor.id,...capped}).error, null); }
  }
});

test('measured figures can close the final small gap without spending an action at true contact', () => {
  for (const aspect of [3, .8]) for (const angle of [0, Math.PI / 2, Math.PI / 4]) {
    const state = core.create('knight', 1, true, aspect), actor = unit(state, 'knight'), target = unit(state, 'minion');
    state.contactGap = .2;
    Object.assign(actor, { x: 40, y: 40, bodyRadius: 2 });
    Object.assign(target, atRange(actor, 5.4, angle, aspect), { bodyRadius: 3 }); state.entities = [actor, target];
    const close = core.resolveMove(state, actor.id, target);
    assert.ok(close); assert.ok(Math.abs(core.distance(actor, close, aspect) - .2) < 1e-7);
    assert.equal(core.check(state, { type: 'move', actorId: actor.id, ...close }).error, null);
    Object.assign(actor, close);
    assert.equal(core.resolveMove(state, actor.id, target), null);
    const unchanged = core.act(state, { type: 'move', actorId: actor.id, x: actor.x, y: actor.y });
    assert.equal(unchanged.error, 'out-of-range'); assert.equal(unchanged.state.ap, state.ap); assert.equal(unchanged.events.length, 0);
  }
  const legacy = core.create('knight', 1, true), actor = unit(legacy, 'knight'); legacy.entities = [actor];
  const tiny = atRange(actor, .2, 0, 1.6);
  assert.equal(core.resolveMove(legacy, actor.id, tiny), null);
  assert.equal(core.check(legacy, { type: 'move', actorId: actor.id, ...tiny }).error, 'out-of-range', 'legacy movement keeps its previous minimum');
});

test('existing overlap can be reduced by an outward or tangent step without allowing deeper penetration', () => {
  for (const aspect of [3, .8]) for (const measured of [false, true]) {
    const state = core.create('knight', 1, true, aspect), actor = unit(state, 'knight'), target = unit(state, 'minion');
    Object.assign(actor, { x: 40, y: 40 }); Object.assign(target, atRange(actor, 5.9, 0, aspect));
    if (measured) { actor.bodyRadius = 2; target.bodyRadius = 3.5; state.contactGap = .5; }
    state.entities = [actor, target];
    for (const angle of [Math.PI, Math.PI / 2]) {
      const requested = atRange(actor, 1, angle, aspect), resolved = core.resolveMove(state, actor.id, requested);
      assert.ok(resolved); assert.ok(core.distance(resolved, target, aspect) > core.distance(actor, target, aspect));
      assert.equal(core.check(state, { type: 'move', actorId: actor.id, ...resolved }).error, null);
    }
    const inward = atRange(actor, 1, 0, aspect);
    assert.equal(core.resolveMove(state, actor.id, inward), null);
    assert.equal(core.check(state, { type: 'move', actorId: actor.id, ...inward }).error, 'occupied');
  }
});

test('move resolution caps the straight ray at range and bounds and rejects invalid or zero requests', () => {
  for (const aspect of [3, .8]) {
    const state = core.create('knight', 1, true, aspect), actor = unit(state, 'knight');
    Object.assign(actor, { x: 40, y: 40 }); state.entities = [actor];
    const requested = atRange(actor, 50, 0, aspect), resolved = core.resolveMove(state, actor.id, requested);
    assert.ok(Math.abs(core.distance(actor, resolved, aspect) - 24) < 1e-7);
    Object.assign(actor, { x: 87, y: 40 });
    const edge = core.resolveMove(state, actor.id, { x: 100, y: 53 });
    assert.ok(edge); assert.ok(Math.abs(edge.x - 88) < 1e-7); assert.ok(Math.abs(edge.y - 41) < 1e-7, 'boundary clipping preserves the intended ray');
    for (const point of [null, {}, { x: NaN, y: 40 }, { x: 90, y: Infinity }, actor]) assert.equal(core.resolveMove(state, actor.id, point), null);
    assert.equal(core.resolveMove(state, 'missing', requested), null);
  }
  const state = core.create('knight', 1, true, .8), actor = unit(state, 'knight');
  Object.assign(actor, { x: 79, y: 30 }); state.entities = [actor];
  const edge = core.resolveMove(state, actor.id, { x: 70.88090359286993, y: -69.66985639365458 });
  assert.ok(edge, 'fractional boundary arithmetic cannot turn an available move into a rejection');
  assert.equal(edge.y, core.rules.bounds.top);
  assert.equal(core.check(state, { type: 'move', actorId: actor.id, ...edge }).error, null);
});

test('measured bodies prevent even shallow swept overlap and permit an exact tangent', () => {
  for (const aspect of [3, .8]) {
    const state = core.create('knight', 1, true, aspect), actor = unit(state, 'knight'), obstacle = unit(state, 'minion');
    Object.assign(actor, { x: 30, y: 35, bodyRadius: 2 }); obstacle.bodyRadius = 3; state.contactGap = .2;
    state.entities = [actor, obstacle];
    const midpoint = atRange(actor, 10, 0, aspect), requested = atRange(actor, 20, 0, aspect);
    Object.assign(obstacle, atRange(midpoint, 5.19, Math.PI / 2, aspect));
    assert.equal(core.check(state, { type: 'move', actorId: actor.id, ...requested }).error, 'path-blocked');
    const clipped = core.resolveMove(state, actor.id, requested);
    assert.ok(clipped); assert.ok(core.distance(actor, clipped, aspect) < 10);
    Object.assign(obstacle, atRange(midpoint, 5.2, Math.PI / 2, aspect));
    const tangent = core.resolveMove(state, actor.id, requested);
    assert.ok(tangent); assert.ok(core.distance(tangent, requested, aspect) < 1e-7);
    assert.equal(core.check(state, { type: 'move', actorId: actor.id, ...tangent }).error, null);
  }
});

test('summoning checks the summoned body against every neighbour and retains its measured radius', () => {
  const state = core.create('wizard', 1, true), wizard = unit(state, 'wizard'), model = unit(state, 'minion');
  Object.assign(wizard, { x: 45, y: 50, bodyRadius: 4 });
  Object.assign(model, { x: 20, y: 20, bodyRadius: 1.5 }); state.contactGap = .2;
  state.entities = [wizard, model];
  const touching = atRange(wizard, 5.7, 0, 1.6), overlapping = atRange(wizard, 5.69, 0, 1.6);
  assert.equal(core.check(state, { type: 'summon', actorId: wizard.id, ...overlapping }).error, 'occupied');
  assert.equal(core.check(state, { type: 'summon', actorId: wizard.id, ...touching }).error, null);
  const result = core.act(state, { type: 'summon', actorId: wizard.id, ...touching });
  assert.equal(result.error, null); assert.equal(unit(result.state, 'summoned-1').bodyRadius, 1.5);
});

test('board aspect makes equal horizontal, vertical and diagonal pixel distances cost the same', () => {
  const origin = { x: 30, y: 18 };
  for (const aspect of [3, .8]) {
    const height = 600, pixels = 90;
    const costs = [0, Math.PI / 2, Math.PI / 4].map(angle => core.distance(origin, {
      x: origin.x + Math.cos(angle) * pixels / (height * aspect) * 100,
      y: origin.y + Math.sin(angle) * pixels / height * 100
    }, aspect));
    assert.ok(costs.every(cost => Math.abs(cost - costs[0]) < 1e-10));
    assert.ok(Math.abs(costs[0] * core.metricScale(aspect) * height / 100 - pixels) < 1e-10);
  }
  const destination = { x: 40, y: 28 };
  const previousDistance = Math.hypot(10 * 1.6, 10);
  assert.equal(core.distance(origin, destination), previousDistance);
  for (const invalid of [undefined, null, 0, -1, NaN, Infinity, '3']) {
    assert.equal(core.distance(origin, destination, invalid), previousDistance);
    assert.equal(core.metricScale(invalid), 1);
    assert.equal(core.create('knight', 1, false, invalid).fieldAspect, core.rules.aspect);
  }
});

test('move, summon, strike and cast validate the same circular range on wide and tall boards', () => {
  for (const aspect of [3, .8]) for (const angle of [0, Math.PI / 2, Math.PI / 4]) {
    for (const [type, range] of [['move', 24], ['summon', 30], ['strike', 11], ['cast', 44]]) {
      const state = core.create('wizard', 1, true, aspect);
      const actor = unit(state, type === 'cast' || type === 'summon' ? 'wizard' : 'knight');
      Object.assign(actor, { x: 30, y: 18 });
      const target = unit(state, type === 'cast' ? 'knight' : 'minion');
      state.entities = ['strike', 'cast'].includes(type) ? [actor, target] : [actor];
      for (const multiplier of [1, 1.05]) {
        const to = atRange(actor, range * multiplier, angle, aspect);
        Object.assign(target, to);
        const input = { type, actorId: actor.id, ...to, targetId: target.id };
        const verdict = core.check(state, input);
        assert.equal(verdict.error, multiplier === 1 ? null : 'out-of-range', `${type}, aspect ${aspect}, angle ${angle}, multiplier ${multiplier}`);
      }
    }
  }
});

test('occupancy and swept paths use the board metric in every direction', () => {
  for (const aspect of [3, .8]) for (const angle of [0, Math.PI / 2, Math.PI / 4]) {
    const state = core.create('knight', 1, false, aspect);
    const actor = unit(state, 'knight'), blocker = unit(state, 'minion');
    Object.assign(actor, { x: 40, y: 30 }); state.entities = [actor, blocker];
    const destination = atRange(actor, 20, angle, aspect);
    const input = { type: 'move', actorId: actor.id, ...destination };
    Object.assign(blocker, atRange(destination, 5.9, angle + Math.PI / 2, aspect));
    assert.equal(core.check(state, input).error, 'occupied');
    const midpoint = atRange(actor, 10, angle, aspect);
    Object.assign(blocker, atRange(midpoint, 5.6, angle + Math.PI / 2, aspect));
    assert.equal(core.check(state, input).error, 'path-blocked');
    Object.assign(blocker, atRange(midpoint, 5.8, angle + Math.PI / 2, aspect));
    assert.equal(core.check(state, input).error, null);
  }
});

test('guard interception follows the same circular radius as attacks', () => {
  for (const aspect of [3, .8]) for (const angle of [0, Math.PI / 2, Math.PI / 4]) {
    for (const range of [25.9, 26.1]) {
      const state = core.create('wizard', 1, false, aspect);
      const knight = unit(state, 'knight'), resident = unit(state, 'mother'), wizard = unit(state, 'wizard');
      Object.assign(knight, { x: 30, y: 18, guard: true, guardTargetId: resident.id });
      Object.assign(resident, atRange(knight, range, angle, aspect));
      Object.assign(wizard, atRange(resident, 10, angle + Math.PI / 2, aspect));
      const result = core.act(state, { type: 'cast', actorId: wizard.id, targetId: resident.id });
      assert.equal(result.error, null);
      assert.equal(result.events.some(event => event.type === 'block'), range < core.rules.guardRadius, `aspect ${aspect}, angle ${angle}, range ${range}`);
    }
  }
});

test('board aspect remains session-local across resize, actions, snapshots and old saves', () => {
  const wide = core.create('knight', 1, true, 3), tall = core.create('knight', 1, true, .8), legacy = core.create('knight', 1, true);
  delete legacy.fieldAspect;
  for (const state of [wide, tall, legacy]) {
    state.entities = [unit(state, 'knight')];
    Object.assign(unit(state, 'knight'), { x: 40, y: 30 });
  }
  const horizontal = { type: 'move', actorId: 'knight', x: 55, y: 30 };
  assert.equal(core.check(wide, horizontal).error, 'out-of-range');
  assert.equal(core.check(tall, horizontal).error, null);
  assert.equal(core.check(legacy, horizontal).error, null);
  const result = core.act(tall, horizontal);
  assert.equal(result.state.fieldAspect, .8);
  assert.ok(result.events.every(event => event.state.fieldAspect === .8));
  assert.equal(wide.fieldAspect, 3);
  wide.fieldAspect = .8;
  assert.equal(core.check(wide, horizontal).error, null);
  wide.fieldAspect = NaN;
  assert.equal(core.check(wide, horizontal).error, null, 'invalid resized aspect falls back without affecting other sessions');
  assert.equal(tall.fieldAspect, .8);
  assert.equal(core.rules.aspect, 1.6);
});

test('both opponent planners choose the nearest target in the current board metric', () => {
  for (const aspect of [3, .8]) {
    const wizardState = core.create('knight', 1, false, aspect);
    Object.assign(unit(wizardState, 'wizard'), { x: 50, y: 50 });
    Object.assign(unit(wizardState, 'villager'), { x: 70, y: 50 });
    Object.assign(unit(wizardState, 'mother'), { x: 50, y: 70 });
    wizardState.entities = wizardState.entities.filter(entity => ['knight', 'wizard', 'villager', 'mother'].includes(entity.id));
    const wizardIntent = core.endTurn(wizardState).events.find(event => event.type === 'intent');
    assert.equal(wizardIntent.action, 'cast');
    assert.equal(wizardIntent.targetId, aspect === 3 ? 'mother' : 'villager');

    const knightState = core.create('wizard', 1, false, aspect);
    Object.assign(unit(knightState, 'knight'), { x: 50, y: 50 });
    Object.assign(unit(knightState, 'minion'), { x: 56, y: 50 });
    Object.assign(unit(knightState, 'minion2'), { x: 50, y: 56 });
    const knightIntent = core.endTurn(knightState).events.find(event => event.type === 'intent');
    assert.equal(knightIntent.action, 'strike');
    assert.equal(knightIntent.targetId, aspect === 3 ? 'minion2' : 'minion');
  }
});

test('AI movement converts its full step into the current circular range and keeps aspect in snapshots', () => {
  for (const aspect of [3, .8]) {
    const state = freeze(core.create('knight', 1, false, aspect));
    const result = core.endTurn(state);
    const move = result.events.find(event => event.type === 'move' && event.actorId === 'wizard');
    assert.ok(move, `wizard advances at aspect ${aspect}`);
    assert.ok(Math.abs(core.distance(move.from, move.to, aspect) - core.rules.moveRange) < 1e-8);
    assert.ok(result.events.every(event => event.state.fieldAspect === aspect));
    for (const event of result.events.filter(event => event.type === 'move')) {
      assert.ok(core.distance(event.from, event.to, aspect) <= core.moveRange(state, unit(state, event.actorId)) + 1e-8);
    }
    assert.deepEqual(core.threats(state).map(intent => intent.actorId), result.events.filter(event => event.type === 'intent').map(intent => intent.actorId));
  }
});

test('two-action turn is isolated from the earned day balance and other sessions', () => {
  const state = core.create('wizard'), separate = core.create('wizard');
  state.esterosResolve = { hope: 5, events: [{ id: 'day-earned', amount: 1 }] };
  freeze(state);
  const first = core.act(state, { type: 'move', actorId: 'wizard', x: 64, y: 50 });
  const second = core.act(first.state, { type: 'move', actorId: 'wizard', x: 49, y: 50 });
  assert.equal(first.state.ap, 1); assert.equal(second.state.ap, 0);
  const third = core.act(second.state, { type: 'cast', actorId: 'wizard', targetId: 'knight' });
  assert.equal(third.error, 'insufficient-actions'); assert.equal(third.state, second.state);
  assert.equal(state.ap, 2); assert.equal(unit(separate, 'wizard').x, 79);
  assert.deepEqual(second.state.esterosResolve, state.esterosResolve);
  assert.equal(second.state.combatHope, 3);
});

test('ownership, real ranges, occupancy and paths reject without spending actions', () => {
  const state = freeze(core.create('knight'));
  const invalid = [
    [{ type: 'move', actorId: 'wizard', x: 70, y: 50 }, 'not-controlled'],
    [{ type: 'move', actorId: 'knight', x: 45, y: 100 }, 'out-of-bounds'],
    [{ type: 'move', actorId: 'knight', x: NaN, y: 50 }, 'out-of-bounds'],
    [{ type: 'move', actorId: 'knight', x: 45, y: 16 }, 'out-of-range'],
    [{ type: 'move', actorId: 'knight', x: 33, y: 50 }, 'occupied'],
    [{ type: 'move', actorId: 'knight', x: 29, y: 50 }, 'path-blocked'],
    [{ type: 'strike', actorId: 'knight', targetId: 'wizard' }, 'invalid-target'],
    [{ type: 'strike', actorId: 'knight', targetId: 'mother' }, 'invalid-target'],
    [{ type: 'cast', actorId: 'knight', targetId: 'minion' }, 'invalid-action'],
    [{ type: 'strike', actorId: 'knight', targetId: 'missing' }, 'target-missing'],
    [{ type: 'strike', actorId: 'missing', targetId: 'minion' }, 'actor-missing']
  ];
  for (const [input, expected] of invalid) {
    const result = core.act(state, input);
    assert.equal(result.error, expected); assert.equal(result.state, state); assert.deepEqual(result.events, []);
  }
  assert.equal(core.distance({ x: 0, y: 0 }, { x: 10, y: 0 }), 16);
});

test('one guard intercepts one attack and an exhausted guard leaves the next civilian exposed', () => {
  let state = core.create('wizard');
  unit(state, 'wizard').x = 52; unit(state, 'knight').guard = true;unit(state,'knight').guardTargetId='mother';
  const first = core.act(freeze(state), { type: 'cast', actorId: 'wizard', targetId: 'mother' });
  assert.equal(first.error, null);
  assert.equal(unit(first.state, 'mother').hp, 1);
  assert.equal(unit(first.state, 'knight').hp, 4);
  assert.equal(unit(first.state, 'knight').guard, false);
  assert.equal(first.state.combatHope, 3, 'interception does not refund hope');
  assert.deepEqual(first.events.filter(e => e.type === 'block').map(e => e.targetId), ['mother']);
  const second = core.act(first.state, { type: 'cast', actorId: 'wizard', targetId: 'mother' });
  assert.equal(unit(second.state, 'mother').status, 'fallen');
  assert.equal(second.state.lost, 1); assert.equal(second.state.combatHope, 1);
  assert.equal(second.state.ap, 0); assert.equal(second.state.turn, 1);
  assert.equal(unit(state, 'mother').status, 'active');
});

test('guard has a physical radius rather than protecting the entire board', () => {
  const state = core.create('wizard');
  unit(state, 'wizard').x = 49; unit(state, 'knight').guard = true;unit(state,'knight').guardTargetId='villager';
  unit(state, 'villager').x = 26;
  const result = core.act(state, { type: 'cast', actorId: 'wizard', targetId: 'villager' });
  assert.equal(result.error, null); assert.equal(unit(result.state, 'villager').status, 'fallen');
  assert.equal(unit(result.state, 'knight').hp, 5); assert.equal(unit(result.state, 'knight').guard, true);
  assert.equal(result.events.some(e => e.type === 'block'), false);
});

test('wizard commands minions with the same finite action pool, summoning consumes both actions', () => {
  const state = core.create('wizard');
  assert.equal(core.controlled(state, unit(state, 'minion')), true);
  assert.equal(core.controlled(state, unit(state, 'knight')), false);
  const result = core.act(state, { type: 'summon', actorId: 'wizard', x: 69, y: 50 });
  assert.equal(result.error, null); assert.equal(result.state.ap, 0);
  assert.equal(result.state.entities.filter(e => e.kind === 'minion').length, 3);
  assert.equal(result.events[0].type, 'summon');
  const exhausted = core.act(result.state, { type: 'move', actorId: 'minion', x: 52, y: 29 });
  assert.equal(exhausted.error, 'insufficient-actions');
  const full = copy(result.state); full.ap = 2;
  assert.equal(core.act(full, { type: 'summon', actorId: 'wizard', x: 72, y: 65 }).error, 'minion-limit');
  assert.equal(core.act(state, { type: 'summon', actorId: 'wizard', x: 79, y: 50 }).error, 'occupied');
  assert.equal(core.act(state, { type: 'summon', actorId: 'wizard', x: 12, y: 16 }).error, 'out-of-range');
});

test('a toppled knight ends this toy round; further actions cannot revive it or spend actions', () => {
  const state = core.create('wizard'); unit(state, 'wizard').x = 55; unit(state, 'knight').hp = 1;
  const result = core.act(state, { type: 'cast', actorId: 'wizard', targetId: 'knight' });
  assert.equal(result.error, null); assert.equal(result.state.phase, 'ended');
  assert.equal(result.state.outcome.reason, 'overrun'); assert.equal(result.state.outcome.remaining, 3);
  assert.equal(result.state.outcome.knightFallen, true);
  assert.equal(result.events.at(-1).type, 'end');
  assert.equal(core.endTurn(result.state).error, 'ended');
  assert.equal(core.act(result.state, { type: 'move', actorId: 'wizard', x: 60, y: 50 }).error, 'ended');
});

test('AI and event snapshots are deterministic, independently owned and leave source untouched', () => {
  const state = freeze(core.create('knight'));
  const a = core.endTurn(state), b = core.endTurn(state);
  assert.deepEqual(a, b); assert.equal(a.state.turn, 2); assert.equal(a.state.ap, 2);
  assert.equal(a.events[0].type, 'turn'); assert.equal(a.events[0].team, 'wizard');
  assert.ok(a.events.some(e => e.type === 'intent'));
  const firstSnapshot = copy(a.events[0].state);
  unit(a.state, 'knight').hp = 0;
  assert.deepEqual(a.events[0].state, firstSnapshot);
  unit(a.events.at(-1).state, 'wizard').x = 0;
  assert.deepEqual(a.events[0].state, firstSnapshot);
  assert.equal(unit(state, 'knight').hp, 5);
});

test('knight AI attacks minions only even when the wizard stands beside it', () => {
  let state = core.create('wizard'); unit(state, 'wizard').x = 51;
  unit(state, 'minion').x = 47; unit(state, 'minion').y = 39;
  const events = [];
  while (state.phase !== 'ended') { const result = core.endTurn(state); state = result.state; events.push(...result.events); }
  const blows = events.filter(e => e.type === 'strike' && e.actorId === 'knight');
  assert.ok(blows.length > 0);
  assert.ok(blows.every(e => e.targetId !== 'wizard'));
  assert.equal(unit(state, 'wizard').hp, 5);
});

test('last surviving civilian escapes and the knight withdraws without rewriting day hope', () => {
  let state = core.create('wizard');
  state.combatHope = 0; state.esterosResolve = { hope: 2, events: [{ id: 'original' }] };
  state.lost = 2;
  for (const id of ['mother', 'other']) { unit(state, id).status = 'fallen'; unit(state, id).hp = 0; }
  unit(state, 'villager').x = 17;
  const result = core.endTurn(freeze(state));
  assert.equal(result.state.phase, 'ended'); assert.equal(result.state.outcome.ember, true);
  assert.equal(result.state.rescued, 1); assert.equal(result.state.combatHope, 0);
  assert.equal(result.state.outcome.retreatCause, 'survivors-safe'); assert.equal(result.state.outcome.knightRetreated, true);
  assert.equal(result.state.outcome.knightFallen, false);
  assert.equal(result.events.some(e => e.type === 'hope' && e.cause === 'ember'), false);
  assert.deepEqual(result.state.esterosResolve, state.esterosResolve);
});

test('first meadow has a finite turn cap even if figures obstruct escape', () => {
  const state = core.create('wizard'); state.turn = core.rules.maxTurns;
  const result = core.endTurn(state);
  assert.equal(result.state.phase, 'ended'); assert.equal(result.state.outcome.reason, 'nightfall');
  assert.ok(result.state.outcome.remaining > 0); assert.equal(result.state.turn, 6);
});

test('knight can save all three through movement, guard and actual interceptions', () => {
  let state = core.create('knight'); const events = [];
  const doAction = (type, extra = {}) => { const result = core.act(state, { type, actorId: 'knight', ...extra }); assert.equal(result.error, null); state = result.state; events.push(...result.events); };
  const end = () => { const result = core.endTurn(state); assert.equal(result.error, null); state = result.state; events.push(...result.events); };
  doAction('move', { x: 45, y: 35 }); doAction('guard',{targetId:'villager'}); end();
  doAction('strike', { targetId: 'minion' }); doAction('move', { x: 35, y: 42 }); end();
  doAction('move', { x: 29, y: 50 }); doAction('guard',{targetId:'mother'}); end();
  doAction('move', { x: 24, y: 50 }); doAction('guard',{targetId:'mother'}); end();
  assert.equal(state.phase, 'ended'); assert.equal(state.rescued, 3); assert.equal(state.lost, 0);
  assert.equal(state.outcome.reason, 'escaped'); assert.ok(events.some(e => e.type === 'block'));
  assert.equal(state.entities.filter(e => e.kind === 'minion' && e.status === 'fallen').length, 1);
  assert.equal(unit(state, 'wizard').hp, 5);
});

test('wizard can break the retreat by advancing and exhausting a single-use guard', () => {
  let state = core.create('wizard');
  state = action(state, 'move', 'wizard', { x: 64, y: 50 });
  state = action(state, 'move', 'wizard', { x: 49, y: 50 }); state = core.endTurn(state).state;
  state = action(state, 'cast', 'wizard', { targetId: 'villager' });
  state = action(state, 'cast', 'wizard', { targetId: 'other' }); state = core.endTurn(state).state;
  state = action(state, 'cast', 'wizard', { targetId: 'mother' });
  assert.equal(unit(state, 'mother').status, 'active'); assert.equal(unit(state, 'knight').guard, false);
  state = action(state, 'cast', 'wizard', { targetId: 'mother' });
  assert.equal(state.phase, 'ended'); assert.equal(state.lost, 3); assert.equal(state.rescued, 0);
  assert.equal(state.outcome.reason, 'overrun'); assert.equal(state.outcome.ember, false);
  assert.equal(state.outcome.knightFallen, false);
});

test('passing has a different consequence from protecting or attacking', () => {
  let knight = core.create('knight'), wizard = core.create('wizard');
  while (knight.phase !== 'ended') knight = core.endTurn(knight).state;
  while (wizard.phase !== 'ended') wizard = core.endTurn(wizard).state;
  assert.equal(knight.lost, 2); assert.equal(knight.rescued, 1);
  assert.equal(wizard.lost, 0); assert.equal(wizard.rescued, 3);
});

test('knight commands a civilian only to shelter, spending the shared action pool once', () => {
  const state = freeze(core.create('knight'));
  assert.equal(core.controlled(state, unit(state, 'mother')), true);
  const hidden = core.act(state, { type: 'hide', actorId: 'mother' });
  assert.equal(hidden.error, null); assert.equal(hidden.state.ap, 1);
  assert.equal(unit(hidden.state, 'mother').sheltered, true);
  assert.equal(unit(state, 'mother').sheltered, false);
  assert.equal(hidden.events[0].type, 'hide');
  for (const type of ['move', 'strike', 'guard', 'cast', 'summon']) {
    const result = core.act(hidden.state, { type, actorId: 'mother', targetId: 'minion', x: 28, y: 50 });
    assert.equal(result.error, 'invalid-action'); assert.equal(result.state, hidden.state);
  }
  assert.equal(core.act(hidden.state, { type: 'hide', actorId: 'mother' }).error, 'already-sheltered');
  assert.equal(core.act(hidden.state, { type: 'hide', actorId: 'knight' }).error, 'invalid-action');
  const wizard = core.create('wizard');
  assert.equal(core.controlled(wizard, unit(wizard, 'mother')), false);
  assert.equal(core.act(wizard, { type: 'hide', actorId: 'mother' }).error, 'not-controlled');
  const empty = copy(hidden.state); empty.ap = 0;
  assert.equal(core.act(empty, { type: 'hide', actorId: 'villager' }).error, 'insufficient-actions');
});

test('shelter uses the lower of two reproducible rolls and consumes itself on a miss', () => {
  const state = core.create('wizard');
  unit(state, 'wizard').x = 52; unit(state, 'mother').sheltered = true;
  freeze(state);
  const attack = { type: 'cast', actorId: 'wizard', targetId: 'mother' };
  const miss = core.act(state, attack), replay = core.act(state, attack);
  assert.deepEqual(miss, replay, 'same saved round and action have the same throw');
  assert.equal(miss.error, null); assert.equal(miss.state.ap, 1);
  assert.equal(unit(miss.state, 'mother').hp, 1); assert.equal(unit(miss.state, 'mother').sheltered, false);
  assert.equal(miss.state.lost, 0); assert.equal(miss.state.combatHope, 3);
  assert.equal(unit(state, 'mother').sheltered, true);
  assert.equal(miss.events[0].missed, true); assert.equal(miss.events[0].damage, 0);
  assert.deepEqual(miss.events[0].disadvantage, { rolls: [1, 4], result: 1, threshold: 4 });
  assert.equal(miss.events.filter(e => e.type === 'miss').length, 1);
  assert.equal(miss.events.some(e => ['hit', 'fall', 'hope'].includes(e.type)), false);
  const next = core.act(miss.state, attack);
  assert.equal(next.error, null); assert.equal(unit(next.state, 'mother').status, 'fallen');
  assert.equal(next.state.ap, 0); assert.equal(next.state.randomSeed, miss.state.randomSeed, 'ordinary attacks do not roll');
});

test('shelter can be hit, and applies equally to a close servant strike', () => {
  const state = core.create('wizard'); state.randomSeed = 1000;
  unit(state, 'wizard').x = 52; unit(state, 'mother').sheltered = true;
  const hit = core.act(state, { type: 'cast', actorId: 'wizard', targetId: 'mother' });
  assert.equal(hit.events[0].missed, false);
  assert.deepEqual(hit.events[0].disadvantage, { rolls: [4, 6], result: 4, threshold: 4 });
  assert.equal(unit(hit.state, 'mother').status, 'fallen'); assert.equal(hit.state.lost, 1);
  const melee = core.create('wizard'); unit(melee, 'minion').x = 36; unit(melee, 'minion').y = 26;
  unit(melee, 'villager').sheltered = true;
  const miss = core.act(melee, { type: 'strike', actorId: 'minion', targetId: 'villager' });
  assert.equal(miss.error, null); assert.equal(miss.events[0].missed, true);
  assert.equal(unit(miss.state, 'villager').hp, 1); assert.equal(miss.state.ap, 1);
});

test('knight interception keeps shelter intact until an attack actually reaches the civilian', () => {
  const state = core.create('wizard'); unit(state, 'wizard').x = 52;
  unit(state, 'knight').guard = true;unit(state,'knight').guardTargetId='mother'; unit(state, 'mother').sheltered = true;
  const result = core.act(state, { type: 'cast', actorId: 'wizard', targetId: 'mother' });
  assert.equal(unit(result.state, 'knight').hp, 4); assert.equal(unit(result.state, 'mother').hp, 1);
  assert.equal(unit(result.state, 'mother').sheltered, true); assert.equal(result.state.randomSeed, state.randomSeed);
  assert.equal(result.events[0].targetId, 'knight'); assert.equal(result.events[0].disadvantage, null);
  const followup = core.act(result.state, { type: 'cast', actorId: 'wizard', targetId: 'mother' });
  assert.equal(followup.events[0].missed, true); assert.equal(unit(followup.state, 'mother').sheltered, false);
});

test('unused shelter expires at the next knight turn without preventing automatic retreat', () => {
  const sheltered = action(core.create('knight'), 'hide', 'mother');
  const next = core.endTurn(sheltered);
  assert.equal(next.error, null); assert.equal(next.state.turn, 2); assert.equal(next.state.ap, 2);
  assert.equal(unit(next.state, 'mother').sheltered, false);
  assert.equal(unit(next.state, 'mother').x, 28);
  assert(next.events.some(e => e.type === 'shelter-end' && e.actorId === 'mother' && e.cause === 'turn'));
  assert.equal(core.act(next.state, { type: 'hide', actorId: 'mother' }).error, null);
});

test('opposing knight side shelters an exposed resident when already positioned to cover the group', () => {
  const state = core.create('wizard');
  Object.assign(unit(state, 'knight'), { x: 38, y: 50 });
  Object.assign(unit(state, 'villager'), { x: 33, y: 16 });
  Object.assign(unit(state, 'mother'), { x: 33, y: 50 });
  Object.assign(unit(state, 'other'), { x: 33, y: 84 });
  Object.assign(unit(state, 'wizard'), { x: 49, y: 16 });
  Object.assign(unit(state, 'minion'), { x: 88, y: 64 });
  Object.assign(unit(state, 'minion2'), { x: 88, y: 80 });
  const next = core.endTurn(state);
  assert.equal(next.error, null);
  assert(next.events.some(e => e.type === 'hide' && e.actorId === 'villager'));
  assert.equal(unit(next.state, 'villager').sheltered, true, 'opponent shelter survives into the player attack turn');
  assert.equal(unit(next.state, 'villager').x, 28, 'hiding does not stop retreat');
  const attack = core.act(next.state, { type: 'cast', actorId: 'wizard', targetId: 'villager' });
  assert.equal(attack.error, null); assert.equal(attack.events[0].missed, true);
});


test('explicit round seeds vary throws without changing deterministic replay or the default', () => {
  assert.equal(core.create('wizard').randomSeed, core.create('knight').randomSeed);
  assert.equal(core.create('wizard', 0).randomSeed, 0, 'zero is an intentional seed');
  assert.equal(core.create('wizard', NaN).randomSeed, core.create('wizard').randomSeed);
  function cast(seed) {
    const state = core.create('wizard', seed); unit(state, 'wizard').x = 52; unit(state, 'mother').sheltered = true;
    return core.act(freeze(state), { type: 'cast', actorId: 'wizard', targetId: 'mother' });
  }
  assert.equal(cast(1).events[0].missed, true);
  assert.equal(cast(1000).events[0].missed, false);
  assert.deepEqual(cast(1000), cast(1000));
});


test('ordinary strikes spend only an action while directed guard spends hope above the reserve', () => {
  const state = core.create('knight'); unit(state, 'minion').x = 50; unit(state, 'minion').y = 50;
  state.esterosResolve = { hope: 6, events: [{ id: 'day' }] }; freeze(state);
  const strike = { type: 'strike', actorId: 'knight', targetId: 'minion' };
  assert.equal(core.hopeCost('strike', unit(state, 'knight')), 0);
  assert.equal(core.hopeCost('guard', unit(state, 'knight')), 1);
  assert.equal(core.hopeCost('move', unit(state, 'knight')), 0);
  assert.equal(core.hopeCost('strike', unit(state, 'minion')), 0);
  assert.equal(core.hopeCost('hide', unit(state, 'mother')), 0);
  assert.deepEqual(core.check(state, strike), { ok: true, error: null, cost: 1, hopeCost: 0 });
  const hit = core.act(state, strike);
  assert.equal(hit.error, null); assert.equal(hit.state.combatHope, 3); assert.equal(hit.state.ap, 1);
  assert.equal(hit.events.some(e=>e.type==='hope'),false);
  const guarded = core.act(hit.state, { type: 'guard', actorId: 'knight',targetId:'mother' });
  assert.equal(guarded.error, null); assert.equal(guarded.state.combatHope, 2); assert.equal(guarded.state.ap, 1);
  assert.equal(guarded.events[0].type,'hope');assert.equal(guarded.events[0].cause,'skill');assert.equal(guarded.events[0].action,'guard');
  assert.equal(guarded.state.phase, 'player'); assert.equal(guarded.state.outcome, null);
  assert.deepEqual(guarded.state.esterosResolve, state.esterosResolve); assert.equal(state.combatHope, 3);
});

test('unaffordable and invalid actions leave every resource and event untouched', () => {
  const state = core.create('knight'); state.combatHope = 1; unit(state, 'minion').x = 50; unit(state, 'minion').y = 50; freeze(state);
  const guard = { type: 'guard', actorId: 'knight', targetId: 'mother' };
  assert.equal(core.check(state, guard).hopeCost, 2);
  const denied = core.act(state, guard);
  assert.equal(denied.error, 'insufficient-hope'); assert.equal(denied.state, state); assert.deepEqual(denied.events, []);
  const invalid = core.act(state, { type: 'strike', actorId: 'knight', targetId: 'mother' });
  assert.equal(invalid.error, 'invalid-target'); assert.equal(invalid.state, state); assert.deepEqual(invalid.events, []);
  const zero = copy(state); zero.combatHope = 0; freeze(zero);
  assert.equal(core.act(zero, { type: 'guard', actorId: 'knight',targetId:'mother' }).error, 'insufficient-hope');
  const step = core.act(zero, { type: 'move', actorId: 'knight', x: 45, y: 40 });
  assert.equal(step.error, null); assert.equal(step.state.ap, 1); assert.equal(step.state.combatHope, 0);
  assert.equal(step.state.phase, 'player');
  const hide = core.act(zero, { type: 'hide', actorId: 'mother' });
  assert.equal(hide.error, null); assert.equal(hide.state.ap, 1); assert.equal(hide.state.combatHope, 0);
});

test('displayed entity damage is the damage used by ordinary and summoned attackers', () => {
  const state = core.create('knight');
  assert.equal(unit(state, 'knight').damage, 2); assert.equal(unit(state, 'wizard').damage, 1);
  assert.equal(unit(state, 'minion').damage, 1); assert.equal(unit(state, 'mother').damage, 0);
  Object.assign(unit(state, 'minion'), { x: 50, y: 50 }); unit(state, 'knight').damage = 1;
  const hit = core.act(state, { type: 'strike', actorId: 'knight', targetId: 'minion' });
  assert.equal(unit(hit.state, 'minion').hp, 1); assert.equal(hit.events.find(e => e.type === 'strike').damage, 1);
  const wizard = core.create('wizard'); unit(wizard, 'wizard').x = 55; unit(wizard, 'wizard').damage = 2;
  const cast = core.act(wizard, { type: 'cast', actorId: 'wizard', targetId: 'knight' });
  assert.equal(unit(cast.state, 'knight').hp, 3); assert.equal(cast.events.find(e => e.type === 'hit').damage, 2);
  const summoned = core.act(core.create('wizard'), { type: 'summon', actorId: 'wizard', x: 69, y: 50 });
  assert.equal(unit(summoned.state, 'summoned-1').damage, 1);
});

test('once per completed round, only residents still on board regenerate hope for either role', () => {
  for (const role of ['knight', 'wizard']) {
    const state = core.create(role); state.combatHope = 0;
    state.entities.filter(e => e.team === 'wizard').forEach(e => { e.status = 'fallen'; e.hp = 0; });
    const result = core.endTurn(freeze(state));
    const pulses = result.events.filter(e => e.type === 'hope' && e.cause === 'residents');
    assert.equal(pulses.length, 1); assert.equal(pulses[0].amount, 3); assert.equal(result.state.combatHope, 3);
    assert.deepEqual(pulses[0].sourceIds, ['villager', 'mother', 'other']);
    assert.equal(core.hopeRegen(result.state), 3);
    assert(result.events.indexOf(pulses[0]) > result.events.findLastIndex(e => e.type === 'move' && e.fleeing));
    assert.equal(state.combatHope, 0);
  }
  const mixed = core.create('knight'); mixed.combatHope = 0;
  mixed.entities.filter(e => e.team === 'wizard').forEach(e => { e.status = 'fallen'; e.hp = 0; });
  unit(mixed, 'villager').x = 17; unit(mixed, 'other').status = 'fallen'; unit(mixed, 'other').hp = 0; mixed.lost = 1;
  const result = core.endTurn(mixed), pulse = result.events.find(e => e.type === 'hope' && e.cause === 'residents');
  assert.equal(unit(result.state, 'villager').status, 'escaped'); assert.equal(result.state.rescued, 1);
  assert.deepEqual(pulse.sourceIds, ['mother']); assert.equal(result.state.combatHope, 1);
  assert.equal(result.events.some(e => e.type === 'hope' && e.cause === 'villager-safe'), false);
  const capped = copy(mixed); capped.combatHope = 6;
  const atCap = core.endTurn(capped); assert.equal(atCap.state.combatHope, 6);
  assert.equal(atCap.events.some(e => e.type === 'hope' && e.amount > 0), false);
});

test('AI uses free close strikes while preserving hope needed for directed guard', () => {
  for (const amount of [0, 1]) {
    const state = core.create('wizard'); state.combatHope = amount;
    Object.assign(unit(state, 'minion'), { x: 51, y: 50 });
    Object.assign(unit(state, 'minion2'), { x: 88, y: 84 });
    const result = core.endTurn(state);
    assert.equal(result.error, null); assert.equal(result.state.turn, 2);
    assert.equal(result.events.some(e => e.type === 'strike' && e.actorId === 'knight'), true);
    assert(result.events.some(e => ['move', 'hide', 'guard'].includes(e.type) && !e.fleeing));
    assert(result.events.every(e => e.state.combatHope >= 0));
    assert.equal(result.events.some(e => e.type === 'guard'), false);
  }
});

test('after all residents escape, hope retains its last point before visible orderly withdrawal', () => {
  const state = core.create('knight'); state.combatHope = 6;
  state.esterosResolve = { hope: 4, fatalism: 2 };
  for (const resident of state.entities.filter(e => e.team === 'civilian')) resident.x = 17;
  state.entities.filter(e => e.team === 'wizard').forEach(e => { e.status = 'fallen'; e.hp = 0; });
  unit(state, 'knight').x = 80;
  const result = core.endTurn(freeze(state)), events = result.events;
  assert.equal(result.state.phase, 'ended'); assert.equal(result.state.rescued, 3);
  assert.equal(result.state.combatHope, 1); assert.equal(result.state.outcome.reason, 'escaped');
  assert.equal(result.state.outcome.retreatCause, 'civilians-safe'); assert.equal(result.state.outcome.knightRetreated, true);
  assert.equal(result.state.outcome.knightFallen, false); assert.equal(unit(result.state, 'knight').hp, 5);
  assert.equal(unit(result.state, 'knight').status, 'retreated'); assert(unit(result.state, 'knight').x <= core.rules.exitX);
  assert.equal(result.state.retreat.completed, true);
  const drain = events.findIndex(e => e.type === 'hope' && e.cause === 'civilians-safe');
  const moves = events.filter(e => e.type === 'move' && e.retreating);
  assert.equal(moves.length, 1, 'retreat is one continuous route'); assert(moves[0].to.x < 0); assert(drain > events.findLastIndex(e => e.type === 'save'));
  assert(events.indexOf(moves[0]) > drain); assert(events.at(-2).type === 'retreat'); assert(events.at(-1).type === 'end');
  for (let i = 0; i < moves.length; i++) {
    assert(moves[i].to.x < moves[i].from.x); assert.deepEqual(moves[i].path.at(-1), moves[i].to);
    if (i) assert.deepEqual(moves[i].from, moves[i - 1].to);
    assert.equal(moves[i].state.combatHope, 1); assert.equal(moves[i].state.phase, 'player');
  }
  assert.equal(events.some(e => e.type === 'hope' && e.amount > 0), false);
  assert.deepEqual(result.state.esterosResolve, state.esterosResolve);
  assert.equal(core.act(result.state, { type: 'guard', actorId: 'knight' }).error, 'ended');
});


test('enemy wizard advances and casts, while spirits intercept the retreat', () => {
  let state = core.create('knight'); const events = [];
  while (state.phase === 'player') {
    const result = core.endTurn(state); events.push(...result.events); state = result.state;
    const intents = result.events.filter(e => e.type === 'intent');
    assert(intents.length <= 2);
    assert.equal(new Set(intents.map(e => e.actorId)).size, intents.length, 'one actor cannot monopolize the opposing wizard turn');
  }
  assert(events.some(e => e.type === 'cast' && e.actorId === 'wizard' && e.intendedTargetId === 'mother'));
  assert(events.some(e => e.type === 'strike' && e.actorId === 'minion' && e.intendedTargetId === 'villager'));
  assert.equal(state.lost, 2);
});

test('forecast shares actual opponent planning, does not mutate state, and reacts to interception', () => {
  for (const role of ['knight', 'wizard']) {
    let state = core.create(role);
    for (let i = 0; i < 4 && state.phase === 'player'; i++) {
      freeze(state); const before = copy(state), forecast = core.threats(state), result = core.endTurn(state);
      assert.deepEqual(state, before);
      assert.deepEqual(forecast.map(p => [p.actorId, p.targetId, p.kind, p.to]), result.events.filter(e => e.type === 'intent').map(e => [e.actorId, e.targetId, e.action, e.to || { x: unit(e.state, e.actorId).x, y: unit(e.state, e.actorId).y }]));
      state = result.state;
    }
  }
  let state = core.create('knight'); unit(state, 'wizard').x = 52;
  assert.equal(core.threats(state)[0].intercepted, false);
  state = action(state, 'guard', 'knight',{targetId:'mother'});
  assert.equal(core.threats(state)[0].intercepted, true);
  assert.equal(core.endTurn(state).events.find(e => e.type === 'cast').targetId, 'knight');
});

test('shelter forecast conceals rolls and any subsequent contingent target', () => {
  for (const seed of [1, 0x6d2b79f5]) {
    let state = core.create('knight', seed); unit(state, 'wizard').x = 52;
    state = action(state, 'hide', 'mother'); freeze(state);
    const forecast = core.threats(state);
    assert.equal(forecast.length, 1); assert.equal(forecast[0].sheltered, true);
    assert.equal(forecast[0].kind, 'cast');
    assert(!JSON.stringify(forecast).match(/rolls|missed|randomSeed/));
  }
});


test('practice is explicit and repeatable across both sides without spending resources or killing targets', () => {
  let state = core.create('knight', 1, true);
  unit(state, 'wizard').x = 65;
  unit(state, 'minion').x = 50; unit(state, 'minion').y = 50;
  for (let i = 0; i < 12; i++) {
    state = action(state, 'strike', 'knight', { targetId: 'minion' });
    state = action(state, 'cast', 'wizard', { targetId: 'knight' });
    state = action(state, 'guard', 'knight',{targetId:'mother'});
    state = action(state, 'hide', 'villager');
    assert.equal(state.ap, 2); assert.equal(state.combatHope, 6);
    assert(state.entities.every(e => e.hp === e.maxHp && e.status === 'active'));
  }
  const before = copy(state.entities.map(e => [e.id, e.x, e.y]));
  for (let i = 0; i < 15; i++) state = core.endTurn(state).state;
  assert.equal(state.phase, 'player'); assert.equal(state.outcome, null);
  assert.deepEqual(state.entities.map(e => [e.id, e.x, e.y]), before);
  assert(state.entities.every(e => !e.guard && !e.sheltered));
  const denied = core.act(state, { type: 'move', actorId: 'knight', x: 95, y: 95 });
  assert(denied.error); assert.equal(denied.state, state, 'practice still respects physical boundaries');
  for (const practice of [undefined, false, 'true']) {
    const normal = core.create('knight', 1, practice);
    assert.equal(normal.practice, false); assert.equal(normal.combatHope, 3);
    assert.equal(core.check(normal, { type: 'cast', actorId: 'wizard', targetId: 'knight' }).error, 'not-controlled');
  }
});

test('practice can repeat summoning beyond normal cap and preserves normal collision checks', () => {
  let state = core.create('wizard', 1, true);
  for (const p of [{x:71,y:40},{x:71,y:60},{x:85,y:37},{x:85,y:63}]) {
    state = action(state, 'summon', 'wizard', p);
    assert.equal(state.ap, 2);
  }
  assert.equal(state.entities.filter(e => e.kind === 'minion').length, 6);
  assert.equal(core.check(state,{type:'summon',actorId:'wizard',x:71,y:40}).error,'occupied');
});

test('planned departure curves around a touching neighbour and the full swept route is validated', () => {
  for(const aspect of [.8,1.6,3]) {
    const state=core.create('wizard',1,true,aspect), actor=unit(state,'wizard'), obstacle=unit(state,'knight');
    Object.assign(actor,{x:50,y:50,bodyRadius:2}); state.contactGap=.2;
    Object.assign(obstacle,atRange(actor,5.2,-Math.PI*.8,aspect),{bodyRadius:3});state.entities=[actor,obstacle];
    const requested=atRange(actor,14,-Math.PI/2,aspect), before=copy(state);freeze(state);
    const plan=core.planMove(state,actor.id,requested);
    assert(plan && plan.path.length>2,'a close neighbour produces an actual detour, not a tangent projection');
    assert(core.distance(plan,requested,aspect)<1e-6,'a reachable pointer position is reached');
    assert.equal(core.check(state,{type:'move',actorId:actor.id,...plan}).error,null);
    const result=core.act(state,{type:'move',actorId:actor.id,...plan});assert.equal(result.error,null);
    assert.deepEqual(result.events[0].path,plan.path);assert.deepEqual(state,before);
    // Every rendered segment must independently be legal; no corner cutting.
    for(let i=1;i<plan.path.length;i++) {
      const segment=copy(state);Object.assign(unit(segment,actor.id),plan.path[i-1]);
      assert.equal(core.check(segment,{type:'move',actorId:actor.id,...plan.path[i]}).error,null);
    }
    assert(core.check(state,{type:'move',actorId:actor.id,...plan,path:[plan.path[0],requested]}).error,'a forged straight shortcut stays blocked');
  }
});
test('route length is capped, malformed routes reject, and orbiting aim remains fast and finite', () => {
  const state=core.create('wizard',1,true), actor=unit(state,'wizard');actor.x=50;
  const begin=performance.now();let detours=0;
  for(let i=0;i<180;i++) {
    const requested=atRange(actor,30,i*Math.PI/90,1.6), plan=core.planMove(state,actor.id,requested);
    if(!plan)continue;
    assert(plan.length<=24+1e-8); assert.equal(core.check(state,{type:'move',actorId:actor.id,...plan}).error,null);
    if(plan.path.length>2)detours++;
  }
  assert(detours>0);assert(performance.now()-begin<2000,'cached routes must not stall continuous aiming');
  for(const path of [[],[actor],null,[actor,{x:NaN,y:0}]]) {
    if(path===null)continue;
    assert.equal(core.check(state,{type:'move',actorId:actor.id,x:60,y:50,path}).error,'invalid-action');
  }
});
