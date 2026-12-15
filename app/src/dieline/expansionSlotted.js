// FEFCO 第 12 版实页 19–22：六种不同封口结构。以压线基准尺寸建模；纸厚补偿须另行核样。
// 本模块不依赖注册表或渲染器，2D 板片与 3D 折叠树共同使用 layout()。
const mm = (key, label, meaning, minimum, maximum, value, role = 'manufacturing') => ({ key, label, meaning, role, unit: 'mm', minimum, maximum, default: value, step: 1 });
const feature = (key, label, meaning, minimum, maximum, value) => mm(key, label, meaning, minimum, maximum, value, 'feature');
const configs = [
  ['0205', '内摇盖对口外盖搭接箱', 19, '八片摇盖深度均为 L/2；短侧内盖对口，长侧外盖搭接', []],
  ['0206', '内盖对口外盖全叠箱', 20, '长侧外盖深 W、短侧内盖深 L/2；内层对口、外层全叠', []],
  ['0209', '内折口沿开顶箱', 21, '顶部四片短口沿内折，底部四片 W/2 摇盖；保留中央开口', [feature('rimDepth', '口沿内折深度 v', '上端四片短口沿从盒口向内折入的制造深度，须保留中央开口', 10, 100, 25)]],
  ['0210', '同侧双插盖瓦楞盒', 21, '同一长侧上下连接全盖与圆角插舌；短侧配矩形防尘翼', [feature('tuckDepth', '插舌深度', '全盖远端插入对侧箱壁的舌片制造深度；不是盖面深度', 8, 60, 25)]],
  ['0211', '异侧双插盖瓦楞盒', 21, '上下全盖分属相对长侧，各配圆角插舌；短侧配防尘翼', [feature('tuckDepth', '插舌深度', '上下全盖各自的圆角插舌制造深度', 8, 60, 25)]],
  ['0212', '上插盖下对口瓦楞盒', 22, '上端全盖加插舌、下端四片 W/2 摇盖；上下封口方式不同', [feature('tuckDepth', '顶盖插舌深度', '仅作用于顶盖远端的圆角插舌，不改变底部摇盖', 8, 60, 25)]]
];
export const entries = configs.map(([code, name, sourcePage, summary, featureSpecs]) => ({
  id: `fefco-${code}`, code, name, sourcePage, standardCode: code, summary,
  manufacturingLimit: `L≥W，制造接头小于 W/2。${['0205', '0206'].includes(code) ? '本稿要求 L<2W，避免 L/2 摇盖超过对侧箱壁。' : code === '0209' ? '口沿必须满足 2v<W，保留中央开口。' : '插舌深度须小于 H/2 与 W/2。'}这些是当前模板工程限制；纸厚与压溃补偿、开槽刀宽及封箱强度均须打样核定。`,
  productClass: 'corrugated-case', familyId: Number(code) >= 210 ? 'tube' : 'slotted',
  defaultMatId: 'fluteB', materialSystemIds: ['corrugated-board'], featureSpecs,
  parameters: {
    title: `${name}压线基准制造尺寸 · mm`, convention: 'manufacturing',
    dimensions: [
      mm('L', '长侧压线宽 L', `${code} 两条纵压线之间的长侧制造宽度；非成品净内长`, 100, 1200, 250),
      mm('W', '短侧压线宽 W', `${code} 两条纵压线之间的短侧制造宽度；盖面跨距基准`, 70, 1000, 180),
      mm('H', '箱身压线高 H', `${code} 上下封口压线之间的箱身制造高度；纸厚与压溃补偿待核`, 70, 1000, 180)
    ],
    construction: [mm('glue', '纵向制造接头', '纵向箱身连接片的展开宽度，接合方式与强度须按材料打样', 15, 80, 30)]
  }
}));
const byId = new Map(entries.map(entry => [entry.id, entry]));
const featureValues = s => ({ ...Object.fromEntries((byId.get(s.tpl)?.featureSpecs || []).map(p => [p.key, p.default])), ...(s.parameterValues || {}) });
export function validate(s) {
  const entry = byId.get(s.tpl);
  if (!entry) return '';
  const values = { ...s, ...featureValues(s) };
  for (const p of [...entry.parameters.dimensions, ...entry.parameters.construction, ...entry.featureSpecs]) {
    if (!Number.isFinite(values[p.key]) || values[p.key] < p.minimum || values[p.key] > p.maximum) return `${p.label}须在 ${p.minimum}–${p.maximum} mm 范围内`;
  }
  if (s.L < s.W) return '本款长侧压线宽 L 不得小于短侧压线宽 W';
  if (s.glue >= s.W / 2) return '纵向制造接头须小于短侧压线宽的一半';
  if (['fefco-0205', 'fefco-0206'].includes(s.tpl) && s.L >= 2 * s.W) return 'L/2 摇盖须小于 W，避免超过对侧箱壁；请减小 L 或增加 W';
  if (s.tpl === 'fefco-0209' && values.rimDepth * 2 >= s.W) return '两侧内折口沿须保留中央开口：2v 必须小于 W';
  if (entry.featureSpecs.some(p => p.key === 'tuckDepth') && values.tuckDepth >= Math.min(s.H / 2, s.W / 2)) return '插舌深度须小于箱身压线高及短侧压线宽的一半';
  return '';
}
const meta = (panelId, role = 'structural') => ({ panelId, role, surface: 'outside', up: 'top' });
const rectangle = (width, height) => [[0, 0], [0, height], [width, height], [width, 0]];
// 插舌全宽、远端两角圆弧；32 段采样在 2D 和 3D 完全复用，不借用内收的卡纸 tuck 形状。
const tongue = (width, height) => {
  const r = Math.min(4, height / 3, width / 8), pts = [[0, 0], [0, height - r]];
  for (let i = 1; i <= 16; i++) { const a = Math.PI - i * Math.PI / 32; pts.push([r + r * Math.cos(a), height - r + r * Math.sin(a)]); }
  pts.push([width - r, height]);
  for (let i = 1; i <= 16; i++) { const a = Math.PI / 2 - i * Math.PI / 32; pts.push([width - r + r * Math.cos(a), height - r + r * Math.sin(a)]); }
  pts.push([width, 0]); return pts;
};
export function layout(s) {
  const error = validate(s); if (error) throw new Error(error);
  if (!byId.has(s.tpl)) throw new Error(`未知扩展开槽箱：${s.tpl}`);
  const { L, W, H, glue } = s, f = featureValues(s), code = s.tpl.slice(-4), widths = [W, L, W, L], xs = [0, W, W + L, 2 * W + L, 2 * (W + L)];
  const ids = ['side-left', 'front', 'side-right', 'back'];
  const walls = ids.map((id, i) => ({ ...meta(id, i === 1 ? 'hero' : 'design'), x: xs[i], y: 0, width: widths[i], height: H, pts: rectangle(widths[i], H).map(([x, y]) => [xs[i] + x, y]) }));
  const ends = [];
  for (const top of [true, false]) for (let column = 0; column < 4; column++) {
    const long = column % 2 === 1, name = `${top ? 'top' : 'bottom'}-${ids[column]}`;
    let depth, kind = 'flap', hasTongue = false;
    if (code === '0205') depth = L / 2;
    else if (code === '0206') depth = long ? W : L / 2;
    else if (code === '0209') { depth = top ? f.rimDepth : W / 2; kind = top ? 'rim' : 'flap'; }
    else if (code === '0212' && !top) depth = W / 2;
    else {
      const lidColumn = !top && code === '0211' ? 3 : 1;
      if (long && column !== lidColumn) continue;
      depth = long ? W : W / 2; kind = long ? 'lid' : 'dust'; hasTongue = long;
    }
    const x = xs[column], y = top ? -depth : H;
    const p = { ...meta(name), top, column, x, y, width: widths[column], height: depth, kind, outline: rectangle(widths[column], depth), hasTongue };
    p.pts = p.outline.map(([u, v]) => [x + u, top ? -v : H + v]);
    if (hasTongue) {
      const d = f.tuckDepth, outline = tongue(p.width, d);
      p.tongue = { ...meta(`${name}-tuck`), x, y: top ? -depth - d : H + depth, width: p.width, height: d, outline,
        pts: outline.map(([u, v]) => [x + u, top ? -depth - v : H + depth + v]) };
    }
    ends.push(p);
  }
  const joint = { ...meta('manufacturing-joint'), x: -glue, y: 0, width: glue, height: H, pts: [[0, 0], [-glue, 5], [-glue, H - 5], [0, H]] };
  return { L, W, H, glue, widths, xs, walls, ends, joint, panels: [...walls, ...ends.flatMap(p => p.tongue ? [p, p.tongue] : [p]), joint] };
}
export function generate(c, s, t) {
  const d = layout(s), { H, xs, ends } = d, cuts = new Set();
  const cut = pts => {
    for (let i = 1; i < pts.length; i++) {
      const pair = [pts[i - 1], pts[i]], key = pair.map(p => p.join(',')).sort().join('|');
      if (!cuts.has(key)) { cuts.add(key); c.cut(pair); }
    }
  };
  for (const p of d.panels) { c.fill(p.pts); c.region(p.pts, meta(p.panelId, p.role)); }
  d.walls.forEach((p, i) => { c.safeR(p.x, 0, p.width, H); c.label(p.x + p.width / 2, H / 2, ['左侧', '正面', '右侧', '背面'][i]); });
  cut(d.joint.pts); c.crease([[0, 0], [0, H]]);
  for (let i = 1; i < 4; i++) c.crease([[xs[i], 0], [xs[i], H]]);
  cut([[xs[4], 0], [xs[4], H]]);
  for (const top of [true, false]) for (let column = 0; column < 4; column++) {
    const p = ends.find(p => p.top === top && p.column === column), y = top ? 0 : H;
    if (!p) { cut([[xs[column], y], [xs[column + 1], y]]); continue; }
    c.crease([[p.x, y], [p.x + p.width, y]]);
    // 每片两侧开槽；不同深度共享开槽在较浅末端拆分，避免重叠刀线。
    for (const boundary of [column, column + 1]) {
      const other = ends.find(q => q.top === top && q.column === (boundary === column ? column - 1 : column + 1));
      const shallow = Math.min(p.height, other?.height ?? p.height), sign = top ? -1 : 1, x = xs[boundary];
      cut([[x, y], [x, y + sign * shallow]]);
      if (p.height > shallow) cut([[x, y + sign * shallow], [x, y + sign * p.height]]);
    }
    const freeY = top ? -p.height : H + p.height;
    if (p.tongue) {
      c.crease([[p.x, freeY], [p.x + p.width, freeY]]); cut(p.tongue.pts);
      c.label(p.x + p.width / 2, p.tongue.y + p.tongue.height / 2, '插舌', 2.5);
    } else cut([[p.x, freeY], [p.x + p.width, freeY]]);
    c.label(p.x + p.width / 2, p.y + p.height / 2, p.kind === 'rim' ? '内折口沿' : p.kind === 'lid' ? '全盖' : p.kind === 'dust' ? '防尘翼' : column % 2 ? '外摇盖' : '内摇盖', 2.7);
  }
  const bottom = Math.max(H, ...d.panels.flatMap(p => p.pts.map(point => point[1])));
  c.dimH(-d.glue, xs[4], bottom + 12, String(c.fmt(xs[4] + d.glue))); c.dimV(0, H, xs[4] + 10, String(c.fmt(H)));
}
export function pieces(s, t) {
  const d = layout(s), { L, W, H, xs } = d;
  const wallMeta = i => ({ ...meta(d.walls[i].panelId, d.walls[i].role), uv: [xs[i], 0, d.widths[i], H] });
  const endNodes = (column, topEdge, bottomEdge) => d.ends.filter(p => p.column === column).map(p => ({
    edge: p.top ? topEdge : bottomEdge, out: p.height, shape: column % 2 ? 'rect' : 'slotted-inner',
    ...meta(p.panelId), uv: [p.x, p.y, p.width, p.height], attach: p.top ? 't' : 'b',
    kids: p.tongue ? [{ edge: 'far', out: p.tongue.height, outline: p.tongue.outline, ...meta(p.tongue.panelId), uv: [p.tongue.x, p.tongue.y, p.width, p.tongue.height], attach: p.top ? 't' : 'b', offsetZ: -0.55 * t }] : []
  }));
  const tree = { lx: L, ly: H, ...wallMeta(1), kids: [
    { edge: 'xmin', out: W, ...wallMeta(0), attach: 'l', kids: [...endNodes(0, 'xmin', 'xmax'), { edge: 'far', out: d.glue, shape: 'glue', ...meta('manufacturing-joint'), uv: [-d.glue, 0, d.glue, H], attach: 'l' }] },
    { edge: 'xmax', out: W, ...wallMeta(2), attach: 'r', kids: [...endNodes(2, 'xmax', 'xmin'), { edge: 'far', out: L, ...wallMeta(3), attach: 'r', kids: endNodes(3, 'xmin', 'xmax') }] },
    ...endNodes(1, 'far', 'near')
  ] };
  return [{ tree, sign: -1, lift: Math.max(W, ...d.ends.map(p => p.height + (p.tongue?.height || 0))), off: [0, 0], stand: true }];
}
