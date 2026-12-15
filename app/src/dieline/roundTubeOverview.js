// 圆筒整体展开仅表达装配关系；轮廓沿用真实分件几何，不新增切线、压痕或设计面。
import { geomOf } from './geom.js';
import { entries as roundEntries, layout as roundLayout } from './roundTubeTemplates.js';
import { layout as plannedLayout } from './plannedTubeTemplates.js';
import { layout as customRoundLayout } from './customDiamondRoundTemplates.js';

// 布局锚点与装配父件分别登记：肩颈和伸缩件保留侧支，同时让上下端件围绕筒身展开。
const arrangements = {
  'custom-diamond-counter-round': [
    ['lid-lower', 'body-wall', 'up'], ['lid-top', 'lid-lower', 'up'],
    ['bottom-disc', 'body-wall', 'down'], ['seam-strip', 'body-wall', 'right']
  ],
  'paper-tube-lid-base': [
    ['upper-wall', 'body-wall', 'up'], ['upper-disc', 'upper-wall', 'up'],
    ['lower-wall', 'body-wall', 'down'], ['bottom-disc', 'lower-wall', 'down']
  ],
  'paper-tube-shoulder': [
    ['neck-wall', 'body-wall', 'left'], ['upper-wall', 'neck-wall', 'up', 'body-wall'],
    ['upper-disc', 'upper-wall', 'up'], ['bottom-disc', 'body-wall', 'down']
  ],
  'paper-tube-push-up': [
    ['upper-wall', 'body-wall', 'up'], ['upper-disc', 'upper-wall', 'up'],
    ['lower-stop-ring', 'body-wall', 'down'], ['upper-stop-ring', 'body-wall', 'right'],
    ['moving-platform', 'body-wall', 'left']
  ],
  'paper-tube-plug-cap': [
    ['upper-plug-skirt', 'body-wall', 'up'], ['upper-plug-stop', 'upper-plug-skirt', 'up'],
    ['lower-plug-skirt', 'body-wall', 'down'], ['lower-plug-stop', 'lower-plug-skirt', 'down']
  ],
  'paper-tube-membrane': [
    ['upper-wall', 'body-wall', 'up'], ['upper-disc', 'upper-wall', 'up'],
    ['bottom-disc', 'body-wall', 'down'], ['membrane-seat', 'body-wall', 'left'],
    ['peel-membrane', 'membrane-seat', 'up']
  ],
  'paper-tube-shaker': [
    ['shaker-seat', 'body-wall', 'up'], ['fixed-sifter', 'shaker-seat', 'up'],
    ['rotary-shutter', 'fixed-sifter', 'up'], ['rotor-rim', 'rotary-shutter', 'right'],
    ['bottom-disc', 'body-wall', 'down']
  ],
  'paper-tube-telescope': [
    ['outer-stop', 'body-wall', 'up'], ['sliding-wall', 'outer-stop', 'right', 'body-wall'],
    ['sliding-top', 'sliding-wall', 'up'], ['inner-stop', 'sliding-wall', 'down'],
    ['bottom-disc', 'body-wall', 'down']
  ]
};
const boundsOf = pts => [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
const centerOf = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
const r2 = n => Math.round(n * 100) / 100;
const pathOf = (pts, close = false) => 'M' + pts.map(p => r2(p[0]) + ' ' + r2(p[1])).join('L') + (close ? 'Z' : '');
let lastKey = null, lastValue = null;

export function roundTubeOverviewGeomOf(s, t) {
  if (!Object.hasOwn(arrangements, s.tpl)) throw new Error(`圆筒整体展开不支持盒型：${s.tpl}`);
  // 只缓存最后一组几何输入；视口适配写回 k/tx/ty 时必须复用同一对象。
  const key = JSON.stringify([s.tpl, s.L, s.W, s.H, s.glue, t, s.bleed,
    s.parameterValues || {}, s.ovr || {}, s.typeOvr || {}]);
  if (key === lastKey) return lastValue;
  const layout = (s.tpl === 'custom-diamond-counter-round' ? customRoundLayout : roundEntries.some(e => e.id === s.tpl) ? roundLayout : plannedLayout)(s, t);
  const source = geomOf(s, t), panels = new Map(source.panels.map(p => [p.panelId, p]));
  const records = new Map(layout.parts.map(p => {
    const panel = panels.get(p.panelId);
    if (!panel) throw new Error(`圆筒整体展开缺少源面板：${p.panelId}`);
    return [p.panelId, { panelId: p.panelId, sourceBounds: boundsOf(panel.pts), shape: p.shape, parentId: null }];
  }));
  const gap = Math.max(24, s.L * .18);
  const place = (id, parentId, side, anchorId = parentId) => {
    const part = records.get(id), b = part.sourceBounds, w = b[2] - b[0], h = b[3] - b[1];
    let x = -w / 2, y = -h / 2;
    if (anchorId) {
      const a = records.get(anchorId).displayBounds, [cx, cy] = centerOf(a);
      x = cx - w / 2; y = cy - h / 2;
      if (side === 'up') y = a[1] - gap - h;
      if (side === 'down') y = a[3] + gap;
      if (side === 'left') x = a[0] - gap - w;
      if (side === 'right') x = a[2] + gap;
    }
    Object.assign(part, { parentId, dx: x - b[0], dy: y - b[1], displayBounds: [x, y, x + w, y + h] });
  };
  place('body-wall', null);
  for (const args of arrangements[s.tpl]) place(...args);
  if ([...records.values()].some(p => !p.displayBounds)) throw new Error('圆筒整体展开装配清单与真实零件不一致');

  const o = { displayOnly: true, geometryKind: 'assembly-overview', segs: [], panels: [], fills: [], holes: [],
    labels: [], dims: [], safes: [], arcRuns: [], sbb: [Infinity, Infinity, -Infinity, -Infinity],
    cutPath: '', creasePath: '', safePath: '', cutLen: 0, creaseLen: 0, cutN: 0, creaseN: 0,
    overviewParts: [...records.values()], overviewPartCount: records.size, connectionEdges: [] };
  const transformed = new Map();
  const moved = (point, p) => {
    if (!transformed.has(point)) transformed.set(point, [point[0] + p.dx, point[1] + p.dy]);
    return transformed.get(point);
  };
  for (const p of records.values()) {
    const panel = panels.get(p.panelId), b = p.displayBounds;
    o.fills.push(panel.pts.map(q => moved(q, p)));
    for (let i = 0; i < 2; i++) { o.sbb[i] = Math.min(o.sbb[i], b[i]); o.sbb[i + 2] = Math.max(o.sbb[i + 2], b[i + 2]); }
    for (const h of source.holes.filter(h => h.panelId === p.panelId))
      o.holes.push({ ...h, cx: h.cx + p.dx, cy: h.cy + p.dy, pts: h.pts.map(q => moved(q, p)) });
    const originalLabel = source.labels.find(l => l.name === panel.label);
    if (originalLabel) o.labels.push({ ...originalLabel, x: originalLabel.x + p.dx, y: originalLabel.y + p.dy });
    // 尺寸直接标在部件内部，避免主轴装配线穿过尺寸文字。数值仍取源轮廓的毫米尺寸。
    const [cx] = centerOf(b), w = p.sourceBounds[2] - p.sourceBounds[0], h = p.sourceBounds[3] - p.sourceBounds[1];
    o.labels.push({ x: cx, y: b[3] - Math.min(6, h / 5), fs: 2.8,
      name: p.shape === 'shell' ? `${r2(w)} × ${r2(h)} mm` : `⌀ ${r2(w)} mm` });
  }
  // 圆弧及其点均新建，不改动 geomOf 的点引用，也不改动 layout.parts 的 UV。
  for (const run of source.arcRuns) {
    const part = [...records.values()].find(p => {
      const b = p.sourceBounds, q = run.pts[0];
      return q[0] >= b[0] - 1e-6 && q[0] <= b[2] + 1e-6 && q[1] >= b[1] - 1e-6 && q[1] <= b[3] + 1e-6;
    });
    if (part) o.arcRuns.push({ ...run, pts: run.pts.map(q => moved(q, part)), p0: moved(run.p0, part),
      pc: moved(run.pc, part), p1: moved(run.p1, part), ...(run.ctr ? { ctr: moved(run.ctr, part) } : {}) });
  }
  for (const p of records.values()) {
    if (!p.parentId) continue;
    const a = records.get(p.parentId).displayBounds, b = p.displayBounds, ac = centerOf(a), bc = centerOf(b);
    let pts;
    // 关联线走组件间的空隙；每一条都登记真实父件，不能被导出当作刀线。
    if (Math.abs(ac[0] - bc[0]) > Math.abs(ac[1] - bc[1])) {
      const right = bc[0] > ac[0], start = [a[right ? 2 : 0], ac[1]], end = [b[right ? 0 : 2], bc[1]], x = (start[0] + end[0]) / 2;
      pts = [start, [x, start[1]], [x, end[1]], end];
    } else {
      const down = bc[1] > ac[1], start = [ac[0], a[down ? 3 : 1]], end = [bc[0], b[down ? 1 : 3]], y = (start[1] + end[1]) / 2;
      pts = [start, [start[0], y], [end[0], y], end];
    }
    o.connectionEdges.push({ from: p.parentId, to: p.panelId, pts });
  }
  o.holePath = o.holes.map(h => pathOf(h.pts, true)).join(' ');
  o.fillPath = o.fills.map(pts => pathOf(pts, true)).join(' ') + (o.holePath ? ' ' + o.holePath : '');
  o.boundaryPath = o.fillPath;
  o.connectionPath = o.connectionEdges.map(edge => pathOf(edge.pts)).join(' ');
  o.vbb = [o.sbb[0] - 8, o.sbb[1] - 8, o.sbb[2] + 8, o.sbb[3] + 8];
  lastKey = key; lastValue = o;
  return o;
}
