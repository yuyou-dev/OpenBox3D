import { dielineClearanceOf } from './dielineClearance.js';
// 刀版预检：外轮廓闭合、零长度线、共线重复、裁切自交与窄缝筛查。只读正式几何，不修改 geomOf。
// 共线重复在输出时由 dedupedLines 合并（裁切优先于压痕），因此报告为警告。
import {coveredIntervals,TOL} from '../design/segmentCoverage.js';
export {coveredIntervals};
const linesOf = segs => segs.flatMap((s, si) => s.pts.slice(1).map((b, i) => ({ t: s.t, a: s.pts[i], b, si })));
const lengthOf = pts => pts.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);

const coveredLength = ({ out }) => out.reduce((n, [s, e]) => n + e - s, 0);

export function dielineAuditOf(g, { minimumCutDistanceMm = 1 } = {}) {
  const issues = [], add = (severity, code, message, extra = {}) => issues.push({ severity, code, message, ...extra });
  if (g.displayOnly) return { issues, checked: false };
  const zero = g.segs.filter(s => lengthOf(s.pts) < 0.01).length;
  if (zero) add('error', 'DIE_ZERO_LENGTH', `刀版含 ${zero} 条零长度线段；刀模无法制作`);
  // 外轮廓：板件填充的外露边（不与其他板件共边）必须完全落在裁切线上。
  const edges = g.fills.flatMap((f, fi) => f.map((p, i) => ({ a: p, b: f[(i + 1) % f.length], fi })));
  const cuts = linesOf(g.segs.filter(s => s.t === 'cut')).map(l => [l.a, l.b]);
  let openLength = 0, openAt = null;
  for (const e of edges) {
    const own = coveredIntervals(e.a, e.b, []), L = own.L;
    if (L < TOL) continue;
    const covered = coveredLength(coveredIntervals(e.a, e.b, [...edges.filter(o => o.fi !== e.fi).map(o => [o.a, o.b]), ...cuts]));
    const missing = L - covered;
    if (missing > 0.1) { openLength += missing; openAt ||= e.a.map(v => Math.round(v * 10) / 10); }
  }
  if (openLength > 0) add('error', 'DIE_OPEN_CONTOUR', `外轮廓约 ${openLength.toFixed(1)} mm 没有裁切线，刀版未闭合（起点约 ${openAt.join(', ')} mm）`, { lengthMm: +openLength.toFixed(2) });
  // 声明的内孔须有一条完整、闭合的裁切路径。插缝等开放刀线不属于内孔。
  for (const hole of g.holes || []) {
    const pts = g.segs.find(s => s.holeId === hole.id && s.t === 'cut')?.pts;
    if (!pts || pts.length < 4 || Math.hypot(pts[0][0]-pts.at(-1)[0], pts[0][1]-pts.at(-1)[1]) > 1e-7) {
      add('error', 'DIE_OPEN_CONTOUR', `开孔 ${hole.id} 缺少闭合裁切线`, {holeId:hole.id, panelId:hole.panelId});
    }
  }
  const dup = { cut: 0, crease: 0, mixed: 0 }, lines = linesOf(g.segs);
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const p = lines[i], q = lines[j];
    if (p.si === q.si) continue;
    if (coveredLength(coveredIntervals(p.a, p.b, [[q.a, q.b]])) > TOL) dup[p.t === q.t ? p.t : 'mixed']++;
  }
  if (dup.cut) add('warning', 'DIE_DUPLICATE_CUT', `${dup.cut} 处裁切线重叠；输出时已合并为单刀`);
  if (dup.mixed) add('warning', 'DIE_CUT_OVER_CREASE', `${dup.mixed} 处裁切线与压痕线重叠；输出时保留裁切、去掉重叠压痕，请核对结构意图`);
  if (dup.crease) add('warning', 'DIE_DUPLICATE_CREASE', `${dup.crease} 处压痕线重叠；输出时已合并`);
  const clearance = dielineClearanceOf(g, minimumCutDistanceMm);
  if (clearance.crossings.length) add('error', 'DIE_SELF_INTERSECTION', `${clearance.crossings.length} 处裁切线内部相交；请修正刀版后导出`, { count: clearance.crossings.length, locations: clearance.crossings.slice(0,20) });
  if (clearance.near.length) add('warning', 'DIE_MIN_CLEARANCE', `裁切线间距最小 ${Math.min(...clearance.near.map(p=>p.distanceMm)).toFixed(3)} mm，低于 ${minimumCutDistanceMm} mm 筛查值；须由刀模厂按材料及设备确认`, { minimumMm: minimumCutDistanceMm, distanceMm: Math.min(...clearance.near.map(p=>p.distanceMm)), count: clearance.near.length, locations: clearance.near.slice(0,20) });
  return { issues, checked: true, minimumCutDistanceMm };
}

// 输出用：按裁切→压痕顺序逐段扣除已输出的共线部分，返回不重叠的线段。
export function dedupedLines(g) {
  const kept = [], out = [];
  for (const t of ['cut', 'crease']) for (const l of linesOf(g.segs.filter(s => s.t === t))) {
    const { L, out: covered } = coveredIntervals(l.a, l.b, kept);
    if (L < 1e-9) continue;
    const at = s => [l.a[0] + (l.b[0] - l.a[0]) * s / L, l.a[1] + (l.b[1] - l.a[1]) * s / L];
    let from = 0;
    for (const [s, e] of [...covered, [L, L]]) { if (s - from > TOL) out.push({ t, a: at(from), b: at(s), si: l.si }); from = Math.max(from, e); }
    kept.push([l.a, l.b]);
  }
  return out;
}
