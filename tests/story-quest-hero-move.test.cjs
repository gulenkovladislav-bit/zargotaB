const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function fixture() {
  let now = 0, nextFrame = 0, sceneId = 'home', position = {x: 50, y: 60}, done = 0;
  const frames = new Map(), updates = [], elements = new Map();
  const scene = {tokens: [{id: 'hero', x: 5, y: 6}, {id: 'father', x: 30, y: 40}]};
  const record = {id: 'home', scene}, state = {};
  const world = {querySelector(selector) { return elements.get(selector.match(/"([^"]+)"/)[1]); }};
  const window = {ZargotaStoryWalk: {stop() {}, update() {}}};
  const sandbox = vm.createContext({window, setTimeout, clearTimeout, performance: {now: () => now},
    matchMedia: () => ({matches: false}), requestAnimationFrame(fn) {const id = ++nextFrame; frames.set(id, fn); return id;},
    cancelAnimationFrame(id) {frames.delete(id);}});
  for (const file of ['story-sequence.js', 'story-quest-actions.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), sandbox);
  }
  const api = window.ZargotaStoryQuestActions;
  const ctx = {state, records: [record], heroTokenId: 'hero', sceneId: () => sceneId,
    view: r => api.apply(r.scene, r.id, state), world: () => world, position: () => position,
    updatePosition(point) {position = {x: point.x, y: point.y}; updates.push(position);},
    redraw() {
      elements.clear();
      for (const token of api.apply(scene, 'home', state).tokens) {
        const point = token.id === 'hero' ? position : token;
        elements.set(token.id, {style: {left: point.x + '%', top: point.y + '%'}, hidden: token.visible === false});
      }
    }};
  ctx.redraw();
  return {ctx, state, api, updates, elements, scene,
    position: () => position, done: () => done,
    run(actions) {return api.run(actions, ctx, () => done++);},
    tick(ms) {now += ms; const queued = [...frames.values()]; frames.clear(); queued.forEach(fn => fn(now));},
    changeScene() {sceneId = 'elsewhere'; position = {x: 9, y: 8};},
    pending: () => frames.size};
}
const move = (id = 'hero', points = [[70, 40]]) => ({type: 'move', kind: 'tokens', sceneId: 'home', id, points, durationMs: 1000});

test('hero route starts at live position and survives the player redraw at completion', () => {
  const f = fixture(); f.run([move()]);
  assert.equal(f.elements.get('hero').style.left, '50%');
  f.tick(500);
  assert.equal(f.elements.get('hero').style.left, '60%', 'The route starts at live50, not authored5');
  f.tick(500);
  assert.deepEqual(f.position(), {x: 70, y: 40});
  assert.equal(f.elements.get('hero').style.left, '70%', 'Completion redraw must not snap to old live position');
  assert.equal(f.done(), 1);
  assert.equal(f.scene.tokens[0].x, 5, 'Authored scene stays immutable');
});

test('cancelling a hero route retains its actual intermediate position exactly once', () => {
  const f = fixture(), stop = f.run([move()]); f.tick(350); stop(); stop();
  assert.deepEqual(f.position(), {x: 57, y: 53});
  assert.equal(f.updates.length, 1);
  assert.equal(f.pending(), 0);
  f.ctx.redraw(); assert.equal(f.elements.get('hero').style.left, '57%');
  f.tick(1000); assert.equal(f.done(), 0);
  assert.deepEqual(f.position(), {x: 57, y: 53});
});

test('a cancelled old-scene route cannot overwrite a new scene position', () => {
  const f = fixture(), stop = f.run([move()]); f.tick(500); f.changeScene(); stop();
  assert.deepEqual(f.position(), {x: 9, y: 8}); assert.equal(f.updates.length, 0);
});

test('NPC movement still uses its own route and never writes hero position', () => {
  const f = fixture(); f.run([move('father', [[80, 60]])]); f.tick(500);
  assert.equal(f.elements.get('father').style.left, '55%'); f.tick(500);
  assert.equal(f.elements.get('father').style.left, '80%');
  assert.deepEqual(f.position(), {x: 50, y: 60}); assert.equal(f.updates.length, 0); assert.equal(f.done(), 1);
});

test('consecutive hero routes start from the last committed endpoint', () => {
  const f = fixture(); f.run([move(), move('hero', [[90, 20]])]); f.tick(1000); f.tick(500);
  assert.equal(f.elements.get('hero').style.left, '80%'); f.tick(500);
  assert.deepEqual(f.position(), {x: 90, y: 20}); assert.equal(f.done(), 1);
});

test('existing callers without the optional hero update hook retain legacy movement', () => {
  const f = fixture(); delete f.ctx.updatePosition; f.run([move()]); f.tick(1000);
  const result = f.api.apply(f.scene, 'home', f.state).tokens[0];
  assert.equal(result.x, 70); assert.equal(result.y, 40); assert.equal(f.done(), 1);
  assert.deepEqual(f.position(), {x: 50, y: 60});
});
