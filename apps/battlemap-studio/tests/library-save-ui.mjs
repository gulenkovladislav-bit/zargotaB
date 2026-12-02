// Exercise the editor's normal save and reopen path against a private library.
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createService} from '../desktop/service.mjs';
import {makeBundle} from '../desktop/assets.mjs';
import {loadStarterLibrary} from '../desktop/starter-library.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const dataDir=await mkdtemp(path.join(tmpdir(),'battlemap-library-save-'));
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
let service, browser;
try {
  service=await createService({dataDir,staticDir:root});
  await loadStarterLibrary(service,root);
  const starter=service.readLibrary().maps[0];
  browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
  const page=await browser.newPage({viewport:{width:1100,height:730}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const openEditor=async()=>{
    await page.goto(service.url());
    await page.waitForFunction(()=>window.ZargotaBattlemapUI?.getRenderedState().ready);
  };
  const save=page.locator('[data-action="library-save"]'), library=page.locator('#map-library');
  const form=page.locator('#library-form-dialog');
  await openEditor();
  await page.locator('[data-saved-map="'+starter.id+'"]').click();
  await library.waitFor({state:'visible'});
  assert.equal(await library.locator('.library-stage').count(),4);
  await library.locator('[data-library-action="close"]').click();
  const png=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=96;canvas.height=64;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#759470';ctx.fillRect(0,0,96,64);
    return canvas.toDataURL().split(',')[1];
  });
  const choosing=page.waitForEvent('filechooser');
  await page.locator('.project-actions [data-action="import"]').click();
  await (await choosing).setFiles({name:'Поляна.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await save.click();
  assert.equal(await form.locator('[name="name"]').inputValue(),'Поляна');
  await form.locator('[name="name"]').fill('Старая поляна');
  await form.locator('[data-library-confirm]').click();
  await form.waitFor({state:'hidden'});
  await page.waitForFunction(()=>window.ZargotaBattlemapUI.getState().draftLibrarySource);
  const catalog=service.readLibrary();
  const card=catalog.maps.find(map=>map.name==='Старая поляна');
  assert.equal(catalog.maps.length,2);
  assert.equal(card.variants.length,1);
  const stage=card.variants[0];
  assert.equal((await save.textContent()).trim(),'Сохранить изменения');
  await page.locator('[data-action="grid-toggle"]').click();
  await page.waitForFunction(()=>{const s=window.ZargotaBattlemapUI.getState();return s.project.revision>s.draftLibrarySource.savedDraftRevision;});
  await page.keyboard.press('Control+s');
  await page.waitForFunction(()=>{const s=window.ZargotaBattlemapUI.getState();return s.project.revision===s.draftLibrarySource.savedDraftRevision;});
  const saved=service.readLibrary();
  assert.equal(saved.maps.length,2);
  const updated=saved.maps.find(m=>m.id===card.id).variants[0];
  assert.equal(updated.id,stage.id);assert.notEqual(updated.snapshotId,stage.snapshotId);
  const acknowledged=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/library'));
  await save.click();await acknowledged;
  assert.deepEqual(service.readLibrary(),saved,'repeated save should keep one stage and revision');

  await page.goto('about:blank');await service.close();
  service=await createService({dataDir,staticDir:root});
  await openEditor();assert.equal(service.read().draftLibrarySource.variantId,stage.id);
  await page.locator('[data-action="library"]').click();
  await library.waitFor({state:'visible'});
  assert.equal(await library.locator('[data-library-stage][aria-pressed="true"]').getAttribute('data-library-stage'),stage.id);
  await library.locator('[data-library-map="'+starter.id+'"]').click();
  const night=starter.variants.at(-1);
  await library.locator('[data-library-stage="'+night.id+'"]').click();
  await library.locator('[data-library-action="open"]').click();
  await library.waitFor({state:'hidden'});
  assert.equal(service.read().draftLibrarySource.variantId,night.id);
  assert.equal(service.read().presentation.project,null);

  // A different editor imported a newer version onto this very stage.
  const external=await makeBundle({...service.read().project,name:'Параллельная версия'},service.assets);
  const changed=await service.libraryAction({op:'variant.replace',mapId:starter.id,variantId:night.id,
    expectedRevision:service.readLibrary().revision,bundle:external});
  await save.click();
  await page.waitForFunction(()=>document.querySelector('#toast')?.textContent.includes('уже изменился'));
  assert.deepEqual(service.readLibrary(),changed.library);
  await page.locator('[data-locale="uk"]').click();
  assert.equal((await save.textContent()).trim(),'Зберегти зміни');
  assert.deepEqual(errors,[]);
  console.log('Image import, save, repeat save, restart, night stage opening, guarded conflict and both locales passed.');
} finally {
  await browser?.close();await service?.close();await rm(dataDir,{recursive:true,force:true});
}
