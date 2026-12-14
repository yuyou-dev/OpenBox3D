// Optional offline check of a local workbench ZIP with Poppler. No browser or network.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { unzipSync } from 'fflate';

const [path, fixture, proofDir] = process.argv.slice(2);
if (!path) throw Error('Usage: node app/tests/delivery-readback.mjs FILE.zip [edge|short|neighbor|faults|sparse [NEW_DIRECTORY]]');
const zip = readFileSync(path);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const archive = unzipSync(zip, { filter(file) {
  assert.equal(file.compression, 0, 'Expected a workbench batch with stored entries');
  assert.equal(file.originalSize, file.size);
  return true;
}});
const report = JSON.parse(new TextDecoder().decode(archive['OpenBox3D-diagnostics.json']));
assert.equal(report.schema, 'openbox3d-delivery');
assert.equal(report.signedOff, false);
assert.equal(report.production, 'unverified');
const pdfs = report.items.filter(item => item.status === 'ok');
assert.equal(Object.keys(archive).length, pdfs.length + 1);
assert.equal(report.status, !pdfs.length ? 'failed' : pdfs.length < report.items.length ? 'partial' : 'complete');

const white = [255, 255, 255], purple = [81, 61, 157], red = [221, 57, 36];
const cut = [199, 15, 46], crease = [46, 125, 69];
const band = [[117, 105, purple], [120.9, 105, crease], [124, 105, purple]];
const tests = {
  edge: {
    rgb: [
      [38, 24, white], [40.45, 24, crease], [55, 24, red], // adjacent side, then front
      [190, 19, [246, 173, 69]], [220, 19, [23, 119, 84]],
      [190, 29, [37, 70, 143]], [220, 29, [208, 63, 49]],
      [235, 58, [17, 116, 92]], [242.25, 58, cut], [244.25, 58, [17, 116, 92]], [245.05, 58, [17, 116, 92]], [244.25, 70, white],
      ...band
    ],
    foil: [[70, 85, [0, 0, 0]], [244.25, 85, [128, 128, 128]]],
    'emboss-up': [[70, 85, [0, 0, 0]], [244.25, 85, white]]
  },
  short: { rgb: [[235, 58, [17, 116, 92]], [242.25, 58, cut], [244.25, 58, white]] },
  neighbor: { rgb: [[13, 29, red], [13, 28, cut], [13, 27.7, red], [13, 26, white]] },
  faults: { foil: [[70, 85, [0, 0, 0]]] },
  sparse: { rgb: band }
};
if (fixture) assert.ok(Object.hasOwn(tests, fixture), 'Unknown fixture');
const probes = fixture ? tests[fixture] : {};
const [ox, oy] = report.sheet.originMm;
const [w, h] = report.sheet.mediaMm;
const b = report.sheet.bleedMm;
if (fixture) {
  const expected = fixture === 'neighbor' ? [-3, -3, 391.4, 132, 3]
    : fixture === 'faults' ? [-14, -56.45, 256.25, 233.35, 0] : [-17, -59.45, 262.25, 239.35, 3];
  [ox, oy, w, h, b].forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < 0.001, 'Sheet geometry'));
}
// Keep extra-large vector sheets within a 36 MP inspection budget.
const dpi = fixture ? 254 : Math.min(254, Math.floor(25.4 * Math.sqrt(36_000_000 / (w * h))));
assert.ok(dpi > 0, 'Invalid page size');
const mm = 25.4 / dpi;

// Optional inspection windows in sheet mm. Render from the PDF again at
// 40 px/mm, including spot paths, with no labels or postprocessing.
const right = ['right-cut', 222, 45, 246, 96], front = ['front', 54, 75, 88, 96];
const fold = ['cross-fold', 99, 98, 144, 112];
const windows = {
  edge: {
    structure: [right], rgb: [right, front, fold, ['rotation', 180, 10, 230, 40], ['bound', 29, 8, 85, 40]],
    foil: [right, front], 'emboss-up': [right, front]
  },
  short: { rgb: [right] },
  neighbor: { rgb: [['gap', 6, 19, 23, 36]] },
  faults: { foil: [front] },
  sparse: { rgb: [fold] }
};
if (proofDir) {
  assert.ok(fixture, 'Proofs require a named fixture');
  mkdirSync(proofDir);
}

function renderProofs(input, key, opts) {
  if (!proofDir || !Object.hasOwn(windows[fixture], key)) return;
  return windows[fixture][key].map(([label, left, top, right, bottom]) => {
    const x = Math.floor(40 * (left - ox)), y = Math.floor(40 * (top - oy));
    const width = Math.ceil(40 * Math.min(w, right - ox)) - x;
    const height = Math.ceil(40 * Math.min(h, bottom - oy)) - y;
    const basename = key + '-' + label;
    const target = resolve(proofDir, basename);
    execFileSync('pdftoppm', ['-singlefile', '-png', '-r', '1016', '-x', String(x), '-y', String(y),
      '-W', String(width), '-H', String(height), input, target], opts);
    const bytes = readFileSync(target + '.png');
    return { file: basename + '.png', sha256: sha(bytes), dpi: 1016, x, y,
      width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  });
}

// A file avoids a macOS pipe stall when Poppler reads and writes a large image
// concurrently. Only a generated local name enters the temporary directory.
function poppler(bytes, key) {
  const dir = mkdtempSync(join(tmpdir(), 'openbox3d-read-'));
  try {
    const input = join(dir, 'source.pdf'), output = join(dir, 'page');
    writeFileSync(input, bytes);
    const opts = { env: { ...process.env, LC_ALL: 'C' }, timeout: 30000 };
    const info = execFileSync('pdfinfo', ['-box', input], opts).toString();
    const images = execFileSync('pdfimages', ['-list', input], opts).toString()
      .split('\n').filter(line => /^\s*\d+\s/.test(line)).map(line => line.trim().split(/\s+/));
    execFileSync('pdftoppm', ['-singlefile', '-r', String(dpi), input, output], opts);
    return { info, images, ppm: readFileSync(output + '.ppm'), proofs: renderProofs(input, key, opts) };
  } finally {
    rmSync(dir, { recursive: true });
  }
}

function read(item) {
  const bytes = archive[item.name];
  assert.equal(sha(bytes), item.sha256, item.key);
  assert.equal(bytes.length, item.bytes);
  const { info, images, ppm, proofs } = poppler(bytes, item.key);
  assert.equal(images.length, item.key === 'structure' ? 0 : 1);
  let image;
  if (images.length) {
    const [, , type, columns, rows, channel, count, bits] = images[0];
    const expected = item.key === 'rgb' ? 'rgb' : ['cmyk', 'professional'].includes(item.key) ? 'cmyk' : 'gray';
    const scale = expected === 'rgb' ? 8 : 300 / 25.4;
    assert.equal(type, 'image');
    assert.equal(channel, expected);
    assert.equal(item.space, { rgb: 'DeviceRGB', cmyk: 'DeviceCMYK', gray: 'DeviceGray' }[expected]);
    assert.equal(Number(count), { rgb: 3, cmyk: 4, gray: 1 }[expected]);
    assert.equal(Number(bits), 8);
    assert.equal(Number(columns), Math.round(w * scale));
    assert.equal(Number(rows), Math.round(h * scale));
    assert.equal(Number(columns), item.widthPx);
    assert.equal(Number(rows), item.heightPx);
    image = { channel, width: Number(columns), height: Number(rows), bits: Number(bits) };
  }
  assert.match(info, /^Pages:\s+1$/m);
  const boxes = {};
  for (const label of ['MediaBox', 'CropBox', 'BleedBox', 'TrimBox']) {
    const line = info.split('\n').find(s => s.startsWith(label + ':'));
    const actual = line.slice(line.indexOf(':') + 1).trim().split(/\s+/).map(Number);
    const margin = label === 'TrimBox' ? b : 0;
    const expected = [margin, margin, w - margin, h - margin];
    expected.forEach((n, i) => assert.ok(Math.abs(actual[i] - n * 72 / 25.4) < 0.011, label));
    boxes[label] = actual;
  }
  // Independent PPM decode including visible overlays, at ten pixels per mm for fixtures.
  const header = /^P6\s+(\d+)\s+(\d+)\s+255\n/.exec(ppm.subarray(0, 64).toString('ascii'));
  const pixels = ppm.subarray(header[0].length);
  const width = Number(header[1]), height = Number(header[2]);
  assert.equal(pixels.length, width * height * 3);
  assert.ok(Math.abs(width - w / mm) <= 1.02 && Math.abs(height - h / mm) <= 1.02);
  const samples = [];
  for (const [x, y, expected] of probes[item.key] || []) {
    const i = 3 * (Math.floor((y - oy) / mm) * width + Math.floor((x - ox) / mm));
    const rgb = [...pixels.subarray(i, i + 3)];
    assert.ok(expected.every((v, c) => Math.abs(v - rgb[c]) <= 2),
      item.key + ' (' + x + ', ' + y + ') got ' + rgb + ', expected ' + expected);
    samples.push({ x, y, rgb });
  }
  let coverageMm2;
  if (item.space === 'DeviceGray') {
    let coverage = 0;
    for (let i = 0; i < pixels.length; i += 3) {
      if (pixels[i] !== pixels[i + 1] || pixels[i] !== pixels[i + 2]) throw Error('Non-gray pixel in ' + item.key);
      coverage += 255 - pixels[i];
    }
    coverageMm2 = coverage * mm * mm / 255;
    assert.ok(coverageMm2 > 0, 'Empty plate');
    if (fixture === 'edge') assert.ok(Math.abs(coverageMm2 - (item.key === 'foil' ? 310 : 220)) < 4);
  }
  return { key: item.key, sha256: item.sha256, boxes, width, height, image, coverageMm2, samples, proofs };
}

const checked = pdfs.map(read);
for (const key of Object.keys(probes)) assert.ok(checked.some(item => item.key === key), 'Missing ' + key);
const codes = report.diagnostics.map(d => d.code);
if (fixture) assert.equal(report.status, fixture === 'faults' ? 'partial' : 'complete');
if (fixture === 'edge') {
  assert.equal(b, 3);
  assert.deepEqual(report.plates.map(p => p.key), ['foil', 'emboss-up']);
  assert.deepEqual(report.plates[0].layerIds, [9, '9']);
  assert.ok(!codes.includes('bleed-short'));
}
if (fixture === 'short') assert.ok(codes.includes('bleed-short'));
if (fixture === 'neighbor') assert.ok(codes.includes('bleed-adjacent'));
if (fixture === 'faults') {
  assert.deepEqual(checked.map(item => item.key), ['structure', 'foil']);
  for (const code of ['empty-layer', 'low-dpi', 'image-missing', 'bleed-margin']) assert.ok(codes.includes(code));
  assert.ok(Math.abs(report.images.find(i => i.layerId === 7).dpi - 4) < 0.0001);
}
console.log(JSON.stringify({
  batch: sha(zip), revision: report.revision, status: report.status, fixture, dpi,
  diagnostics: codes, failed: report.items.filter(item => item.status === 'failed').map(item => item.key), checked
}, null, 2));
