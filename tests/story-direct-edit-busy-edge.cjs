'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

async function main() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.route(/^https?:/, route => route.abort());
    await page.routeWebSocket('**/*', socket => socket.close());
    await page.addInitScript(() => localStorage.setItem('zargota_ui_locale_v1', 'ru'));
    await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await page.locator('#zg-data-loader-splash').waitFor({ state: 'hidden', timeout: 60000 });

    await page.evaluate(() => {
      const hero = { id: 'hero', name: 'Hero', type: 'hero', x: 50, y: 50 };
      const scene = { name: 'Room', boardWidth: 32, boardHeight: 18, layers: [], tokens: [hero], story: {} };
      const project = {
        title: 'Direct edit test', heroTokenId: hero.id, activeSceneId: 'room', startSceneId: 'room', scene,
        scenes: [{ id: 'room', name: 'Room', scene }],
        nodes: [{
          id: 'line', editorSceneId: 'room', kind: 'dialogue',
          title: 'Dialogue', text: 'Original line', links: [],
          slides: [{ text: 'Original next page' }]
        }]
      };
      localStorage.setItem('zargota_story_editor_v1', JSON.stringify({ 'busy-test': project }));
      zgStoryEditorOpen('busy-test');
    });

    const editor = page.locator('#zg-story-editor');
    const selector = editor.locator('[data-story-project-select]');
    const field = editor.locator('textarea[data-story-field="text"]');
    const activePlayer = page.locator('#zg-story-player.open');

    function patch(path, value) {
      return page.evaluate(({ path, value }) => {
        const api = ZargotaStoryDirectBridge;
        const snapshot = api.read('busy-test');
        if (!snapshot.ok) throw Error(snapshot.error);
        return api.apply({
          projectId: snapshot.projectId, snapshotId: snapshot.snapshotId,
          changes: [{ op: 'set', path, value }]
        });
      }, { path, value });
    }
    const storedNode = () => page.evaluate(() =>
      JSON.parse(localStorage.getItem('zargota_story_editor_v1'))['busy-test'].nodes[0]);
    const openPlaytest = () => editor.locator('.zg-story-play-from button').click();
    const currentLine = activePlayer.locator('.zg-story-line');

    await selector.focus();
    assert.ok(await selector.evaluate(el => document.activeElement === el));
    assert.equal((await patch(['nodes', 0, 'title'], 'From exchange')).ok, true,
      'A focused project selector has no uncommitted text');

    await field.fill('Author draft');
    assert.equal((await patch(['nodes', 0, 'text'], 'Must be blocked')).error, 'busy');
    assert.equal((await storedNode()).text, 'Original line');
    assert.equal(await field.inputValue(), 'Author draft');
    await field.press('Tab');
    assert.equal((await storedNode()).text, 'Author draft');

    await openPlaytest();
    await page.waitForFunction(() => document.querySelector('.zg-story-line')?.textContent === 'Author draft');
    assert.equal((await patch(['nodes', 0, 'slides', 0, 'text'], 'From exchange')).ok, true);
    assert.equal((await storedNode()).slides[0].text, 'From exchange');
    assert.ok(await activePlayer.isVisible());
    await activePlayer.getByRole('button', { name: 'Следующая реплика' }).click();
    await page.waitForFunction(() => document.querySelector('.zg-story-line')?.textContent === 'Original next page');

    // The live authoring control remains protected when its current page has a pending edit.
    const settings = activePlayer.locator('.zg-play-settings');
    await settings.locator('summary').click();
    await settings.locator('[data-edit-dialogue]').check();
    await settings.locator('summary').click();
    await currentLine.click();
    await currentLine.fill('Pending live draft');
    assert.equal((await patch(['nodes', 0, 'text'], 'Must still be blocked')).error, 'busy');
    assert.equal(await currentLine.innerText(), 'Pending live draft');
    assert.equal((await storedNode()).text, 'Author draft');
    await currentLine.press('Escape');
    await page.keyboard.press('Escape');
    await editor.waitFor({ state: 'visible' });

    await openPlaytest();
    await activePlayer.waitFor({ state: 'visible' });
    await activePlayer.getByRole('button', { name: 'Следующая реплика' }).click();
    await page.waitForFunction(() => document.querySelector('.zg-story-line')?.textContent === 'From exchange');
    console.log('PASS Edge: selector, protected editor and playtest drafts, stored update, isolated running copy and fresh restart');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
