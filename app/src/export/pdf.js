// Classic PDF writer. Keep vector cuts separate from artwork and finish masks.
import { zlibSync } from 'fflate';
import { deliveryError, plateKeys } from './separations.js';
import { raster } from './raster.js';

const enc = new TextEncoder();
export const pdfByteLength = text => enc.encode(text).length;
export const pdfTextStream = text => '<< /Length ' + pdfByteLength(text) + ' >>\nstream\n' + text + '\nendstream';

// 通用 PDF 写出：objs 元素为字符串或 { bin: Uint8Array, pre, post }
function writePdf(objs) {
  const parts = [], offs = [];
  let len = 0;
  const push = p => { parts.push(p); len += p.length; };
  push(enc.encode('%PDF-1.4\n'));
  objs.forEach((o, i) => {
    offs.push(len);
    push(enc.encode((i + 1) + ' 0 obj\n'));
    if (o.bin) { push(enc.encode(o.pre)); push(o.bin); push(enc.encode(o.post)); }
    else push(enc.encode(o));
    push(enc.encode('\nendobj\n'));
  });
  const xr = len;
  const tail = 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')
    + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R /Info 5 0 R >>\nstartxref\n' + xr + '\n%%EOF';
  push(enc.encode(tail));
  const out = new Uint8Array(len);
  let pos = 0;
  for (const p of parts) { out.set(p, pos); pos += p.length; }
  return out;
}

export function pageBoxes(s, g) {
  // Classic caches sbb before replaying manual node moves.
  const bounds = [...g.sbb];
  for (const { pts } of g.segs) for (const [x, y] of pts) {
    bounds[0] = Math.min(x, bounds[0]); bounds[2] = Math.max(x, bounds[2]);
    bounds[1] = Math.min(y, bounds[1]); bounds[3] = Math.max(y, bounds[3]);
  }
  const b = s.bleed;

  const ox = bounds[0] - b, oy = bounds[1] - b;
  const Wmm = (bounds[2] - bounds[0]) + 2 * b, Hmm = (bounds[3] - bounds[1]) + 2 * b;
  const k = 72 / 25.4, Wpt = Wmm * k, Hpt = Hmm * k;
  const trim = [b * k, b * k, Wpt - b * k, Hpt - b * k].map(v => v.toFixed(2)).join(' ');
  return { b, ox, oy, Wmm, Hmm, k, Wpt, Hpt, trim };
}

// 朴素 RGB→CMYK（无色彩管理）
function rgbToCmyk(img) {
  const n = img.length / 4;
  const out = new Uint8Array(n * 4);
  for (let i = 0, j = 0; i < img.length; i += 4, j += 4) {
    const r = img[i] / 255, g = img[i + 1] / 255, b = img[i + 2] / 255;
    const k = 1 - Math.max(r, g, b);
    if (k >= 0.9999) { out[j] = out[j + 1] = out[j + 2] = 0; out[j + 3] = 255; continue; }
    out[j] = Math.round((1 - r - k) / (1 - k) * 255);
    out[j + 1] = Math.round((1 - g - k) / (1 - k) * 255);
    out[j + 2] = Math.round((1 - b - k) / (1 - k) * 255);
    out[j + 3] = Math.round(k * 255);
  }
  return out;
}

function imageChannels(rgba, mode, pixelAreaMm2) {
  if (mode === 'professional' || mode === 'cmyk') return { space: 'DeviceCMYK', pixels: rgbToCmyk(rgba) };
  const gray = plateKeys.includes(mode);
  const pixels = new Uint8Array((gray ? 1 : 3) * rgba.length / 4);
  let ink = 0;
  for (let i = 0, j = 0; i < rgba.length; i += 4) {
    pixels[j++] = rgba[i];
    if (gray) ink += 255 - rgba[i];
    else { pixels[j++] = rgba[i + 1]; pixels[j++] = rgba[i + 2]; }
  }
  return gray
    ? { space: 'DeviceGray', pixels, coverageMm2: ink / 255 * pixelAreaMm2 }
    : { space: 'DeviceRGB', pixels };
}

function lines(g, box, rgb) {
  const { k, ox, oy, Hpt } = box;
  const x = v => ((v - ox) * k).toFixed(3);
  const y = v => (Hpt - (v - oy) * k).toFixed(3);
  const path = type => g.segs.filter(sg => sg.t === type).map(sg =>
    sg.pts.map(([u, v], i) => x(u) + ' ' + y(v) + (i ? ' l' : ' m')).join(' ') + ' S').join('\n');
  return [
    rgb ? '0.45 w 0.18 0.49 0.27 RG' : '/OP1 gs 0.25 w /CS2 CS 1 SCN',
    path('crease'),
    rgb ? '0.78 0.06 0.18 RG' : '/CS1 CS 1 SCN',
    path('cut')
  ].join('\n');
}

function spots() {
  const sep = (name, cmyk) => '[ /Separation /' + name + ' /DeviceCMYK << /FunctionType 2 /Domain [0 1] /C0 [0 0 0 0] /C1 [' + cmyk + '] /N 1 >> ]';
  return ' /ColorSpace << /CS1 ' + sep('CutContour', '0 1 1 0') + ' /CS2 ' + sep('Crease', '1 0 1 0')
    + ' >> /ExtGState << /OP1 << /OP true /op true /OPM 1 >> >>';
}

// Title contains only a known target key. No filenames, paths, client data, or page legends.
export function renderPdf(s, g, box, key, layers) {
  const wpt = box.Wpt.toFixed(2), hpt = box.Hpt.toFixed(2);
  const bounds = '[0 0 ' + wpt + ' ' + hpt + ']';
  const plate = plateKeys.includes(key);
  const content = [];
  const details = {};
  let resources = '';
  let img;
  if (key !== 'structure') {
    const { rgba, w, h, bleed, dpi } = raster(s, g, box, key, layers);
    const { pixels, space, coverageMm2 } = imageChannels(rgba, key, box.Wmm * box.Hmm / (w * h));
    if (coverageMm2 === 0) throw deliveryError('工艺版无有效覆盖，检查位置、透明度和遮罩。',
      'Empty plate. Check placement, opacity and mask.');
    Object.assign(details, { space, widthPx: w, heightPx: h, dpi, bleed });
    if (plate) details.coverageMm2 = coverageMm2;
    const bin = zlibSync(pixels, { level: 4 });
    img = {
      bin,
      pre: '<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + h + ' /ColorSpace /' + space
        + ' /BitsPerComponent 8 /Filter /FlateDecode /Length ' + bin.length + ' >>\nstream\n',
      post: '\nendstream'
    };
    resources += ' /XObject << /Im0 6 0 R >>';
    content.push('q ' + wpt + ' 0 0 ' + hpt + ' 0 0 cm /Im0 Do Q');
  }
  if (!plate) {
    const rgb = key === 'rgb';
    if (!rgb) resources += spots();
    content.push(lines(g, box, rgb));
  }
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox ' + bounds + ' /TrimBox [' + box.trim + '] /BleedBox ' + bounds
      + ' /CropBox ' + bounds + ' /Resources <<' + resources + ' >> /Contents 4 0 R >>',
    pdfTextStream(content.join('\n')),
    '<< /Title (OpenBox3D DRAFT ' + key + ') /Creator (OpenBox3D) /Subject (Unapproved draft. No ICC profile.) >>'
  ];
  if (img) objs.push(img);
  return { bytes: writePdf(objs), details };
}
