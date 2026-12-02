// Isolated runtime checks; this never opens or updates the live editor project.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const source = process.argv[2];
assert(source, 'Usage: node tests/esteros-home-drama-edge.cjs episode.json [baseline.json]');
const episode = JSON.parse(fs.readFileSync(source)).episode;
const baseline = process.argv[3] && JSON.parse(fs.readFileSync(process.argv[3])).episode;
const HUT = 'scene-esteros-family-hut';
const REAR = 'scene-esteros-home-rear';
const WELL = 'scene-esteros-village-well';
const TOY = 'esteros-straw-horse';
const EVENT = 'choice:home-toy-choice';
const nodes = new Map(episode.nodes.map(node => [node.id, node]));
const required = ['home-toy-choice', 'home-toy-keep', 'home-toy-discard',
  'home-mother-repeat', 'home-mother-after-stove', 'home-father-repeat',
  'home-father-after-stove', 'home-drawings', 'home-straw-work', 'home-meal', 'home-marsh-look',
  'home-mother-informed', 'village-mora-symptoms'];
const hut = episode.scenes.find(record => record.id === HUT).scene;
const tokenFor = (id, sceneId = HUT) => episode.scenes.find(record => record.id === sceneId)
  .scene.tokens.find(token => token.entryId === id);

assert.equal(nodes.size, episode.nodes.length, 'Node IDs are unique');
for (const id of required) {
  const node = nodes.get(id);
  assert(node, 'Missing ' + id);
  for (const line of [node, ...(node.slides || [])]) {
    assert(line.text && line.textUk, id + ' has both dialogue locales');
    if (line.image) assert(fs.existsSync(line.image), line.image);
    const speaker = episode.speakers[line.speaker || node.speaker];
    assert(speaker, id + ' has a known speaker');
    if (line.emotion) assert(speaker.emotions?.[line.emotion], id + ' has an existing emotion: ' + line.emotion);
  }
  for (const link of node.links || []) {
    assert(nodes.has(link.to) || episode.scenes.some(scene => scene.id === link.sceneId), id + ' destination');
    if (link.label) assert(link.labelUk, id + ' choice has Ukrainian text');
  }
}
for (const id of ['home-mother', 'home-father']) {
  const token = tokenFor(id);
  assert(token && token.type === 'npc', id + ' is an NPC');
  assert(token.image && fs.existsSync(token.image), id + ' has an existing image');
  assert.notEqual(token.hideAfterInteraction, true, id + ' remains available');
}
const choice = nodes.get('home-toy-choice');
assert.equal(choice.links.length, 2);
assert.deepEqual(choice.links.map(link => link.resolveEvent.type).sort(), ['fatalism', 'hope']);
assert(choice.links.every(link => link.resolveEvent.id === EVENT), 'Mutually exclusive answers share one award ID');
assert(episode.storyItems.some(item => item.itemId === TOY), 'The toy exists in the episode catalogue');
if (baseline) {
  assert.deepEqual(nodes.get('home-light-stove').beforeWorldActions,
    baseline.nodes.find(node => node.id === 'home-light-stove').beforeWorldActions,
    'Existing log movement, fire, lighting and sound actions are preserved');
}

(async () => {
  const browser = await chromium.launch({ headless: true,
    executablePath: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
    const errors = [];
    const approachErrors = new Set();
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(15000);
    await page.route('http://127.0.0.1:17349/**', route => route.abort());
    await page.goto('file://' + path.resolve('index.html'));
    await page.locator('#zg-data-loader-splash').waitFor({ state: 'hidden', timeout: 45000 });
    await page.waitForFunction(() => window.ZargotaStoryPlayer && window.ZargotaStoryRules);
    await page.evaluate(() => {
      window.homeAwards = []; window.homeAwardDone = null; window.homePickups = 0;
      window.homeRealResolvePlay = ZargotaEsterosResolve.play;
      const show = ZargotaStorySecrets.show;
      ZargotaStorySecrets.show = function (...args) { homePickups++; return show.apply(this, args); };
    });
    const panel = page.locator('#zg-story-player .zg-story-dialogue');
    const answers = page.locator('#zg-story-player .zg-story-answers button');
    const pickup = page.locator('dialog.zg-secret-found');
    const state = () => page.evaluate(() => ZargotaStoryPlayer.getState());
    const toyCount = value => (value.character.inventoryItems || [])
      .filter(item => item.itemId === TOY).reduce((sum, item) => sum + (item.qty ?? 1), 0);

    // Resume saved runtime state at a chosen scene/beat. No future rewards are prepared.
    async function start(nodeId, saved, sceneId = nodes.get(nodeId)?.editorSceneId || HUT, questId = '', approach) {
      await page.evaluate(({ original, nodeId, saved, sceneId, questId, approach }) => {
        ZargotaStoryPlayer.stop();
        const e = structuredClone(original);
        e.intro = { enabled: false };
        e.startSceneId = e.activeSceneId = sceneId;
        e.scene = e.scenes.find(record => record.id === sceneId).scene;
        if (approach) Object.assign(e.scene.story, { spawnX: approach.x, spawnY: approach.y });
        e.testLocation = true;
        e.testDialogueId = nodeId || '';
        e.initialQuestId = saved?.quests?.active || questId;
        e.testPreparedState = saved || ZargotaStoryRules.createState(e);
        for (const node of e.nodes) for (const line of [node, ...(node.slides || [])]) {
          line.textAnimation = 'none'; line.typingSound = 'off';
        }
        ZargotaEsterosResolve.play = (root, outcome, config, sound, done) => {
          homeAwards.push(outcome); homeAwardDone = done;
          return () => { homeAwardDone = null; };
        };
        ZargotaStoryPlayer.startTest(e);
      }, { original: episode, nodeId, saved, sceneId, questId, approach });
      if (nodeId) await page.waitForFunction(() => !!ZargotaStoryPlayer.getState().nodeId ||
        !!document.querySelector('dialog.zg-secret-found[open]'));
    }
    async function continueAward() {
      await page.evaluate(() => { const done = homeAwardDone; homeAwardDone = null; if (done) done(); });
    }
    async function finish(until) {
      for (let index = 0; index < 180; index++) {
        if (await pickup.isVisible()) { await pickup.getByRole('button').click(); continue; }
        if (await page.evaluate(() => !!homeAwardDone)) { await continueAward(); continue; }
        const current = await state();
        if (until && current.nodeId === until && await answers.count() > 1) return;
        if (!current.nodeId && await panel.isHidden()) return;
        if (await answers.count() > 1 && await answers.first().isVisible()) {
          throw Error('Unexpected choice while advancing: ' + current.nodeId);
        }
        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(20);
      }
      throw Error('Dialogue failed to settle at ' + (until || 'the scene'));
    }
    async function answer(type, fresh = true) {
      await finish('home-toy-choice');
      const index = choice.links.findIndex(link => link.resolveEvent.type === type);
      const destination = choice.links[index].to;
      const awardsBefore = await page.evaluate(() => homeAwards.length);
      await answers.nth(index).click();
      if (fresh) {
        await page.waitForFunction(count => homeAwards.length === count + 1, awardsBefore);
        assert.equal((await state()).nodeId, 'home-toy-choice', 'The result waits for the resolve animation');
        assert(await panel.isHidden(), 'Dialogue is hidden during the resolve award');
        assert.equal((await state()).esterosResolve.hope, type === 'hope' ? 4 : 2);
        await continueAward();
      }
      if (destination === 'home-toy-keep') {
        await pickup.waitFor({ state: 'visible' });
        assert.equal(toyCount(await state()), 1, 'The pickup grants exactly one toy');
        const box = await pickup.boundingBox();
        assert.equal(box.width, 1440); assert.equal(box.height, 960);
        assert(await panel.isHidden(), 'The pickup waits before showing the result dialogue');
        await pickup.getByRole('button').click();
      }
      await page.waitForFunction(id => ZargotaStoryPlayer.getState().nodeId === id, destination);
      await finish();
      const result = await state();
      assert.equal(Object.keys(result.esterosResolve.events).filter(id => id === EVENT).length, 1);
      assert.equal(toyCount(result), destination === 'home-toy-keep' ? 1 : 0);
      return result;
    }
    async function approachPoint(entryId, sceneId = HUT) {
      return page.evaluate(({ original, sceneId, entryId }) => {
        const scene = original.scenes.find(record => record.id === sceneId).scene;
        const target = scene.tokens.find(token => token.entryId === entryId);
        const env = ZargotaStoryEnvironment, zones = scene.story.zones || [];
        const flags = ZargotaStoryPlayer.getState()?.flags || {};
        const start = { x: scene.story.spawnX, y: scene.story.spawnY };
        const key = point => point.x + ',' + point.y, queue = [start], seen = new Set([key(start)]);
        for (let index = 0; index < queue.length; index++) {
          const point = queue[index];
          if (Math.hypot(point.x - target.x, point.y - target.y) < 8 * (target.interactionRadiusScale || 1) - 1 &&
              (target.type === 'note' || !env.blockedZone(zones, point, target, flags))) return point;
          for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
            const next = { x: point.x + dx, y: point.y + dy };
            if (next.x < 1 || next.x > 99 || next.y < 1 || next.y > 99 || seen.has(key(next)) ||
                zones.some(zone => zone.blocked && !zone.occlusion && env.contains(zone, next)) ||
                env.blockedZone(zones, point, next, flags)) continue;
            seen.add(key(next)); queue.push(next);
          }
        }
        return null;
      }, { original: episode, sceneId, entryId });
    }
    async function clickPoint(entryId, saved, expected, sceneId = HUT) {
      const approach = await approachPoint(entryId, sceneId);
      if (!approach) {
        // Keep collecting independent failures; the final assertion still fails.
        approachErrors.add(entryId);
        console.warn('FAIL unreachable point: ' + entryId);
        await start(expected || entryId, saved, sceneId);
        return;
      }
      await start('', saved, sceneId, '', approach);
      await page.locator('[data-token-id="' + tokenFor(entryId, sceneId).id + '"]').click();
      await page.waitForFunction(id => ZargotaStoryPlayer.getState().nodeId === id, expected || entryId);
    }

    // Both answers use the actual player and item popup. The animation callback is
    // held only to prove that the next node cannot appear before it completes.
    for (const type of ['hope', 'fatalism']) {
      await start('home-toy-choice');
      const completed = await answer(type);
      const previousAwards = await page.evaluate(() => homeAwards.length);
      const previousPickups = await page.evaluate(() => homePickups);
      await start('home-toy-choice', completed);
      if ((await state()).nodeId === 'home-toy-choice') {
        await finish('home-toy-choice');
        await answers.nth(choice.links.findIndex(link => link.resolveEvent.type === type)).click();
      }
      await finish();
      assert.equal(await page.evaluate(() => homeAwards.length), previousAwards, 'Revisiting cannot award resolve again');
      assert.equal(await page.evaluate(() => homePickups), previousPickups, 'Revisiting cannot present the pickup again');
      assert.equal(toyCount(await state()), toyCount(completed), 'Revisiting cannot duplicate the toy');
      assert(await pickup.isHidden(), 'Revisiting has no duplicate pickup popup');
    }
    console.log('PASS both toy choices: award before result, one-time resolve and item, fullscreen pickup');
    await start('home-toy-choice'); await finish('home-toy-choice');
    await page.evaluate(() => { ZargotaEsterosResolve.play = homeRealResolvePlay; });
    await answers.nth(choice.links.findIndex(link => link.resolveEvent.type === 'fatalism')).click();
    await page.locator('.zg-esteros-resolve').waitFor({ state: 'visible' });
    assert.equal((await state()).nodeId, 'home-toy-choice');
    assert(await panel.isHidden(), 'The real animation covers the choice before its result');
    await page.waitForFunction(() => ZargotaStoryPlayer.getState().nodeId === 'home-toy-discard', null, { timeout: 25000 });
    assert.equal(await page.locator('.zg-esteros-resolve').count(), 0);
    assert(await panel.isVisible(), 'The real animation returns to the result dialogue');
    await finish();
    console.log('PASS real resolve animation completes before showing the next dialogue');

    // Follow the existing quest chain, preserving runtime flags, inventory,
    // completed dialogues and world actions between isolated scene entries.
    await start('home-arrival', null, HUT, 'home-arrive'); await finish();
    let saved = await state();
    await start('home-mother', saved); await finish(); saved = await state();
    await clickPoint('home-mother', saved, 'home-mother-repeat'); await finish(); saved = await state();
    await start('home-father', saved); await finish(); saved = await state();
    await clickPoint('home-father', saved, 'home-father-repeat'); await finish(); saved = await state();
    for (const id of ['home-drawings', 'home-straw-work', 'home-meal']) {
      const token = tokenFor(id); assert(token, 'Missing gated point ' + id);
      assert(await page.locator('[data-token-id="' + token.id + '"]').isHidden(), id + ' stays hidden before the stove');
    }
    await start('home-stove', saved); await finish(); saved = await state();
    assert(saved.flags['home-needs-wood']);
    await start('home-wood', saved, REAR); await finish(); saved = await state();
    assert(saved.flags['home-wood-collected']);
    await start('home-toy-choice', saved, REAR); saved = await answer('hope');
    await start('home-wood-return', saved); await finish(); saved = await state();
    assert(saved.flags['home-wood-delivered']);
    assert(saved.quests.done.includes('home-warm'), 'Delivery completes the existing quest');
    assert(await page.locator('[data-token-id="home-light-stove"]').isVisible());
    await start('home-light-stove', saved); await finish(); saved = await state();
    assert(saved.flags['home-stove-lit']);
    const litCheckpoint = structuredClone(saved);
    const changes = Object.values(saved.quests.actionObjects || {});
    const change = (kind, id) => changes.find(value => value.kind === kind && value.id === id)?.values;
    assert.equal(change('tokens', 'home-log-1').visible, false);
    assert.equal(change('tokens', 'home-log-2').visible, false);
    assert.equal(change('decorations', 'home-fire').enabled, true);
    assert.equal(change('layers', 'home-stove-light').visible, true);
    assert.equal(change('zones', 'home-fire-sound').enabled, true);
    for (const id of ['home-drawings', 'home-straw-work', 'home-meal']) {
      assert(await page.locator('[data-token-id="' + tokenFor(id).id + '"]').isVisible(), id + ' appears after the stove');
    }
    for (const who of ['mother', 'father']) {
      await clickPoint('home-' + who, saved, 'home-' + who + '-after-stove');
      await finish(); saved = await state();
      const token = tokenFor('home-' + who), rendered = page.locator('[data-token-id="' + token.id + '"]');
      assert(await rendered.isVisible(), who + ' remains visible after a repeat');
      assert.equal(await rendered.locator('img').count(), 1);
    }
    await page.screenshot({ path: '/private/tmp/esteros-home-drama-hut.png' });
    for (const id of ['home-drawings', 'home-straw-work', 'home-meal']) {
      await clickPoint(id, saved);
      if (id === 'home-meal' && episode.minigames?.familyMeal?.enabled) {
        // This home-only fixture has no gathered food. The explicit empty-bowls
        // branch must close normally instead of silently inventing provisions.
        await finish('home-meal-empty');
        await answers.filter({ hasText: /Оставить пустые миски|Залишити порожні миски/ }).click();
        await page.waitForFunction(() => ZargotaStoryPlayer.getState().nodeId === 'home-meal-empty-done');
      }
      await finish(); saved = await state();
    }
    await start('home-marsh-look', saved, REAR);
    assert(await page.locator('.zg-story-inspection').isVisible(), 'Marsh close-up fills the scene');
    assert(await panel.isVisible(), 'The close-up preserves the normal dialogue');
    await page.screenshot({ path: '/private/tmp/esteros-home-drama-marsh.png' });
    await finish();

    // New information must still be recognised after an earlier uninformed visit.
    await start('home-arrival', null, HUT, 'home-arrive'); await finish(); saved = await state();
    await clickPoint('home-mother', saved, 'home-mother'); await finish(); saved = await state();
    assert(saved.flags['home-mother-read']);
    assert(!saved.flags['home-mother-informed-read']);
    await clickPoint('village-mora-worker', saved, 'village-mora-worker', WELL);
    await finish(); saved = await state();
    assert(saved.flags['village-mora-symptoms-read'], 'The real well conversation teaches the symptoms');
    await clickPoint('home-mother', saved, 'home-mother-informed'); await finish(); saved = await state();
    assert(saved.flags['home-mother-informed-read'], 'Recognition is marked only after its dialogue finishes');
    await clickPoint('home-mother', saved, 'home-mother-repeat'); await finish(); saved = await state();
    console.log('PASS mother -> well -> mother: newly learned symptoms are recognised once, then normal repeat');

    // The fire checkpoint contains real stove actions. Remove only the mother's
    // memories to model a player who tended the fire before inspecting her.
    function firstMotherAfterFire(informed) {
      const checkpoint = structuredClone(litCheckpoint);
      delete checkpoint.flags['home-mother-read'];
      delete checkpoint.flags['home-mother-informed-read'];
      delete checkpoint.flags['village-mora-symptoms-read'];
      if (informed) checkpoint.flags['village-mora-symptoms-read'] = true;
      checkpoint.visited = checkpoint.visited.filter(id => !id.startsWith('home-mother'));
      for (const id of Object.keys(checkpoint.completedDialogues)) {
        if (id.startsWith('home-mother')) delete checkpoint.completedDialogues[id];
      }
      return checkpoint;
    }
    for (const informed of [false, true]) {
      const expected = informed ? 'home-mother-informed' : 'home-mother';
      await clickPoint('home-mother', firstMotherAfterFire(informed), expected);
      assert.equal((await state()).nodeId, expected, 'First visit after fire must retain the discovery scene');
      await finish(); saved = await state();
      assert(saved.flags[informed ? 'home-mother-informed-read' : 'home-mother-read']);
      await clickPoint('home-mother', saved, 'home-mother-after-stove'); await finish();
      assert((await state()).flags['home-stove-lit']);
    }
    console.log('PASS first mother visit after fire: discovery with/without prior knowledge, then warm repeat');
    assert.deepEqual(errors, [], 'No runtime errors');
    assert.deepEqual([...approachErrors], [], 'Every clicked point needs an approach connected to the actual scene spawn');
    console.log('PASS home chain: parent repeats, wood delivery, original stove actions, gated notes and dialogue over close-up');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
