'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

// Pass the author's current Lin'In episode export or a read-only story-exchange snapshot.
if (!process.argv[2]) throw new Error('Usage: node tests/story-coach-controls-browser.cjs <episode.json>');
const snapshot = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const episode = snapshot.episode || snapshot;
const coach = 'scene-linin-coach-interior';
const index = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const stages = episode.nodes.find(n => n.id === 'linin-coach-home-arrival')
  .beforeWorldActions.find(a => a.type === 'coachForestRide').rideStages;
const duration = stages.fieldsMs + stages.transitionMs + stages.forestMs + stages.gateMs;

async function run(browser) {
  const page = await browser.newPage({viewport:{width:1500,height:850},reducedMotion:'reduce'});
  await page.route(/^https?:/, route => route.abort());
  await page.goto(index, {waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => !!window.ZargotaStoryPlayer?.start);
  await page.locator('#zg-data-loader-splash').waitFor({state:'hidden'});
  await page.clock.install();
  await page.evaluate(() => {
    window.decodedForest = new Set();
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = async function() {
      await decode.call(this);
      if (/estate-forest\/|estate-garden-gate\.webp$/.test(this.src)) window.decodedForest.add(this.src);
    };
  });

  const pane = page.locator('.zg-story-dialogue');
  const line = pane.locator('.zg-story-line');
  const next = pane.getByRole('button', {name:'Следующая реплика'});
  const end = pane.getByRole('button', {name:'Завершить разговор'});
  const shades = [page.locator('.zg-coach-shade.is-leather'), page.locator('.zg-coach-shade.is-linen')];
  const lamp = page.locator('.zg-coach-lantern');
  const hp = () => page.evaluate(() => ZargotaStoryPlayer.getState().character.hp);

  async function clickProp(button, pressed) {
    const point = await button.evaluate(el => {
      const r = el.getBoundingClientRect();
      const open = el.getAttribute('aria-pressed') === 'false';
      // Aim at the cloth even when it is rolled up, and at the glass on the lamp.
      const x = r.left + r.width * (open && el.matches('.is-linen') ? .07 : .5);
      const y = r.top + r.height * (open && el.matches('.is-leather') ? .09 : .6);
      return {x,y,reachable:el.contains(document.elementFromPoint(x,y))};
    });
    assert.ok(point.reachable, 'reachable click on '+await button.getAttribute('aria-label'));
    await page.mouse.click(point.x, point.y);
    assert.equal(await button.getAttribute('aria-pressed'), String(pressed));
  }
  async function finishBurn(previousHp) {
    assert.equal(await hp(), previousHp-1);
    await page.locator('.is-coach-burn-stunned').waitFor();
    await page.clock.fastForward(1300);
    await pane.getByText('…', {exact:true}).waitFor();
    await next.click();
    assert.equal(await line.innerText(), 'Что это было?');
    await end.click();
  }
  async function clickLampDuringDialogue() {
    const before = {line:await line.innerText(), hp:await hp(), lit:await lamp.getAttribute('aria-pressed')};
    await clickProp(lamp, before.lit);
    assert.equal(await hp(), before.hp);
    assert.equal(await line.innerText(), before.line);
    assert.equal(await page.locator('.is-coach-burn-stunned').count(), 0);
  }
  async function inspectRoute() {
    const map = page.locator('dialog.zg-story-itinerary[open]');
    await map.waitFor();
    const markers = map.locator('[data-destination-id]');
    assert.equal(await markers.count(), 3);
    const stop = map.locator('[data-destination-id="linin-route-turnoff"]');
    assert.equal(await stop.getAttribute('aria-disabled'), 'true');
    // ARIA-disabled map markers can still show a caption when physically clicked.
    const {x,y,width,height} = await stop.boundingBox();
    await page.mouse.click(x + width/2, y + height/2);
    assert.equal(await map.isVisible(), true);
    assert.equal(await page.evaluate(() => ZargotaStoryPlayer.getState().sceneId), coach);
    await map.getByRole('button', {name:'Закрыть карту'}).click();
    await map.waitFor({state:'hidden'});
  }
  async function useCabinItems() {
    await page.locator('.zg-coach-prop.is-map').click();
    await inspectRoute();
    await page.locator('.zg-coach-prop.is-case').click();
    assert.equal(await page.locator('[data-play-hint]').innerText(), 'Чемодан заперт на ключ.');

    const bag = page.locator('#zg-story-actors');
    await page.locator('.zg-story-bag-button').click();
    await bag.getByRole('button', {name:/Карта Дорогограда/}).click();
    await bag.getByRole('button', {name:'Осмотреть'}).click();
    await inspectRoute();
    await page.locator('.zg-story-bag-button').click();
    await bag.getByRole('button', {name:/Скетчбук Лин/}).click();
    await bag.getByRole('button', {name:'Открыть скетчбук'}).click();
    const reader = page.locator('.zg-sketch-reader');
    await reader.waitFor();
    const count = reader.locator('.zg-sketch-nav output');
    const spread = await count.innerText();
    await reader.locator('.zg-sketch-nav button:enabled').first().click();
    await page.waitForFunction(previous => {
      const count = document.querySelector('.zg-sketch-nav output');
      return count && count.textContent !== previous;
    }, spread);
    await page.keyboard.press('Escape');
    await reader.waitFor({state:'hidden'});
    assert.equal(await page.evaluate(() => ZargotaStoryPlayer.getState().sceneId), coach);
  }

  const scene = episode.scenes.find(record => record.id === coach).scene;
  await page.evaluate(data => ZargotaStoryPlayer.start(data), {
    ...episode, scene, activeSceneId:coach, startSceneId:coach, intro:{enabled:false}, testDialogueId:'linin-coach-boblin-ride'
  });
  await line.waitFor();
  await next.click();
  await next.click();
  assert.equal(await page.locator('.zg-coach-shade[data-open-window]').count(), 2);
  await clickLampDuringDialogue();
  for (const shade of shades) await clickProp(shade, false);
  await page.waitForFunction(() => ZargotaStoryPlayer.getState().nodeId === 'linin-coach-boblin-business');
  await next.click();
  for (const shade of shades) await clickProp(shade, true);
  await page.clock.fastForward(11000);
  await clickLampDuringDialogue();

  while (await next.isEnabled()) await next.click();
  await pane.getByRole('button', {name:'Окликнуть кучера'}).click();
  await pane.getByRole('button', {name:'Ехать дальше'}).waitFor();
  await clickLampDuringDialogue();
  await pane.getByRole('button', {name:'Ехать дальше'}).click();
  await page.waitForFunction(() => window.decodedForest.size === 8);
  await page.clock.runFor(100);
  const fieldVisit = Math.floor(stages.fieldsMs / 2);
  await page.clock.fastForward(fieldVisit);
  await useCabinItems();
  for (const shade of shades) await clickProp(shade, (await shade.getAttribute('aria-pressed')) !== 'true');
  const soloHp = await hp();
  await clickProp(lamp, false);
  await finishBurn(soloHp);
  await pane.waitFor({state:'hidden'});
  await clickProp(lamp, true);
  await clickProp(lamp, true);
  await pane.getByText('Не хочу.', {exact:true}).waitFor();
  // Leave the reaction open through the end of the scheduled solo ride.
  await page.clock.fastForward(duration - fieldVisit + 5000);
  assert.equal(await line.innerText(), 'Не хочу.');
  assert.equal(await hp(), soloHp-1);
  await end.click();
  await pane.getByText('Уже приехали?', {exact:true}).waitFor();
  await clickLampDuringDialogue();
  await next.click();
  await pane.getByRole('button', {name:'Выйти из дилижанса'}).click();
  await page.waitForFunction(() => ZargotaStoryPlayer.getState().sceneId === 'scene-linin-estate-courtyard');
}

(async () => {
  const browser = await chromium.launch({channel:'msedge',headless:true,args:['--allow-file-access-from-files']});
  try {
    await run(browser);
    console.log('PASS: shades, map from seat and bag, locked case, sketchbook, lamp and estate arrival.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
