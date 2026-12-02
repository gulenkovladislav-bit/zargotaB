import test from 'node:test';
import assert from 'node:assert/strict';
import {flowGuidePixels} from '../src/flow-guide.mjs';

const width = 256, height = 192;
function field(points, strength = 1) {
  return flowGuidePixels({points:points.map(([x,y])=>[(x+.5)/width,(y+.5)/height]),strength},width,height);
}
function vector(result,x,y) {
  const i=4*((y-result.y)*result.width+x-result.x);
  return [result.pixels[i]/127.5-1, result.pixels[i+1]/127.5-1, result.pixels[i+3]/255];
}

test('nearby arms of a switchback retain opposite currents', () => {
  const result=field([[23,74],[215,74],[215,88],[23,88]]);
  assert.ok(vector(result,94,76)[0]>.99);
  assert.ok(vector(result,94,85)[0]<-.99);
  assert.ok(vector(result,215,81)[1]>.99);
  assert.equal(vector(result,94,76)[2],1);
});

test('a corner turns at the guide vertex and is independent of input event spacing', () => {
  const sparse=field([[60,110],[130,110],[130,40]]);
  const dense=field([[60,110],[80,110],[100,110],[120,110],[130,110],[130,107],[130,106],[130,103],[130,95],[130,70],[130,40]]);
  const inbound=vector(sparse,123,110), corner=vector(sparse,130,110), outbound=vector(sparse,130,103);
  assert.ok(inbound[0]>.99 && Math.abs(inbound[1])<.01);
  assert.ok(corner[0]>.68 && corner[0]<.73 && corner[1]<-.68 && corner[1]>-.73);
  assert.ok(outbound[1]<-.99 && Math.abs(outbound[0])<.01);
  assert.deepEqual(dense.pixels,sparse.pixels);
});

test('guides keep their authored strength, feather and exclusions', () => {
  const result=field([[20,90],[120,90]],.65);
  const inside=vector(result,78,90)[2], edge=vector(result,78,108)[2];
  assert.ok(Math.abs(inside-.65)<.003);
  assert.ok(edge>0 && edge<inside);
  assert.equal(flowGuidePixels({points:[],kind:'shore'},width,height),null);
  assert.equal(flowGuidePixels({points:[],strength:0},width,height),null);
});
