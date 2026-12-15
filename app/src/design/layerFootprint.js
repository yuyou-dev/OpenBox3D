import {bboxOf} from './layers.js';

// Shared by the change-of-template overlay and the print preflight.
export const SAFE_MARGIN_MM=3;

export function layerPolygon(l) {
  const [x, y, w, h] = bboxOf(l), cx = x + w / 2, cy = y + h / 2, r = (l.rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([px, py]) => [cx + (px - cx) * c - (py - cy) * s, cy + (px - cx) * s + (py - cy) * c]);
}
export const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const intersects = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
const inside = (p, poly) => { let hit = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit; } return hit; };
const pointSegment = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, u = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0; return Math.hypot(a[0] + u * dx - p[0], a[1] + u * dy - p[1]); };
export const edgesOf = poly => poly.map((p, i) => [p, poly[(i + 1) % poly.length]]);
export function segmentPolygonDistance(a, b, poly) {
  if (inside(a, poly) || inside(b, poly) || edgesOf(poly).some(([c, d]) => intersects(a, b, c, d))) return 0;
  return Math.min(...poly.map(p => pointSegment(p, a, b)), ...edgesOf(poly).flatMap(([c, d]) => [pointSegment(a, c, d), pointSegment(b, c, d)]));
}

export function holeConflicts(layer, g) {
  const poly=layerPolygon(layer);
  return (g.holes || []).filter(hole=>{
    if (layer.scope!=='sheet' && layer.panelId && hole.panelId && layer.panelId!==hole.panelId) return false;
    if(hole.r>0){
      const center=[hole.cx,hole.cy];
      return segmentPolygonDistance(center,center,poly)<hole.r+SAFE_MARGIN_MM;
    }
    return inside(poly[0],hole.pts) || edgesOf(hole.pts).some(([a,b])=>segmentPolygonDistance(a,b,poly)<SAFE_MARGIN_MM);
  });
}
