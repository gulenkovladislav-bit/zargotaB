import test from 'node:test';
import assert from 'node:assert/strict';
import { computeViewTransform, imageToScreenPoint, screenToImagePoint, calibratedGrid, computeBackingSize, maskHasContent } from '../src/renderer.mjs';
import { orderedMarks, maskSize } from '../src/masks.mjs';

test('brush coordinates round-trip through every rotation and extreme aspect ratio', () => {
  for (const [iw, ih] of [[4096, 2160], [1024, 4096], [2048, 2048]]) {
    for (const rotation of [0, 90, 180, 270]) {
      for (const zoom of [0.05, 1, 3, 20]) {
        const transform = computeViewTransform(iw, ih, 1370, 770, { rotation, zoom, panX: 0.21, panY: -0.37 });
        for (const [x, y] of [[0, 0], [1, 1], [0.17, 0.83], [0.5, 0.5], [-0.1, 1.2]]) {
          const screen = imageToScreenPoint(transform, x, y);
          const source = screenToImagePoint(transform, screen.x, screen.y);
          assert.ok(Math.abs(source.x - x) < 1e-10);
          assert.ok(Math.abs(source.y - y) < 1e-10);
        }
      }
    }
  }
});

test('portrait maps rotated 90 degrees use their rotated contain bounds', () => {
  const transform = computeViewTransform(1000, 2000, 1200, 600, { rotation: 90, zoom: 1 });
  assert.equal(transform.scale, 0.6);
  const topLeft = imageToScreenPoint(transform, 0, 0);
  assert.ok(Math.abs(topLeft.x - 1200) < 1e-10);
  assert.ok(Math.abs(topLeft.y) < 1e-10);
});

test('grid calibration scales to editor preview and remains independent of map zoom', () => {
  const grid = { referenceWidth: 1920, cellMm: 25.4, pixelsPerMm: 3.2, offsetX: 40, offsetY: -20 };
  const output = calibratedGrid(grid, 1920), preview = calibratedGrid(grid, 960);
  assert.equal(output.spacing, 81.28);
  assert.equal(preview.spacing, output.spacing / 2);
  assert.equal(preview.offsetX, 20);
  assert.equal(preview.offsetY, -10);
});

test('mask operations preserve mixed polygon/brush add and erase chronology', () => {
  const mask = { strokes: [{ order: 2, mode: 'erase' }, { order: 4, mode: 'add' }], polygons: [{ order: 1, mode: 'add' }, { order: 3, mode: 'erase' }] };
  assert.deepEqual(orderedMarks(mask).map(({ mark }) => mark.order), [1, 2, 3, 4]);
  assert.equal(mask.strokes[0].order, 2, 'sorting never mutates the model');
});

test('mask raster bounds retain map aspect and never exceed the budget', () => {
  assert.deepEqual(maskSize(4096, 2048), { width: 1536, height: 768 });
  assert.deepEqual(maskSize(1024, 4096), { width: 384, height: 1536 });
  assert.deepEqual(maskSize(700, 400), { width: 700, height: 400 });
});

test('render backing remains bounded even for an oversized high-DPI display', () => {
  assert.deepEqual(computeBackingSize(16384, 8192, 2), { dpr: 0.25, width: 4096, height: 2048 });
  assert.deepEqual(computeBackingSize(1366, 768, 2), { dpr: 2, width: 2732, height: 1536 });
});

test('empty and erase-only layers do not require animation rendering', () => {
  assert.equal(maskHasContent({ strokes: [], polygons: [], raster: null }), false);
  assert.equal(maskHasContent({ strokes: [{ mode: 'erase', points: [[0.5, 0.5]] }], polygons: [] }), false);
  assert.equal(maskHasContent({ strokes: [{ mode: 'add', points: [[0.5, 0.5]] }], polygons: [] }), true);
  assert.equal(maskHasContent({ raster: { id: 'mask' } }), true);
});
