import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import { bakeAtlas } from '../src/render3d/bake.js';
import { inspectAtlas } from '../src/materials/inspectionMacro.js';
import { DEFAULT_MATERIAL } from '../src/materials/parameters.js';
import { dpiDetailsOf, drawLayer } from '../src/design/layers.js';
import { compileAssets } from '../src/creative/workflow.js';

// Draw with the bundled fonts so text tests do not depend on system fonts.
const fontFile = createRequire(import.meta.url).resolve;
for (const [family, file] of [['Noto Sans SC','noto-sans-sc'],['Noto Serif SC','noto-serif-sc']])
  GlobalFonts.registerFromPath(fontFile(`@fontsource/${file}/files/${file}-latin-400-normal.woff2`), family);

test('文字与工艺遮罩按几何精度绘字，旋转与缩放不改写上下文',()=>{
  const layer={kind:'text',font:'Noto Serif SC',weight:400,content:'S I L V A',size:9.05,
    x:25,y:28,scaleY:1.1,color:'#fff',rot:90};
  const draw=fill=>{
    const ctx=createCanvas(400,400).getContext('2d');
    const fillText=ctx.fillText;
    let rendering;
    ctx.fillText=function(...args){rendering=this.textRendering;return fillText.apply(this,args);};
    drawLayer(ctx,layer,8,fill);
    assert.equal(rendering,'geometricPrecision');
    assert.equal(ctx.textRendering,'auto');
    return ctx.getImageData(0,0,400,400).data;
  };
  const ink=draw();
  assert.ok(ink.some(n=>n));
  assert.deepEqual(ink,draw('#fff'));
});

test('压纹平面示意只在文字边缘着色，分版仍为完整字形', t => {
  const old = globalThis.document;
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  t.after(() => { globalThis.document = old; });
  const layer = {kind:'text',content:'A8',x:15,y:15,size:11,weight:700,finish:'emboss'};
  const draw = (embDir, fill) => {
    const ctx = createCanvas(600,400).getContext('2d');
    drawLayer(ctx, {...layer,embDir}, 20, fill);
    return ctx.getImageData(0,0,600,400).data;
  };
  const up = draw('up'), down = draw('down'), mask = draw('up','#fff');
  assert.deepEqual(mask, draw('down','#fff'));
  assert.notDeepEqual(up, down);
  let core = 0, outline = 0;
  for (let i = 3; i < mask.length; i += 4) {
    if (mask[i] === 0 && up[i] > 0) outline++;
    if ([i, i-4, i+4, i-2400, i+2400].every(p => mask[p] === 255)) {
      core++;
      assert.equal(up[i], 0);
      assert.equal(down[i], 0);
    }
  }
  assert.ok(core > 100 && outline > 100);
});

test('五倍缩图时，交错的半覆盖细线不会变成全黑和全白的假条纹', async () => {
  const source = createCanvas(160, 160);
  const stripes = source.getContext('2d');
  for (let x = 0; x < 160; x += 2) stripes.fillRect(x, 0, 1, 160);
  const img = await loadImage(source.toBuffer('image/png'));
  const layer = { kind: 'image', img, x: 0, y: 0, w: 4, h: 4 };
  const old = globalThis.document;
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  try {
    for (const [fill, physical, maskMode] of [
      [undefined, false, 'alpha'], ['#fff', false, 'alpha'], ['#fff', true, 'alpha'],
      ['#fff', false, 'inverse-luminance-alpha']
    ]) {
      const ctx = createCanvas(32, 32).getContext('2d');
      drawLayer(ctx, { ...layer, maskMode, _physicalRaster: physical }, 8, fill);
      const row = ctx.getImageData(1, 16, 30, 1).data;
      for (let i = 3; i < row.length; i += 4) assert.ok(Math.abs(row[i] - 127.5) < 2, `alpha ${row[i]}`);
    }
  } finally { globalThis.document = old; }
});

test('图集实际消费局部金箔参数；相邻元素粗糙度与颜色独立', () => {
  const old = globalThis.document; globalThis.document = { createElement: () => createCanvas(1, 1) };
  try {
    const shape = (id, x, color, roughness) => ({ id, kind: 'shape', x, y: 2, w: 6, h: 6, visible: true, finish: 'foil', scope: 'sheet',
      finishMaterial: { schemaVersion: 1, parameters: { foilColor3d: color, foilRoughness3d: roughness } } });
    const b = bakeAtlas({ layers: [shape(1, 2, '#d6ad55', .15), shape(2, 12, '#f0d092', .45)], panels: [], sbb: [0, 0, 22, 12], paperId: 'coated-white', filmId: 'none', embDepth: .3, grainStrength: 0, materialParameters: DEFAULT_MATERIAL });
    const pixel = (canvas, x) => [...canvas.getContext('2d').getImageData((x + 2) * b.S, 6 * b.S, 1, 1).data];
    assert.ok(Math.abs(pixel(b.roughC, 5)[0] - .15 * 255) <= .15 * 255 * .12 + 1); assert.ok(Math.abs(pixel(b.roughC, 15)[0] - .45 * 255) <= .45 * 255 * .12 + 1);
    assert.deepEqual(pixel(b.colorC, 5).slice(0, 3), [214, 173, 85]); assert.deepEqual(pixel(b.colorC, 15).slice(0, 3), [240, 208, 146]);
  } finally { globalThis.document = old; }
});
test('新压纹数据进入真实图集，零区不位移，关闭旧增强不改变新模型高度', () => {
  const old = globalThis.document; globalThis.document = { createElement: () => createCanvas(1, 1) };
  try {
    const args = { layers: [{ id: 1, kind: 'shape', x: 2, y: 2, w: 8, h: 8, visible: true, finish: 'emboss', scope: 'sheet' }], panels: [], sbb: [0, 0, 12, 12], paperId: 'coated-white', filmId: 'none', embDepth: .3, grainStrength: 0,
      materialParameters: { ...DEFAULT_MATERIAL, embModel3d: 'heightfield', embDepth: .3, embEdgeWidth3d: .6 } };
    const b = bakeAtlas(args), boosted = bakeAtlas({ ...args, embBoost: true, materialParameters: { ...args.materialParameters, embBoost: true, embDisplacementStrength3d: 2 } });
    assert.ok(b.relief); assert.equal(b.relief.heights[0], 0);
    assert.ok(Math.abs(b.relief.diagnostics[0].peakHeightMm - .3) < 1e-7);
    assert.deepEqual(b.relief.heights, boosted.relief.heights);
  } finally { globalThis.document = old; }
});
test('先测图集覆盖再诊断低峰，区分彩色、局部白点、软边、零覆盖、灰度高度与窄线', async t => {
  const old = globalThis.document; globalThis.document = { createElement: () => createCanvas(1, 1) };
  t.after(() => { globalThis.document = old; });
  const input = { panels: [], sbb: [0,0,8,8], pixelsPerMm: 8, paperId:'coated-white', filmId:'none', grainStrength:0,
    materialParameters: { ...DEFAULT_MATERIAL, embModel3d:'heightfield', embDepth:.48, embEdgeWidth3d:.6 } };
  const image = async (color, spot = false) => {
    const c = createCanvas(32,32), ctx = c.getContext('2d');
    ctx.fillStyle = color; ctx.fillRect(4,4,24,24);
    if (spot) { ctx.fillStyle = '#fff'; ctx.fillRect(10,10,1,1); }
    return loadImage(c.toBuffer('image/png'));
  };
  const layer = { id:19, kind:'image', finish:'emboss', x:2,y:2,w:4,h:4, img:await image('#d4005a'),
    finishLink:{mode:'artwork',sourceLayerId:6} };
  const measure = patch => {
    const args = { ...input, layers:[{...layer,...patch}] };
    const atlas = bakeAtlas(args), result = inspectAtlas(atlas,args);
    assert.deepEqual(result.warnings, [], '高度层只在自身诊断中记录一次');
    return result.relief[0];
  };
  const code = 'FINISH_LUMINANCE_ATTENUATION', dim = measure({});
  assert.deepEqual([dim.maxCoverage, dim.fullPixels, dim.nonzeroPixels], [74,0,576]);
  assert.ok(dim.peakHeightMm < .01);
  assert.deepEqual(dim.issues.map(w => w.code), [code]);
  assert.equal(dim.issues[0].sourceLayerId, 6);
  assert.match(dim.warnings.join(), /未达 100%.*74\/255.*原稿 #6.*透明度.*updates\[\].patch.maskMode/);
  assert.doesNotMatch(dim.warnings.join(), /窄线|线宽/);
  const fixed = measure({maskMode:'alpha'});
  assert.equal(fixed.fullPixels, 576);
  assert.equal(fixed.maxCoverage, 255);
  assert.ok(Math.abs(fixed.peakHeightMm-.48)<1e-6);
  assert.deepEqual(fixed.issues, []);
  for (const radius of [0, .25]) {
    const thin = measure({maskMode:'alpha', w:.09, finishMaterial:{parameters:{embRound3d:radius}}});
    assert.ok(thin.nonzeroPixels && !thin.fullPixels && thin.peakHeightMm < .48*.95);
    assert.deepEqual(thin.issues.map(w=>w.code), ['FINISH_COVERAGE_LOW', 'RELIEF_LOW_PEAK']);
    assert.equal(thin.warnings.join().includes('纸板顺应圆角'), radius > 0);
  }
  const white = measure({img:await image('#d4005a',true)});
  assert.equal(white.fullPixels, 1);
  assert.equal(white.issues[0].code, code);
  assert.equal(white.issues[0].affectedPixels, 575);
  assert.match(white.warnings.join(), /部分彩色区域衰减.*99.83%/);
  assert.doesNotMatch(white.warnings.join(), /未达 100%|线宽/);
  const black = measure({img:await image('#000')});
  assert.deepEqual([black.maxCoverage,black.nonzeroPixels,black.issues[0].code], [0,0,code]);
  assert.match(black.warnings.join(), /深色.*0\/255/);
  for (const [patch, expected] of [
    [{img:await image('rgba(255,0,0,.5)')}, /没有全不透明/],
    [{img:await image('#808080')}, /灰度遮罩/],
    [{opacity:.5}, /透明度限制/],
    [{maskMode:'inverse-luminance-alpha'}, /反亮度/],
    [{img:await image('transparent')}, /裁片全透明/],
    [{x:100}, /本图集区域无样本/],
  ]) {
    const d = measure(patch);
    assert.equal(d.fullPixels,0);
    assert.match(d.warnings.join(), expected);
    assert.doesNotMatch(d.warnings.join(), /窄线|线宽/);
    assert.ok(!d.issues.some(w => w.code === code));
  }
  const gray = {finishMaterial:{parameters:{embHeightSource3d:'luminance'}}};
  assert.match(measure(gray).warnings.join(), /二次衰减/);
  const grayAlpha = measure({...gray,maskMode:'alpha'});
  assert.ok(grayAlpha.peakHeightMm < .2 && grayAlpha.fullPixels > 0);
  assert.deepEqual(grayAlpha.warnings, []);
  const narrow = measure({kind:'shape',w:.125});
  assert.ok(narrow.fullPixels && narrow.peakHeightMm < .48*.95);
  assert.match(narrow.warnings.join(), /线宽、过渡宽度和采样率/);
  assert.deepEqual(narrow.issues.map(w=>w.code), ['RELIEF_LOW_PEAK']);
});
test('有效 DPI 包含裁片和纵向；纯文字形状 compose 不强制图片', () => {
  const d = dpiDetailsOf({ kind: 'image', imgW: 1000, imgH: 500, pxw: 99999, w: 100, h: 100, crop: [0,0,.5,.25] });
  assert.equal(d.dpiX, 127); assert.equal(d.dpiY, 31.75); assert.equal(d.minimumDpi, 31.75);
  assert.equal(dpiDetailsOf({ kind: 'image', pxw: 1000, w: 100, h: 100 }).source, 'unknown');
  assert.deepEqual(compileAssets({ approvedConceptId: 'ok', assets: [] }, { nativeLayers: [{ kind: 'shape' }] }), []);
  assert.throws(() => compileAssets({ approvedConceptId: null, assets: [] }, { nativeLayers: [{ kind: 'shape' }] }), /确认/);
  assert.throws(() => compileAssets({ approvedConceptId: 'ok', assets: [] }), /原生方案/);
});

test('镭射重烘焙可重复；叠加压纹不覆盖已有金箔粗糙度', () => {
  const old=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
  try {
    const shape=(id,finish)=>({id,kind:'shape',x:2,y:2,w:8,h:8,visible:true,finish,scope:'sheet'});
    const args={layers:[shape(1,'holo')],panels:[],sbb:[0,0,12,12],paperId:'coated-white',filmId:'none',embDepth:.3,grainStrength:0,materialParameters:DEFAULT_MATERIAL};
    const first=bakeAtlas(args),second=bakeAtlas(args);
    assert.deepEqual(first.metalC.toBuffer('image/png'),second.metalC.toBuffer('image/png'));
    const foil=bakeAtlas({...args,layers:[shape(1,'foil')]});
    const embossed=bakeAtlas({...args,layers:[shape(1,'foil'),{...shape(2,'emboss'),finishMaterial:{schemaVersion:1,parameters:{embModel3d:'heightfield',embPolish3d:1}}}]});
    const pixel=b=>b.roughC.getContext('2d').getImageData(6*b.S,6*b.S,1,1).data[0];
    const factor=Math.max(.12,Math.min(1,DEFAULT_MATERIAL.surfaceRoughness*DEFAULT_MATERIAL.filmRoughnessFactor3d));
    assert.equal(pixel(embossed),Math.round(pixel(foil)*factor));
  } finally {globalThis.document=old;}
});
