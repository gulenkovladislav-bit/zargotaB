// Full app runtime in an isolated Edge process; never connects to the live editor.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

const source = process.argv[2] || 'output/esteros-meal-review/after.exchange.json';
const baselinePath = process.argv[3] || 'output/esteros-meal-review/before.exchange.json';
const readEpisode = file => { const value = JSON.parse(fs.readFileSync(file)); return value.episode || value; };
const episode = readEpisode(source), baseline = readEpisode(baselinePath);
const HUT = 'scene-esteros-family-hut';
const config = episode.minigames.familyMeal;
const nodes = new Map(episode.nodes.map(n => [n.id, n]));
const clone = value => JSON.parse(JSON.stringify(value));

assert(config.enabled && config.id === 'home-evening-meal');
assert.equal(config.shares, 6);
assert.deepEqual(episode.scenes, baseline.scenes, 'Meal work preserves every scene, placement, sound and animation');
assert.deepEqual(episode.storyItems, baseline.storyItems, 'Existing item catalogue is preserved');
for (const node of baseline.nodes) {
  const actual = clone(nodes.get(node.id)), expected = clone(node);
  if (node.id === 'home-meal') {
    delete actual.links; delete expected.links;
    delete actual.repeatRoutes; delete expected.repeatRoutes;
  }
  assert.deepEqual(actual, expected, 'Existing author text/actions preserved: ' + node.id);
}
for (const id of [config.startNodeId, config.successNodeId, config.emptyNodeId, config.repeatNodeId,
  config.emptyRepeatNodeId, 'home-meal-check', 'home-meal-empty-done']) {
  const node = nodes.get(id);
  assert(node, 'Missing meal dialogue ' + id);
  for (const line of [node, ...(node.slides || [])]) assert(line.text && line.textUk, id + ' has RU/UK text');
}
const inventoryIds = [...config.ingredientIds, 'food-shell-roots-work-closed-item', 'esteros-straw-horse', 'esteros-mothers-map'];
const inventory = inventoryIds.map((id, index) => {
  const item = episode.storyItems.find(item => item.itemId === id);
  assert(item, 'Known item ' + id);
  return {...clone(item), qty: item.stackable ? index + 2 : 1};
});
const preserved = inventory.filter(item => !config.ingredientIds.includes(item.itemId));

(async () => {
  const browser = await chromium.launch({headless: true,
    executablePath: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
  try {
    const page = await browser.newPage({viewport: {width: 1440, height: 960}, reducedMotion: 'reduce'});
    const errors = [], results = {};
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(15000);
    await page.route('http://127.0.0.1:17349/**', route => route.abort());
    await page.goto('file://' + path.resolve('index.html'));
    await page.locator('#zg-data-loader-splash').waitFor({state: 'hidden', timeout: 60000});
    await page.waitForFunction(() => window.ZargotaStoryPlayer && window.ZargotaFamilyMealState && window.ZargotaFamilyMeal);
    await page.clock.install();
    const meal = page.locator('dialog.zg-family-meal');
    const answers = page.locator('#zg-story-player .zg-story-answers button');
    const state = () => page.evaluate(() => ZargotaStoryPlayer.getState());
    const stoveCount = () => page.locator('#zg-story-player [data-token-id="home-light-stove"]:not([hidden])').count();

    async function start(nodeId, saved, options = {}) {
      await page.evaluate(({original, nodeId, saved, options}) => {
        ZargotaStoryPlayer.stop();
        const e = structuredClone(original), sceneId = options.sceneId || 'scene-esteros-family-hut';
        e.intro = {enabled: false};
        e.startSceneId = e.activeSceneId = sceneId;
        e.scene = e.scenes.find(r => r.id === sceneId).scene;
        e.testLocation = true;
        e.testDialogueId = nodeId || '';
        e.testPreparedState = saved || ZargotaStoryRules.createState(e);
        if (!saved) {
          e.testPreparedState.quests = options.quests || {active: 'food-return', done: ['food-search']};
          e.testPreparedState.flags = options.flags || {};
          e.testPreparedState.character.inventoryItems = options.inventory || [];
        }
        e.initialQuestId = e.testPreparedState.quests.active || '';
        e.testPreparedState.completedDialogues = {...e.testPreparedState.completedDialogues, 'esteros-map-memory': true};
        e.testPreparedState.visitedScenes = {...e.testPreparedState.visitedScenes, [sceneId]: true};
        e.testPreparedState.forwardTravelStep = 4;
        for (const node of e.nodes) for (const line of [node, ...(node.slides || [])]) {
          line.textAnimation = 'none'; line.typingSound = 'off';
        }
        ZargotaStoryPlayer.startTest(e);
      }, {original: episode, nodeId, saved, options});
      await page.clock.runFor(2500);
      return state();
    }
    async function finish({untilMeal = false, untilChoice = false} = {}) {
      for (let i = 0; i < 100; i++) {
        if (await meal.isVisible()) {
          assert(untilMeal, 'Unexpected meal overlay while finishing a dialogue');
          return;
        }
        const current = await state();
        if (!current.nodeId) return;
        if (await answers.count() > 1 && await answers.first().isVisible()) {
          assert(untilChoice, 'Unexpected dialogue choice at ' + current.nodeId);
          return;
        }
        await page.keyboard.press('s');
        await page.clock.runFor(350);
      }
      throw Error('Dialogue did not settle: ' + JSON.stringify(await state()));
    }
    function assertNoFinale(value) {
      assert.equal(value.completed, false, 'The future game with mother is not faked as finished');
      assert.equal(value.quests.active, '', 'No invented next quest is started');
    }
    const beforeWood = {'home-entered': true, 'home-needs-wood': true, 'home-wood-collected': true};

    // Previously broken save: the active return-to-shore task survives until wood delivery.
    await start('home-wood-return', null, {flags: beforeWood, inventory});
    assert.equal((await state()).quests.active, 'home-warm');
    assert.equal(await stoveCount(), 0, 'The stove is unavailable before actual wood delivery');
    await finish();
    let delivered = await state();
    assert.equal(delivered.flags['home-wood-delivered'], true);
    assert.equal(delivered.quests.active, 'home-light-stove');
    assert.equal(await stoveCount(), 1, 'Actual runtime exposes the stove after delivery');
    assert.equal(delivered.flags['food-draft-finished'], undefined);
    results.oldSave = {active: delivered.quests.active, skipped: delivered.quests.skipped, stoveCount: await stoveCount()};

    // The stove's original physical sequence still runs; it reveals the unchanged bowls token.
    await start('home-light-stove', delivered);
    await finish();
    const lit = await state();
    assert.equal(lit.flags['home-stove-lit'], true);
    assert.equal(lit.quests.active, 'home-family-meal');
    assert.equal(lit.flags[config.finishedFlag], undefined);
    const patches = Object.values(lit.quests.actionObjects);
    for (const id of ['home-log-1', 'home-log-2']) assert.equal(patches.find(p => p.id === id).values.visible, false, id + ' burned once');
    assert.equal(patches.find(p => p.id === 'home-meal').values.visible, true);

    // The already correct route still needs and completes its normal home actions.
    await start('home-arrival', null, {
      quests: {active: 'home-arrive', done: ['food-search', 'food-return', 'route-meet-friend']},
      flags: {'food-found': true, 'food-draft-finished': true}, inventory
    });
    await finish();
    const arrival = await state();
    assert.equal(arrival.quests.active, 'home-warm');
    assert.equal(arrival.quests.skipped, undefined);
    assert.equal(await stoveCount(), 0);
    arrival.flags['home-wood-collected'] = true;
    await start('home-wood-return', arrival);
    await finish();
    assert.equal((await state()).quests.active, 'home-light-stove');
    assert.equal(await stoveCount(), 1);
    results.normalRoute = 'home-arrival → wood delivery → stove';

    // A no-food route recovers too, without manufacturing a food reward or flag.
    await start('home-wood-return', null, {
      quests: {active: 'food-search', done: []}, flags: beforeWood, inventory: preserved
    });
    await finish();
    const hungry = await state();
    assert.equal(hungry.quests.active, 'home-light-stove');
    assert.equal(hungry.flags['food-found'], undefined);
    assert.deepEqual(hungry.character.inventoryItems, preserved);
    assert.equal(await stoveCount(), 1);
    results.noFoodRecovery = true;

    // Restore a save already stuck after delivering the wood, without replaying it.
    await start('', null, {flags: {...beforeWood, 'home-wood-delivered': true}, inventory});
    assert.equal((await state()).quests.active, 'home-light-stove');
    assert.equal(await stoveCount(), 1);

    // Entry before lighting the stove must not grant access or spend anything.
    await start(config.startNodeId, null, {flags: beforeWood, inventory});
    await finish();
    assert.equal(await meal.count(), 0);
    assert.deepEqual((await state()).character.inventoryItems, inventory);
    assert.equal((await state()).flags[config.finishedFlag], undefined);

    // Existing author dialogue leads into the overlay; cancellation is a pure exit.
    await start('home-meal', lit);
    await finish({untilMeal: true});
    assert.equal(await meal.isVisible(), true);
    const offered = await state();
    await meal.locator('[data-meal-add="mother"]').click();
    await meal.locator('.zg-family-meal-back').click();
    await page.clock.runFor(500);
    const cancelled = await state();
    assert.deepEqual(cancelled.character, offered.character);
    assert.equal(cancelled.familyMeals?.[config.id], undefined);
    assert.equal(cancelled.flags[config.finishedFlag], undefined);
    assert.equal(cancelled.completedDialogues['home-meal'], undefined, 'Cancelled placement leaves the interaction available');
    assert.equal(cancelled.quests.active, 'home-family-meal');
    results.cancellation = 'inventory and quest unchanged';

    // Confirm through real buttons, consuming only the configured prepared foods.
    await start('home-meal', cancelled);
    await finish({untilMeal: true});
    for (const [person, count] of Object.entries({mother: 3, father: 2, self: 1})) {
      for (let i = 0; i < count; i++) await meal.locator('[data-meal-add="' + person + '"]').click();
    }
    await page.screenshot({path: '/tmp/esteros-family-meal-edge.png'});
    await meal.locator('.zg-family-meal-confirm').click();
    await page.clock.runFor(300);
    assert.equal((await state()).nodeId, config.successNodeId, 'Confirmation returns to the existing dialogue engine');
    const interrupted = await state();
    assert.equal(interrupted.flags['home-meal-finished'], undefined, 'The concluding dialogue has not happened yet');
    assert.equal(interrupted.quests.active, 'home-family-meal');
    await finish();
    const served = await state();
    assert.deepEqual(served.character.inventoryItems, preserved, 'Closed shell, toy and map stay in the bag');
    assert.equal(served.familyMeals[config.id].status, 'prepared');
    assert.deepEqual(served.familyMeals[config.id].allocation, {mother: 3, father: 2, self: 1});
    assert.equal(served.familyMeals[config.id].shares, 6);
    assert.deepEqual(served.familyMeals[config.id].ingredients, inventory.filter(i => config.ingredientIds.includes(i.itemId)).map(i => ({itemId: i.itemId, qty: i.qty})));
    assert.equal(served.flags[config.finishedFlag], true);
    assert.equal(served.flags['home-meal-finished'], true);
    assert.equal(served.esterosResolve?.hope, offered.esterosResolve?.hope, 'Distribution adds no unapproved hope/fatalism award');
    assertNoFinale(served);
    results.meal = served.familyMeals[config.id];

    // Reload serialized state and revisit: no modal, no second expense, no new reward.
    await start('home-meal', clone(served));
    assert.equal((await state()).nodeId, config.repeatNodeId);
    assert.equal(await meal.count(), 0);
    await finish();
    const repeated = await state();
    assert.deepEqual(repeated.character.inventoryItems, served.character.inventoryItems);
    assert.deepEqual(repeated.familyMeals, served.familyMeals);
    assert.deepEqual(repeated.quests.done, served.quests.done);
    assertNoFinale(repeated);
    results.reloadAndRepeat = true;

    // Closing after placement but before its dialogue must leave a recoverable end.
    await start('home-meal', clone(interrupted));
    assert.equal((await state()).nodeId, config.repeatNodeId);
    assert.equal((await state()).quests.active, 'home-family-meal');
    assert.equal(await meal.count(), 0);
    await finish();
    const resumed = await state();
    assert.equal(resumed.flags['home-meal-finished'], true);
    assert.deepEqual(resumed.familyMeals, served.familyMeals);
    assert.deepEqual(resumed.character.inventoryItems, served.character.inventoryItems);
    assertNoFinale(resumed);
    results.interruptedConfirmation = 'resumes dialogue, no second expense';

    // With no edible food, the player can check the bag or explicitly leave bowls empty.
    const emptySave = clone(lit); emptySave.character.inventoryItems = clone(preserved);
    await start(config.startNodeId, emptySave);
    await finish({untilChoice: true});
    assert.equal((await state()).nodeId, config.emptyNodeId);
    assert.equal(await meal.count(), 0);
    await answers.nth(0).click(); await page.clock.runFor(400); await finish();
    const reconsidered = await state();
    assert.equal(reconsidered.quests.active, 'home-family-meal');
    assert.equal(reconsidered.flags['home-meal-finished'], undefined);
    assert.equal(reconsidered.flags[config.emptyFlag], undefined);
    assert.equal(reconsidered.familyMeals?.[config.id], undefined, 'Checking the bag does not choose the empty ending');
    assert.deepEqual(reconsidered.character.inventoryItems, preserved);
    await start(config.startNodeId, reconsidered);
    await finish({untilChoice: true});
    await answers.nth(1).click(); await page.clock.runFor(400); await finish();
    const emptyDone = await state();
    assert.equal(emptyDone.flags['home-meal-finished'], true);
    assert.equal(emptyDone.flags[config.finishedFlag], undefined);
    assert.equal(emptyDone.flags[config.emptyFlag], true);
    assert.equal(emptyDone.familyMeals[config.id].status, 'empty', 'Empty bowls are recorded separately from a prepared meal');
    assert.deepEqual(emptyDone.familyMeals[config.id].ingredients, []);
    assert.deepEqual(emptyDone.familyMeals[config.id].allocation, {mother: 0, father: 0, self: 0});
    assert.deepEqual(emptyDone.character.inventoryItems, preserved);
    assertNoFinale(emptyDone);
    results.emptyChoice = 'explicit end, no imaginary food';

    await start('home-meal', clone(emptyDone));
    assert.equal((await state()).nodeId, config.emptyRepeatNodeId, 'Empty-bowl revisit uses its own standard dialogue');
    assert.equal(await meal.count(), 0, 'Empty ending never reopens the allocation UI');
    await finish();
    const emptyRepeated = await state();
    assert.deepEqual(emptyRepeated.familyMeals, emptyDone.familyMeals);
    assert.deepEqual(emptyRepeated.character.inventoryItems, emptyDone.character.inventoryItems);
    assert.deepEqual(emptyRepeated.quests.done, emptyDone.quests.done);
    assert.equal(emptyRepeated.flags[config.finishedFlag], undefined);
    assertNoFinale(emptyRepeated);
    results.emptyRepeat = 'separate empty-bowl dialogue, no modal or expense';

    assert.deepEqual(errors, [], 'No browser runtime exceptions');
    fs.writeFileSync('/tmp/esteros-family-meal-edge.json', JSON.stringify(results, null, 2));
    console.log('PASS: actual Edge runtime recovery, original stove actions, cancellation, allocation, inventory, reload/repeat, empty ending and author preservation.');
    console.log(JSON.stringify(results, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
