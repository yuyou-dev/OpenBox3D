import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { buildDesign,createDesign, preflightOfProject, geometryOf, thicknessOf } from '../src/agent/design.js';
import { preflightOf, layerOverlapsGlue } from '../src/export/preflight.js';
import sharp from 'sharp';
import { preflightSavedProject } from '../server/print/preflight.mjs';
import { dielineAuditOf, dedupedLines } from '../src/manufacturing/dielineAudit.js';
import { TPLS } from '../src/dieline/templates.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const codes = r => [...r.errors, ...r.warnings].map(i => i.code);
const design = (layers, box = {}) => createDesign({ name: '预检', tpl: 'rte', box: { bleed: 3, ...box }, layers });

test('节点或线型覆盖提示模板装配限制，悬空的覆盖需先核对', () => {
  const p=design([]);
  p.box.parameterValues={};
  assert.ok(!codes(preflightOfProject(p)).includes('DIE_OVERRIDE_FOLD'));
  const base=geometryOf(p);
  p.box.ovr={'0-1':[0.5,0]};
  p.box.typeOvr={1:'cut'};
  const report=preflightOfProject(p),warning=report.warnings.find(w=>w.code==='DIE_OVERRIDE_FOLD');
  assert.equal(warning.nodeCount,1);
  assert.equal(warning.lineCount,1);
  assert.notEqual(geometryOf(p).cutPath,base.cutPath);
  assert.equal(geometryOf(p).creaseN,base.creaseN-1);
  assert.ok(!codes(report).includes('DIE_OVERRIDE_MISSING'));
  p.box.ovr={'0-9999':[1,0]};
  p.box.typeOvr={9999:'crease'};
  const error=preflightOfProject(p).errors.find(e=>e.code==='DIE_OVERRIDE_MISSING');
  assert.deepEqual([error.nodes,error.lines],[['0-9999'],['9999']]);
});

test('零透明工艺不输出，不误判糊口或线宽，恢复透明度后恢复核验', async () => {
  const p=createDesign({tpl:'ste',name:'透明工艺',layers:[{kind:'shape',w:5,h:6,scope:'sheet',x:-7,y:11,opacity:0,finish:'foil',color:'#123456'}]});
  const report=await preflightSavedProject(p,os.tmpdir());
  assert.ok(codes(report).includes('ZERO_COVERAGE'));
  assert.ok(!codes(report).includes('FINISH_ON_GLUE'));
  p.design.layers[0].opacity=0.1;
  assert.ok(codes(await preflightSavedProject(p,os.tmpdir())).includes('FINISH_ON_GLUE'));
});

test('clean artwork passes; small bleed, tiny text and low DPI are errors in the print check', async () => {
  assert.deepEqual(preflightOfProject(design([{ kind: 'text', content: '品名', size: 6, x: 60, y: 60 }])).warnings.map(i=>i.code), ['DIE_MIN_CLEARANCE']);
  const bad = design([{ kind: 'text', content: '小字', size: 1, x: 60, y: 60 }, { kind: 'image', x: 40, y: 40, w: 50, h: 50, imgW: 200, imgH: 200, imgSrc: PNG }], { bleed: 1 });
  const r = preflightOfProject(bad);
  assert.equal(r.status, 'fail');
  assert.deepEqual(r.errors.map(e => e.code).sort(), ['BLEED_TOO_SMALL', 'IMAGE_DPI_TOO_LOW', 'TEXT_TOO_SMALL']);
});

test('saved preflight uses decoded pixels in both metadata directions and preserve source', async () => {
  const bad = design([{ kind: 'image', x: 40, y: 40, w: 50, h: 50, imgW: 1000, imgH: 1000, imgSrc: PNG }]);
  const before = JSON.stringify(bad);
  assert.deepEqual(preflightOfProject(bad).warnings.map(i=>i.code), ['DIE_MIN_CLEARANCE']);
  assert.equal(preflightOfProject(bad).errors.length, 0);
  assert.ok((await preflightSavedProject(bad, os.tmpdir())).errors.some(e => e.code === 'IMAGE_DPI_TOO_LOW'));
  assert.equal(JSON.stringify(bad), before);
  const bytes = await sharp({ create: { width: 1000, height: 1000, channels: 3, background: '#fff' } }).png().toBuffer();
  const good = design([{ kind: 'image', x: 40, y: 40, w: 50, h: 50, imgW: 1, imgH: 1, imgSrc: 'data:image/png;base64,' + bytes.toString('base64'), crop: [0, 0, .5, .5] }]);
  const checked = await preflightSavedProject(good, os.tmpdir());
  assert.equal(checked.errors.length, 0);
  assert.ok(checked.warnings.some(e => e.code === 'LOW_IMAGE_DPI' && e.dpi === 254));
});

test('glue checks use actual panel clipping, retain sheet coverage, and respect concave exclusions', () => {
  const layer = { kind: 'shape', panelId: 'front', x: -20, y: 10, w: 70, h: 30, finish: 'foil' };
  assert.ok(!codes(preflightOfProject(design([layer]))).includes('FINISH_ON_GLUE'));
  const { panelId, ...art } = layer;
  assert.throws(() => design([{ ...layer, scope: 'sheet' }]), /不能同时/);
  const sheet = design([{ ...art, scope: 'sheet' }]);
  assert.ok(codes(preflightOfProject(sheet)).includes('FINISH_ON_GLUE'));
  // An older saved sheet may carry a stale face binding. Sheet coverage still wins.
  sheet.design.layers[0].panelId = panelId;
  assert.ok(codes(preflightOfProject(sheet)).includes('FINISH_ON_GLUE'));
  const pts = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]];
  const panels = [{ panelId: 'concave', pts }], l = { kind: 'shape', panelId: 'concave', x: -2, y: -2, w: 14, h: 14, rot: 15 };
  assert.equal(layerOverlapsGlue(l, panels, [{ pts: [[6, 6], [9, 6], [9, 9], [6, 9]] }]), false);
  assert.equal(layerOverlapsGlue(l, panels, [{ pts: [[1, 1], [3, 1], [3, 3], [1, 3]] }]), true);
  assert.equal(layerOverlapsGlue(l, panels, [{ pts: [[10, 0], [12, 0], [12, 4], [10, 4]] }]), false);
});

test('contour audit unions shared and cut coverage instead of counting it twice', () => {
  const g = { fills: [[[0, 0], [10, 0], [10, 10], [0, 10]], [[0, -5], [5, -5], [5, 0], [0, 0]]], segs: [
    { t: 'cut', pts: [[0, 0], [5, 0]] },
    { t: 'cut', pts: [[10, 0], [10, 10], [0, 10], [0, 0]] },
    { t: 'cut', pts: [[0, 0], [0, -5], [5, -5], [5, 0]] }
  ] };
  assert.equal(dielineAuditOf(g).issues.find(e => e.code === 'DIE_OPEN_CONTOUR').lengthMm, 5);
  g.segs.push({ t: 'cut', pts: [[5, 0], [10, 0]] });
  assert.ok(!dielineAuditOf(g).issues.some(e => e.code === 'DIE_OPEN_CONTOUR'));
});

test('warnings cover 150-300 DPI, small finish text, thin lines and text near a fold', () => {
  const r = preflightOfProject(design([
    { kind: 'image', x: 40, y: 40, w: 50, h: 50, imgW: 400, imgH: 400, imgSrc: PNG },
    { kind: 'text', content: '烫金', size: 2.5, x: 60, y: 60, finish: 'foil' },
    { kind: 'shape', x: 40, y: 80, w: 30, h: 0.05 },
    { kind: 'text', content: '贴边文字', size: 5, x: 60, y: 2 }
  ]));
  assert.equal(r.status, 'warn');
  for (const code of ['LOW_IMAGE_DPI', 'TEXT_SMALL', 'LINE_TOO_THIN', 'SAFE_ZONE']) assert.ok(codes(r).includes(code), code);
});

test('finishes on the glue flap are errors; lamination over glue is a warning', () => {
  const g = geometryOf(design([]));
  const glue = g.fills[4], xs = glue.map(p => p[0]), ys = glue.map(p => p[1]);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2;
  const onGlue = preflightOfProject(design([{ kind: 'shape', finish: 'uv', x: x - 2, y: y - 10, w: 4, h: 20 }]));
  assert.ok(onGlue.errors.some(e => e.code === 'FINISH_ON_GLUE'));
  const plain = design([]), state = { ...plain.box, ...plain.design, film3d: 'gloss' };
  assert.ok(preflightOf(state, g, thicknessOf(plain)).warnings.some(w => w.code === 'FILM_ON_GLUE'));
});

test('die-line audit: every catalog outline is closed; duplicates are merged for output', () => {
  const open = [];
  for (const tp of TPLS) {
    let g; try { g = geometryOf(buildDesign({ name: 'd', tpl: tp.id })); } catch { continue; }
    const audit = dielineAuditOf(g);
    if (audit.issues.some(i => i.code === 'DIE_ZERO_LENGTH')) open.push(tp.id + ':zero');
    if (audit.issues.some(i => i.code === 'DIE_OPEN_CONTOUR')) open.push(tp.id);
  }
  assert.deepEqual(open, []);
  const g = geometryOf(createDesign({ name: 'd', tpl: 'carton-buffer-end' }));
  g.segs.push(structuredClone(g.segs.find(s => s.t === 'cut')));
  assert.ok(dielineAuditOf(g).issues.some(i => i.code === 'DIE_DUPLICATE_CUT'));
  const lines = dedupedLines(g);
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const a = lines[i], b = lines[j], dx = a.b[0] - a.a[0], dy = a.b[1] - a.a[1], L = Math.hypot(dx, dy);
    const off = p => Math.abs((p[0] - a.a[0]) * dy - (p[1] - a.a[1]) * dx) / L, at = p => ((p[0] - a.a[0]) * dx + (p[1] - a.a[1]) * dy) / L;
    if (off(b.a) > .05 || off(b.b) > .05) continue;
    const overlap = Math.min(L, Math.max(at(b.a), at(b.b))) - Math.max(0, Math.min(at(b.a), at(b.b)));
    assert.ok(overlap <= .06, `deduped lines still overlap by ${overlap}`);
  }
});
