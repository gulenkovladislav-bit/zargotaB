import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, unlink, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { deflateSync } from 'node:zlib';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { AssetStore } from '../desktop/assets.mjs';
import { createService } from '../desktop/service.mjs';
import { connect } from '../src/client.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const run = promisify(execFile);

// Small valid RGBA PNGs with distinct bytes; no network or image library needed.
function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(name, bytes) {
  const type = Buffer.from(name), length = Buffer.alloc(4), crc = Buffer.alloc(4);
  length.writeUInt32BE(bytes.length);
  crc.writeUInt32BE(crc32(Buffer.concat([type, bytes])));
  return Buffer.concat([length, type, bytes, crc]);
}
function png(color = 0) {
  const header = Buffer.alloc(13); header.writeUInt32BE(1, 0); header.writeUInt32BE(1, 4);
  header[8] = 8; header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.from([0, color & 255, (color >>> 8) & 255, 64, 255]))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
async function temp(t, label) {
  const dir = await mkdtemp(path.join(os.tmpdir(), `zg-extra-${label}-`));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
async function serviceFixture(t, label) {
  const dataDir = await temp(t, label), service = await createService({ dataDir, staticDir: root });
  let closed = false;
  const close = async () => { if (!closed) { closed = true; await service.close(); } };
  t.after(close);
  return { dataDir, service, close };
}

test('header-only PNG cannot become an imported and persisted map asset', async t => {
  const dir = await temp(t, 'image'), store = new AssetStore(dir); await store.initialize();
  const broken = Buffer.alloc(24);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(broken);
  broken.writeUInt32BE(800, 16); broken.writeUInt32BE(600, 20);
  await assert.rejects(() => store.import(broken, 'broken.png'));
  assert.equal(store.assets.size, 0);
});

test('parallel asset uploads persist every registry entry across restart', async t => {
  const dir = await temp(t, 'parallel-assets'), store = new AssetStore(dir); await store.initialize();
  const imported = await Promise.all(Array.from({ length: 40 }, (_, i) => store.import(png(i), `color-${i}.png`)));
  assert.equal(store.assets.size, 40);
  const saved = JSON.parse(await readFile(path.join(dir, 'index.json'), 'utf8'));
  assert.deepEqual(saved.map(a => a.id).sort(), imported.map(a => a.id).sort());
  const restored = new AssetStore(dir); await restored.initialize();
  assert.equal(restored.assets.size, 40);
  for (const asset of imported) restored.verify(asset);
});

test('explicit missing CLI connection never falls through to another running app', async t => {
  const { dataDir, service } = await serviceFixture(t, 'cli-connection');
  const missing = path.join(dataDir, 'missing-connection.json');
  await assert.rejects(() => run(process.execPath, [
    'scripts/battlemap.mjs', 'status', '--connection', missing,
  ], { cwd: root, env: { ...process.env, ZARGOTA_BATTLEMAP_CONNECTION: service.connectionFile } }), error => {
    assert.notEqual(error.code, 0);
    assert.ok(error.stderr, 'CLI should explain why its selected connection could not be opened');
    return true;
  });
});

test('restore detects missing artwork instead of accepting metadata-only state', async t => {
  const { dataDir, service, close } = await serviceFixture(t, 'missing-art');
  const asset = await service.assets.import(png(1), 'map.png');
  await service.execute([{ type: 'map.set', asset }]);
  await close();
  await unlink(path.join(dataDir, 'media', asset.id));
  let restored;
  try {
    await assert.rejects(async () => { restored = await createService({ dataDir, staticDir: root }); });
  } finally { if (restored) await restored.close(); }
  const autosave = JSON.parse(await readFile(path.join(dataDir, 'autosave.json'), 'utf8'));
  assert.equal(autosave.asset.id, asset.id, 'failed startup must preserve the user autosave');
});

test('restore detects changed artwork bytes under a stable content hash', async t => {
  const { dataDir, service, close } = await serviceFixture(t, 'changed-art');
  const asset = await service.assets.import(png(2), 'map.png');
  await service.execute([{ type: 'map.set', asset }]);
  await close();
  await writeFile(path.join(dataDir, 'media', asset.id), png(3));
  let restored;
  try {
    await assert.rejects(async () => { restored = await createService({ dataDir, staticDir: root }); });
  } finally { if (restored) await restored.close(); }
});

test('a delayed HTTP snapshot cannot overwrite newer SSE state at the same project revision', async () => {
  const savedGlobals = { fetch: globalThis.fetch, location: globalThis.location, EventSource: globalThis.EventSource };
  let source, releaseRead, calls = 0, api;
  const epoch = Date.now();
  const state = sequence => ({
    sequence, epoch, project: { id: 'scene', revision: 1 },
    presentation: { project: null, blackout: sequence === 2 }, preview: null,
  });
  try {
    globalThis.location = { hash: '#token=local-test-token' };
    globalThis.EventSource = class { constructor() { source = this; } close() {} };
    globalThis.fetch = async () => {
      calls++;
      if (calls === 1) return { ok: true, json: async () => state(0) };
      return new Promise(resolve => { releaseRead = () => resolve({ ok: true, json: async () => state(1) }); });
    };
    api = await connect();
    const seen = []; api.onChange(snapshot => seen.push(snapshot.sequence));
    const delayed = api.read(); await Promise.resolve();
    source.onmessage({ data: JSON.stringify(state(2)) });
    releaseRead(); await delayed;
    assert.deepEqual(seen, [2], 'older same-revision HTTP data must not hide newer presentation/preview state');
  } finally {
    api?.dispose();
    for (const [key, value] of Object.entries(savedGlobals)) {
      if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
    }
  }
});

test('cancelled visible AI preview cannot later be applied by its old identifier', async t => {
  const { service } = await serviceFixture(t, 'cancel');
  const preview = service.preview({ expectedRevision: 0, commands: [{ type: 'project.rename', name: 'Море', nameUk: 'Море' }] });
  const response = await fetch(`${service.baseUrl}/api/cancel-preview`, {
    method: 'POST', headers: { Authorization: `Bearer ${service.token}`, 'Content-Type': 'application/json' }, body: '{}',
  });
  assert.equal(response.status, 200);
  assert.equal(service.read().preview, null);
  await assert.rejects(() => service.apply({ previewId: preview.previewId, expectedRevision: 0, requestId: 'cancelled-proposal' }));
  assert.equal(service.read().project.revision, 0);
});
