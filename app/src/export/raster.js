// Millimetres stay in sheet coordinates, including for the bleed and for process plates.
import { clipPtsOf, pointInPolygon } from '../design/containers.js';
import { drawLayer } from '../design/layers.js';
import { paperPreset } from '../render3d/presets.js';
import { deliveryError, plateKeys, processOf } from './separations.js';

function sheetPath(ctx, fills, scale) {
  // Normalise winding so a shared fold has no internal antialiased paper seam.
  ctx.beginPath();
  for (const pts of fills) {
    const area = pts.reduce((sum, [x, y], i) => {
      const [u, v] = pts[(i + 1) % pts.length];
      return sum + x * v - y * u;
    }, 0);
    const ring = area < 0 ? [...pts].reverse() : pts;
    for (let i = 0; i < ring.length; i++) {
      const [x, y] = ring[i];
      if (i) ctx.lineTo(x * scale, y * scale);
      else ctx.moveTo(x * scale, y * scale);
    }
    ctx.closePath();
  }
}

// Paper knockout and face clips must agree on a whole pixel at a straight cut.
// Repeated fractional coverage would dilute the ink already in the bleed.
// The sheet dimensions, source artwork and vector cut coordinates stay in mm.
function alignEdges(pts, box, w, h) {
  const pixel = (v, origin, step) => origin + Math.round((v - origin) / step) * step;
  return pts?.map(([x, y], i) => {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
    return [a[0] === x || b[0] === x ? pixel(x, box.ox, box.Wmm / w) : x,
      a[1] === y || b[1] === y ? pixel(y, box.oy, box.Hmm / h) : y];
  });
}

// A strip around each edge and a round join at each vertex. Only original source
// pixels can reach these strips. The subsequent knockout removes *all* folded parts.
function clipBand(ctx, polygons, scale, bleed) {
  ctx.beginPath();
  const radius = scale * bleed;
  for (const pts of polygons) {
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      const dx = x1 - x, dy = y1 - y;
      const len = Math.hypot(dx, dy);
      if (!len) continue;
      const nx = radius * dy / len, ny = -radius * dx / len;
      ctx.moveTo(x * scale + nx, y * scale + ny);
      ctx.lineTo(x1 * scale + nx, y1 * scale + ny);
      ctx.lineTo(x1 * scale - nx, y1 * scale - ny);
      ctx.lineTo(x * scale - nx, y * scale - ny);
      ctx.closePath();
      ctx.moveTo(x * scale + radius, y * scale);
      ctx.arc(x * scale, y * scale, radius, 0, 2 * Math.PI);
    }
  }
  ctx.clip();
}

// Sample at approximately one millimetre intervals, on the two sides of each cut.
// Count white paper separately. An adjacent part interrupts outward measurements.
function sampleBleed(g, box, w, h, data, stock) {
  const { b, ox, oy, Wmm, Hmm } = box;
  const counts = { sampled: 0, paper: 0, covered: 0, short: 0, adjacent: 0, ambiguous: 0 };
  const inside = (x, y) => g.fills.some(poly => pointInPolygon([x, y], poly));
  const hasInk = (x, y, paper) => {
    const u = Math.floor((x - ox) * w / Wmm), v = Math.floor((y - oy) * h / Hmm);
    if (u < 0 || v < 0 || u >= w || v >= h) return false;
    const i = 4 * (v * w + u);
    return paper.some((c, offset) => Math.abs(data[i + offset] - c) > 3);
  };
  const white = [255, 255, 255];
  const near = Math.min(0.25, b / 2);
  for (const { t, pts } of g.segs) {
    if (t !== 'cut' || b === 0) continue;
    for (let i = 1; i < pts.length; i++) {
      const [x, y] = pts[i - 1], [u, v] = pts[i];
      const len = Math.hypot(u - x, v - y);
      const n = Math.ceil(len);
      for (let j = 0; j < n; j++) {
        const cx = x + (u - x) * (j + 0.5) / n;
        const cy = y + (v - y) * (j + 0.5) / n;
        const point = d => [cx + (y - v) * d / len, cy + (u - x) * d / len];
        const plus = inside(...point(near)), minus = inside(...point(-near));
        if (plus === minus) { counts.ambiguous++; continue; }
        const dir = plus ? -1 : 1;
        counts.sampled++;
        if (!hasInk(...point(-near * dir), stock)) { counts.paper++; continue; }
        const outer = point((b - near) * dir);
        if (inside(...outer)) { counts.adjacent++; continue; }
        if (hasInk(...point(near * dir), white) && hasInk(...outer, white)) counts.covered++;
        else counts.short++;
      }
    }
  }
  return counts;
}

export function raster(s, g, box, key, layers) {
  const plate = plateKeys.includes(key);
  // Clear masks are indexed for the composite, but only their source deposits ink.
  if (!plate) layers = layers.filter(l => l.sourceId == null ||
    ['foil', 'silver'].includes(l.finish) || (key === 'cmyk' && l.finish === 'emboss'));
  const scale = key === 'rgb' ? 8 : 300 / 25.4;
  const w = Math.round(box.Wmm * scale), h = Math.round(box.Hmm * scale);
  const tooLarge = (x, y) => x * y > 36_000_000 || Math.max(x, y) > 16384;
  if (tooLarge(w, h)) {
    throw deliveryError('画幅超过栅格上限，可导出结构稿或减小尺寸。',
      'Raster too large. Export the dieline or reduce the dimensions.');
  }
  for (const l of layers) {
    if (l.kind === 'image' && l.finish && l.finish !== 'none' &&
      (tooLarge(l.w * scale, l.h * scale) || tooLarge(l.img.naturalWidth, l.img.naturalHeight))) {
      throw deliveryError('工艺遮罩尺寸过大，请缩小原图或放置尺寸。',
        'Oversized finish mask. Reduce source or placed dimensions.');
    }
  }
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
  // Account for the two independent integer-pixel roundings in the image XObject.
  ctx.scale(w / (box.Wmm * scale), h / (box.Hmm * scale));
  ctx.translate(-box.ox * scale, -box.oy * scale);
  function fill(l) {
    if (plate) return processOf(l, s.embDir) === key ? '#000' : '#fff';
    if (key === 'rgb') {
      if (l.finish === 'foil') return s.foilColor3d;
      if (l.finish === 'silver') return s.silverColor3d;
    }
  }
  if (box.b > 0) {
    for (const l of layers) {
      const panel = clipPtsOf(g.panels, l);
      ctx.save();
      clipBand(ctx, panel ? [panel] : g.fills, scale, box.b);
      drawLayer(ctx, l, scale, fill(l));
      ctx.restore();
    }
  }
  // Ink printed beyond a cut must never contaminate another physical face.
  const tint = /^#[a-f\d]{6}$/i.test(s.paperTint3d) ? s.paperTint3d : s.paper3d && paperPreset(s.paper3d).color;
  const paper = key === 'rgb' && tint ? tint : '#ffffff';
  ctx.fillStyle = paper;
  sheetPath(ctx, g.fills.map(pts => alignEdges(pts, box, w, h)), scale);
  ctx.fill(); ctx.clip();
  for (const l of layers) drawLayer(ctx, l, scale, fill(l), alignEdges(clipPtsOf(g.panels, l), box, w, h));

  const rgba = ctx.getImageData(0, 0, w, h).data;
  cv.width = cv.height = 0;
  const stock = paper.slice(1).match(/../g).map(c => parseInt(c, 16));
  const bleed = sampleBleed(g, box, w, h, rgba, stock);
  return { rgba, w, h, bleed, dpi: scale * 25.4 };
}
