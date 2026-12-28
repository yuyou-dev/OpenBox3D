// 精装盒结构页的面纸裱糊展开示意。
// 这是独立的展示几何：连续面纸承载分件灰板，不能替代 geomOf 的灰板开料权威或生产导出。
import { RIGID_PRODUCTION_SPECS } from './rigidProduction.js';
import { rigidLayout } from './templates.js';
import { ropeHolesOf } from './featureParameters.js';
import { expansionEntryOf, expansionHolesFor } from './expansionRegistry.js';

const r2 = v => Math.round(v * 100) / 100;
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const bbox = pts => pts.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
const pathOf = (polys, close = true) => polys.map(pts => 'M' + pts.map(p => r2(p[0]) + ' ' + r2(p[1])).join('L') + (close ? 'Z' : '')).join(' ');
export function rigidWrapGeomOf(s, t) {
  const originalState=s, variant=expansionEntryOf(s.tpl);
  if(variant?.baseTpl)s={...s,tpl:variant.baseTpl};
  if (!s.tpl.startsWith('rigid-')) throw new Error(`盒型 ${s.tpl} 不是灰板裱纸精装盒`);
  const kind = s.tpl.slice(6), layout = rigidLayout(s, t, kind), byId = new Map(layout.parts.map(p => [p.panelId || p.key, p]));
  const turn = s.parameterValues?.wrapTurnIn ?? RIGID_PRODUCTION_SPECS.find(p=>p.key==='wrapTurnIn').default;
  const gap = Math.max(3, t + 1), groups = [];
  const group = title => ({ title, paper: [], boards: [], connectors: [] });
  const addBoard = (g, id, x, y, rotate = false) => {
    const p = byId.get(id); if (!p) throw new Error(`${s.tpl} 缺少面纸示意板件 ${id}`);
    const w = rotate ? p.h : p.w, h = rotate ? p.w : p.h;
    // 成品俯看盖面、仰看底板，外侧阅读轴相反。孔和画稿绕同一个中心旋转。
    const sideAngle = (id.endsWith('-left')?-90:90) * (id.startsWith('lid-')?-1:1);
    const angle = rotate ? sideAngle : (id.endsWith('-back') || id==='rigid-sleeve-left') && p.up!=='bottom' ? 180 : 0;
    const holes = [...ropeHolesOf(s,id),...expansionHolesFor(originalState,id,[p.x,p.y,p.w,p.h])].map(hole => {
      const [u,v] = angle===90 ? [p.h-hole.cy,hole.cx] : angle===-90 ? [hole.cy,p.w-hole.cx] :
        angle===180 ? [p.w-hole.cx,p.h-hole.cy] : [hole.cx,hole.cy];
      return {...hole,cx:x+u,cy:y+v};
    });
    g.boards.push({ id, name: p.name, pts: rect(x, y, w, h), holes, angle });
    return { w, h };
  };
  const paperRect = g => {
    const b = bbox(g.boards.flatMap(x => x.pts));
    g.paper.push(rect(b[0] - turn, b[1] - turn, b[2] - b[0] + 2 * turn, b[3] - b[1] + 2 * turn));
  };
  const tray = (prefix, title) => {
    const g = group(title), centerId = prefix === 'lid' ? 'lid-top' : `${prefix}-bottom`, center = byId.get(centerId);
    const front = byId.get(`${prefix}-front`), back = byId.get(`${prefix}-back`), left = byId.get(`${prefix}-left`), right = byId.get(`${prefix}-right`);
    const x0 = left.h + gap, y0 = front.h + gap;
    const lid=prefix==='lid';
    addBoard(g, centerId, x0, y0);
    addBoard(g, `${prefix}-front`, x0, lid ? y0 + center.h + gap : 0);
    addBoard(g, `${prefix}-back`, x0, lid ? 0 : y0 + center.h + gap);
    addBoard(g, `${prefix}-left`, 0, y0, true); addBoard(g, `${prefix}-right`, x0 + center.w + gap, y0, true);
    const x1 = x0 + center.w, y1 = y0 + center.h, leftX = -turn, rightX = x1 + gap + right.h + turn, topY = -turn, bottomY = y1 + gap + back.h + turn;
    g.paper.push([[x0 - turn, topY], [x1 + turn, topY], [x1 + turn, y0 - turn], [rightX, y0 - turn], [rightX, y1 + turn], [x1 + turn, y1 + turn], [x1 + turn, bottomY], [x0 - turn, bottomY], [x0 - turn, y1 + turn], [leftX, y1 + turn], [leftX, y0 - turn], [x0 - turn, y0 - turn]]);
    groups.push(g);
  };
  const verticalStrip = (ids, title) => {
    const g = group(title); let y = 0;
    for (const id of ids) { const p = byId.get(id); addBoard(g, id, 0, y); y += p.h + gap; }
    paperRect(g); groups.push(g);
  };
  const horizontalStrip = (ids, title) => {
    const g = group(title); let x = 0;
    for (const id of ids) { const p = byId.get(id); addBoard(g, id, x, 0); x += p.w + gap; }
    paperRect(g); groups.push(g);
  };
  const bookLike = (ids, title) => {
    const g = group(title), bottom = byId.get(ids.bottom), front = byId.get(ids.front), left = byId.get(ids.left), right = byId.get(ids.right);
    const x0 = left.h + gap, y0 = front.h + gap;
    addBoard(g, ids.front, x0, 0); addBoard(g, ids.bottom, x0, y0); addBoard(g, ids.left, 0, y0, true); addBoard(g, ids.right, x0 + bottom.w + gap, y0, true);
    let y = y0 + bottom.h + gap;
    for (const id of ids.tail) { const p = byId.get(id); addBoard(g, id, x0, y); y += p.h + gap; }
    paperRect(g); groups.push(g);
  };

  if (s.tpl === 'rigid-lid-base' || s.tpl === 'rigid-rope-handle') { tray('base', '底盒连续面纸'); tray('lid', '上盖连续面纸'); }
  else if (s.tpl === 'rigid-drawer') { tray('drawer', '抽屉连续面纸'); verticalStrip(['rigid-sleeve-left', 'rigid-sleeve-top', 'rigid-sleeve-right', 'rigid-sleeve-bottom'], '外套连续面纸'); }
  else if (s.tpl === 'rigid-book-magnetic') bookLike({ bottom: 'book-bottom', front: 'book-front', left: 'book-left', right: 'book-right', tail: ['book-back', 'book-lid', 'book-magnetic-flap'] }, '书型盒连续面纸');
  else if (s.tpl === 'rigid-shoulder-neck') { tray('base', '底盒连续面纸'); horizontalStrip(['neck-front', 'neck-left', 'neck-back', 'neck-right'], '肩颈周长连续裱纸'); tray('lid', '上盖连续面纸'); }
  else if (s.tpl === 'rigid-collapsible') bookLike({ bottom: 'collapsible-bottom', front: 'collapsible-front', left: 'collapsible-left', right: 'collapsible-right', tail: ['collapsible-back', 'collapsible-lid', 'collapsible-magnetic-flap'] }, '可折叠盒连续面纸');

  // 将多张裱纸示意排到同一画布；只改变结构页展示坐标，不改变灰板开料、设计 UV 或 3D。
  let ox = 0, oy = 0, rowH = 0; const maxRow = 900, sheetGap = 42;
  for (const g of groups) {
    const b = bbox(g.paper.flat()); const w = b[2] - b[0], h = b[3] - b[1];
    if (ox && ox + w > maxRow) { ox = 0; oy += rowH + sheetGap; rowH = 0; }
    const dx = ox - b[0], dy = oy - b[1] + 12;
    for (const p of g.paper) for (const pt of p) { pt[0] += dx; pt[1] += dy; }
    for (const board of g.boards) { for (const pt of board.pts) { pt[0] += dx; pt[1] += dy; } for (const hole of board.holes) { hole.cx += dx; hole.cy += dy; } }
    g.titleAt = [ox + w / 2, oy + 4]; ox += w + sheetGap; rowH = Math.max(rowH, h + 12);
  }

  const papers = groups.flatMap(g => g.paper), boards = groups.flatMap(g => g.boards), all = papers.flat();
  const holes = boards.flatMap(board => board.holes), holePath = holes.map(h => `M${h.cx+h.r} ${h.cy}a${h.r} ${h.r} 0 1 0 ${-2*h.r} 0a${h.r} ${h.r} 0 1 0 ${2*h.r} 0Z`).join(' ');
  const sbb = bbox(all), vbb = [sbb[0], sbb[1] - 10, sbb[2] + 8, sbb[3] + 20];
  const safes = boards.map(board => { const b = bbox(board.pts), m = Math.min(3, (b[2] - b[0]) / 4, (b[3] - b[1]) / 4); return [b[0] + m, b[1] + m, b[2] - b[0] - 2 * m, b[3] - b[1] - 2 * m]; });
  const labels = groups.map(g => ({ x: g.titleAt[0], y: g.titleAt[1], name: g.title, fs: 4.2 })).concat(boards.map(board => { const b = bbox(board.pts); return { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 + 1.4, name: board.name, fs: Math.min(4, (b[3] - b[1]) * 0.22) }; }));
  const width = sbb[2] - sbb[0], height = sbb[3] - sbb[1];
  return {
    displayOnly: true, rigidLayer: 'wrap', wrapTurnIn: turn, hingeGap: gap, wrapSheetCount: groups.length, boardCount: boards.length,
    overviewBoards: groups.flatMap(g => g.boards.map(board => ({ panelId: board.id, pts: board.pts, angle: board.angle, group: g.title.replace('连续面纸', '').replace('连续裱纸', '') }))),
    segs: [], fills: papers, panels: [], holes, holePath, safes, labels, arcRuns: [], sbb, vbb,
    cutPath: holePath, creasePath: '', fillPath: pathOf(papers) + ' ' + holePath, boundaryPath: pathOf(papers), boardPath: pathOf(boards.map(board => board.pts)) + ' ' + holePath,
    safePath: safes.map(r => `M${r2(r[0])} ${r2(r[1])}h${r2(r[2])}v${r2(r[3])}h${r2(-r[2])}Z`).join(' '),
    dims: [{ gtf: `translate(${r2(sbb[0])} ${r2(sbb[3] + 12)})`, len: r2(width), mid: r2(width / 2), label: '' + r2(width) }],
    cutLen: 0, creaseLen: 0, cutN: 0, creaseN: 0, width, height
  };
}
