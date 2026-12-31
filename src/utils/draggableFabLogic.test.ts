import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampFabCoords,
  computeFabBounds,
  coordsToRatio,
  getDefaultFabCoords,
  hasExceededDragThreshold,
  ratioToCoords,
} from './draggableFabLogic';

test('draggableFabLogic: clamps button strictly inside header and bottom-bar safe bounds', () => {
  const bounds = computeFabBounds(390, 844);
  assert.equal(bounds.minX, 12);
  assert.equal(bounds.maxX, 390 - 56 - 12);
  assert.equal(bounds.minY, 72);
  assert.equal(bounds.maxY, 844 - 56 - 80);

  assert.deepEqual(clampFabCoords({ x: -100, y: 0 }, 390, 844), { x: 12, y: 72 });
  assert.deepEqual(clampFabCoords({ x: 999, y: 999 }, 390, 844), {
    x: bounds.maxX,
    y: bounds.maxY,
  });
});

test('draggableFabLogic: round-trips normalized ratios cleanly across different viewports', () => {
  const start = getDefaultFabCoords(390, 844);
  const ratio = coordsToRatio(start, 390, 844);
  assert.ok(ratio.rx >= 0 && ratio.rx <= 1);
  assert.ok(ratio.ry >= 0 && ratio.ry <= 1);

  const leftTop = ratioToCoords({ rx: 0, ry: 0 }, 430, 932);
  assert.deepEqual(leftTop, { x: 12, y: 72 });

  const rightBottom = ratioToCoords({ rx: 1, ry: 1 }, 430, 932);
  assert.deepEqual(rightBottom, { x: 430 - 56 - 12, y: 932 - 56 - 80 });
});

test('draggableFabLogic: distinguishes tap from drag using threshold', () => {
  assert.equal(hasExceededDragThreshold(100, 100, 103, 103), false);
  assert.equal(hasExceededDragThreshold(100, 100, 106, 100), true);
  assert.equal(hasExceededDragThreshold(100, 100, 100, 110), true);
});
