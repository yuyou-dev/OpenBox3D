import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { bakeAtlas } from '../src/render3d/bake.js';
import { bakeRelief } from '../src/materials/reliefBake.js';
import { reliefFromCoverage, normalsFromMillimeters } from '../src/materials/relief.js';
import { DEFAULT_MATERIAL } from '../src/materials/parameters.js';
import { drawLayer } from '../src/design/layers.js';
import { clipPtsOf } from '../src/design/containers.js';

const oldDocument = globalThis.document;
test.before(() => { globalThis.document = { createElement: () => createCanvas(1, 1) }; });
test.after(() => { globalThis.document = oldDocument; });
const layer = (id, finish, parameters, extra = {}) => ({ id, kind: 'shape', x: 2, y: 2, w: 8, h: 8, visible: true, scope: 'sheet', finish,
  ...(parameters ? { finishMaterial: { schemaVersion: 1, parameters } } : {}), ...extra });
const argsOf = layers => ({ layers, panels: [], sbb: [0, 0, 32, 20], paperId: 'coated-white', filmId: 'none', paperTint: '#ffffff', grainStrength: 0, embDepth: .3,
  materialParameters: { ...DEFAULT_MATERIAL, foilColor3d: '#ff0000', holoColor3d: '#00ff00', holoRainbow3d: 0, foilRoughness3d: .2 } });
const pixel = (b, key, x = 5, y = 5) => [...b[key].getContext('2d').getImageData((x + 2) * b.S, (y + 2) * b.S, 1, 1).data];
const rgb = b => pixel(b, 'colorC').slice(0, 3);
const sameValues = (actual, expected, label) => {
  assert.equal(actual.length, expected.length);
  const mismatch = actual.findIndex((value, i) => value !== expected[i]);
  assert.equal(mismatch, -1, `${label}: first different sample ${mismatch}`);
};
const reliefArgs = (layers, W = 256, H = 224) => {
  const paperCanvas = createCanvas(W, H), g = paperCanvas.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
  return { layers, panels: [], W, H, S: 8, ox: -2, oy: -2, paperCanvas, paperStrength: 0,
    defaults: { embModel3d: 'heightfield', embDepth: .4, embEdgeWidth3d: .6, embHeightSource3d: 'outline', embPolish3d: .3 } };
};
// 数值 oracle 使用完整图集的实际 drawLayer 光栅，不复制 ROI 实现或旧 baker。
function fullAtlasHeights(args) {
  const { W, H, S, ox, oy, panels } = args, heights = new Float32Array(W * H);
  const raster = (l, fill) => {
    const canvas = createCanvas(W, H), g = canvas.getContext('2d'); g.translate(-ox * S, -oy * S);
    drawLayer(g, l, S, fill, clipPtsOf(panels, l)); return g.getImageData(0, 0, W, H).data;
  };
  for (const l of args.layers) {
    const p = { ...args.defaults, ...l.finishMaterial?.parameters }, rgba = raster(l, '#fff');
    const coverage = Float32Array.from({ length: W * H }, (_, i) => rgba[i * 4 + 3] / 255);
    const field = reliefFromCoverage(coverage, W, H, S, { depthMm: p.embDepth, edgeWidthMm: p.embEdgeWidth3d, direction: l.embDir || 'up', profile: p.embProfile3d || 'smooth' });
    if (p.embHeightSource3d === 'luminance') {
      const raw = raster({ ...l, finish: 'none', opacity: 1 });
      for (let i = 0; i < field.length; i++) field[i] *= (raw[i * 4] * .299 + raw[i * 4 + 1] * .587 + raw[i * 4 + 2] * .114) / 255;
    }
    for (let i = 0; i < field.length; i++) heights[i] = field[i] + heights[i] * (1 - coverage[i]);
  }
  return heights;
}

test('ROI 保留旋转、跨图集边界、裁片、透明灰度与多边形面板裁切的完整高度/法线', async () => {
  const c = createCanvas(64, 64), g = c.getContext('2d');
  for (let x = 0; x < 64; x++) { g.fillStyle = `rgba(${x * 4},${x * 4},${x * 4},${x < 8 ? .3 : 1})`; g.fillRect(x, 0, 1, 64); }
  const img = await loadImage(c.toBuffer('image/png'));
  for (const maskMode of ['alpha', 'luminance-alpha']) {
    const args = reliefArgs([
      layer(1, 'emboss', null, { x: -7, y: -6, w: 18, h: 18, rot: 12 }),
      layer(2, 'emboss', { embDepth: .2, embProfile3d: 'bevel' }, { x: 7, opacity: .75, rot: 37, embDir: 'down' }),
      layer(3, 'emboss', { embHeightSource3d: 'luminance' }, { kind: 'image', img, crop: [.2, .1, .7, .8], maskMode, x: 2, y: 2, w: 14, h: 14, rot: 23, opacity: .8, scope: 'panel', panelId: 'p' }),
      layer(4, 'emboss', null, { x: 90 })
    ]);
    args.panels = [{ panelId: 'p', pts: [[3, 3], [18, 4], [12, 16], [4, 14]] }];
    const actual = bakeRelief(args), expected = fullAtlasHeights(args);
    sameValues(actual.heights, expected, maskMode + ' heights');
    sameValues(actual.normal.getContext('2d').getImageData(0, 0, args.W, args.H).data, normalsFromMillimeters(expected, args.W, args.H, args.S), maskMode + ' normals');
    assert.equal(actual.diagnostics[3].processedPixels, 0);
  }
});

test('27 个可编辑小图层的 EDT 工作量受实际覆盖约束，不按整版重复计算', () => {
  const layers = Array.from({ length: 27 }, (_, i) => layer(i + 1, 'emboss', null, { x: 2 + i % 9 * 11, y: 2 + Math.floor(i / 9) * 12, w: 10, h: 10 }));
  const args = reliefArgs(layers, 1024, 768), b = bakeRelief(args);
  assert.equal(b.diagnostics.length, 27); assert.equal(b.heights.length, args.W * args.H);
  assert.ok(b.diagnostics.every(d => d.atlasPixels === args.W * args.H && d.processedPixels > 0));
  const processed = b.diagnostics.reduce((sum, d) => sum + d.processedPixels, 0);
  assert.ok(processed < 27 * args.W * args.H * .02);
  for (const l of layers) assert.ok(Math.abs(b.heights[Math.round((l.y + 5 - args.oy) * args.S) * args.W + Math.round((l.x + 5 - args.ox) * args.S)] - .4) < 1e-7);
});

test('global/local 工艺同通道遵守实际层序，参数来源不抢优先级', () => {
  for (const local of ['foil', 'holo']) {
    const foil = layer(1, 'foil', local === 'foil' ? { foilColor3d: '#ff0000' } : null), holo = layer(2, 'holo', local === 'holo' ? { holoColor3d: '#00ff00' } : null);
    assert.deepEqual(rgb(bakeAtlas(argsOf([foil, holo]))), [0, 255, 0]);
    assert.deepEqual(rgb(bakeAtlas(argsOf([holo, foil]))), [255, 0, 0]);
  }
});

test('50% 金箔/镭射覆盖只混色一次，彩虹先与材料底色组合', () => {
  for (const finish of ['foil', 'holo']) for (const rainbow of finish === 'holo' ? [0, .7] : [0]) {
    const p = finish === 'foil' ? { foilColor3d: '#ff0000' } : { holoColor3d: '#00ff00', holoRainbow3d: rainbow };
    const opaque = bakeAtlas(argsOf([layer(1, finish, p)])), half = bakeAtlas(argsOf([layer(1, finish, p, { opacity: .5 })]));
    const canvas = createCanvas(1, 1), g = canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1, 1);
    g.globalAlpha = .5; g.fillStyle = `rgb(${rgb(opaque).join(',')})`; g.fillRect(0, 0, 1, 1);
    const expected = [...g.getImageData(0, 0, 1, 1).data].slice(0, 3), actual = rgb(half);
    assert.ok(actual.every((v, i) => Math.abs(v - expected[i]) <= 1), JSON.stringify({ finish, rainbow, actual, expected }));
  }
});

test('UV 与压纹不染彩图、不抹金属、不覆盖金箔粗糙度', () => {
  const foil = layer(1, 'foil', { foilColor3d: '#d6ad55', foilRoughness3d: .4 }), uv = layer(2, 'uv', { uvClearcoat3d: .9 }), emb = layer(3, 'emboss', { embModel3d: 'heightfield', embDepth: .4, embPolish3d: 1 });
  const base = bakeAtlas(argsOf([foil]));
  for (const layers of [[foil, uv, emb], [emb, uv, foil]]) {
    const b = bakeAtlas(argsOf(layers));
    for (const key of ['colorC', 'metalC', 'roughC']) assert.deepEqual(pixel(b, key), pixel(base, key));
    assert.equal(pixel(b, 'ccC')[0], Math.round(.9 * 255)); assert.ok(b.relief.amplitude > .39);
  }
});

test('局部编辑不改变非目标区域；global roughness保留factor，legacy颜色和覆盖不变，箔粗糙度允许有界微结构', () => {
  const global = layer(1, 'foil', null), local = layer(2, 'foil', { foilRoughness3d: .2 }, { x: 16 });
  const b = bakeAtlas(argsOf([global, local])), changed = bakeAtlas(argsOf([global, layer(2, 'foil', { foilRoughness3d: .6, foilColor3d: '#112233' }, { x: 16 })]));
  const factor = DEFAULT_MATERIAL.surfaceRoughness * DEFAULT_MATERIAL.filmRoughnessFactor3d;
  const near = (actual, expected) => assert.ok(Math.abs(actual-expected) <= expected*.12+1, `${actual} vs ${expected}`);
  near(pixel(b, 'roughC')[0], Math.round(Math.round(.2 * 255) * factor));
  near(pixel(b, 'roughC', 19)[0], Math.round(.2 * 255)); near(pixel(changed, 'roughC', 19)[0], Math.round(.6 * 255));
  for (const key of ['colorC', 'metalC', 'roughC', 'ccC', 'ccRC']) {
    assert.deepEqual(pixel(b, key), pixel(changed, key)); assert.deepEqual(pixel(b, key, 29, 17), pixel(changed, key, 29, 17));
  }
  const legacy = bakeAtlas({ ...argsOf([layer(1, 'foil', null)]), foilColor: '#ff0000', foilRoughness: .2 });
  assert.equal(legacy.localMaterials, false); assert.equal(legacy.relief, undefined);
  assert.deepEqual(rgb(legacy), [255, 0, 0]); near(pixel(legacy, 'roughC')[0], 51);
  assert.equal(pixel(legacy, 'roughC', 29, 17)[0], 255); assert.equal(pixel(legacy, 'metalC')[2], 255);
});

test('透明光油、局部亮面和盲压纹不把刀版提示色带进成品底色',()=>{
  const ink=layer(1,'none',null,{color:'#38567b'});
  for(const finish of ['uv','gloss','emboss']){
    const proof=bakeAtlas(argsOf([ink,layer(2,finish,null,{color:'#ff0000'})]));
    assert.deepEqual(rgb(proof),[56,86,123]);
    assert.ok(proof[{uv:'hasSuv',gloss:'hasGloss',emboss:'hasEmb'}[finish]]);
    if(finish==='uv')assert.ok(pixel(proof,'ccC')[0]>200);
  }
});
