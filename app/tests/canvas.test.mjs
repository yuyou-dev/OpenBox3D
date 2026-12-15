import test from 'node:test';
import assert from 'node:assert/strict';
import { snapAxis, snapGuideLines, zoomAt } from '../src/design/canvas.js';

test('吸附只取最近线，先遇到的较远候选不会让图层偏离辅助线', () => {
  for (const guides of [[15, 23, 29], [29, 23, 15]]) {
    assert.deepEqual(snapAxis(10, 20, guides, 6), { offset: -1, guide: 29 });
  }
  assert.deepEqual(snapAxis(-11, 20, [0], 6), { offset: 1, guide: 0 });
  assert.deepEqual(snapAxis(10, 20, [4], 6), { offset: 0, guide: null });
});

test('宽刀版和窄高刀版的吸附线分别取水平与垂直边界，保留零坐标', () => {
  assert.deepEqual(snapGuideLines([-14, -35, 342.25, 126.9], { h: 30.225 }), [
    { x1: -29, y1: 30.225, x2: 357.25, y2: 30.225 },
  ]);
  assert.deepEqual(snapGuideLines([-14, -30, 132, 259.4], { v: 0, h: 0 }), [
    { x1: 0, y1: -45, x2: 0, y2: 274.4 },
    { x1: -29, y1: 0, x2: 147, y2: 0 },
  ]);
  assert.deepEqual(snapGuideLines([0, 0, 100, 100], { v: null, h: null }), []);
});

test('按钮与滚轮缩放均保持锚点，达到上下限时使用实际倍率', () => {
  const view = { k: 2, tx: -50, ty: 80 };
  for (const [factor, scale] of [[1.25, 2.5], [.8, 1.6], [100, 40], [.001, .05]]) {
    const { k, tx, ty } = zoomAt(view, factor, 350, 240);
    assert.equal(k, scale);
    assert.equal((350 - tx) / k, 200);
    assert.equal((240 - ty) / k, 80);
  }
});
