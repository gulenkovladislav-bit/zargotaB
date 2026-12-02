const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const window = {ZargotaStorySequence: {cancel() {}}};
for (const file of ['story-quest-actions.js', 'story-quests.js']) {
  vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), {window, setTimeout, clearTimeout});
}
const quests = window.ZargotaStoryQuests;
const actions = window.ZargotaStoryQuestActions;
const clone = value => JSON.parse(JSON.stringify(value));
const HUT = 'scene-esteros-family-hut';
const VILLAGE = 'scene-esteros-gnilushino';
const HOME = 'scene-esteros-home-yard-day';
const SHORE = 'scene-mvctoydb';
const checkpointScenes = [VILLAGE, 'scene-esteros-village-well', 'scene-esteros-village-outskirts', HOME,
  HUT, 'scene-esteros-home-yard-evening', 'scene-esteros-home-rear'];
const oldObjectives = ['food-search', 'food-return', 'route-meet-friend'];
const reveals = ['home-log-1', 'home-log-2', 'home-light-stove'].map(id => ({
  type: 'reveal', sceneId: HUT, kind: 'tokens', id
}));

// Reduced episode fixture preserves the actual branch which can bypass food-home.
const fixture = {
  quests: [
    {id: 'food-search', startSceneId: SHORE, dialogueId: 'food-roots-take', flag: 'food-found', nextId: 'food-return'},
    {id: 'food-return', dialogueId: 'food-home', flag: 'food-draft-finished', nextId: 'route-meet-friend'},
    {id: 'route-meet-friend', dialogueId: 'route-martyuk-rest', nextId: 'home-arrive'},
    {id: 'home-arrive', startSceneId: HOME, dialogueId: 'home-arrival', nextId: 'home-warm', recoveryFlag: 'home-entered'},
    {id: 'home-warm', dialogueId: 'home-wood-return', nextId: 'home-light-stove', recoveryFlag: 'home-wood-delivered', actions: reveals},
    {id: 'home-light-stove', startSceneId: HUT, requiresQuestId: 'home-warm', dialogueId: 'home-light-stove', recoveryFlag: 'home-stove-lit'}
  ],
  questCheckpoints: [{sceneIds: checkpointScenes, questId: 'home-arrive', supersedes: oldObjectives}],
  scenes: [{id: HUT, scene: {tokens: reveals.map(a => ({id: a.id})), story: {}}}],
  nodes: [
    {id: 'food-roots-take'}, {id: 'food-home'},
    {id: 'route-martyuk-rest', effect: 'route-martyuk-rested'},
    {id: 'home-arrival', afterEffect: 'home-entered'},
    {id: 'home-wood-return', afterEffect: 'home-wood-delivered'},
    {id: 'home-light-stove', afterEffect: 'home-stove-lit'}
  ]
};

function runEpisodeChecks(data) {
  const room = data.scenes.find(r => r.id === HUT).scene;
  const run = () => ({quests: quests.create(data), flags: {}, character: {inventoryItems: []}});
  function enter(state, sceneId) {
    state.sceneId = sceneId;
    quests.enter(data, state.quests, sceneId, state);
  }
  function finish(state, nodeId) {
    const node = data.nodes.find(n => n.id === nodeId);
    if (node.effect) state.flags[node.effect] = true;
    if (node.afterEffect) state.flags[node.afterEffect] = true;
    const q = quests.complete(data, state.quests, nodeId);
    if (q) {
      if (q.flag) state.flags[q.flag] = true;
      actions.run(actions.list(q), {
        state: state.quests, records: data.scenes, redraw() { enter(state, state.sceneId); },
        sceneId: () => state.sceneId
      }, () => {});
    }
    return q;
  }
  function canLight(state) {
    const token = quests.gatedScene(data, room, HUT, state.quests).tokens.find(t => t.id === 'home-light-stove');
    return token.visible !== false && token.enabled !== false && token.hidden !== true;
  }
  function arriveAndDeliver(state) {
    enter(state, HOME);
    enter(state, HUT);
    assert.ok(finish(state, 'home-arrival'));
    assert.equal(canLight(state), false, 'wood must still be brought after arriving');
    state.flags['home-wood-collected'] = true;
    assert.ok(finish(state, 'home-wood-return'));
    assert.equal(canLight(state), true);
    assert.equal(state.quests.active, 'home-light-stove');
    assert.equal(finish(state, 'home-wood-return'), null, 'delivery actions cannot be awarded twice');
    assert.ok(finish(state, 'home-light-stove'));
    assert.equal(finish(state, 'home-light-stove'), null, 'stove completion happens once');
  }

  // Existing complete route stays unchanged, without skipped objectives.
  const normal = run();
  enter(normal, SHORE);
  for (const id of ['food-roots-take', 'food-home', 'route-martyuk-rest']) assert.ok(finish(normal, id));
  enter(normal, VILLAGE);
  arriveAndDeliver(normal);
  assert.equal(normal.quests.skipped, undefined);
  assert.equal(normal.flags['food-found'], true);
  assert.equal(normal.flags['food-draft-finished'], true);

  // The playable map route bypasses the shore dialogue even with provisions.
  const bypass = run();
  enter(bypass, SHORE);
  assert.ok(finish(bypass, 'food-roots-take'));
  assert.equal(finish(bypass, 'route-martyuk-rest'), null);
  enter(bypass, VILLAGE);
  assert.equal(bypass.quests.active, 'home-arrive');
  assert.deepEqual(Array.from(bypass.quests.done), ['food-search']);
  assert.deepEqual(Array.from(bypass.quests.skipped), ['food-return', 'route-meet-friend']);
  assert.equal(bypass.flags['food-draft-finished'], undefined, 'a skipped return is not a completed return');
  arriveAndDeliver(bypass);

  // Merely reaching the channel also allows the village: do not invent food.
  const hungry = run();
  enter(hungry, SHORE);
  enter(hungry, 'scene-esteros-food-channel');
  enter(hungry, 'scene-esteros-route-village-path');
  assert.equal(hungry.quests.active, 'food-search', 'optional exploration must not abandon the search');
  finish(hungry, 'route-martyuk-rest');
  const inventory = JSON.stringify(hungry.character);
  enter(hungry, VILLAGE);
  assert.equal(hungry.quests.active, 'home-arrive');
  assert.deepEqual(Array.from(hungry.quests.done), []);
  assert.deepEqual(Array.from(hungry.quests.skipped), oldObjectives);
  assert.equal(hungry.flags['food-found'], undefined);
  assert.equal(hungry.flags['food-draft-finished'], undefined);
  assert.equal(JSON.stringify(hungry.character), inventory);
  arriveAndDeliver(hungry);

  // A real older save can already have delivered wood while food-return is active.
  const stale = run();
  stale.quests = {active: 'food-return', done: ['food-search']};
  stale.flags = {'home-entered': true, 'home-wood-collected': true, 'home-wood-delivered': true};
  enter(stale, HUT);
  assert.equal(stale.quests.active, 'home-light-stove');
  assert.equal(canLight(stale), true);
  assert.equal(stale.flags['food-draft-finished'], undefined);
  const recovered = JSON.stringify(stale);
  for (let i = 0; i < 10; i++) enter(stale, HUT);
  assert.equal(JSON.stringify(stale), recovered, 'rendering is idempotent and replays no quest action');
  const restored = clone(stale);
  enter(restored, HUT);
  assert.equal(JSON.stringify(restored), recovered, 'save round-trip does not repeat recovery');

  // Reconcile an already lit stove without replaying its log movements/rewards.
  const lit = run();
  lit.quests = {active: 'food-return', done: ['food-search'], actionObjects: {}};
  lit.flags = {'home-entered': true, 'home-wood-delivered': true, 'home-stove-lit': true};
  for (const a of reveals) {
    lit.quests.actionObjects[JSON.stringify([HUT, 'tokens', a.id])] = {
      sceneId: HUT, kind: 'tokens', id: a.id, values: {visible: false, x: 12.5, y: 30}
    };
  }
  const spentLogs = JSON.stringify(lit.quests.actionObjects);
  enter(lit, HUT);
  assert.ok(lit.quests.done.includes('home-light-stove'));
  assert.equal(JSON.stringify(lit.quests.actionObjects), spentLogs);
  assert.equal(canLight(lit), false);
  assert.equal(finish(lit, 'home-light-stove'), null);
  assert.equal(new Set(lit.quests.done).size, lit.quests.done.length);

  // Do not replace an unrelated active quest merely because it shares a scene.
  const other = run();
  other.quests.active = 'optional-neighbour';
  enter(other, VILLAGE);
  assert.equal(other.quests.active, 'optional-neighbour');
  assert.equal(other.quests.skipped, undefined);
}

runEpisodeChecks(clone(fixture));

// No opt-in configuration means the legacy sequence still requires its own nodes.
const legacy = clone(fixture);
delete legacy.questCheckpoints;
legacy.quests.forEach(q => delete q.recoveryFlag);
const legacyState = {quests: {active: 'food-return', done: ['food-search']}, flags: {'home-entered': true, 'home-wood-delivered': true}};
quests.enter(legacy, legacyState.quests, HUT, legacyState);
assert.equal(legacyState.quests.active, 'food-return');
assert.equal(legacyState.quests.skipped, undefined);
assert.equal(quests.complete(legacy, legacyState.quests, 'home-wood-return'), null);

// Recovery cannot replay arbitrary actions from an opted-in quest either.
const noReplay = clone(fixture);
noReplay.quests.find(q => q.id === 'home-warm').actions.push({type: 'giveItem', itemId: 'unexpected-food'});
const noReplayState = {active: 'food-return', done: []};
const runFlags = {flags: {'home-entered': true, 'home-wood-delivered': true}};
quests.enter(noReplay, noReplayState, HUT, runFlags);
assert.equal(noReplayState.active, 'home-light-stove');
assert.ok(Object.values(noReplayState.actionObjects).every(p => p.kind === 'tokens' && p.values.visible));

// Optionally exercise the same routes against the actual patched editor export.
if (process.argv[2]) {
  const raw = JSON.parse(fs.readFileSync(path.resolve(process.argv[2]), 'utf8'));
  const episode = raw.episode || raw;
  assert.ok(episode.questCheckpoints?.length, 'the live episode must opt into recovery');
  runEpisodeChecks(episode);
}
console.log('PASS: normal route, skipped shore, no-food return, stale home saves, once-only stove, unrelated quests and opt-in isolation.');
