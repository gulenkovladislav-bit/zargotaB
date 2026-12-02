'use strict';
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, route => route.abort());
    await page.addInitScript(() => {
      window.exposedWorkshopFrames = 0;
      function sample() {
        const surface = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
        if (window.zgWorkshopMode === 'story' && surface?.closest('#zg-game-overlay')) {
          window.exposedWorkshopFrames++;
        }
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
    await page.goto(process.env.ZG_TEST_URL || 'http://127.0.0.1:18558/');
    const editor = page.locator('#zg-story-editor');
    async function enter() {
      await page.locator('#header-workshop').click({timeout:4000});
      await page.locator('#zg-workshop-mode .story').click();
      await editor.locator('[data-story-close]').waitFor();
    }
    await enter();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#zg-leave-confirm.open').count(), 0, 'Escape in the editor opened session controls');
    await editor.locator('[data-story-close]').click();
    async function checkHome() {
      assert.equal(await page.locator('#zg-game-overlay.open, #zg-story-editor.open, #zg-story-reopen.open, #zg-leave-confirm.open').count(), 0);
      assert.equal(await page.locator('#page-home.active').isVisible(), true);
      assert.equal(await page.evaluate(() => window.zgWorkshopMode), '');
    }
    await checkHome();
    await enter();
    await page.evaluate(() => zgStoryEditorOpen('vrotik-lookout-test'));
    await editor.getByRole('button', {name: /Пройти (эпизод|епізод)/}).click();
    await page.locator('#zg-story-player.open').waitFor();
    await page.keyboard.press('Escape');
    await editor.locator('[data-story-close]').waitFor();
    assert.equal(await page.locator('#zg-story-player.open').count(), 0);
    await editor.locator('[data-story-close]').click();
    await checkHome();
    assert.equal(await page.evaluate(() => window.exposedWorkshopFrames), 0, 'Workshop scene was painted during story navigation');
    console.log('PASS Edge: initial entry, reentry and playtest return without exposing the workshop scene.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
