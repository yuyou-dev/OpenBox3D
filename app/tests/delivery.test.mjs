import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { unzipSync } from 'fflate';
import { Mesh, OrthographicCamera, PlaneGeometry } from 'three';
import { detached } from '../src/design/links.js';
import { pick } from '../src/render3d/pick.js';
import { batchVersion, batchZip, buildDelivery, imageDpi, inspectDelivery } from '../src/export/delivery.js';
import { MATS, TPLS } from '../src/dieline/templates.js';
import { geomOf } from '../src/dieline/geom.js';

globalThis.document = {
  createElement(tag) {
    assert.equal(tag, 'canvas');
    return createCanvas(1, 1);
  }
};
const stock = MATS.find(m => m.id === 'sbs350');
const project = { projectId: 'sample', revision: 0 };
const ste = { tpl: 'ste', L: 50, W: 30, H: 40, bleed: 3, glue: 14, layers: [] };
const shape = { kind: 'shape', id: 7, panelId: 'front', x: 34, y: 12, w: 12, h: 6, color: '#245d43' };
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// Inspect PDF bytes independently of the writer, including the uncompressed
// pixel channels and every cross-reference pointer. No browser is started.
function readPdf(batch, key) {
  const bytes = Buffer.from(batch.files.find(f => f.key === key).bytes);
  const pdf = bytes.toString('latin1');
  assert.match(pdf, /^%PDF-1.4/);
  const offset = Number(pdf.match(/startxref\n(\d+)\n%%EOF$/)[1]);
  const xref = pdf.slice(offset).split('\n');
  assert.equal(xref[0], 'xref');
  for (let i = 1; i < Number(xref[1].split(' ')[1]); i++) {
    assert.ok(pdf.startsWith(i + ' 0 obj\n', Number(xref[i + 2].slice(0, 10))));
  }
  const box = name => pdf.match(new RegExp('/' + name + ' \\[([^\\]]+)\\]'))[1].split(' ').map(Number);
  const media = box('MediaBox'), trim = box('TrimBox');
  assert.deepEqual(media, box('BleedBox'));
  const { originMm, mediaMm, bleedMm } = batch.report.sheet;
  const eq = (a, b) => assert.ok(Math.abs(a - b) <= 0.006);
  for (let i = 0; i < 2; i++) {
    eq(media[i + 2], mediaMm[i] * 72 / 25.4);
    eq(trim[i], bleedMm * 72 / 25.4);
    eq(trim[i + 2], (mediaMm[i] - bleedMm) * 72 / 25.4);
  }
  if (key === 'structure') {
    assert.doesNotMatch(pdf, /\/Subtype \/Image/);
    assert.match(pdf, /\/Separation \/CutContour/);
    assert.match(pdf, /\/Separation \/Crease/);
    return { pdf };
  }
  const image = /\/Subtype \/Image \/Width (\d+) \/Height (\d+) \/ColorSpace \/Device(\w+) .*?\/Length (\d+) >>\nstream\n/.exec(pdf);
  const begin = image.index + image[0].length;
  const data = inflateSync(bytes.subarray(begin, begin + Number(image[4])));
  const w = Number(image[1]), h = Number(image[2]), channels = { RGB: 3, Gray: 1, CMYK: 4 }[image[3]];
  assert.equal(data.length, w * h * channels);
  const at = (x, y) => {
    const u = Math.floor((x - originMm[0]) * w / mediaMm[0]);
    const v = Math.floor((y - originMm[1]) * h / mediaMm[1]);
    assert.ok(u >= 0 && v >= 0 && u < w && v < h);
    const start = (v * w + u) * channels;
    return Array.from(data.subarray(start, start + channels));
  };
  return { pdf, at, data };
}

test('every advertised net produces its own matching structure, artwork and plate', async () => {
  for (const { id } of TPLS) {
    const s = { ...ste, tpl: id };
    const g = geomOf(s, stock.t);
    const p = g.panels.find(panel => panel.role === 'hero');
    const x = p.pts.reduce((a, [u]) => a + u, 0) / p.pts.length;
    const y = p.pts.reduce((a, [, v]) => a + v, 0) / p.pts.length;
    s.layers = [{ ...shape, panelId: p.panelId, x: x - 2, y: y - 2, w: 4, h: 4, finish: 'foil' }];
    const batch = await buildDelivery(s, stock, project);
    assert.equal(batch.report.status, 'complete', id);
    assert.deepEqual(batch.report.items.map(i => i.key), ['structure', 'rgb', 'foil']);
    readPdf(batch, 'structure');
    assert.deepEqual(readPdf(batch, 'rgb').at(x, y), [201, 162, 39]);
    assert.deepEqual(readPdf(batch, 'foil').at(x, y), [0]);
  }
});

test('bound art extends past the physical trim without spilling across a fold or into an adjacent part', async () => {
  const edge = geomOf(ste, stock.t).sbb[2];
  const layers = [
    { ...shape, x: 20, y: 8, w: 20 },
    { ...shape, id: '7', panelId: 'back', x: edge - 8, y: 17, w: 16, color: '#ed3020' }
  ];
  const batch = await buildDelivery({ ...ste, layers }, stock, { ...project, targets: ['rgb'] });
  const { at } = readPdf(batch, 'rgb');
  assert.deepEqual(at(29.5, 10), [255, 255, 255]); // side-left
  assert.deepEqual(at(32, 10), [36, 93, 67]);     // front
  assert.deepEqual(at(edge + 2.8, 18), [237, 48, 32]);
  assert.deepEqual(at(edge + 1, 27), [255, 255, 255]);
  const { covered, paper, short } = batch.report.items[0].bleed;
  assert.ok(covered > 0 && paper > 0);
  assert.equal(short, 0);

  // Tray side-wall edge and its neighbouring folding tab are only 0.6 mm apart.
  const tray = { ...ste, tpl: 'drawer', layers: [{ ...shape, panelId: 'drawer-left', x: 15, y: 30, w: 8, h: 15 }] };
  const proof = await buildDelivery(tray, stock, { ...project, targets: ['rgb'] });
  const trayArt = readPdf(proof, 'rgb');
  assert.deepEqual(trayArt.at(19, 39.7), [36, 93, 67]);
  assert.deepEqual(trayArt.at(19, 38), [255, 255, 255]);
  assert.ok(proof.report.items[0].bleed.adjacent > 0);
});

test('source art that ends at a cut does not invent bleed ink', async () => {
  const edge = geomOf(ste, stock.t).sbb[2];
  const layers = [{ ...shape, panelId: 'back', x: edge - 12 }];
  const batch = await buildDelivery({ ...ste, layers }, stock, { targets: ['rgb'] });
  assert.deepEqual(readPdf(batch, 'rgb').at(edge + 0.8, 13), [255, 255, 255]);
  assert.ok(batch.report.diagnostics.some(d => d.code === 'bleed-short'));
  assert.ok(inspectDelivery({ ...ste, bleed: 0 }, stock).diagnostics.some(d => d.code === 'bleed-margin'));
});

test('mixed ID types, plate order, opacity, hidden art and opposite emboss directions survive the file', async () => {
  const edge = geomOf(ste, stock.t).sbb[2];
  const layers = [
    { ...shape, finish: 'foil' },
    { ...shape, id: '7', panelId: 'back', x: edge - 8, w: 14, opacity: 0.5, finish: 'foil' },
    { ...shape, id: 8, x: 51, finish: 'silver' },
    { ...shape, id: 9, finish: 'emboss', sourceId: 7 },
    { ...shape, id: 10, finish: 'emboss', embDir: 'down', x: 40 },
    { ...shape, id: 11, finish: 'gloss', visible: false },
    { ...shape, id: 12, finish: 'uv', opacity: 0 },
    { ...shape, id: 13, finish: 'holo', w: 0 }
  ];
  const s = { ...ste, layers, fx: { foil: false, emb: false } };
  const batch = await buildDelivery(s, stock, { ...project, targets: ['plates', 'foil'] });
  assert.deepEqual(batch.report.items.map(x => x.key), ['foil', 'silver', 'emboss-up', 'emboss-down']);
  assert.deepEqual(batch.report.items[0].layerIds, [7, '7']);
  assert.deepEqual(batch.report.diagnostics.map(x => x.code), ['empty-layer']);
  const foil = readPdf(batch, 'foil');
  assert.doesNotMatch(foil.pdf, /\/Separation|\/Font |\/CS1 CS/);
  assert.deepEqual(foil.at(36, 14), [0]);
  assert.ok(Math.abs(foil.at(edge + 2, 14)[0] - 127.5) <= 0.5);
  assert.deepEqual(foil.at(55, 14), [255]);
  assert.deepEqual(readPdf(batch, 'silver').at(55, 14), [0]);
  const up = readPdf(batch, 'emboss-up'), down = readPdf(batch, 'emboss-down');
  assert.deepEqual(up.at(36, 14), [0]);
  assert.deepEqual(up.at(42, 14), [255]);
  assert.deepEqual(down.at(42, 14), [0]);
  assert.deepEqual(down.at(36, 14), [255]);
});

test('low DPI uses the actual crop and both image axes. A transparent mask cannot create a blank plate', async () => {
  const img = await loadImage(createCanvas(80, 40).toBuffer('image/png'));
  const image = { ...shape, kind: 'image', img, pxw: 99999, w: 25.4, h: 25.4, crop: [0, 0.5, 1, 0.5], finish: 'uv' };
  assert.ok(Math.abs(imageDpi(image) - 20) < 1e-8);
  const batch = await buildDelivery({ ...ste, layers: [image] }, stock, { ...project, targets: ['uv'] });
  assert.equal(batch.report.status, 'failed');
  assert.equal(batch.report.items[0].status, 'failed');
  assert.match(batch.report.items[0].errorEn, /Empty plate/);
  assert.equal(batch.report.diagnostics[0].code, 'low-dpi');
  assert.deepEqual(batch.files.map(f => f.key), ['diagnostics']);
});

test('an incomplete job preserves successful downloads, warnings and revision in the ZIP', async () => {
  const layers = [
    { ...shape, kind: 'image' },
    { ...shape, id: '7', finish: 'foil' },
    { ...shape, id: 8, finish: 'uv', kind: 'image', visible: false }
  ];
  const batch = await buildDelivery({ ...ste, layers }, stock, project);
  assert.equal(batch.report.status, 'partial');
  assert.equal(batch.report.production, 'unverified');
  assert.equal(batch.report.signedOff, false);
  assert.deepEqual(batch.report.items.map(x => x.status), ['ok', 'failed', 'ok']);
  assert.deepEqual(batch.files.map(f => f.key), ['structure', 'foil', 'diagnostics']);
  assert.deepEqual(batch.report.diagnostics.map(d => d.layerId), [7]);
  const archive = unzipSync(batchZip(batch).bytes);
  const report = JSON.parse(new TextDecoder().decode(archive['OpenBox3D-diagnostics.json']));
  assert.deepEqual(report, batch.report);
  for (const item of report.items.filter(i => i.status === 'ok')) assert.equal(sha(archive[item.name]), item.sha256);
  assert.equal(batchVersion(report, project), 'current');
  assert.equal(batchVersion(report, { ...project, revision: 1 }), 'historical');
  assert.equal(batchVersion(report, { ...project, projectId: 'other' }), 'foreign');
  assert.equal(batchVersion({ projectId: project.projectId }, project), 'unknown');
});

test('the Classic professional option keeps ordinary ink and spot paths only, including beneath a linked finish', async () => {
  const layers = [
    shape,
    { ...shape, id: 8, x: 53, finish: 'foil' },
    { ...shape, id: 'mask', sourceId: 7, finish: 'emboss' }
  ];
  const batch = await buildDelivery({ ...ste, layers, paperTint3d: '#1e1b19' }, stock,
    { ...project, targets: ['professional', 'cmyk'] });
  assert.equal(batch.report.status, 'complete');
  assert.equal(batch.report.colorProfile, null);
  assert.deepEqual(batch.report.items.map(i => i.layerIds), [[7], [7, 8, 'mask']]);
  const ink = readPdf(batch, 'professional');
  assert.match(ink.pdf, /\/DeviceCMYK/);
  assert.match(ink.pdf, /\/Separation \/CutContour/);
  assert.match(ink.pdf, /\/Separation \/Crease/);
  assert.match(ink.pdf, /\/OP true/);
  assert.match(ink.pdf, /OpenBox3D DRAFT professional/);
  assert.doesNotMatch(ink.pdf, /\/Font |\/ICCBased|\/GTS_PDFX/);
  assert.deepEqual(ink.at(36, 14), [156, 0, 71, 162]);
  assert.deepEqual(ink.at(55, 14), [0, 0, 0, 0]);
  const composite = readPdf(batch, 'cmyk');
  assert.notDeepEqual(composite.at(55, 14), ink.at(55, 14));
  assert.notDeepEqual(composite.at(36, 14), ink.at(36, 14));
});

test('the process-only CMYK channel remains independent of missing finish images', async () => {
  const layers = [shape, { ...shape, id: 8, x: 55, kind: 'image', finish: 'foil' }];
  const batch = await buildDelivery({ ...ste, layers }, stock, { ...project, targets: ['professional', 'cmyk'] });
  const cmyk = readPdf(batch, 'professional');
  assert.deepEqual(cmyk.at(57, 14), [0, 0, 0, 0]);
  assert.notDeepEqual(cmyk.at(37, 14), [0, 0, 0, 0]);
  assert.deepEqual(batch.report.items.map(x => x.status), ['ok', 'failed']);
});

test('manual nodes expand the sheet. Very large jobs keep their vector dieline', async () => {
  const moved = { ...ste, ovr: { '0-1': [-10, 0] } };
  assert.equal(inspectDelivery(moved, stock).sheet.originMm[0], -ste.glue - 10 - ste.bleed);
  const batch = await buildDelivery({ ...ste, L: 700, W: 600 }, stock, project);
  assert.equal(batch.report.status, 'partial');
  assert.match(batch.report.items[1].errorEn, /Raster too large/);
  readPdf(batch, 'structure');
});

test('a cropped Classic mask uses luminance and alpha at the actual image coordinates', async () => {
  const source = createCanvas(100, 50);
  const ctx = source.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 25, 50, 25);
  ctx.fillStyle = '#000000';
  ctx.fillRect(50, 25, 50, 25);
  const img = await loadImage(source.toBuffer('image/png'));
  const image = { ...shape, kind: 'image', img, crop: [0, 0.5, 1, 0.5], finish: 'uv', opacity: 0.5 };
  const batch = await buildDelivery({ ...ste, layers: [image] }, stock, { targets: ['plates'] });
  const { at } = readPdf(batch, 'uv');
  assert.ok(Math.abs(at(36, 14)[0] - 127.5) <= 0.5);
  assert.deepEqual(at(43, 14), [255]);
});

test('black artwork uses alpha for linked plates and picking, and luminance for a standalone mask', async () => {
  const source = createCanvas(100, 50);
  const ctx = source.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 50, 50);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(50, 0, 25, 50);
  const img = await loadImage(source.toBuffer('image/png'));
  const base = { ...shape, id: 0, kind: 'image', img, finish: 'none' };
  const linked = { ...base, id: 'linked', sourceId: 0, finish: 'foil' };
  const standalone = { ...base, id: 'mask', finish: 'uv' };
  const s = { ...ste, layers: [base, linked, standalone] };
  const batch = await buildDelivery(s, stock, { targets: ['plates'] });
  assert.equal(batch.report.status, 'partial');
  const { at } = readPdf(batch, 'foil');
  assert.deepEqual(at(36, 14), [0]);
  assert.ok(Math.abs(at(41, 14)[0] - 127.5) <= 0.5);
  assert.deepEqual(at(45, 14), [255]);
  assert.match(batch.report.items.find(i => i.key === 'uv').errorEn, /Empty plate/);

  const separate = await buildDelivery({...s, layers:[base, detached(linked)]}, stock, {targets:['plates']});
  assert.equal(separate.report.status,'complete');
  for (const x of [36,41,45]) assert.deepEqual(readPdf(separate, 'foil').at(x,14), at(x,14));

  // Cast through a flat 1:1 test mesh using the same UV mapping as a printed sheet.
  const camera = new OrthographicCamera(0, 100, 0, -40, 0.1, 10);
  camera.position.z = 1;
  camera.updateMatrixWorld();
  const boxRoot = new Mesh(new PlaneGeometry(100, 40));
  boxRoot.position.set(50, -20, 0);
  boxRoot.updateMatrixWorld();
  const engine = {
    camera, boxRoot, props: { ...s, panels: geomOf(s, stock.t).panels },
    folder: { sbb: [0, 0, 100, 40] },
    renderer: { domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 40 }) } }
  };
  const ids = x => pick(engine, { clientX: x, clientY: 14 }).layerIds;
  assert.deepEqual(ids(36), ['linked', 0]);
  assert.deepEqual(ids(41), ['linked', 0]);
  assert.deepEqual(ids(45), []);
  boxRoot.geometry.dispose();
  boxRoot.material.dispose();
});

test('paper tint and foil tint change review colors only. Studio settings do not enter the files', async () => {
  const s = { ...ste, paper3d: 'black-card', foilColor3d: '#cc7733', layers: [{ ...shape, finish: 'foil' }] };
  const batch = await buildDelivery(s, stock, project);
  const { at } = readPdf(batch, 'rgb');
  assert.deepEqual(at(36, 14), [204, 119, 51]);
  assert.deepEqual(at(50, 14), [36, 33, 30]);
  assert.deepEqual(readPdf(batch, 'foil').at(50, 14), [255]);
  const moved = await buildDelivery({ ...s, expo3d: 2, background: '#abcdef', fold: 0 }, stock, project);
  assert.deepEqual(batch.report.items, moved.report.items);
});

test('a later edit cannot change the captured revision or pixels while the batch is being generated', async () => {
  const s = { ...ste, layers: [{ ...shape }] };
  const pending = buildDelivery(s, stock, project);
  s.layers[0].x += 20;
  s.layers[0].finish = 'foil';
  s.bleed = 9;
  const batch = await pending;
  assert.equal(batch.report.revision, project.revision);
  assert.equal(batch.report.sheet.bleedMm, 3);
  assert.deepEqual(batch.report.plates, []);
  const { at } = readPdf(batch, 'rgb');
  assert.deepEqual(at(36, 14), [36, 93, 67]);
  assert.deepEqual(at(56, 14), [255, 255, 255]);
});

test('font failure preserves the structure, unrelated plates and a safe diagnostic', async () => {
  document.fonts = { load: async () => { throw Error('private font diagnostic'); } };
  try {
    const s = { ...ste, layers: [
      { ...shape, kind: 'text', size: 4, content: 'A' },
      { ...shape, id: 8, x: 50, finish: 'holo' }
    ] };
    const batch = await buildDelivery(s, stock, project);
    assert.equal(batch.report.status, 'partial');
    assert.deepEqual(batch.files.map(f => f.key), ['structure', 'holo', 'diagnostics']);
    assert.match(batch.report.items[1].errorEn, /Fonts unavailable/);
    assert.doesNotMatch(JSON.stringify(batch.report), /private font/);
  } finally {
    delete document.fonts;
  }
});

test('an explicit empty selection and an unavailable plate are never reported as successful', async () => {
  const none = await buildDelivery(ste, stock, { targets: ['plates'] });
  assert.equal(none.report.status, 'failed');
  assert.equal(none.report.diagnostics[0].code, 'no-plates');
  const absent = await buildDelivery(ste, stock, { targets: ['structure', 'foil'] });
  assert.equal(absent.report.status, 'partial');
  assert.match(absent.report.items[1].errorEn, /No matching/);
});

test('adding a transparent linked finish never repaints the gold proof with its source ink', async () => {
  const base = {...shape, color:'#991234', finish:'foil'};
  for (const finish of ['uv', 'gloss', 'emboss']) {
    const s = {...ste, foilColor3d:'#ffd000', layers:[base, {...base, id:'7', sourceId:7, finish}]};
    const batch = await buildDelivery(s, stock, project);
    assert.deepEqual(readPdf(batch, 'rgb').at(36, 14), [255,208,0]);
    assert.deepEqual(readPdf(batch, 'foil').at(36, 14), [0]);
    assert.deepEqual(readPdf(batch, finish === 'emboss' ? 'emboss-up' : finish).at(36, 14), [0]);
  }
});

test('tube caps stay attached, body edges close and Classic cap node indices remain stable',()=>{
  for(const [tpl,n] of [['cyl',24],['hex',6]]){
    const box={...ste,tpl}
    const {segs}=geomOf(box,stock.t)
    const start=n+2, side=tpl==='hex'?box.W:Math.PI*box.L/n
    for(const [i,y] of [0,box.H+stock.t].entries()){
      const cap=segs[start+2*i]
      assert.equal(cap.t,'cut')
      assert.equal(cap.pts.length,n)
      assert.equal(segs[start+2*i+1].t,'crease')
      const edge=segs.at(i-2)
      assert.equal(edge.t,'cut')
      assert.deepEqual(edge.pts,[[side,y],[side*n,y]])
      const [x0,y0]=cap.nodes[0]
      assert.ok(Math.abs(x0)<1e-6 && Math.abs(y0-y)<1e-6)
      const next=geomOf({...box,ovr:{[(start+2*i)+'-0']:[.25,0]}},stock.t)
      const point=next.segs[start+2*i].pts.at(i===1?-1:0)
      assert.ok(Math.abs(point[0]-.25)<1e-6)
    }
  }
})

test('tube caps meet the exact body corners without spurious crossing errors',()=>{
  for(const [tpl,n] of [['hex',6],['cyl',24]]){
    for(const [L,W,H] of [[80,34,120],[80,80,10],[321.09,80,209.24],[433.59,80,30.6],[600,600,600]]){
      for(const mat of MATS){
        const box={...ste,tpl,L,W,H}
        const {segs}=geomOf(box,mat.t)
        for(const start of [n+2,n+4]){
          const cap=segs[start].pts, hinge=segs[start+1].pts
          const ends=[cap[0],cap.at(-1)]
          assert.deepEqual(start===n+2?ends:ends.reverse(),hinge)
        }
        assert.ok(!inspectDelivery(box,mat).diagnostics.some(d=>d.code==='crossing-lines'))
      }
    }
  }
})

test('solid and translucent plates keep the same tone at the cut as on both sides',async()=>{
  const carton={...ste,L:80,W:40,H:120}
  const edge=geomOf(carton,stock.t).sbb[2]
  const back={...shape,id:'7',panelId:'back',x:edge-15,w:21,y:80,h:10,finish:'foil',opacity:.5}
  const layers=[back,{...back,id:7,y:15,opacity:1}]
  const batch=await buildDelivery({...carton,layers},stock,{...project,targets:['foil']})
  const {at}=readPdf(batch,'foil')
  for(const x of [edge-.1,edge,edge+.1,edge+2.8]){
    assert.equal(at(x,20)[0],0,'solid at '+x)
    assert.ok(Math.abs(at(x,85)[0]-127.5)<1,'50% at '+x)
  }
})

test('diagnostics identify crossing segments on a legacy or manually edited sheet',()=>{
  const report=inspectDelivery({...ste,ovr:{'0-1':[24,12]}},stock)
  const finding=report.diagnostics.find(d=>d.code==='crossing-lines')
  assert.ok(finding?.message.includes('1 · '))
  assert.equal(finding.level,'error')
  for(const {id} of TPLS){
    const current=inspectDelivery({...ste,tpl:id},stock)
    assert.ok(!current.diagnostics.some(d=>d.code==='crossing-lines'),id)
  }
})

test('an off-face shape has a repairable warning even with a second contributor',()=>{
  const misplaced={...shape,panelId:'back',finish:'foil',rot:90}
  const onFront={...shape,id:'7',finish:'foil'}
  const report=inspectDelivery({...ste,layers:[misplaced,onFront]},stock)
  assert.deepEqual(report.diagnostics.map(d=>[d.code,d.layerId]),[['outside-face',7]])
  const across={...misplaced,panelId:null}
  assert.deepEqual(inspectDelivery({...ste,layers:[across]},stock).diagnostics,[])
})
