import test from 'node:test';
import assert from 'node:assert/strict';
import { paperSurface } from '../vendor/card-optics/1.0.0/paper-surface.mjs';
import { paperFiberSurface, fiberFilteredRoughness } from '../src/render3d/paperFiberSurface.js';
import { createCanvas } from '@napi-rs/canvas';
import { bakeAtlas } from '../src/render3d/bake.js';
import { DEFAULT_MATERIAL } from '../src/materials/parameters.js';

test('纸纤维采样保留物理波段与原抗混叠，不生成低清替代粗纹', () => {
  for (const [scale, sampling] of [[11, 4096 / 626], [11, 16], [3, 16]]) {
    const source = paperSurface('open', scale, sampling), current = paperFiberSurface('open', scale, sampling, .85);
    for (let i = 0; i < 32; i++) assert.equal(current.height(i * .37, i * .71), source(i * .37, i * .71));
    assert.ok(current.diagnostics.unresolvedSlopeVariance > 0);
    assert.ok(current.diagnostics.resolvedFraction < 1);
  }
});

test('真实B采样提高恢复法线能量；A细尺度未解析必须显式报告', () => {
  const low = paperFiberSurface('open', 11, 4096 / 626, .85).diagnostics;
  const high = paperFiberSurface('open', 11, 16, .85).diagnostics;
  assert.equal(low.totalSlopeVariance, high.totalSlopeVariance);
  assert.ok(high.resolvedSlopeVariance > low.resolvedSlopeVariance * 20);
  assert.ok(high.unresolvedSlopeVariance < low.unresolvedSlopeVariance);
  assert.ok(paperFiberSurface('open', 3, 16, .65).diagnostics.resolvedFraction < .001);
});

test('丢失斜率只增加粗糙度，零强度不改材质', () => {
  const zero = paperFiberSurface('open', 11, 6.54, 0).diagnostics;
  assert.equal(zero.unresolvedSlopeVariance, 0);
  assert.equal(fiberFilteredRoughness(.5, zero.unresolvedSlopeVariance), .5);
  assert.ok(fiberFilteredRoughness(.31, .0027) > .31);
  assert.equal(fiberFilteredRoughness(1, .02), 1);
});

function withBake(fn) {
  const previous = globalThis.document;
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  const bake = (parameters = {}, extra = {}) => bakeAtlas({
    layers: [{ id: 1, kind: 'shape', x: 2, y: 2, w: 6, h: 6, visible: true, finish: 'foil', scope: 'sheet', opacity: 1 }],
    panels: [], sbb: [0, 0, 10, 10], paperId: 'cotton-art', filmId: 'none', grainScale: 3, grainStrength: 1,
    pixelsPerMm: 8, foilRoughness: .15, iridescence: 0, holoStrength: .9,
    materialParameters: { ...DEFAULT_MATERIAL, surfaceRoughness: .8, paperOptics3d: 'fiber', ...parameters }, ...extra
  });
  try { fn(bake); } finally { globalThis.document = previous; }
}
const value = (b, x, y) => b.roughC.getContext('2d').getImageData(Math.round((x + 2) * b.S), Math.round((y + 2) * b.S), 1, 1).data[0] / 255;

test('fiber将全局相对粗糙度转为绝对通道，零强度保留最终基线且legacy不变', () => withBake(bake => {
  const fiber = bake({}, { grainStrength: 0 }), legacy = bake({ paperOptics3d: 'legacy' }, { grainStrength: 0 });
  assert.equal(fiber.localMaterials, true);
  assert.equal(legacy.localMaterials, false);
  assert.equal(legacy.fiberSampling, undefined);
  for (const [x, y] of [[5, 5], [9, 9]]) assert.ok(Math.abs(value(fiber, x, y) - value(legacy, x, y) * .8) <= 1 / 255);
  assert.equal(fiber.fiberSampling.unresolvedSlopeVariance, 0);
  for (const key of ['colorC', 'metalC', 'maskFoil', 'dispC']) assert.deepEqual(fiber[key].toBuffer('image/png'), legacy[key].toBuffer('image/png'));
}));

test('箔底材透出同步衰减未解析方差，零透出不增加箔粗糙度', () => withBake(bake => {
  const zero = bake({ foilSubstrate3d: 0 }), retained = bake({ foilSubstrate3d: 1 });
  const noFiber = bake({ foilSubstrate3d: 0 }, { grainStrength: 0 });
  assert.equal(value(zero, 5, 5), value(noFiber, 5, 5));
  assert.ok(value(retained, 5, 5) > value(zero, 5, 5) + .05);
  for (const key of ['colorC', 'metalC', 'maskFoil', 'dispC']) assert.deepEqual(zero[key].toBuffer('image/png'), retained[key].toBuffer('image/png'));
}));
