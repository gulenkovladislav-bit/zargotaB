'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.ZG_TEST_URL || 'http://127.0.0.1:8765';
const out = '/tmp/zargota-home-adventure';
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await page.goto(base);
    await page.locator('#zg-data-loader-splash').waitFor({ state: 'hidden', timeout: 45000 });
    for (const locale of ['ru', 'uk']) {
      await page.evaluate(locale => ZargotaI18n.setLocale(locale), locale);
      for (const [width, height] of [[390,700], [320,568], [430,932], [390,440], [844,390], [1440,900], [1920,1200]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => { zgAdvClose(); showPage('home'); });
        await page.waitForTimeout(250);
        const home = await page.evaluate(() => {
          const r = e => e.getBoundingClientRect();
          const h = document.querySelector('#page-home'), a = document.querySelector('.home-adventure-btn'), f = document.querySelector('.home-footer');
          return { overflow: h.scrollHeight-h.clientHeight, bottom: r(h).bottom, center: r(a).left+r(a).width/2, footer: r(f).bottom, text: f.textContent, particles: r(document.querySelector('.home-particles')).bottom };
        });
        assert.ok(home.overflow <= 1, JSON.stringify(home));
        assert.ok(Math.abs(home.center-width/2) <= 1, 'adventure is centered');
        assert.equal(home.text, 'Заргота Beta');
        assert.ok(Math.abs(home.bottom-height) <= 1);
        assert.ok(height-home.footer < 35, 'footer stays near the bottom on tall screens');
        assert.equal(home.particles, home.bottom);
        await page.locator('.home-adventure-btn').click();
        await page.waitForTimeout(450);
        const dialog = page.locator('#zg-adv-overlay .zg-adv-dialog');
        const bounds = await dialog.boundingBox();
        assert.ok(bounds.y >= 0 && bounds.y+bounds.height <= height+1, JSON.stringify(bounds));
        assert.equal(await page.locator('#zg-adv-overlay').evaluate(e => e.parentElement === document.body), true);
        assert.equal(await dialog.evaluate(e => e.scrollWidth <= e.clientWidth+1), true);
        // Actually hit the close control: a header/ancestor must not cover it.
        await page.locator('.zg-adv-close').click();
        await page.locator('.home-adventure-btn').click();
        await page.waitForTimeout(450);
        await page.screenshot({ path: `${out}/adventure-${width}-${height}-${locale}.png` });
        await page.locator('#zg-adv-view-main .zg-adv-card').nth(1).click();
        await page.locator('#zg-adv-code').fill('1234');
        await page.setViewportSize({ width, height: Math.min(height, 360) });
        await page.waitForTimeout(250);
        const resized = await dialog.boundingBox();
        assert.ok(resized.y >= 0 && resized.y+resized.height <= Math.min(height,360)+1);
        await page.locator('#zg-adv-back').click();
        await page.waitForTimeout(450);
        await page.evaluate(() => document.querySelector('.zg-adv-dialog').scrollTop = 0);
        if (width <= 430) {
          const cdp = await context.newCDPSession(page);
          const box = await dialog.boundingBox();
          const x = box.x+box.width/2, y = box.y+box.height*0.7;
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
          for (let n=1;n<=8;n++) {
            await cdp.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{ x, y:y-n*15 }] });
            await page.waitForTimeout(20);
          }
          await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
          await page.waitForTimeout(150);
          const scroll = await dialog.evaluate(e => ({ top:e.scrollTop, height:e.clientHeight, extent:e.scrollHeight }));
          assert.ok(scroll.top > 0, 'short-screen dialog responds to touch scrolling: '+JSON.stringify({width,locale,scroll}));
          await cdp.detach();
        }
        await page.evaluate(() => zgAdvClose());
      }
    }
    await page.setViewportSize({ width:390, height:700 });
    await page.locator('.home-mobile-wordmark').click();
    await page.locator('#zg-net-monitor-btn').click();
    assert.ok(await page.locator('#zg-net-monitor-panel').isVisible(), 'wordmark gives access to shared settings');
    assert.equal(await page.locator('#settings-workshop').isVisible(), false, 'mobile settings hide the desktop workshop');
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width:1440, height:900 });
    const order = await page.evaluate(() => document.querySelector('#header-workshop').getBoundingClientRect().right <= document.querySelector('.zg-language-switch').getBoundingClientRect().left);
    assert.ok(order, 'workshop is left of language switch');
    await page.locator('#header-workshop').click();
    await page.locator('#zg-workshop-mode.open').waitFor();
    await page.evaluate(() => zgWorkshopModeClose());
    await page.screenshot({ path: `${out}/home-desktop.png`, animations:'disabled' });
    await page.setViewportSize({ width:390,height:700 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/home-mobile.png`, animations:'disabled' });
    console.log('PASS: RU/UK home and adventure at 14 sizes, short-screen touch scroll, keyboard-sized viewport, close/join/back, workshop entry without PIN.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
