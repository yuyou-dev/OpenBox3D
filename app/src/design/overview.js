// 设计排版适配层：仅平移/旋转，不缩放、不镜像；工程、烘焙与导出始终使用源坐标。
import { rigidWrapGeomOf } from '../dieline/rigidWrap.js';
import { roundTubeOverviewGeomOf } from '../dieline/roundTubeOverview.js';
import { boxCatalogEntryOf } from '../catalog/boxCatalog.js';
import { specialtyEntryOf } from '../dieline/specialtyRegistry.js';
import { bboxOfPts, containerOfLayer, pointInPolygon } from './containers.js';
import { bboxOf } from './layers.js';
import { rigidAssemblyOverviewOf } from './rigidAssemblyOverview.js';

const center = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
const path = pts => 'M' + pts.map(p => p.join(' ')).join('L') + 'Z';
export function visualBoundsOf(layer) {
  const b = bboxOf(layer), r = (layer.rot || 0) * Math.PI / 180;
  const w = Math.abs(b[2] * Math.cos(r)) + Math.abs(b[3] * Math.sin(r)), h = Math.abs(b[2] * Math.sin(r)) + Math.abs(b[3] * Math.cos(r));
  return [b[0] + (b[2] - w) / 2, b[1] + (b[3] - h) / 2, w, h];
}
export function designPanelName(g, panel) {
  if (!panel) return '未绑定';
  const source = g.panels.find(p => p.panelId === panel.panelId) || panel;
  const c = center(bboxOfPts(source.pts));
  const labels = g.labels.filter(l => pointInPolygon([l.x, l.y], source.pts));
  labels.sort((a, b) => Math.hypot(a.x - c[0], a.y - c[1]) - Math.hypot(b.x - c[0], b.y - c[1]));
  const name = source.label || labels[0]?.name || source.panelId;
  return ({ 前墙: '正面', 后墙: '背面', 左墙: '左侧面', 右墙: '右侧面' })[name] || name;
}
export function rotateVector(point, angle = 0) {
  const r = angle * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  return [point[0] * c - point[1] * s, point[0] * s + point[1] * c];
}
export function mapPoint(mapping, point, inverse = false) {
  if (!mapping) return point;
  const from = inverse ? mapping.target : mapping.source, to = inverse ? mapping.source : mapping.target;
  const p = rotateVector([point[0] - from[0], point[1] - from[1]], inverse ? -mapping.angle : mapping.angle);
  return [p[0] + to[0], p[1] + to[1]];
}
function mapLayer(layer, mapping, inverse = false) {
  if (!mapping) return layer;
  const b = bboxOf(layer), c = mapPoint(mapping, [b[0] + b[2] / 2, b[1] + b[3] / 2], inverse);
  return { ...layer, x: c[0] + layer.x - b[0] - b[2] / 2, y: c[1] + layer.y - b[1] - b[3] / 2,
    rot: (layer.rot || 0) + (inverse ? -mapping.angle : mapping.angle) };
}
export function designOverviewOf(s, t, sourceG, options = {}) {
  if(sourceG?.rigidProduction)return null; // 整纸已有印面坐标，不再映射回灰板示意
  const entry = boxCatalogEntryOf(s.tpl);
  let overview, records;
  if (entry?.productClass === 'paper-tube') {
    overview = roundTubeOverviewGeomOf(s, t);
    records = overview.overviewParts.map(p => ({ ...p, target: center(p.displayBounds), angle: 0, group: '圆筒' }));
  } else if (entry?.productClass === 'rigid-set-up-box') {
    if (specialtyEntryOf(s.tpl)) {
      overview = rigidAssemblyOverviewOf(s, t, sourceG, options);
      if (!overview) return null;
      records = overview.records;
    } else {
      overview = rigidWrapGeomOf(s, t);
      // 老稿仍是独立灰板。图稿页只留组标题，不把结构示意误称为连续面纸。
      overview.labels=overview.labels.slice(0,overview.wrapSheetCount).map(l=>({
        ...l,name:l.name.replace(/连续(面纸|裱纸)/,' · 灰板分件')
      }));
      records = overview.overviewBoards.map(p => ({ ...p, target: center(bboxOfPts(p.pts)) }));
    }
  } else return null;
  const maps = new Map(records.map(p => {
    const panel = sourceG.panels.find(x => x.panelId === p.panelId);
    return [p.panelId, { ...p, source: center(bboxOfPts(panel.pts)) }];
  }));
  // 不得悄悄漏面；新增结构若没有完整排布，应继续提供原始分件视图。
  if (maps.size !== sourceG.panels.length || sourceG.panels.some(p => !maps.has(p.panelId))) return null;
  const panels = sourceG.panels.map(p => ({ ...p, pts: p.pts.map(q => mapPoint(maps.get(p.panelId), q)) }));
  const holes = (sourceG.holes || []).map(h => {
    const m = maps.get(h.panelId), mapped = { ...h };
    if (Number.isFinite(h.cx) && Number.isFinite(h.cy)) [mapped.cx, mapped.cy] = mapPoint(m, [h.cx, h.cy]);
    if (h.pts) mapped.pts = h.pts.map(p => mapPoint(m, p));
    return mapped;
  });
  const bounds = bboxOfPts(panels.flatMap(p => p.pts));
  const panelPath = panels.map(p => path(p.pts)).join(' '), holePath = holes.filter(h => h.pts?.length).map(h => path(h.pts)).join(' ');
  const labels = panels.map(p => { const [x, y] = center(bboxOfPts(p.pts)); return { x, y, name: designPanelName(sourceG, p), fs: 2.8 }; });
  const g = { ...sourceG, displayOnly: true, geometryKind: 'design-overview', segs: [], dims: [], arcRuns: [], cutLen: 0, creaseLen: 0, cutN: 0, creaseN: 0,
    panels, holes, labels: [...labels,...(overview.labels||[])], fills: panels.map(p => p.pts), safes: [], holePath, sbb: bounds, vbb: [bounds[0] - 12, bounds[1] - 24, bounds[2] + 12, bounds[3] + 12],
    width: bounds[2] - bounds[0], height: bounds[3] - bounds[1],
    fillPath: panelPath + ' ' + holePath, cutPath: panelPath + ' ' + holePath, safePath: '', creasePath: '' };
  return { g, maps, sourceG, connectionPath: overview.connectionPath,groupLabels:overview.labels||[],
    toLayer: l => { const panel = containerOfLayer(sourceG, l); return mapLayer({ ...l, panelId: panel?.panelId ?? l.panelId }, maps.get(panel?.panelId)); },
    fromLayer: l => mapLayer(l, maps.get(l.panelId), true) };
}
