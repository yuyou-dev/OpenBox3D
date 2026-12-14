// Synthetic inputs for a browser round trip. Refuse to replace an existing folder.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { blank } from '../src/projects/projects.js';
import { validateProject } from '../src/projects/validate.js';

const dir = process.argv[2];
if (!dir) throw Error('Usage: node app/tests/fixtures.mjs NEW_DIRECTORY');
mkdirSync(dir);

function quadrants(w, h) {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ['#d03f31', '#25468f', '#177754', '#f6ad45'].forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(i % 2 * w / 2, Math.floor(i / 2) * h / 2, w / 2, h / 2);
  });
  return canvas;
}

function save(key, doc) {
  if (key !== 'layout-v2') validateProject(doc);
  const filename = join(dir, key + '.boxproj');
  writeFileSync(filename, JSON.stringify(doc, null, 2) + '\n', { flag: 'wx' });
  console.log(key + '.boxproj');
}

function sample(key, layers, box) {
  const doc = blank('OpenBox3D · ' + key, box);
  doc.appearance.material.paperTint3d = '#ffffff';
  doc.design.layers = layers.map(l => ({ kind: 'shape', finish: 'none', opacity: 1, visible: true, ...l }));
  doc.design.seq = 100;
  save(key, doc);
}

const front = { id: 7, panelId: 'front', x: 34, y: 14, w: 46, h: 20, color: '#dd3924' };
const back = { id: '7', panelId: 'back', kind: 'image', x: 185, y: 14, w: 40, h: 20, rot: 180,
  imgSrc: quadrants(480, 240).toDataURL('image/png'), imgW: 480, imgH: 240, pxw: 480 };
const foil = { id: 9, panelId: 'front', x: 60, y: 80, w: 22, h: 10, finish: 'foil' };
const band = { kind: 'shape', id: 14, x: 105, y: 103, w: 32, h: 4, color: '#513d9d' };

// Right cut is x=242.25 mm. The short control ends there. The edge sample
// extends the art 6 mm past the cut, trimmed down to the 3 mm page allowance.
for (const key of ['edge', 'short']) {
  sample(key, [
    front, back,
    { id: 8, panelId: 'back', x: 227.25, y: 52, w: key === 'short' ? 15 : 21, h: 12, color: '#11745c' },
    foil,
    { ...foil, id: '9', panelId: 'back', x: 227.25, w: 21, opacity: 0.5 },
    { ...foil, id: 10, finish: 'uv', visible: false },
    { ...foil, id: 11, finish: 'gloss', opacity: 0 },
    { ...foil, id: 12, sourceId: 9, finish: 'emboss', embDir: 'up' },
    band
  ]);
}

sample('neighbor', [
  { ...front, panelId: 'drawer-left', x: 10, y: 20, w: 7, h: 16 }
], { tpl: 'drawer', L: 100, W: 70, H: 28 });

sample('faults', [
  { ...front, kind: 'image', x: 53, w: 25.4, h: 25.4, crop: [0, 0.5, 1, 0.5],
    imgSrc: quadrants(8, 8).toDataURL('image/png'), pxw: 9999 },
  { id: '7', panelId: 'back', kind: 'image', x: 186, y: 30, w: 20, h: 20 },
  { ...foil, id: 8, finish: 'gloss', w: 0 },
  foil
], { bleed: 0 });
writeFileSync(join(dir, 'replacement.png'), quadrants(720, 720).toBuffer('image/png'), { flag: 'wx' });

const sparse = {
  schema: 'box3d-project', version: 1, meta: { name: '留白 · Sparse' },
  box: { tpl: 'ste', L: 80, W: 40, H: 120 },
  design: { layers: [{ id: 'A', kind: 'text', content: '春涧', panelId: 'front', size: 10, x: 80, y: 38 }, band] }
};
save('sparse', sparse);
save('layout-v2', { ...sparse, version: 2, design: { layers: [{ id: 1, kind: 'layout' }] } });
