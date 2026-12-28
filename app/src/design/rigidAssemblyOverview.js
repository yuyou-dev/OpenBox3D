// 分件精装的设计整体示意：只排列源面板，不生成面纸、里纸或五金生产轮廓。
import { bboxOfPts } from './containers.js';
import {moonFanOverviewOf} from './moonFanOverview.js';

export const RIGID_ASSEMBLY_IDS = ['rigid-double-door', 'rigid-opposed-drawers', 'rigid-friction-hinged', 'rigid-case-handle', 'rigid-octagonal'];
const center = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
const rotate = ([x, y], angle) => { const r = angle * Math.PI / 180; return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)]; };
const path = points => 'M' + points.map(p => p.join(' ')).join('L');

export function rigidAssemblyOverviewOf(s, t, sourceG, options = {}) {
  if(s.tpl==='custom-moon-fan')return moonFanOverviewOf(s,t,sourceG,options);
  if (!RIGID_ASSEMBLY_IDS.includes(s.tpl) && s.tpl!=='custom-heart-lid-base') return null;
  const gap = options.gap ?? Math.max(3, t + 1), sheetGap = Math.max(24, gap * 2), panels = new Map(sourceG.panels.map(p => [p.panelId, p])), groups = [];
  if (!Number.isFinite(gap) || gap < 0) throw new Error('整体示意间隙须为非负毫米数');
  const shape = (id, angle = 0) => {
    const p = panels.get(id); if (!p) throw new Error(`${s.tpl} 整体示意缺少真实面板 ${id}`);
    const origin = center(bboxOfPts(p.pts)), bounds = bboxOfPts(p.pts.map(q => rotate([q[0] - origin[0], q[1] - origin[1]], angle)));
    return { panelId: id, angle, w: bounds[2] - bounds[0], h: bounds[3] - bounds[1] };
  };
  const group = title => { const g = { title, records: [], links: [] }; groups.push(g); return g; };
  const add = (g, id, x, y, angle = 0, title = g.title) => {
    if (groups.some(v => v.records.some(p => p.panelId === id))) throw new Error(`${s.tpl} 整体示意重复面板 ${id}`);
    const p = { ...shape(id, angle), target: [x, y], group: title }; g.records.push(p); return p;
  };
  const bounds = records => bboxOfPts(records.flatMap(p => [[p.target[0] - p.w / 2, p.target[1] - p.h / 2], [p.target[0] + p.w / 2, p.target[1] + p.h / 2]]));
  const link = (g, a, b) => {
    // 关联端点停在板件包围边界上；蓝线仅表示装配归属，不是压痕或印刷内容。
    const dx = b.target[0] - a.target[0], dy = b.target[1] - a.target[1];
    const edge = (p, sign) => { const k = Math.min(dx ? p.w / 2 / Math.abs(dx) : Infinity, dy ? p.h / 2 / Math.abs(dy) : Infinity); return [p.target[0] + sign * dx * k, p.target[1] + sign * dy * k]; };
    g.links.push([edge(a, 1), edge(b, -1)]);
  };
  const tray = (prefix, title, bottomId = `${prefix}-bottom`) => {
    const g = group(title), b = add(g, bottomId, 0, 0), f = shape(`${prefix}-front`), k = shape(`${prefix}-back`), l = shape(`${prefix}-left`, -90), r = shape(`${prefix}-right`, 90);
    const sign = bottomId.endsWith('-top') ? 1 : -1;
    const front = add(g, f.panelId, 0, sign*((b.h + f.h) / 2 + gap)), back = add(g, k.panelId, 0, -sign*((b.h + k.h) / 2 + gap), 180);
    const left = add(g, l.panelId, -(b.w + l.w) / 2 - gap, 0, sign*90), right = add(g, r.panelId, (b.w + r.w) / 2 + gap, 0, -sign*90);
    for (const p of [front, back, left, right]) link(g, b, p);
    return { g, bottom: b, front, back, left, right };
  };
  const strip = (g, ids, y, title = g.title) => {
    const widths = ids.map(id => shape(id).w), total = widths.reduce((a, b) => a + b, 0) + gap * (ids.length - 1); let x = -total / 2;
    return ids.map((id, i) => { const p = add(g, id, x + widths[i] / 2, y, 0, title); x += widths[i] + gap; return p; });
  };

  if (s.tpl === 'custom-heart-lid-base') {
    for(const prefix of ['base','lid']) {
      const g=group(prefix==='base'?'心形底盒':'心形上盖');
      const center=add(g,prefix+'-plate',0,0,180);
      const ids=sourceG.panels.map(p=>p.panelId).filter(id=>id.startsWith(prefix+'-wall-'));
      const height=shape(ids[0]).h;
      for(let i=0;i<ids.length;i+=12) strip(g,ids.slice(i,i+12),center.h/2+height/2+gap+(i/12)*(height+gap));
    }
  } else if (s.tpl === 'rigid-double-door') {
    const { g, left, right } = tray('base', '底盒');
    for (const [side, wall, direction, angle] of [['left', left, -1, -90], ['right', right, 1, 90]]) {
      const title = side === 'left' ? '左门与书脊' : '右门与书脊', spineShape = shape(`door-${side}-spine`, angle), lidShape = shape(`door-${side}-lid`, angle);
      const spine = add(g, spineShape.panelId, wall.target[0] + direction * ((wall.w + spineShape.w) / 2 + gap), 0, angle, title);
      const lid = add(g, lidShape.panelId, spine.target[0] + direction * ((spine.w + lidShape.w) / 2 + gap), 0, -angle, title);
      link(g, wall, spine); link(g, spine, lid);
    }
    const b = bounds(g.records), stop = shape('door-centre-stop', 90);
    add(g, stop.panelId, 0, b[3] + gap + stop.h / 2, 90, '门缝下止挡 · 内部配件');
  } else if (s.tpl === 'rigid-opposed-drawers') {
    const left = tray('drawer-left', '左抽屉'), sleeve = group('中央外套'), right = tray('drawer-right', '右抽屉');
    let y = 0, previous;
    for (const [id, angle] of [['sleeve-roof', 0], ['sleeve-front', 0], ['sleeve-floor', 180], ['sleeve-back', 180]]) {
      const size = shape(id), p = add(sleeve, id, 0, y + size.h / 2, angle); if (previous) link(sleeve, previous, p); previous = p; y += size.h + gap;
    }
    const divider = shape('sleeve-centre-divider'); add(sleeve, divider.panelId, 0, y + divider.h / 2, 0, '外套中央隔板 · 内部配件');
    y += divider.h + gap;
    const stops = ['left-sleeve-stop', 'right-sleeve-stop']; strip(sleeve, stops, y + Math.max(...stops.map(id => shape(id).h)) / 2, '套口止挡 · 内部配件');
    for (const [side, assembly] of [['left', left], ['right', right]]) {
      const b = bounds(assembly.g.records), stop = shape(`${side}-drawer-stop`);
      add(assembly.g, stop.panelId, 0, b[3] + gap + stop.h / 2, 0, `${side === 'left' ? '左' : '右'}抽屉后止挡 · 内部配件`);
    }
  } else if (s.tpl === 'rigid-friction-hinged') {
    const { g, back } = tray('base', '底盒与翻盖'), lidSize = shape('friction-lid'), tongueSize = shape('friction-tongue');
    const lid = add(g, lidSize.panelId, 0, back.target[1] + (back.h + lidSize.h) / 2 + gap, 0);
    const tongue = add(g, tongueSize.panelId, 0, lid.target[1] + (lid.h + tongueSize.h) / 2 + gap, 180, '纸质插锁舌');
    link(g, back, lid); link(g, lid, tongue);
    const receiver = group('接收夹层 · 内部配件');
    strip(receiver, ['receiver-left-spacer', 'receiver-inner', 'receiver-right-spacer'], 0);
  } else if (s.tpl === 'rigid-case-handle') {
    tray('case-base', '下硬壳 · 五金安装孔'); tray('case-lid', '上硬壳 · 五金安装孔', 'case-lid-top');
  } else if (s.tpl === 'rigid-octagonal') {
    // 八面墙按对应边环绕底/盖展示；使用九宫位留出净间隙，避免高墙在切角外相交。
    // 墙角度由真实八边板的边向量派生，切角尺寸变化不改变面板身份。
    for (const prefix of ['base', 'lid']) {
      const g = group(prefix === 'base' ? '八边底盒' : '八边上盖'), middle = add(g, `${prefix}-plate`, 0, 0), plate = panels.get(middle.panelId), c = center(bboxOfPts(plate.pts));
      const walls = plate.pts.map((p, i) => {
        const q = plate.pts[(i + 1) % plate.pts.length], midpoint = [(p[0] + q[0]) / 2 - c[0], (p[1] + q[1]) / 2 - c[1]];
        // 盖面俯视时 +Z 正面在下，底板仰视时正面在上。
        if (prefix==='lid') midpoint[1] *= -1;
        const angle = Math.atan2((q[1] - p[1])*(prefix==='lid'?-1:1), q[0] - p[0]) * 180 / Math.PI;
        return { ...shape(`${prefix}-wall-${i}`, angle), col: Math.sign(Math.abs(midpoint[0]) < 1e-6 ? 0 : midpoint[0]), row: Math.sign(Math.abs(midpoint[1]) < 1e-6 ? 0 : midpoint[1]) };
      });
      // 直边中点可能因浮点残差偏移；真实轴向边应居中，而非落入角墙位置。
      for (const w of walls) { if (Math.abs(Math.sin(w.angle * Math.PI / 180)) < 1e-6) w.col = 0; if (Math.abs(Math.cos(w.angle * Math.PI / 180)) < 1e-6) w.row = 0; }
      const cols = [-1, 0, 1].map(v => Math.max(v === 0 ? middle.w : 0, ...walls.filter(p => p.col === v).map(p => p.w)));
      const rows = [-1, 0, 1].map(v => Math.max(v === 0 ? middle.h : 0, ...walls.filter(p => p.row === v).map(p => p.h)));
      for (const w of walls) {
        const x = w.col * ((cols[1] + cols[w.col + 1]) / 2 + gap), y = w.row * ((rows[1] + rows[w.row + 1]) / 2 + gap);
        const wall = add(g, w.panelId, x, y, w.angle); link(g, middle, wall);
      }
    }
  }

  // 分组使用真实包围尺寸依次横排，变参后重算；保留组内关系而不缩放长条或大板。
  let x = 0;
  for (const g of groups) {
    const b = bounds(g.records), dx = x - b[0], dy = -b[1];
    for (const p of g.records) p.target = [p.target[0] + dx, p.target[1] + dy];
    for (const line of g.links) for (const q of line) { q[0] += dx; q[1] += dy; }
    x += b[2] - b[0] + sheetGap;
  }
  const records = groups.flatMap(g => g.records);
  if (records.length !== panels.size || records.some(p => !panels.has(p.panelId))) throw new Error(`${s.tpl} 整体示意必须完整覆盖所有真实面板`);
  return { records, connectionPath: groups.flatMap(g => g.links).map(path).join(' '), displayGap: gap };
}
