import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createService} from '../desktop/service.mjs';
import {inspectImage} from '../desktop/assets.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

test('local language persists across server ports without modifying either scene', async t => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'zbm-language-'));
  let service = await createService({dataDir,staticDir:root});
  t.after(async () => { await service.close(); await rm(dataDir,{recursive:true,force:true}); });
  const before = service.read();
  async function choose(locale) {
    return fetch(service.baseUrl+'/api/language', {method:'POST',headers:{Authorization:'Bearer '+service.token,'Content-Type':'application/json'},body:JSON.stringify({locale})});
  }
  assert.equal((await choose('en')).status,400);
  const result = await (await choose('uk')).json();
  assert.equal(result.uiLocale,'uk');
  assert.deepEqual(result.project,before.project);
  assert.deepEqual(result.presentation,before.presentation);
  await service.close();
  service = await createService({dataDir,staticDir:root});
  assert.equal(service.read().uiLocale,'uk');
});

test('legacy library art has a shared small preview and byte-exact original', {skip:process.platform!=='darwin'}, async t => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'zbm-thumbnails-'));
  const service = await createService({dataDir,staticDir:root});
  t.after(async () => { await service.close(); await rm(dataDir,{recursive:true,force:true}); });
  const bytes = await readFile(path.join(root,'assets/storm-spit/storm-spit-dusk.webp'));
  const asset = await service.assets.import(bytes,'dusk.webp');
  const media = service.baseUrl+asset.src;
  assert.equal((await fetch(media+'?size=thumbnail')).status,401);
  const previewUrl = media+'?size=thumbnail&token='+service.token;
  async function preview() {
    const res = await fetch(previewUrl);
    assert.equal(res.status,200);
    assert.equal(res.headers.get('content-type'),'image/png');
    return Buffer.from(await res.arrayBuffer());
  }
  const [a,b] = await Promise.all([preview(),preview()]);
  assert.deepEqual(a,b);
  const info = inspectImage(a);
  assert.equal(Math.max(info.width,info.height),144);
  assert.ok(a.length < bytes.length / 8);
  const original = await fetch(media,{headers:{Authorization:'Bearer '+service.token}});
  assert.deepEqual(Buffer.from(await original.arrayBuffer()),bytes);
});
