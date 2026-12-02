import test from 'node:test';
import assert from 'node:assert/strict';
import { floodSelection } from '../src/color-fill.mjs';

function bitmap(rows, colors) {
  return Uint8ClampedArray.from(rows.flatMap(row => [...row].flatMap(key => colors[key])));
}
const colors = { p:[158,38,213,255], q:[164,44,221,255], h:[158,38,213,80],
  z:[158,38,213,0], x:[24,184,53,255] };

test('color fills retain opacity, stay in one component, and accept an atypical river palette', () => {
  const rows = ['pxxxp','phxxp','xpxqx','xxqxx'];
  const pixels = bitmap(rows, colors), original = pixels.slice();
  const mask = floodSelection(pixels,5,4,[0,0],0);
  assert.deepEqual([...mask],[255,0,0,0,0, 255,80,0,0,0, 0,255,0,0,0, 0,0,0,0,0]);
  assert.deepEqual(pixels,original);
  assert.equal(floodSelection(bitmap(['pq'],colors),2,1,[0,0],0)[1],0);
  assert.equal(floodSelection(bitmap(['pq'],colors),2,1,[0,0],.24)[1],255);
  assert.equal(floodSelection(pixels,5,4,[0,0],.24)[17],0,'diagonal contact alone is insufficient');
});

test('transparent cells stop propagation and an invisible seed produces an empty mask', () => {
  const pixels = bitmap(['phzpp'],colors);
  assert.deepEqual([...floodSelection(pixels,5,1,[0,1],1)],[255,80,0,0,0]);
  assert.deepEqual([...floodSelection(pixels,5,1,[.45,0],1)],[0,0,0,0,0]);
  assert.deepEqual([...floodSelection(bitmap(['p','z','h'],colors),1,3,[1,1],0)],[0,0,80]);
  assert.deepEqual([...floodSelection(bitmap(['xp','px'],colors),2,2,[1,0],0)],[0,255,0,0]);
});

test('tolerance stays relative to the original seed throughout a gradual gradient', () => {
  const pixels = Uint8ClampedArray.from(Array.from({length:256},(_,i)=>[i,i,i,255]).flat());
  let previousSize = 0;
  for (const tolerance of [.1,.35,.7,1]) {
    const mask = floodSelection(pixels,256,1,[0,0],tolerance);
    const size = mask.filter(Boolean).length;
    assert.ok(size > previousSize && size < 200);
    assert.equal(mask[size-1],255); assert.equal(mask[size],0);
    previousSize = size;
  }
});

test('a full-size flat selection fits the bounded working raster', () => {
  const size = 640, pixels = new Uint8ClampedArray(4 * size * size).fill(255);
  const mask = floodSelection(pixels,size,size,[1,1],0);
  assert.equal(mask.length,size*size); assert.ok(mask.every(v=>v===255));
});
