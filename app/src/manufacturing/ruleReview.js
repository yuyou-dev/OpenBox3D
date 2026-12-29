// 理论核型：用行业通用的结构规则交叉核对正式几何。它是软件契约与实物打样之间的一级，
// 不代替打样；阈值来自 FEFCO / ECMA 结构惯例与常见印后经验，规则来源逐条写明。
import { tuckEndCount } from '../dieline/expansionRegistry.js';
import { boxCatalogEntryOf } from '../catalog/boxCatalog.js';
import { dielineAuditOf } from './dielineAudit.js';
import { manufacturingConnectionsOf } from './connections.js';
import { parameterSpecOf } from '../dieline/parameterSpecs.js';
import { valuesOf as valuesOfBag } from '../dieline/plannedBagTemplates.js';

export const RULE_REVIEW_PROFILE = 'engineering-rules-v1';
const SOURCE = {
  die: '刀模制作惯例：外轮廓闭合、无零长度与重复刀线',
  board: '包装行业选材经验：板材厚度与盒体尺寸匹配',
  comp: '纸盒结构设计惯例：每道折线吸收约 0.5–1 倍板厚，面板 = 内尺寸 + 补偿',
  glue: 'ECMA / FEFCO 惯例：纸盒糊口 12–15 mm；E/F 微瓦楞接舌 15–25 mm；B/C 瓦楞接舌 30–40 mm',
  tuck: 'ECMA 插舌盒惯例：封口板深 = 侧面宽，插舌深约侧面宽 1/4–3/4，防尘翼不超过开口半长',
  rsc: 'FEFCO 0201/0204：外摇盖深 = 箱宽一半并加板厚补偿，对口于中线',
  olap: 'FEFCO 0202：外摇盖部分搭接，深度大于箱宽一半、小于箱宽',
  seal: '粘封端盒惯例：前后封口板合计长于侧面宽，搭接 10–25 mm 上胶',
  tube: '纸管天地盖惯例：盖内径 = 管身外径 + 0–1 mm 径向余隙（滑配）',
  fol: 'FEFCO 0203：全搭接外摇盖深约等于箱宽',
  lid: '天地盖惯例：盖内尺寸 = 底盒外尺寸 + 0–1.5 mm/边余隙',
  drawer: '抽屉盒惯例：外套内腔 = 抽屉外尺寸 + 0–1 mm/边余隙',
  mailer: '飞机盒（FEFCO 0427）惯例：盖板不小于底面，前插舌可插入前墙',
  size: '折叠纸盒成型经验：内尺寸过小难以成型或上机',
  bag: '手提纸袋惯例：侧折各占袋宽一半，方底折片 = 侧折宽一半 + 15–25 mm 搭接，袋口翻边 30–60 mm；平封/尖底折封 15–30 mm',
  bagSeam: '制袋惯例：纸袋纵缝搭接 15–25 mm（窄于 10 mm 承重时易开缝）',
  bagBoard: '制袋选纸经验：250–300 g/m² 纸约可做 450 mm 以内的手提袋，更大袋需加厚或加强'
};
const HALF_FLAP_RSC = ['fefco-0201', 'corrugated-0201-grip', 'corrugated-0201-vent', 'fefco-0200', 'fefco-0204', 'fefco-0212'];
// 带独立插舌面板的封口（瓦楞 0210–0212、挂钩盒等）：封口板 + 插舌 + 两侧防尘翼
const TUCK_PANELS = [['top-front', 'up'], ['top-back', 'up'], ['bottom-front', 'down'], ['bottom-back', 'down']];
const LID_BASE = ['lidbase', 'rigid-lid-base', 'rigid-lid-window', 'rigid-rope-handle'];
const DRAWERS = ['drawer', 'rigid-drawer', 'rigid-drawer-pull-hole', 'rigid-drawer-ribbon'];
const MAILERS = ['mailer', 'fefco-0427'];
const FLAT_BAGS = ['paper-bag-v-bottom', 'paper-bag-return-mailer'];
const BOARD_LIMITS = { paperboard: t => t < 0.4 ? 250 : t < 0.5 ? 320 : 400, 'corrugated-board': t => t < 1 ? 300 : t < 2 ? 450 : t < 4 ? 800 : 1200, 'greyboard-wrap': t => t < 2 ? 220 : t < 2.5 ? 350 : t < 3 ? 500 : 650 };
const r1 = v => Math.round(v * 10) / 10;

function measure(g) {
  const box = pts => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); const b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; return { x0: b[0], y0: b[1], x1: b[2], y1: b[3], w: b[2] - b[0], h: b[3] - b[1] }; };
  const panels = Object.fromEntries((g.panels || []).map(p => [p.panelId, box(p.pts)]));
  const fills = (g.fills || []).map(box), points = g.segs.flatMap(s => s.pts);
  // 与面板某边相接的填充块深度（如防尘翼）
  const flap = (id, dir) => { const p = panels[id]; if (!p) return null; let m = 0; for (const f of fills) {
    const ox = Math.min(f.x1, p.x1) - Math.max(f.x0, p.x0), oy = Math.min(f.y1, p.y1) - Math.max(f.y0, p.y0), e = 0.05;
    if (dir === 'up' && ox > 1 && Math.abs(f.y1 - p.y0) < e) m = Math.max(m, f.h);
    if (dir === 'down' && ox > 1 && Math.abs(f.y0 - p.y1) < e) m = Math.max(m, f.h);
  } return m; };
  // 面板某边外侧、在面板跨度内的刀线最远距离（插舌只画刀线，不登记填充）
  const reach = (id, dir) => { const p = panels[id]; if (!p) return null; let m = 0; for (const [x, y] of points) {
    if (x <= p.x0 + 0.5 || x >= p.x1 - 0.5) continue;
    if (dir === 'up' && y < p.y0) m = Math.max(m, p.y0 - y); if (dir === 'down' && y > p.y1) m = Math.max(m, y - p.y1);
  } return m; };
  return { panels, flap, reach };
}

export function ruleReviewOf(s, g, t) {
  const rules = [], entry = boxCatalogEntryOf(s.tpl), system = entry?.materialSystems?.[0];
  const add = (id, title, source, status, measured, expected) => rules.push({ id, title, source, status, measured, expected });
  const check = (id, title, source, ok, measured, expected, failAs = 'fail') => add(id, title, source, ok ? 'pass' : failAs, measured, expected);
  if (g.displayOnly) return summarize(s, [{ id: 'G-display', title: '投影参考，无展开刀版', source: SOURCE.die, status: 'na' }], t);
  const die = dielineAuditOf(g).issues;
  const open = die.find(i => i.code === 'DIE_OPEN_CONTOUR');
  check('G-01', '外轮廓和内孔闭合', SOURCE.die, !open, open?.message || '闭合', '外露边全部有裁切线，内孔刀线闭合');
  check('G-02', '无零长度线段', SOURCE.die, !die.some(i => i.code === 'DIE_ZERO_LENGTH'), '', '无');
  const overlaps = die.filter(i => /DUPLICATE|OVER_CREASE/.test(i.code));
  check('G-03', '无重叠刀线', SOURCE.die, !overlaps.length, overlaps.map(i => i.message).join('；') || '无', '无（输出时会合并，但模板应修正）', 'warn');
  const bag = entry?.productClass === 'paper-bag';
  const limit = bag ? (t < 0.4 ? 450 : 600) : BOARD_LIMITS[system]?.(t), maxDim = Math.max(s.L, s.W, s.H);
  if (limit) check('G-04', '板材厚度与尺寸匹配', bag ? SOURCE.bagBoard : SOURCE.board, maxDim <= limit, `最大内尺寸 ${maxDim} mm，板厚 ${t} mm`, `≤ ${limit} mm`, 'warn');
  if (system === 'paperboard') check('G-05', '最小成型尺寸', SOURCE.size, Math.min(s.L, s.W, s.H) >= 15, `最小内尺寸 ${Math.min(s.L, s.W, s.H)} mm`, '≥ 15 mm', 'warn');
  const m = measure(g), P = m.panels;
  // 筒式盒身：正背面对应 L，侧面对应 W，高度对应 H。内尺寸输入时面板应大于内尺寸，外尺寸输入时应小于外尺寸。
  const semantic = dimensionSemanticOf(s.tpl);
  if (P.front && P['side-left'] && P.back && semantic !== 'reference') {
    const sign = semantic === 'inside' ? 1 : -1;
    const comps = [['正面宽', P.front.w, s.L], ['背面宽', P.back.w, s.L], ['侧面宽', P['side-left'].w, s.W], ['盒身高', P.front.h, s.H]].map(([n, v, d]) => [n, sign * (v - d)]);
    const bad = comps.filter(([, c]) => c < -0.01 || c > 3 * t + 0.01);
    check('G-06', `面板厚度补偿（按${semantic === 'inside' ? '内' : '外'}尺寸）`, SOURCE.comp, !bad.length, comps.map(([n, c]) => `${n} ${sign > 0 ? '+' : '−'}${r1(c)}`).join('，'), `${sign > 0 ? '大于内尺寸' : '小于外尺寸'} 0 ~ ${r1(3 * t)} mm`, bad.some(([, c]) => c < -0.01) ? 'fail' : 'warn');
  } else if (P.front && P['side-left'] && P.back) add('G-06', '面板厚度补偿', SOURCE.comp, 'na', '尺寸按压线基准输入', '不适用');
  let glueParts = [];
  try { glueParts = manufacturingConnectionsOf(s, t, g).parts.filter(p => p.role === 'glue' && p.source?.roleSource !== 'tray-ear'); } catch { glueParts = []; }
  if (glueParts.length && ['paperboard', 'corrugated-board'].includes(system)) {
    // 以刀版上实际糊口/粘舌的窄边为准（部分盒型的 glue 参数另有含义，如底脚宽）。
    const glue = r1(Math.min(...glueParts.map(p => { const xs = p.pts.map(q => q[0]), ys = p.pts.map(q => q[1]); return Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); })));
    const [lo, hi, hardLo] = bag ? [15, 25, 10] : system === 'paperboard' ? [12, 15, 8] : t <= 1.6 ? [15, 25, 12] : [30, 40, 25];
    // 偏窄会粘不牢（不合格）；偏宽只多耗材料，不判为问题。
    add('G-07', bag ? '纵缝搭接宽' : system === 'corrugated-board' ? '接舌宽度' : '糊口宽度', bag ? SOURCE.bagSeam : SOURCE.glue, glue < hardLo ? 'fail' : glue < lo ? 'warn' : 'pass', `${glue} mm`, `≥ ${lo} mm（常用 ${lo}–${hi}，不得小于 ${hardLo}）`);
    if (P['side-left'] && glueParts.length === 1) check('G-08', '糊口窄于相邻侧面', SOURCE.glue, glue <= P['side-left'].w - 2, `${glue} / 侧面 ${r1(P['side-left'].w)} mm`, '糊口 ≤ 侧面宽 − 2 mm');
  }
  const tuckEnds=tuckEndCount(s.tpl);
  if (tuckEnds) {
    const side = P['side-left'].w, closures = tuckEnds===2 ? [['top', 'up'], ['bottom', 'down']] : [['top', 'up']];
    for (const [id, dir] of closures) {
      const name = id === 'top' ? '顶' : '底';
      check(`T-${id}-01`, `${name}封口板深 = 侧面宽`, SOURCE.tuck, Math.abs(P[id].h - side) <= t + 0.2, `${r1(P[id].h)} / 侧面 ${r1(side)} mm`, `差值 ≤ ${r1(t + 0.2)} mm`);
      const tuck = m.reach(id, dir), lo = Math.max(10, 0.25 * s.W), hi = Math.min(0.8 * s.W + 10, s.H);
      add(`T-${id}-02`, `${name}插舌深度`, SOURCE.tuck, tuck >= lo && tuck <= hi ? 'pass' : tuck >= 6 && tuck <= s.W + 5 ? 'warn' : 'fail', `${r1(tuck)} mm`, `${r1(lo)}–${r1(hi)} mm`);
    }
    for (const [,dir] of closures) {
      const dust = Math.max(m.flap('side-left', dir), m.flap('side-right', dir)), half = s.L / 2;
      const low = Math.min(0.25 * s.L, 0.4 * s.W);
      add(`T-dust-${dir}`, `${dir === 'up' ? '顶' : '底'}防尘翼深度`, SOURCE.tuck, dust <= half - t / 2 && dust >= low ? 'pass' : dust <= half ? 'warn' : 'fail', `${r1(dust)} mm`, `${r1(low)}–${r1(half - t / 2)} mm（不超过开口半长）`);
    }
  }
  const corrugated = system === 'corrugated-board';
  for (const [id, dir] of TUCK_PANELS.filter(([id]) => P[id] && P[`${id}-tuck`] && P['side-left'])) {
    const side = P['side-left'].w, name = id.startsWith('top') ? '顶' : '底', tuck = P[`${id}-tuck`].h;
    check(`T-${id}-01`, `${name}封口板深 = 侧面宽`, SOURCE.tuck, Math.abs(P[id].h - side) <= t + 0.2, `${r1(P[id].h)} / 侧面 ${r1(side)} mm`, `差值 ≤ ${r1(t + 0.2)} mm`);
    // 瓦楞插舌按板厚取下限（插入后须压住防尘翼），纸板按侧面宽比例
    const lo = corrugated ? Math.max(20, 6 * t) : Math.max(10, 0.25 * s.W), hi = corrugated ? Math.min(s.W / 2, s.H) : Math.min(0.8 * s.W + 10, s.H);
    add(`T-${id}-02`, `${name}插舌深度`, SOURCE.tuck, tuck >= lo && tuck <= hi ? 'pass' : tuck >= 6 && tuck <= s.W ? 'warn' : 'fail', `${r1(tuck)} mm`, `${r1(lo)}–${r1(hi)} mm`);
    const dust = Math.max(P[`${dir === 'up' ? 'top' : 'bottom'}-side-left`]?.h || 0, P[`${dir === 'up' ? 'top' : 'bottom'}-side-right`]?.h || 0), half = s.L / 2, low = Math.min(0.25 * s.L, 0.4 * s.W);
    if (dust) add(`T-${id}-dust`, `${name}防尘翼深度`, SOURCE.tuck, dust <= half - t / 2 && dust >= low ? 'pass' : dust <= half ? 'warn' : 'fail', `${r1(dust)} mm`, `${r1(low)}–${r1(half - t / 2)} mm（不超过开口半长）`);
  }
  if (s.tpl === 'carton-seal-end') for (const end of ['top', 'bottom']) {
    const a = P[`${end}-front`], b = P[`${end}-back`];
    if (!a || !b) continue;
    const lap = a.h + b.h - P['side-left'].w;
    add(`S-${end}`, `${end === 'top' ? '顶' : '底'}封口搭接`, SOURCE.seal, lap >= 10 && lap <= 25 ? 'pass' : lap >= 6 ? 'warn' : 'fail', `${r1(lap)} mm`, '10–25 mm');
  }
  if (s.tpl === 'fefco-0202') for (const id of ['top-front', 'top-back', 'bottom-front', 'bottom-back'].filter(id => P[id])) {
    const over = P[id].h - s.W / 2;
    check(`R-${id}`, `${id} 搭接摇盖深度`, SOURCE.olap, over >= t && over <= s.W / 2 - t, `${r1(P[id].h)} mm（宽一半 +${r1(over)}）`, `宽一半 + ${r1(t)}~${r1(s.W / 2 - t)} mm`);
  }
  if (P['body-wall'] && s.tpl.startsWith('paper-tube-')) {
    // 卷绕壁展开长 = π × 外径；外套盖：盖内径 − 被套壁外径；内插盖：管身内径 − 插裙外径
    const D = id => P[id].w / Math.PI, fit = P['upper-wall'] ? [D('upper-wall') - 2 * t, D(P['neck-wall'] ? 'neck-wall' : 'body-wall'), '盖与管身'] : P['upper-plug-skirt'] ? [D('body-wall') - 2 * t, D('upper-plug-skirt'), '插盖裙与管身'] : null;
    if (fit) { const clear = (fit[0] - fit[1]) / 2; add('P-01', `${fit[2]}径向余隙`, SOURCE.tube, clear >= 0 && clear <= 1 ? 'pass' : clear >= -0.2 && clear <= 2 ? 'warn' : 'fail', `${r1(clear)} mm`, '0–1 mm'); }
  }
  if (HALF_FLAP_RSC.includes(s.tpl)) {
    for (const id of ['top-front', 'top-back', 'bottom-front', 'bottom-back'].filter(id => P[id] && !P[`${id}-tuck`])) {
      const over = P[id].h - s.W / 2;
      add(`R-${id}`, `${id} 摇盖深度`, SOURCE.rsc, over >= -0.5 && over <= 1.5 * t ? 'pass' : over >= -3 && over <= 3 * t ? 'warn' : 'fail', `${r1(P[id].h)} mm（宽一半 +${r1(over)}）`, `宽一半 + 0~${r1(1.5 * t)} mm`);
    }
  }
  if (s.tpl === 'fefco-0203') for (const id of ['top-front', 'bottom-front'].filter(id => P[id])) {
    const over = P[id].h - s.W;
    check(`R-${id}`, `${id} 全搭接摇盖深度`, SOURCE.fol, over >= -0.5 && over <= 3 * t, `${r1(P[id].h)} mm（宽 +${r1(over)}）`, `宽 + 0~${r1(3 * t)} mm`);
  }
  if (MAILERS.includes(s.tpl)) {
    const lid = P['mailer-lid'], bottom = P['mailer-bottom'];
    check('M-01', '盖板覆盖底面', SOURCE.mailer, lid.w >= bottom.w - 0.01 && lid.h >= bottom.h - 0.01, `盖 ${r1(lid.w)}×${r1(lid.h)} / 底 ${r1(bottom.w)}×${r1(bottom.h)}`, '盖 ≥ 底');
    const tuck = m.flap('mailer-lid', 'up');
    check('M-02', '前插舌深度', SOURCE.mailer, tuck >= Math.min(15, s.H * 0.4) && tuck <= s.H, `${r1(tuck)} mm`, `${r1(Math.min(15, s.H * 0.4))}–${s.H} mm`, 'warn');
  }
  const lid = P['lid-top'] || P['lid-bottom'], base = P['base-bottom'] || (P['body-front'] && P['body-left'] ? { w: P['body-front'].w, h: P['body-left'].w } : null);
  if (lid && base && (LID_BASE.includes(s.tpl) || /^fefco-03/.test(s.tpl))) {
    for (const [axis, l, b] of [['长', lid.w, base.w], ['宽', lid.h, base.h]]) {
      const clear = (l - b - 2 * t) / 2;
      add(`L-${axis}`, `盖与底盒${axis}向余隙`, SOURCE.lid, clear >= 0 && clear <= 1.5 ? 'pass' : clear >= -0.2 && clear <= 2.5 ? 'warn' : 'fail', `${r1(clear)} mm/边`, '0–1.5 mm/边');
    }
  }
  if (s.tpl.startsWith('paper-bag-') && P['bag-front-bottom'] && P['bag-right-front-body']) {
    const gusset = P['bag-right-front-body'].w;
    check('B-01', '侧折宽 = 袋宽一半', SOURCE.bag, Math.abs(gusset - s.W / 2) <= 1, `${r1(gusset)} mm`, `${r1(s.W / 2)} ± 1 mm`);
    if (FLAT_BAGS.includes(s.tpl)) {
      // 平封/尖底：底封区只是折回胶接的封合舌，按封合深度核对，不套用方底搭接。
      const seal = valuesOfBag(s).bottomSealDepth;
      add('B-02', '底部折封深度', SOURCE.bag, seal >= 15 && seal <= 30 ? 'pass' : seal >= 10 && seal <= 40 ? 'warn' : 'fail', `${r1(seal)} mm`, '15–30 mm');
    } else {
      const bottom = P['bag-front-bottom'].h - s.W / 2;
      add('B-02', '方底折片搭接量', SOURCE.bag, bottom >= 15 && bottom <= 25 ? 'pass' : bottom >= 10 && bottom <= 35 ? 'warn' : 'fail', `${r1(bottom)} mm`, '15–25 mm');
    }
    if (P['bag-front-turn']) add('B-03', '袋口翻边', SOURCE.bag, P['bag-front-turn'].h >= 30 && P['bag-front-turn'].h <= 60 ? 'pass' : 'warn', `${r1(P['bag-front-turn'].h)} mm`, '30–60 mm');
  }
  const fit=g.rigidProduction?.fit;
  if(fit?.kind==='sleeve'){
    // 套筒板宽轴、抽拉轴不能通过取长短边推断。两端齐口，顶板跨两侧墙。
    const source='TruePack Global · Drawer + Sleeve 样例，未扣纸胶厚度';
    const top=P['rigid-sleeve-top'],side=P['rigid-sleeve-left'],floor=P['drawer-bottom'];
    for(const [axis,delta] of [['宽',top.w-2*t-floor.h],['高',side.w-(s.H+t)]])
      add('D-'+axis,'外套与抽屉'+axis+'向余隙',source,Math.abs(delta-1.6)<.001?'pass':'fail',r1(delta/2)+' mm/边','0.8 mm/边');
    const offset=Math.max(Math.abs(top.h-floor.w),Math.abs(side.h-floor.w));
    add('D-L','套筒两端齐口',source,offset<.001?'pass':'fail',r1(offset)+' mm','0 mm');
  }else if(fit?.kind==='book'){
    const source='TruePack Global · Magnetic Flap 样例，未核验五金和胶层';
    const wrap=g.rigidProduction.parts.find(p=>p.id==='case-wrap');
    for(const [id,label,actual,target] of [
      ['S','独立书脊',P['book-spine'].h,s.H+2*t],
      ['F','磁吸前襟',P['book-magnetic-flap'].h,s.H+t],
      ['H','书壳三处铰缝合计',wrap.h-2*wrap.turn-P['book-spine'].h-P['book-magnetic-flap'].h-2*P['book-lid'].h,6*t]
    ])add('M-'+id,label,source,Math.abs(actual-target)<.001?'pass':'fail',r1(actual)+' mm',r1(target)+' mm');
  }else if (DRAWERS.includes(s.tpl)) {
    const top = P['sleeve-top'] || P['rigid-sleeve-top'], side = P['sleeve-side-left'] || P['rigid-sleeve-left'], drawerFloor = P['drawer-bottom'];
    if (top && side && drawerFloor) {
      const length = Math.max(top.w, top.h), across = Math.min(top.w, top.h), height = Math.abs(side.w - length) > Math.abs(side.h - length) ? side.w : side.h, dw = Math.min(drawerFloor.w, drawerFloor.h);
      for (const [axis, sleeve, drawer] of [['宽', across, dw + 2 * t], ['高', height, s.H + t]]) {
        const clear = (sleeve - drawer) / 2;
        add(`D-${axis}`, `外套与抽屉${axis}向余隙`, SOURCE.drawer, clear >= 0 && clear <= 1 ? 'pass' : clear >= -0.2 && clear <= 2 ? 'warn' : 'fail', `${r1(clear)} mm/边`, '0–1 mm/边');
      }
    }
  }
  return summarize(s, rules, t);
}

export function dimensionSemanticOf(tpl) {
  const labels = (parameterSpecOf(tpl)?.dimensions || []).map(d => d.label || '');
  if (labels.length && labels.every(l => l.includes('内'))) return 'inside';
  if (labels.length && labels.every(l => l.includes('外'))) return 'outside';
  return 'reference';
}

function summarize(s, rules, t) {
  const count = k => rules.filter(r => r.status === k).length;
  const family = rules.some(r => !r.id.startsWith('G-') && r.status !== 'na');
  const status = count('fail') ? 'failed' : !family ? 'partial' : count('warn') ? 'passed-with-warnings' : 'passed';
  return { profile: RULE_REVIEW_PROFILE, tpl: s.tpl, size: { L: s.L, W: s.W, H: s.H, t }, status, familyRules: family, counts: { pass: count('pass'), warn: count('warn'), fail: count('fail'), na: count('na') }, rules };
}

export const RULE_REVIEW_LABELS = { passed: '理论核型通过', 'passed-with-warnings': '理论核型通过（有提示）', partial: '仅通用规则核对', failed: '理论核型未通过' };

// 交付记录用：只保留结论和未通过项，完整规则表见 ruleReviewOf。
export const ruleReviewSummary = r => r && { profile: r.profile, status: r.status, label: RULE_REVIEW_LABELS[r.status], physicalSample: false, counts: r.counts, findings: r.rules.filter(x => x.status === 'fail' || x.status === 'warn').map(({ id, title, status, measured, expected }) => ({ id, title, status, measured, expected })) };
