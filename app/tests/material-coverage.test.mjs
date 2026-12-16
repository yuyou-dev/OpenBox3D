import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createCanvas, Image, loadImage } from '@napi-rs/canvas';
import { transformWithEsbuild } from 'vite';
import React from 'react';
import sharp from 'sharp';
import { importImageBytes } from '../server/agent-client.mjs';
import { createDesign, editDesign } from '../src/agent/design.js';
import { artworkCoverage, imageCoverageOf, transparentArtworkMode } from '../src/design/artwork.js';
import { drawLayer, layerNameOf } from '../src/design/layers.js';
import { layerDomId } from '../src/design/identity.js';
import { embDirOf } from '../src/design/emboss.js';
import { finishPatch, FINISHES } from '../src/materials/catalog.js';
import { materialEditPatch, inspectMaterials } from '../src/materials/library.js';
import { DEFAULT_MATERIAL } from '../src/materials/parameters.js';
import { bakeRelief } from '../src/materials/reliefBake.js';
import { makeProject, projectStateOf } from '../src/projects/projects.js';
import { t, finishLabel, setLanguage } from '../src/ui/language.js';

globalThis.location = { search: '' };
const { store } = await import('../src/state/store.js');
globalThis.Image = Image;
globalThis.document = { createElement: () => createCanvas(1, 1) };

const target = { scope: 'layers', layerIds: [1] };
const foil = { category: 'foil', mode: 'replace', target };
const emboss = { category: 'emboss', mode: 'overlay', target, direction: 'up',
  parameters: { embDepth: .48, embEdgeWidth3d: .34, embHeightSource3d: 'outline' } };
const image = { kind: 'image', x: 50, y: 20, w: 4, h: 4 };
const gold = '#cf972b', rose = '#d4005a';
function png(color) {
  const c = createCanvas(32, 32), ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(4, 4, 24, 24);
  return c.toBuffer('image/png');
}
const dataUrl = bytes => 'data:image/png;base64,' + bytes.toString('base64');
const agent = { request: async (_, { body }) => ({ asset: { url: dataUrl(body) } }) };
const modes = layers => layers.map(l => l.maskMode);
function peak(layer) {
  const field = bakeRelief({ layers: [layer], W: 32, H: 32, S: 8, ox: layer.x, oy: layer.y, panels: [],
    defaults: DEFAULT_MATERIAL, paperCanvas: createCanvas(32, 32), paperStrength: 0 });
  return Math.max(...field.heights);
}

test('透明底的彩色或全深色前景首次应用采用 alpha，不猜混合灰阶或半透明边缘', () => {
  const clear = [255, 0, 255, 0], black = [0, 0, 0, 255], white = [255, 255, 255, 255];
  for (const rgba of [undefined, [...black, ...white], [...white, ...black], [...clear, ...white, ...black],
    clear, black, [...clear, ...white], [...clear, ...black, 65, 65, 65, 255], [...clear, 200, 200, 200, 255],
    [...clear, 100, 112, 100, 255], [...clear, 255, 0, 0, 127], [...white, 255, 0, 0, 255]]) {
    assert.equal(transparentArtworkMode(rgba), undefined);
  }
  assert.equal(transparentArtworkMode([100, 113, 100, 255, ...clear]), 'alpha');
  assert.equal(transparentArtworkMode([...clear, ...black]), 'alpha');
  assert.equal(transparentArtworkMode([64, 64, 64, 255, ...black, ...clear, 255, 255, 255, 64]), 'alpha');
});

test('按同一像素计算亮度与 alpha 的乘积，再合成 opacity，缓存按裁片与模式区分', async () => {
  const data = Uint8Array.of(255,255,255,0, 212,0,90,255, 255,255,255,128);
  const original = data.slice();
  const stats = artworkCoverage(data, 'luminance-alpha', .5);
  assert.equal(stats.hasTransparentBackground, true);
  assert.equal(stats.maxAlpha, 255);
  assert.equal(stats.opaquePixels, 1);
  assert.equal(stats.attenuatedPixels, 1);
  assert.equal(stats.attenuatedColorPixels, 1);
  assert.equal(stats.maxMaskCoverage, 128);
  assert.equal(stats.maxCoverage, 64);
  assert.equal(stats.fullPixels, 0);
  assert.equal(artworkCoverage(data, 'alpha').fullPixels, 1);
  assert.equal(artworkCoverage(data, 'inverse-luminance-alpha').maxCoverage, 181);
  assert.deepEqual(data, original);
  const layer = { img: await loadImage(png('#000')) };
  assert.equal(finishPatch({layers:[{...image, ...layer, id:1}]}, 1, 'foil').layers[0].maskMode, 'alpha');
  const black = imageCoverageOf(layer);
  assert.equal(black.maxCoverage, 0);
  assert.equal(imageCoverageOf({...layer}), black);
  assert.equal(imageCoverageOf({...layer, crop:[0,0,1,.125]}).maxAlpha, 0);
  assert.equal(imageCoverageOf({...layer, maskMode:'alpha'}).fullPixels, 24 * 24);
  assert.equal(imageCoverageOf({...layer, maskMode:'alpha', opacity:.5}).maxCoverage, 128);
});

test('requireAlpha 导入、烫金替换和击凸跟随同一原稿，换图、撤销重做与重开后仍达到目标高度', async () => {
  const { layerImage } = await importImageBytes(agent, png(gold), { requireAlpha: true });
  assert.equal(layerImage.maskMode, 'alpha');
  const doc = createDesign({ name: '透明图稿', tpl: 'ste', layers: [{ ...image, ...layerImage }], materials: [foil, emboss] });
  const changed = editDesign(doc, { updates: [{ id: 1, patch: { imgSrc: dataUrl(png(rose)), x: 55 } }] });
  function verify(layers, color) {
    assert.deepEqual(modes(layers), ['alpha', 'alpha']);
    assert.deepEqual(layers[1].finishLink, { sourceLayerId: 1, mode: 'artwork' });
    assert.equal(layers[0].finish, 'foil');
    assert.equal(layers[1].imgSrc, dataUrl(png(color)));
    assert.equal(layers[1].x, layers[0].x);
    assert.ok(Math.abs(peak(layers[1]) - .48) < 1e-6);
  }
  store.reset(await projectStateOf(doc));
  verify(store.get().layers, gold);
  store.acceptAgent(await projectStateOf(changed));
  verify(store.get().layers, rose);
  store.undo();
  verify(store.get().layers, gold);
  store.redo();
  const saved = JSON.parse(JSON.stringify(makeProject(store.get(), doc.meta)));
  verify((await projectStateOf(saved)).layers, rose);
});

test('黑底白图转换仍写 alpha，未声明的导入维持原样，显式亮度优先', async () => {
  const bw = await sharp(Buffer.from([0, 255]), { raw: { width: 2, height: 1, channels: 1 } }).png().toBuffer();
  await assert.rejects(importImageBytes(agent, bw, { requireAlpha: true }), /完全不透明/);
  const mask = await importImageBytes(agent, bw, { mode: 'white-on-black-mask' });
  assert.equal(mask.layerImage.maskMode, 'alpha');
  const plain = await importImageBytes(agent, png(rose));
  assert.ok(!('maskMode' in plain.layerImage));
  const { layerImage } = await importImageBytes(agent, png(rose), { requireAlpha: true });
  const source = { ...image, ...layerImage, maskMode: 'luminance-alpha' };
  const doc = createDesign({ name: '亮度', tpl: 'ste', layers: [source], materials: [foil, emboss] });
  assert.deepEqual(modes(doc.design.layers), ['luminance-alpha', 'luminance-alpha']);
});

test('图层工艺、添加一道和材质库均只在首次应用时写原稿，检测范围限于裁片', async () => {
  const source = { ...image, id: 1, finish: 'none', img: await loadImage(png(rose)) };
  const state = { layers: [source], seq: 2 };
  const direct = finishPatch(state, 1, 'foil');
  assert.equal(direct.layers[0].maskMode, 'alpha');
  assert.equal(materialEditPatch(state, foil).layers[0].maskMode, 'alpha');
  const effect = materialEditPatch(state, emboss);
  assert.deepEqual(modes(effect.layers), ['alpha', 'alpha']);
  assert.ok(Math.abs(peak(effect.layers[1]) - .48) < 1e-6);
  assert.ok(!('maskMode' in source));
  for (const patch of [{ img: undefined }, { crop: [.125, .125, .75, .75] }, { crop: [0, 0, 1, .125] }, { finish: 'foil' }]) {
    const s = { layers: [{ ...source, ...patch }] };
    assert.ok(!('maskMode' in finishPatch(s, 1, 'uv').layers[0]));
    assert.ok(materialEditPatch(s, emboss).layers.every(l => !('maskMode' in l)));
  }
  const inverse = { layers: [{ ...source, maskMode: 'inverse-luminance-alpha' }] };
  assert.deepEqual(modes(materialEditPatch(inverse, emboss).layers), ['inverse-luminance-alpha', 'inverse-luminance-alpha']);
  const legacy = { layers: [source, { ...source, id: 2, finish: 'emboss', finishLink: { mode: 'artwork', sourceLayerId: 1 } }] };
  for (const patch of [finishPatch(legacy, 1, 'foil'), materialEditPatch(legacy, emboss), materialEditPatch(legacy, { ...foil, mode: 'overlay' })]) {
    assert.ok(patch.layers.every(l => !('maskMode' in l)), '不可通过源图层改写旧关联版');
  }
});

test('独立遮罩和灰度高度不触发原稿写入，源的手动修改也不覆盖它们', async () => {
  const source = { ...image, id: 1, img: await loadImage(png(gold)) };
  const coverageImage = { imgSrc: dataUrl(png('#808080')), imgW: 32, imgH: 32, maskMode: 'luminance-alpha' };
  store.reset({ layers: [source], seq: 2 });
  store.set(s => materialEditPatch(s, { ...foil, mode: 'overlay', coverageImage }));
  store.set(s => materialEditPatch(s, { ...emboss, parameters: { embHeightSource3d: 'luminance' } }));
  assert.deepEqual(modes(store.get().layers), [undefined, 'luminance-alpha', 'alpha']);
  store.set(s => ({ layers: s.layers.map(l => l.id === 1 ? { ...l, x: 51, maskMode: 'inverse-luminance-alpha' } : l) }));
  assert.deepEqual(modes(store.get().layers), ['inverse-luminance-alpha', 'luminance-alpha', 'alpha']);
  assert.equal(store.get().layers[1].imgSrc, coverageImage.imgSrc);
  assert.ok(store.get().layers.every(l => l.x === 51));
});

test('旧独立灰度版和旧彩色关联版打开、重存均不补模式，预览覆盖逐字节保持亮度', async () => {
  const doc = createDesign({ name: '旧版', tpl: 'ste',
    layers: [{ ...image, imgSrc: dataUrl(png('#808080')), finish: 'foil' }, { ...image, imgSrc: dataUrl(png(rose)) }],
    materials: [{ ...emboss, target: { scope: 'layers', layerIds: [2] } }] });
  const original = structuredClone(doc.design.layers);
  const opened = await projectStateOf(doc);
  const saved = JSON.parse(JSON.stringify(makeProject(opened, doc.meta)));
  for (const project of [doc, saved]) {
    const { layers } = await projectStateOf(project);
    assert.deepEqual(project.design.layers, original);
    assert.ok(layers.every(l => !('maskMode' in l)));
    for (const [layer, value] of [[layers[0], 128], [layers[2], 74]]) {
      const ctx = createCanvas(32, 32).getContext('2d');
      drawLayer(ctx, { ...layer, x: 0, y: 0 }, 8, '#fff');
      const preview = ctx.getImageData(0, 0, 32, 32).data.filter((_, i) => i % 4 === 3);
      const expected = Buffer.alloc(32 * 32);
      for (let y = 4; y < 28; y++) expected.fill(value, y * 32 + 4, y * 32 + 28);
      assert.deepEqual(Buffer.from(preview), expected);
    }
    assert.ok(peak(layers[2]) < .01);
  }
});

test('排版检查报告采用实际的默认 alpha 和显式亮度模式', () => {
  const layers = [undefined, 'inverse-luminance-alpha', 'luminance-alpha'].map((maskMode, id) => ({ kind: 'layout', finish: 'foil', id, maskMode }));
  assert.deepEqual(inspectMaterials({ layers }).layers.map(l => l.coverageMode), ['alpha', 'inverse-luminance-alpha', 'luminance-alpha']);
});

test('添加一道后从关联版返回原稿，双语选择器可切换显式模式和清除字段', async context => {
  // 在 Node 执行组件事件，不启动浏览器。
  const src = await readFile(new URL('../src/ui/FinishGroup.jsx', import.meta.url), 'utf8');
  const { code } = await transformWithEsbuild(src.replace(/^import .*$/gm, '').replaceAll('export function', 'function'), 'FinishGroup.jsx', { jsx: 'transform', sourcemap: false });
  const scope = { React, useState: value => [value], selectSt: {}, store, t, finishLabel, layerNameOf, layerDomId, embDirOf, FINISHES, materialEditPatch };
  const group = Function(...Object.keys(scope), code + ';return FinishGroup;')(...Object.values(scope));
  const nodes = el => React.isValidElement(el) ? [el, ...React.Children.toArray(el.props.children).flatMap(nodes)] : [];
  function controls() {
    const s = store.get();
    return nodes(group({ s, layer: s.layers.find(l => l.id === s.sel) }));
  }
  const select = () => controls().find(el => el.props['aria-label'] === t('工艺覆盖', 'Finish coverage')).props;
  const click = label => controls().find(el => el.type === 'button' && el.props.children === label).props.onClick();
  store.reset({ layers: [{ ...image, id: 1, finish: 'none', img: await loadImage(png(gold)) }], sel: 1, seq: 2 });
  click('添加一道 · 击凸');
  assert.equal(select().value, 'alpha');
  assert.equal(select().disabled, true);
  click('编辑原稿');
  setLanguage('en');
  context.after(() => setLanguage('zh'));
  assert.equal(select().disabled, false);
  for (const value of ['inverse-luminance-alpha', 'luminance-alpha', 'alpha', '']) {
    select().onChange({ target: { value } });
    assert.equal(select().value, value);
    assert.ok(store.get().layers.every(l => value ? l.maskMode === value : !('maskMode' in l)));
  }
  store.undo();
  assert.deepEqual(modes(store.get().layers), ['alpha', 'alpha']);
});
