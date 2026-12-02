// Prepared-state validation in an isolated Edge process. This is not a claim
// that the entire day was physically played from the beginning.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const source = process.argv[2] || 'output/esteros-evening-finale/builder.exchange.json';
const baselinePath = process.argv[3] || 'output/esteros-evening-finale/before.exchange.json';
const out = path.resolve('output/esteros-soup-liquid');
fs.mkdirSync(out, { recursive: true });
const read = file => { const value = JSON.parse(fs.readFileSync(file)); return value.episode || value; };
const episode = read(source), baseline = read(baselinePath);
const clone = value => JSON.parse(JSON.stringify(value));
const HUT = 'scene-esteros-family-hut', MEAL = 'home-family-meal';
const config = episode.minigames.familyMeal;
const nodes = new Map(episode.nodes.map(node => [node.id, node]));
const allowedOldNodes = new Set(['home-mother', 'home-father', 'home-mother-informed', 'home-mother-repeat',
  'home-mother-after-stove', 'home-father-after-stove', 'home-meal', 'home-meal-divide',
  'home-meal-set', 'home-meal-repeat', 'home-meal-empty-done', 'home-meal-empty-repeat']);
const mealTokenFields = ['interactionRadiusScale', 'hideAfterInteraction', 'keepInteractionMarker', 'markerUntilFlag', 'approachPath'];
function unchangedScene(actual, expected) {
  actual = clone(actual); expected = clone(expected);
  for (const scene of [actual, expected]) for (const token of scene.tokens || []) if (token.id === 'home-meal') for (const key of mealTokenFields) delete token[key];
  assert.deepEqual(actual, expected, 'Hut preserves camera, sound, zones and unrelated tokens');
}
assert.deepEqual(Object.keys(episode).sort(), Object.keys(baseline).sort(), 'No unrelated episode fields added');
for (const [key, value] of Object.entries(baseline)) if (!['scene', 'nodes', 'scenes', 'quests', 'minigames'].includes(key)) assert.deepEqual(episode[key], value, 'Unrelated episode field: ' + key);
assert.deepEqual(episode.scenes.map(scene => scene.id), baseline.scenes.map(scene => scene.id));
for (const scene of baseline.scenes) {
  const actual = episode.scenes.find(record => record.id === scene.id);
  if (scene.id === HUT) { assert.deepEqual({ ...actual, scene: null }, { ...scene, scene: null }); unchangedScene(actual.scene, scene.scene); }
  else assert.deepEqual(actual, scene, 'Unrelated location: ' + scene.id);
}
unchangedScene(episode.scene, baseline.scene);
for (const node of baseline.nodes) { assert(nodes.has(node.id), 'Existing dialogue retained: ' + node.id); if (!allowedOldNodes.has(node.id)) assert.deepEqual(nodes.get(node.id), node, 'Unapproved author node: ' + node.id); }
for (const node of episode.nodes.filter(node => !baseline.nodes.some(old => old.id === node.id))) {
  assert(/^home-meal-/.test(node.id) || ['home-mother-after-meal', 'home-father-cooking', 'home-father-after-meal'].includes(node.id), 'New content stays inside dinner: ' + node.id);
  assert.equal(node.editorSceneId, HUT);
}
for (const node of episode.nodes.filter(node => allowedOldNodes.has(node.id) || !baseline.nodes.some(old => old.id === node.id))) {
  for (const line of [node, ...(node.slides || [])]) if (line.text || line.textUk) assert(line.text && line.textUk, 'Both locales: ' + node.id);
  for (const line of [node, ...(node.slides || [])]) for (const link of line.links || []) if (link.label || link.labelUk) assert(link.label && link.labelUk, 'Both answer locales: ' + node.id);
}
assert.deepEqual(episode.quests.map(quest => quest.id), baseline.quests.map(quest => quest.id));
for (const quest of baseline.quests) if (quest.id !== MEAL) assert.deepEqual(episode.quests.find(actual => actual.id === quest.id), quest, 'Unrelated quest: ' + quest.id);
assert.deepEqual(Object.keys(episode.minigames).sort(), Object.keys(baseline.minigames).sort());
for (const [key, value] of Object.entries(baseline.minigames)) if (key !== 'familyMeal') assert.deepEqual(episode.minigames[key], value, 'Unrelated minigame: ' + key);
assert.equal(config.shares, 6);
assert.equal(Object.keys(config.successNodeIds).length, 8);
assert(config.cookingEntryNodeId && config.cookingNodeId && config.cookingRootsNodeId);
const ids = [...config.ingredientIds, 'food-shell-roots-work-closed-item', 'esteros-straw-horse', 'esteros-mothers-map'];
const inventory = ids.map((id, index) => {
  const item = episode.storyItems.find(item => item.itemId === id);
  assert(item, 'Real catalogue item: ' + id);
  return { ...clone(item), qty: item.stackable ? index + 2 : 1 };
});
const preserved = inventory.filter(item => !config.ingredientIds.includes(item.itemId));
const results = { scope: 'Prepared hut saves in isolated Edge; not a whole-day playthrough', source: path.resolve(source),
  sourceSha256: crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex'),
  sourceMtime: fs.statSync(source).mtime.toISOString(), sourcePreservation: true, allocations: [] };

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' });
  let page;
  try {
    page = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(15000);
    await page.route(/https?:\/\/(?:127\.0\.0\.1|localhost):17349\//, route => route.abort());
    await page.goto('file://' + path.resolve('index.html'));
    await page.locator('#zg-data-loader-splash').waitFor({ state: 'hidden', timeout: 60000 });
    await page.waitForFunction(() => window.ZargotaStoryPlayer && window.ZargotaFamilyMealState && window.ZargotaFamilyMeal && window.ZargotaStoryTestEntry);
    await page.clock.install();
    const meal = page.locator('dialog.zg-family-meal');
    const answers = page.locator('#zg-story-player .zg-story-answers button');
    const state = () => page.evaluate(() => ZargotaStoryPlayer.getState());
    const token = id => page.locator('#zg-story-player [data-token-id="' + id + '"]');
    const point = id => token(id).evaluate(element => ({ x: parseFloat(element.style.left), y: parseFloat(element.style.top), hidden: element.hidden }));
    let trace = [];
    async function sample() {
      const current = await state();
      trace.push({ node: current.nodeId || '', position: current.position, father: await point('home-father') });
      return current;
    }
    async function start(nodeId, saved, options = {}) {
      trace = [];
      await page.evaluate(({ original, nodeId, saved, options }) => {
        ZargotaStoryPlayer.stop();
        const e = structuredClone(original), sceneId = 'scene-esteros-family-hut';
        e.intro = { enabled: false }; e.startSceneId = e.activeSceneId = sceneId;
        e.scene = e.scenes.find(record => record.id === sceneId).scene;
        e.testLocation = true; e.testDialogueId = nodeId || '';
        e.testPreparedState = saved || ZargotaStoryRules.createState(e);
        if (!saved) {
          e.testPreparedState.quests = options.quests || { active: 'food-return', done: ['food-search'] };
          e.testPreparedState.flags = options.flags || {};
          e.testPreparedState.character.inventoryItems = options.inventory || [];
        }
        e.initialQuestId = e.testPreparedState.quests.active || '';
        e.testPreparedState.completedDialogues = { ...e.testPreparedState.completedDialogues, 'esteros-map-memory': true };
        e.testPreparedState.visitedScenes = { ...e.testPreparedState.visitedScenes, [sceneId]: true };
        e.testPreparedState.forwardTravelStep = 4;
        for (const node of e.nodes) for (const line of [node, ...(node.slides || [])]) { line.textAnimation = 'none'; line.typingSound = 'off'; }
        ZargotaStoryPlayer.startTest(e);
      }, { original: episode, nodeId, saved, options });
      await page.clock.runFor(2500);
      return sample();
    }
    async function finish({ untilMeal = false, untilChoice = false } = {}) {
      for (let i = 0; i < 160; i++) {
        const current = await sample();
        if (await meal.isVisible()) { assert(untilMeal, 'Unexpected meal overlay'); return current; }
        if (!current.nodeId) {
          if (!untilMeal && !untilChoice) return current;
          await page.clock.runFor(400); continue;
        }
        if (await answers.count() > 1 && await answers.first().isVisible()) { assert(untilChoice, 'Unexpected choice at ' + current.nodeId); return current; }
        await page.keyboard.press('s');
        await page.clock.runFor(400);
      }
      const stuck = await state();
      results.stuckTrace = clone(trace);
      throw Error('Dialogue did not settle: ' + JSON.stringify({ nodeId: stuck.nodeId, position: stuck.position, flags: stuck.flags, activeQuest: stuck.quests.active }));
    }
    function terminal(current) {
      assert.equal(current.completed, false, 'Future finale is not marked complete');
      assert.equal(current.quests.active, '', 'Dinner ends without starting a new quest');
      assert(current.quests.done.includes(MEAL));
      assert(!current.toyGame && !current.toyGames);
    }
    async function stableHero(current) {
      assert.deepEqual(current.position, { x: 68, y: 42 }, 'Live hero state reaches mother');
      assert.deepEqual(await point(episode.heroTokenId), { x: 68, y: 42, hidden: false });
      await page.clock.runFor(1400);
      await page.setViewportSize({ width: 1430, height: 960 });
      assert.deepEqual((await state()).position, { x: 68, y: 42 }, 'Hero does not snap back after finishing');
      assert.deepEqual(await point(episode.heroTokenId), { x: 68, y: 42, hidden: false });
      await page.setViewportSize({ width: 1440, height: 960 });
    }
    async function fill(allocation) {
      assert(await meal.locator('.zg-family-meal-confirm').isDisabled());
      await meal.locator('.zg-family-meal-scoop').click();
      for (const [person, count] of Object.entries(allocation)) for (let i = 0; i < count; i++) {
        await meal.locator('[data-meal-add="' + person + '"]').click();
        await page.clock.runFor(50);
      }
      for (const [person, count] of Object.entries(allocation)) {
        const bowl = meal.locator('[data-meal-add="' + person + '"]');
        assert.equal(await bowl.locator('.zg-family-meal-soup').isHidden(), count === 0, 'Actual soup visible only in fed bowl');
        assert.equal(Number(await bowl.getAttribute('data-share-count')), count);
        assert.equal(Number(await bowl.getAttribute('data-hunger-level')), Math.min(3, count));
      }
      assert(!/\d+\s*\/\s*6/.test(await meal.innerText()), 'The player sees hunger, not internal share fractions');
      assert(await meal.locator('.zg-family-meal-confirm').isEnabled());
    }
    const beforeWood = { 'home-entered': true, 'home-needs-wood': true, 'home-wood-collected': true };
    await start('home-wood-return', null, { flags: beforeWood, inventory });
    assert.equal((await state()).quests.active, 'home-warm');
    assert(await token('home-light-stove').isHidden());
    await finish();
    const delivered = await state();
    assert.equal(delivered.flags['home-wood-delivered'], true);
    assert.equal(delivered.quests.active, 'home-light-stove');
    assert(await token('home-light-stove').isVisible());
    await start('home-light-stove', delivered);
    await finish();
    const lit = await state();
    assert.equal(lit.flags['home-stove-lit'], true);
    assert.equal(lit.quests.active, MEAL);
    for (const id of ['home-log-1', 'home-log-2']) assert.equal(Object.values(lit.quests.actionObjects).find(patch => patch.id === id).values.visible, false);
    assert(await token('home-meal').isVisible());
    results.oldSaveAndStove = true;

    for (const entry of [config.startNodeId, config.cookingEntryNodeId]) {
      await start(entry, null, { flags: beforeWood, inventory }); await finish();
      assert.equal(await meal.count(), 0);
      assert.deepEqual((await state()).character.inventoryItems, inventory);
      assert.equal((await state()).flags[config.finishedFlag], undefined);
      assert.equal((await state()).flags['home-meal-cooking-seen'], undefined);
    }
    results.unlitStoveGate = true;

    const prepared = await page.evaluate(original => {
      const result = ZargotaStoryTestEntry.prepareAll(original, 'scene-esteros-family-hut', 'home-family-meal');
      if (!result.ok) throw Error('Native preparation failed');
      return result.state;
    }, episode);
    assert(prepared.flags['home-stove-lit']); assert.equal(prepared.quests.active, MEAL);
    assert(!prepared.flags['home-meal-finished'] && !prepared.familyMeals);
    results.nativeTestPreparation = true;

    // Interact with the actual question-mark token from the normal hut spawn.
    // The approach, dialogue and cancellation are real UI.
    await start('', lit);
    await token('home-meal').click(); await page.clock.runFor(1800);
    await finish({ untilMeal: true });
    const cooked = await state();
    results.initialCookingState = { nodeId: cooked.nodeId, flags: cooked.flags, visited: cooked.visited, position: cooked.position };
    results.initialCookingTrace = clone(trace);
    assert.equal(cooked.flags['home-meal-cooking-seen'], true);
    assert(cooked.visited.includes(config.cookingRootsNodeId));
    assert(trace.some(row => Math.abs(row.father.x - 23) < .01 && Math.abs(row.father.y - 34) < .01), 'Father reaches stove during cooking');
    assert.deepEqual(await point('home-father'), { x: 43, y: 51, hidden: false }, 'Father returns to table');
    const cookingTrace = clone(trace);
    await meal.locator('.zg-family-meal-scoop').click();
    await meal.locator('[data-meal-add="mother"]').click();
    await meal.locator('.zg-family-meal-back').click(); await page.clock.runFor(600);
    const cancelled = await state();
    assert.deepEqual(cancelled.character, cooked.character);
    assert.equal(cancelled.familyMeals?.[config.id], undefined);
    assert.equal(cancelled.flags[config.finishedFlag], undefined);
    assert.equal(cancelled.quests.active, MEAL);
    assert(await token('home-meal').isVisible());
    assert.equal(await token('home-meal').locator('.zg-story-interaction').textContent(), '?');
    await token('home-meal').click(); await page.clock.runFor(1800); await finish({ untilMeal: true });
    assert.equal((await state()).flags['home-meal-cooking-seen'], true);
    assert.deepEqual(await point('home-father'), { x: 43, y: 51, hidden: false }, 'Cancel/reopen does not replay cooking movement');
    await meal.locator('.zg-family-meal-back').click(); await page.clock.runFor(600);
    results.cancellationAndMarker = true; results.cooking = cookingTrace;

    let servedExample, interruptedExample;
    for (let mask = 1; mask <= 7; mask++) {
      const fed = { mother: !!(mask & 4), self: !!(mask & 2), father: !!(mask & 1) };
      const allocation = { mother: 0, father: 0, self: 0 }, recipients = Object.keys(allocation).filter(person => fed[person]);
      for (let share = 0; share < 6; share++) allocation[recipients[share % recipients.length]]++;
      await start('home-meal', cancelled); await finish({ untilMeal: true });
      await fill(allocation);
      const toppings = { mother: {}, father: {}, self: {} }, toppingPerson = recipients[0];
      const egg = meal.locator('[data-meal-ingredient="esteros-food-eggs"]');
      assert(await egg.isEnabled(), 'Finite pieces remain usable after broth is fully allocated');
      await egg.click();
      for (let piece = 0; piece < 2; piece++) {
        await meal.locator('[data-meal-add="' + toppingPerson + '"]').click();
        await page.clock.runFor(50);
      }
      toppings[toppingPerson]['esteros-food-eggs'] = 2;
      const unserved = Object.fromEntries(inventory.filter(item => config.ingredientIds.includes(item.itemId)).map(item => [item.itemId, item.qty * (item.itemId === 'esteros-food-eggs' ? 2 : item.itemId === 'esteros-martyuk-berries' ? 3 : 1)]));
      unserved['esteros-food-eggs'] -= 2;
      const hunger = Object.fromEntries(Object.entries(allocation).map(([person, broth]) => [person, Math.min(3, Math.floor(broth + (person === toppingPerson ? 1.5 : 0)))]));
      if (mask === 7) await page.screenshot({ path: path.join(out, 'cooked-dinner-all-fed.png') });
      await meal.locator('.zg-family-meal-confirm').click(); await page.clock.runFor(100);
      const key = (fed.mother ? 'motherFed' : 'motherEmpty') + (fed.self ? 'SelfFed' : 'SelfEmpty') + (fed.father ? 'FatherFed' : 'FatherEmpty');
      const interrupted = await state();
      assert.equal(interrupted.nodeId, config.successNodeIds[key], 'Actual allocation selects the right standard dialogue');
      assert.equal(interrupted.flags['home-meal-finished'], undefined);
      await finish(); const served = await state();
      assert.deepEqual(served.character.inventoryItems, preserved, 'Only eligible foods are consumed; closed shell, horse and map remain');
      assert.deepEqual(served.familyMeals[config.id].allocation, allocation);
      assert.deepEqual(served.familyMeals[config.id].toppings, toppings, 'Allocated pieces survive commit');
      assert.deepEqual(served.familyMeals[config.id].hungerLevels, hunger, 'Hunger reflects actual broth and pieces');
      assert.deepEqual(served.familyMeals[config.id].unservedToppings, unserved, 'Unserved cooked pieces remain recorded once');
      assert.equal(served.familyMeals[config.id].status, 'prepared');
      assert.equal(served.flags['home-meal-finished'], true); terminal(served); await stableHero(served);
      assert.equal(served.esterosResolve?.hope, cancelled.esterosResolve?.hope);
      assert.equal(served.esterosResolve?.fatalism, cancelled.esterosResolve?.fatalism);
      results.allocations.push({ mask, key, allocation, toppings, hunger, unserved, node: config.successNodeIds[key], position: served.position });
      if (mask === 7) { servedExample = clone(served); interruptedExample = clone(interrupted); }
    }
    results.sevenAllocations = true;

    await start('home-meal', servedExample); await finish();
    const repeated = await state();
    assert.equal(await meal.count(), 0); terminal(repeated);
    assert.deepEqual(repeated.familyMeals, servedExample.familyMeals);
    assert.deepEqual(repeated.character.inventoryItems, servedExample.character.inventoryItems);
    // startTest intentionally restores the scene spawn rather than a saved
    // position; no-snap is checked inside each completed serving sequence.
    await start('home-meal', interruptedExample); await finish();
    const resumed = await state();
    assert.equal(await meal.count(), 0); terminal(resumed); await stableHero(resumed);
    assert.deepEqual(resumed.familyMeals, servedExample.familyMeals);
    assert.deepEqual(resumed.character.inventoryItems, servedExample.character.inventoryItems);
    results.reloadRepeatAndInterruptedOutcome = true;

    const noRoots = clone(lit); noRoots.character.inventoryItems = inventory.filter(item => item.itemId !== 'esteros-food-roots');
    await start('home-meal', noRoots); await finish({ untilMeal: true });
    assert((await state()).visited.includes(config.cookingNodeId));
    assert(!(await state()).visited.includes(config.cookingRootsNodeId));
    await meal.locator('.zg-family-meal-back').click(); await page.clock.runFor(300);
    results.nonRootCooking = true;

    const emptySave = clone(lit); emptySave.character.inventoryItems = clone(preserved);
    await start('home-meal', emptySave); await finish({ untilChoice: true });
    assert.equal((await state()).nodeId, config.emptyNodeId);
    assert.equal(await meal.count(), 0); assert.equal((await state()).flags['home-meal-cooking-seen'], undefined);
    assert(!(await state()).visited.includes(config.cookingNodeId) && !(await state()).visited.includes(config.cookingRootsNodeId));
    await answers.nth(0).click(); await page.clock.runFor(400); await finish();
    const reconsidered = await state();
    assert.equal(reconsidered.quests.active, MEAL); assert.equal(reconsidered.familyMeals?.[config.id], undefined);
    assert.deepEqual(reconsidered.character.inventoryItems, preserved);
    await start('home-meal', reconsidered); await finish({ untilChoice: true });
    await answers.nth(1).click(); await page.clock.runFor(400); await finish();
    const empty = await state();
    assert.equal(empty.familyMeals[config.id].status, 'empty');
    assert.deepEqual(empty.familyMeals[config.id].allocation, { mother: 0, father: 0, self: 0 });
    assert.deepEqual(empty.familyMeals[config.id].ingredients, []);
    assert.deepEqual(empty.character.inventoryItems, preserved);
    assert.equal(empty.flags[config.finishedFlag], undefined); assert.equal(empty.flags[config.emptyFlag], true);
    terminal(empty); await stableHero(empty);
    await start('home-meal', empty); await finish();
    assert.equal(await meal.count(), 0); assert.deepEqual((await state()).familyMeals, empty.familyMeals); terminal(await state());
    results.zeroFoodEighthOutcome = true;
    assert.equal(await page.locator('.zg-toy-game').count(), 0);
    assert.deepEqual(errors, [], 'No browser runtime exceptions');
    results.runtimeErrors = errors;
    results.sourceUnchangedDuringRun = results.sourceSha256 === crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex');
    assert(results.sourceUnchangedDuringRun, 'Episode changed during validation; rerun against final source');
    fs.writeFileSync(path.join(out, 'cooked-dinner-edge-results.json'), JSON.stringify(results, null, 2));
    console.log('PASS: dinner source boundaries; old-save/stove gate; real cooking/marker; seven allocations; zero-food eighth outcome; inventory; hero movement; recovery; terminal quest.');
  } catch (error) {
    if (page) {
      try {
        results.failureState = await page.evaluate(() => { const current = ZargotaStoryPlayer.getState(); return { nodeId: current.nodeId, position: current.position, flags: current.flags, quest: current.quests.active, hint: document.querySelector('#zg-story-player [data-play-hint]')?.textContent }; });
        await page.screenshot({ path: path.join(out, 'cooked-dinner-edge-failure.png') });
      } catch {}
    }
    results.failure = error.stack; fs.writeFileSync(path.join(out, 'cooked-dinner-edge-failure.json'), JSON.stringify(results, null, 2)); throw error;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
