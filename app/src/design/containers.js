// 设计容器：面板命中、旧图层归属、参数变化重映射。容器几何始终来自 geomOf。
import { bboxOf } from './layers.js';

export const bboxOfPts = pts => pts.reduce((b, p) => [
  Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])
], [Infinity, Infinity, -Infinity, -Infinity]);

export function pointInPolygon(pt, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if (((a[1] > pt[1]) !== (b[1] > pt[1]))
      && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / ((b[1] - a[1]) || 1e-12) + a[0]) inside = !inside;
  }
  return inside;
}

export const heroContainerOf = g => (g.panels || []).find(p => p.role === 'hero' && p.surface === 'outside') || null;
export const containerById = (g, id) => id == null ? null : (g.panels || []).find(p => p.panelId === id) || null;
export const clipPtsOf = (panels, layer) => {
  const panel = layer && layer.panelId != null ? (panels || []).find(p => p.panelId === layer.panelId) : null;
  return panel ? panel.pts : null;
};

export function containerAt(g, pt) {
  return (g.panels || []).filter(p => pointInPolygon(pt, p.pts))
    .sort((a, b) => {
      const aa = bboxOfPts(a.pts), bb = bboxOfPts(b.pts);
      return (aa[2] - aa[0]) * (aa[3] - aa[1]) - (bb[2] - bb[0]) * (bb[3] - bb[1]);
    })[0] || null;
}

export function containerOfLayer(g, layer) {
  const bound = containerById(g, layer.panelId);
  if (bound) return bound;
  const b = bboxOf(layer), hit = containerAt(g, [b[0] + b[2] / 2, b[1] + b[3] / 2]);
  return hit || heroContainerOf(g);
}

export function bindLayerToContainer(layer, g) {
  const panel = containerOfLayer(g, layer);
  return panel && layer.panelId !== panel.panelId ? { ...layer, panelId: panel.panelId } : layer;
}

export const bindLayersToContainers = (layers, g) => layers.map(l => bindLayerToContainer(l, g));

const round = v => Math.round(v * 1000) / 1000;
const panelBox = panel => bboxOfPts(panel.pts);

// Use only defined image and shape bounds. Font metrics can depend on the viewer.
export function outsideFace(layer, panel) {
  if (!panel || layer.panelId == null || layer.kind === 'text') return false;
  const [x, y, w, h] = bboxOf(layer), [left, top, right, bottom] = panelBox(panel);
  const r = (layer.rot || 0) * Math.PI / 180;
  const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
  const dx = (w * c + h * s) / 2, dy = (w * s + h * c) / 2;
  const u = x + w / 2, v = y + h / 2;
  return u + dx <= left || u - dx >= right || v + dy <= top || v - dy >= bottom;
}

// 保留图层在旧容器内的相对中心；尺寸统一缩放，避免盒型参数变化时破坏宽高比。
export function reflowLayersToContainers(layers, oldG, nextG) {
  const nextHero = heroContainerOf(nextG);
  return layers.map(raw => {
    if (raw.panelId == null) return raw;
    const layer = bindLayerToContainer(raw, oldG);
    const from = containerOfLayer(oldG, layer);
    const to = containerById(nextG, from && from.panelId) || nextHero;
    if (!from || !to) return layer;
    const a = panelBox(from), b = panelBox(to);
    if (from.panelId === to.panelId && a.every((v, i) => v === b[i])) return raw;
    // A sparse legacy layer has no reliable center. Keep missing fields and do not create artwork.
    const fields = layer.kind === 'text' ? [layer.size] : [layer.w, layer.h];
    if (![layer.x, layer.y, ...fields].every(Number.isFinite)) return { ...layer, panelId: to.panelId };
    const aw = Math.max(1e-6, a[2] - a[0]), ah = Math.max(1e-6, a[3] - a[1]);
    const bw = Math.max(1e-6, b[2] - b[0]), bh = Math.max(1e-6, b[3] - b[1]);
    const lb = bboxOf(layer), nx = (lb[0] + lb[2] / 2 - a[0]) / aw, ny = (lb[1] + lb[3] / 2 - a[1]) / ah;
    const cx = b[0] + nx * bw, cy = b[1] + ny * bh, scale = Math.min(bw / aw, bh / ah);
    const resize = value => scale === 1 ? value : round(value * scale);
    if (layer.kind === 'text') {
      const size = resize(layer.size);
      return {
        ...layer, panelId: to.panelId, x: round(cx),
        y: round(cy + size * 0.345), size, heroPreset: undefined
      };
    }
    const w = resize(layer.w), h = resize(layer.h);
    return { ...layer, panelId: to.panelId, x: round(cx - w / 2), y: round(cy - h / 2), w, h, heroPreset: undefined };
  });
}
