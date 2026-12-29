// 盒型库与参数化刀版生成 —— 移植自原型（genTuck/genMailer/genTray/genSleeve）
// 纯函数风格：f(params, board) → 线段/填充/标注集合，几何一律以 mm 为基本单位

import { slottedCaseDimensions } from './slottedDimensions.js';
import { ropeHolesOf } from './featureParameters.js';
import { EXPANSION_ENTRIES } from './expansionRegistry.js';
import { SPECIALTY_ENTRIES } from './specialtyRegistry.js';
import {caseOf,caseFit,addCaseBoards} from './rigidCase.js';
import {hasWrapTabs} from './rigidWrapDesign.js';
import { resolveTemplateParameters } from '../parametric/runtime.js';
import { cartonLidProfile, cartonDustProfile, cartonBottomProfile, cartonGlueProfile, sleeveProfile, cartonTuckRootProfile, cartonTuckRootCutOf } from './cartonProfiles.js';

export const MATS = [
  { id: 'art200', name: '薄铜版纸 200g', materialSystemId: 'paperboard', t: 0.22, bleed: 3, note: '轻薄彩盒/裱纸' },
  { id: 'sbs350', name: '白卡 350g', materialSystemId: 'paperboard', t: 0.45, bleed: 3, note: '折叠纸盒' },
  { id: 'sbs400', name: '白卡 400g', materialSystemId: 'paperboard', t: 0.5, bleed: 3, note: '折叠纸盒' },
  { id: 'art300', name: '铜版纸 300g', materialSystemId: 'paperboard', t: 0.35, bleed: 3, note: '裱糊/卡盒' },
  { id: 'kraft350', name: '牛皮纸 350g', materialSystemId: 'paperboard', t: 0.42, bleed: 3, note: '素面环保' },
  { id: 'fluteF', name: 'F 楞微瓦', materialSystemId: 'corrugated-board', t: 0.8, bleed: 5, note: '精品瓦楞' },
  { id: 'singleFlute', name: '单面微瓦楞 1.1mm', materialSystemId: 'corrugated-board', t: 1.1, bleed: 3, note: '杯套材料参考；实际楞型与压溃后厚度须核定' },
  { id: 'pulp20', name: '模塑纸浆壁厚 2.0mm', materialSystemId: 'molded-pulp', t: 2, bleed: 0, note: '模塑参考壁厚，非纸板刀模规格' },
  { id: 'fluteE', name: 'E 楞瓦楞', materialSystemId: 'corrugated-board', t: 1.5, bleed: 5, note: '飞机盒常用' },
  { id: 'fluteB', name: 'B 楞瓦楞', materialSystemId: 'corrugated-board', t: 3.0, bleed: 5, note: '电商外箱' },
  { id: 'grey15', name: '精装灰板 1.5mm', materialSystemId: 'greyboard-wrap', t: 1.5, bleed: 3, note: '轻型精装盒胚；面纸另行裱覆' },
  { id: 'grey20', name: '精装灰板 2.0mm', materialSystemId: 'greyboard-wrap', t: 2.0, bleed: 3, note: '常用精装盒胚；面纸另行裱覆' },
  { id: 'grey25', name: '精装灰板 2.5mm', materialSystemId: 'greyboard-wrap', t: 2.5, bleed: 3, note: '中重型精装盒胚；面纸另行裱覆' },
  { id: 'grey30', name: '精装灰板 3.0mm', materialSystemId: 'greyboard-wrap', t: 3.0, bleed: 3, note: '重型精装盒胚；面纸另行裱覆' },
  { id: 'tube20', name: '卷制纸管壁 2.0mm', materialSystemId: 'paper-tube-board', t: 2, bleed: 3, note: '纸管壁厚参考；不含卷层、面纸、胶水工艺补偿' },
  { id: 'tube30', name: '卷制纸管壁 3.0mm', materialSystemId: 'paper-tube-board', t: 3, bleed: 3, note: '加厚纸管壁参考；卷层、胶水与承载须打样核定' }
];

export const TPLS = [
  ...SPECIALTY_ENTRIES.map(e=>({id:e.id,code:e.code,name:e.name,sub:'独立制造体系 · 结构草案',definitionId:e.definitionId,productClass:e.productClass,familyId:e.familyId,materialSystemIds:e.materialSystemIds,defaultMatId:e.defaultMatId})),
  ...EXPANSION_ENTRIES.map(e=>({id:e.id,code:e.code,name:e.name,sub:e.functionalVariant?'功能变体 · 非独立标准编号':'FEFCO 图式 · 制造基准草案',definitionId:e.definitionId,productClass:e.productClass,familyId:e.familyId,materialSystemIds:e.materialSystemIds,defaultMatId:e.defaultMatId})),
  { id: 'fefco-0202', code: '0202', name: '搭接摇盖开槽箱', sub: 'FEFCO · 搭接量可调', definitionId: 'box3d:fefco-0202', productClass: 'corrugated-case', familyId: 'slotted', materialSystemIds: ['corrugated-board'], defaultMatId: 'fluteB' },
  { id: 'fefco-0204', code: '0204', name: '内外摇盖对口箱', sub: 'FEFCO · 双向对口', definitionId: 'box3d:fefco-0204', productClass: 'corrugated-case', familyId: 'slotted', materialSystemIds: ['corrugated-board'], defaultMatId: 'fluteB' },
  { id: 'rigid-rope-handle', code: 'RPH', name: '穿绳提手天地盖', sub: '精装 · 双侧四孔', definitionId: 'box3d:rigid-rope-handle', productClass: 'rigid-set-up-box', familyId: 'lid-base', materialSystemIds: ['greyboard-wrap'], defaultMatId: 'grey20' },
  { id: 'rte', code: 'RTE', name: '反插盒', sub: '折叠纸盒', definitionId: 'box3d:folding-carton-rte', productClass: 'folding-carton', familyId: 'tube', materialSystemIds: ['paperboard'], defaultMatId: 'sbs350' },
  { id: 'ste', code: 'STE', name: '直插盒', sub: '折叠纸盒', definitionId: 'box3d:folding-carton-ste', productClass: 'folding-carton', familyId: 'tube', materialSystemIds: ['paperboard'], defaultMatId: 'sbs350' },
  { id: 'mailer', code: 'MLR', name: '飞机盒', sub: '瓦楞 · 免胶', definitionId: 'box3d:corrugated-mailer', productClass: 'corrugated-case', familyId: 'folder', materialSystemIds: ['corrugated-board'], defaultMatId: 'fluteE' },
  { id: 'fefco-0200', code: '0200', name: '半开槽箱', sub: 'FEFCO · 一端开口', definitionId: 'box3d:fefco-0200', productClass: 'corrugated-case', familyId: 'slotted', materialSystemIds: ['corrugated-board'], defaultMatId: 'fluteB' },
  { id: 'fefco-0201', code: '0201', name: '普通开槽箱', sub: 'FEFCO · RSC', definitionId: 'box3d:fefco-0201', productClass: 'corrugated-case', familyId: 'slotted', materialSystemIds: ['corrugated-board'], defaultMatId: 'fluteB' },
  { id: 'fefco-0203', code: '0203', name: '全叠盖开槽箱', sub: 'FEFCO · FOL', definitionId: 'box3d:fefco-0203', productClass: 'corrugated-case', familyId: 'slotted', materialSystemIds: ['corrugated-board'], defaultMatId: 'fluteB' },
  { id: 'fefco-0409', code: '0409', name: '五片式包裹箱', sub: 'FEFCO · FPF', definitionId: 'box3d:fefco-0409', productClass: 'corrugated-case', familyId: 'folder', materialSystemIds: ['corrugated-board'], defaultMatId: 'fluteB' },
  { id: 'fefco-0427', code: '0427', name: '滚边邮寄盒', sub: 'FEFCO · Roll-end', definitionId: 'box3d:fefco-0427', productClass: 'corrugated-case', familyId: 'folder', materialSystemIds: ['corrugated-board'], defaultMatId: 'fluteE' },
  { id: 'corrugated-retail-display', code: 'SRP', name: '货架展示托盘', sub: '瓦楞 · 展示状态', definitionId: 'box3d:corrugated-retail-display', productClass: 'corrugated-case', familyId: 'tray', materialSystemIds: ['corrugated-board'], defaultMatId: 'fluteE' },
  { id: 'rigid-lid-base', code: 'RLB', name: '灰板裱纸天地盖', sub: '精装 · 上下盖', definitionId: 'box3d:rigid-lid-base', productClass: 'rigid-set-up-box', familyId: 'lid-base', materialSystemIds: ['greyboard-wrap'], defaultMatId: 'grey20' },
  { id: 'rigid-drawer', code: 'RDR', name: '精装抽屉礼盒', sub: '精装 · 抽拉套筒', definitionId: 'box3d:rigid-drawer', productClass: 'rigid-set-up-box', familyId: 'slide', materialSystemIds: ['greyboard-wrap'], defaultMatId: 'grey20' },
  { id: 'rigid-book-magnetic', code: 'RBM', name: '书型磁吸礼盒', sub: '精装 · 翻盖磁吸', definitionId: 'box3d:rigid-book-magnetic', productClass: 'rigid-set-up-box', familyId: 'book-style', materialSystemIds: ['greyboard-wrap'], defaultMatId: 'grey20' },
  { id: 'rigid-shoulder-neck', code: 'RSN', name: '肩颈天地盖', sub: '精装 · 凸肩内颈', definitionId: 'box3d:rigid-shoulder-neck', productClass: 'rigid-set-up-box', familyId: 'shoulder-neck', materialSystemIds: ['greyboard-wrap'], defaultMatId: 'grey25' },
  { id: 'rigid-collapsible', code: 'RCB', name: '可折叠精装盒', sub: '精装 · 平折磁吸', definitionId: 'box3d:rigid-collapsible', productClass: 'rigid-set-up-box', familyId: 'collapsible', materialSystemIds: ['greyboard-wrap'], defaultMatId: 'grey20' },
  { id: 'fitment-divider', code: 'DIV', name: '单组开槽十字隔板', sub: '内件 · 固定四格', definitionId: 'box3d:fitment-divider', productClass: 'fitment-accessory', familyId: 'divider', materialSystemIds: ['paperboard', 'corrugated-board'], defaultMatId: 'fluteE' },
  { id: 'fitment-folded-insert', code: 'FIN', name: '一片式折叠围边内托', sub: '内件 · 无开孔', definitionId: 'box3d:fitment-folded-insert', productClass: 'fitment-accessory', familyId: 'folded-insert', materialSystemIds: ['paperboard'], defaultMatId: 'sbs400' },
  { id: 'fitment-cushion', code: 'CUS', name: '成对瓦楞 U 型端撑', sub: '内件 · 双件缓冲', definitionId: 'box3d:fitment-cushion', productClass: 'fitment-accessory', familyId: 'cushion', materialSystemIds: ['corrugated-board'], defaultMatId: 'fluteE' },
  { id: 'lidbase', code: 'TDG', name: '天地盖', sub: '两片式', definitionId: 'box3d:folding-tray-lid-base', productClass: 'folding-carton', familyId: 'telescope', materialSystemIds: ['paperboard'], defaultMatId: 'sbs400' },
  { id: 'drawer', code: 'DRW', name: '抽屉盒', sub: '内盒 + 套筒', definitionId: 'box3d:folding-drawer-sleeve', productClass: 'folding-carton', familyId: 'slide', materialSystemIds: ['paperboard'], defaultMatId: 'sbs400' },
  { id: 'auto-bottom', code: 'AUT', name: '自动锁底盒', sub: '预粘 · 撑开成底', definitionId: 'box3d:carton-auto-bottom', productClass: 'folding-carton', familyId: 'ready-glued', materialSystemIds: ['paperboard'], defaultMatId: 'sbs400' },
  { id: 'lock-bottom', code: '123', name: '1-2-3 锁底盒', sub: '手工顺序扣合', definitionId: 'box3d:carton-lock-bottom', productClass: 'folding-carton', familyId: 'tube', materialSystemIds: ['paperboard'], defaultMatId: 'sbs400' },
  { id: 'open-sleeve', code: 'SLV', name: '独立卡纸套筒', sub: '两端开口', definitionId: 'box3d:carton-open-sleeve', productClass: 'folding-carton', familyId: 'slide', materialSystemIds: ['paperboard'], defaultMatId: 'sbs350' },
  { id: 'pillow', code: 'PLW', name: '枕头盒', sub: '弧线压痕 · 曲面成型', definitionId: 'box3d:carton-pillow', productClass: 'folding-carton', familyId: 'specialty', materialSystemIds: ['paperboard'], defaultMatId: 'sbs350' },
  { id: 'cyl', code: 'CYL', name: '24 棱近似圆筒盒', sub: '压痕折叠 · 非卷制纸管', definitionId: 'box3d:faceted-tube-24', productClass: 'folding-carton', familyId: 'specialty', materialSystemIds: ['paperboard'], defaultMatId: 'sbs350' },
  { id: 'hex', code: 'HEX', name: '六边形盒', sub: '六棱筒', definitionId: 'box3d:hexagonal-tube', productClass: 'folding-carton', familyId: 'specialty', materialSystemIds: ['paperboard'], defaultMatId: 'sbs350' }
];

// 正 N 边形盖的几何参数：apothem / 外接圆半径 / 盖高
export function discBbox(N, len) {
  const a = len / (2 * Math.tan(Math.PI / N));
  const Rp = len / (2 * Math.sin(Math.PI / N));
  return { a, Rp, h: a + Rp };
}

// 卷筒盒（圆柱 24 棱 / 六边形 6 棱）：筒身 N 段 + 糊口 + 两个正 N 边形盖
export function genTube(c, s, t, N, wSeg) {
  const bh = s.H + t, bodyW = N * wSeg, g = 12;
  const { a, Rp, h } = discBbox(N, wSeg);
  const heroSpan = N === 24 ? 6 : 1, heroIndex = N === 24 ? Math.floor((N - heroSpan) / 2) : Math.floor(N / 2), body = c.rect(0, 0, bodyW, bh);
  c.fill(body);
  if (N === 24) c.region(body, { panelId: 'tube-body', role: 'hero', surface: 'outside', up: 'top', heroRegion: [heroIndex / N, 0, heroSpan / N, 1], heroBox: [heroIndex * wSeg, 0, (heroIndex + heroSpan) * wSeg, bh] });
  else for (let i = 0; i < N; i++) c.region(c.rect(i * wSeg, 0, wSeg, bh), { panelId: i === heroIndex ? 'tube-body' : `tube-face-${i}`, role: i === heroIndex ? 'hero' : 'design', surface: 'outside', up: 'top', ...(i === heroIndex ? { heroRegion: [heroIndex / N, 0, 1 / N, 1], heroBox: [heroIndex * wSeg, 0, (heroIndex + 1) * wSeg, bh] } : {}) });
  c.label(bodyW / 2, bh / 2, '筒身'); c.safeR(0, 0, bodyW, bh);
  const gp = [[0, 0], [-g, 4], [-g, bh - 4], [0, bh]];
  c.fill(gp); c.cut(gp); c.label(-g / 2, bh / 2, '糊口', 2.8);
  c.crease([[0, 0], [0, bh]]);
  for (let k = 1; k < N; k++) c.crease([[k * wSeg, 0], [k * wSeg, bh]]);
  c.cut([[bodyW, 0], [bodyW, bh]]);
  // 盖片只接在第一段；其余段的上下边是外轮廓
  c.cut([[wSeg, 0], [bodyW, 0]]); c.cut([[wSeg, bh], [bodyW, bh]]);
  // 顶/底盖：附著边为压痕，凸弧为切线
  for (const d of [{ y0: 0, sgn: -1, nm: '顶盖' }, { y0: bh, sgn: 1, nm: '底盖' }]) {
    const cx = wSeg / 2, cy = d.y0 + d.sgn * a, e = 2 * Math.PI / N, base = Math.atan2(-d.sgn * a, -wSeg / 2);
    const pts = [];
    for (let k = 0; k < N; k++) pts.push([cx + Rp * Math.cos(base + k * e), cy + Rp * Math.sin(base + k * e)]);
    c.fill(pts);
    c.region(pts, { panelId: d.sgn < 0 ? 'tube-top' : 'tube-bottom', surface: 'outside', up: 'top' });
    const at = pts.findIndex((p, i) => Math.abs(p[1] - d.y0) < 1e-6 && Math.abs(pts[(i + 1) % N][1] - d.y0) < 1e-6);
    c.cut(Array.from({ length: N }, (_, i) => pts[(at + 1 + i) % N]));
    c.crease([[0, d.y0], [wSeg, d.y0]]);
    c.label(cx, d.y0 + d.sgn * a * 0.55, d.nm, 2.6);
  }
  c.dimH(-g, bodyW, bh + h + 9, '' + c.fmt(bodyW + g));
  c.dimV(0, bh, bodyW + 8, '' + c.fmt(bh));
  c.dimH(0, wSeg, -(h + 8), '' + c.fmt(wSeg) + ' /段');
}

// 直插/反插盒：横向四板 + 糊口 + 两端插舌/防尘翼
export function genTuck(c, s, t, reverse) {
  const L = s.L, W = s.W, H = s.H, glue = s.glue, bh = H + t;
  const rootCuts=[],rootCut=cartonTuckRootCutOf(s);
  const cols = [W + t, L + t, W + t, L + 2 * t];
  const xs = [0]; cols.forEach(w => xs.push(xs[xs.length - 1] + w));
  const names = ['侧面', '正面', '侧面', '背面'], panelIds = ['side-left', 'front', 'side-right', 'back'];
  for (let i = 0; i < 4; i++) { const pts = c.rect(xs[i], 0, cols[i], bh); c.fill(pts); c.region(pts, { panelId: panelIds[i], role: i === 1 ? 'hero' : 'design', surface: 'outside', up: 'top' }); c.label(xs[i] + cols[i] / 2, bh / 2, names[i]); c.safeR(xs[i], 0, cols[i], bh); }
  const gp = cartonGlueProfile(glue, bh);
  c.fill(gp); c.cut(gp); c.label(-glue / 2, bh / 2, '糊口', 2.8);
  c.crease([[0, 0], [0, bh]]);
  for (let i = 1; i < 4; i++) c.crease([[xs[i], 0], [xs[i], bh]]);
  c.cut([[xs[4], 0], [xs[4], bh]]);
  const lidH = W + t, tk = Math.min(16, W * 0.55), dh = Math.min(W * 0.75, 32);
  // 盖的挂接列：rte（reverse=true）顶盖挂背面、底盖挂正面（2026-08-12 对调——原来顶挂正面/底挂背面，
  // 对调后顶盖折线落在背面顶缘，开盖外翻方向物理正确；反插=两盖插舌方向相对，性质不变）；
  // ste 两盖仍同挂正面（直插）。
  const ends = [{ yb: 0, sgn: -1, lid: reverse ? 3 : 1, panelId: 'top' }, { yb: bh, sgn: 1, lid: 1, panelId: 'bottom' }];
  for (const e of ends) for (let i = 0; i < 4; i++) {
    const x0 = xs[i], x1 = xs[i + 1];
    if (i === e.lid) {
      rootCuts.push(...flapLid(c, x0, x1, e.yb, e.sgn, lidH, tk,rootCut,s.parameterValues));
      const y1 = e.yb + e.sgn * lidH;
      c.region([[x0, e.yb], [x0, y1], [x1, y1], [x1, e.yb]], { panelId: e.panelId, surface: 'outside', up: panelIds[i] === 'back' ? 'bottom' : 'top' });
    }
    else if (i % 2 === 0) flapDust(c, x0, x1, e.yb, e.sgn, dh);
    else c.cut([[x0, e.yb], [x1, e.yb]]);
  }
  const topY = -(lidH + tk) - 7, botY = bh + lidH + tk + 9;
  for (let i = 0; i < 4; i++) c.dimH(xs[i], xs[i + 1], topY, '' + c.fmt(cols[i]));
  c.dimH(-glue, xs[4], botY, '' + c.fmt(xs[4] + glue));
  c.dimV(0, bh, xs[4] + 8, '' + c.fmt(bh));
  // 追加短切，保留既有刀段顺序；非零特征与旧手动覆盖组合由参数门禁明确拒绝。
  rootCuts.forEach(pts=>c.cut(pts));
}

// FEFCO 02 开槽箱母型：四片箱身 + 制造接头；0200 仅保留一端摇盖，0202 搭接，0204 内外摇盖异深。
// 这里采用成品内尺寸作为交互口径，压线补偿为软件级近似，仍需结合楞型、压线槽与设备核型。
export function genSlottedCase(c, s, t, style) {
  const L = s.L, W = s.W, H = s.H, joint = s.glue;
  const dims = slottedCaseDimensions(style, L, W, H, t, s.parameterValues);
  const cols = dims.columns, xs = dims.xs, bh = dims.bodyHeight;
  const ids = ['side-left', 'front', 'side-right', 'back'], names = ['侧面', '正面', '侧面', '背面'];
  for (let i = 0; i < 4; i++) {
    const pts = c.rect(xs[i], 0, cols[i], bh); c.fill(pts);
    c.region(pts, { panelId: ids[i], role: i === 1 ? 'hero' : 'design', surface: 'outside', up: 'top' });
    c.safeR(xs[i], 0, cols[i], bh); c.label(xs[i] + cols[i] / 2, bh / 2, names[i]);
  }
  const jp = [[0, 0], [-joint, Math.min(8, H * 0.08)], [-joint, bh - Math.min(8, H * 0.08)], [0, bh]];
  c.fill(jp); c.cut(jp); c.crease([[0, 0], [0, bh]]); c.label(-joint / 2, bh / 2, '制造接头', 2.8);
  for (let i = 1; i < 4; i++) c.crease([[xs[i], 0], [xs[i], bh]]);
  c.cut([[xs[4], 0], [xs[4], bh]]);
  const addEnd = (top, enabled) => {
    if (!enabled) { c.cut([[0, top ? 0 : bh], [xs[4], top ? 0 : bh]]); return; }
    const yb = top ? 0 : bh, sign = top ? -1 : 1;
    for (let i = 0; i < 4; i++) {
      const depth = i % 2 ? dims.outerDepth : dims.innerDepth, x0 = xs[i], x1 = xs[i + 1], y1 = yb + sign * depth;
      const pts = [[x0, yb], [x0, y1], [x1, y1], [x1, yb]];
      c.fill(pts); c.cut([[x0, y1], [x1, y1]]); c.crease([[x0, yb], [x1, yb]]);
      if (i % 2) c.region(pts, { panelId: `${top ? 'top' : 'bottom'}-${i === 1 ? 'front' : 'back'}`, role: 'structural', surface: 'outside', up: 'top' });
      c.label((x0 + x1) / 2, yb + sign * depth * 0.55, i % 2 ? '外摇盖' : '内摇盖', 2.7);
    }
    for (let i = 0; i <= 4; i++) {
      const leftD = i > 0 ? (i - 1) % 2 ? dims.outerDepth : dims.innerDepth : 0;
      const rightD = i < 4 ? i % 2 ? dims.outerDepth : dims.innerDepth : 0;
      const depth = Math.max(leftD, rightD);
      c.cut([[xs[i], yb], [xs[i], yb + sign * depth]]);
    }
  };
  addEnd(true, dims.topEnabled); addEnd(false, true);
  c.dimH(-joint, xs[4], bh + dims.maxFlapDepth + 12, '' + c.fmt(xs[4] + joint));
  c.dimV(0, bh, xs[4] + 8, '' + c.fmt(bh));
}

// FEFCO 0409 五片式包裹箱：五片纵向板围绕扁平或长条产品包裹，末片形成搭接区。
export function genFivePanelFolder(c, s, t) {
  const L = s.L + 2 * t, endD = s.glue, rows = [s.H + t, s.W + t, s.H + t, s.W + t, s.H + 2 * t];
  const ys = [0]; rows.forEach(h => ys.push(ys[ys.length - 1] + h));
  const ids = ['folder-overlap', 'folder-top', 'folder-back', 'folder-bottom', 'folder-front'];
  const names = ['搭接侧片', '顶面', '后侧面', '底面', '前侧面'];
  for (let i = 0; i < rows.length; i++) {
    const pts = c.rect(0, ys[i], L, rows[i]); c.fill(pts);
    c.region(pts, { panelId: ids[i], role: i === 1 ? 'hero' : i === 0 ? 'structural' : 'design', surface: 'outside', up: 'top' });
    c.safeR(0, ys[i], L, rows[i]); c.label(L / 2, ys[i] + rows[i] / 2, names[i]);
    if (i) c.crease([[0, ys[i]], [L, ys[i]]]);
    const inset = Math.min(5, rows[i] * 0.12), left = [[0, ys[i]], [-endD, ys[i] + inset], [-endD, ys[i + 1] - inset], [0, ys[i + 1]]], right = [[L, ys[i]], [L + endD, ys[i] + inset], [L + endD, ys[i + 1] - inset], [L, ys[i + 1]]];
    c.fill(left); c.cut(left); c.crease([[0, ys[i]], [0, ys[i + 1]]]);
    c.fill(right); c.cut(right); c.crease([[L, ys[i]], [L, ys[i + 1]]]);
  }
  c.cut([[0, 0], [L, 0]]); c.cut([[0, ys[5]], [L, ys[5]]]);
  c.dimH(-endD, L + endD, ys[5] + 10, '' + c.fmt(L + 2 * endD)); c.dimV(0, ys[5], L + endD + 8, '' + c.fmt(ys[5]));
}

// 货架即用展示包装的展示状态：底托、后背、前挡与两片侧墙。
// 运输罩与撕裂转换属于后续装配体，不在当前单片展示托盘中伪装为已实现参数。
export function genRetailDisplay(c, s, t) {
  const L = s.L + 2 * t, W = s.W + t, H = s.H + t, front = s.glue;
  const base = c.rect(0, 0, L, W), back = c.rect(0, W, L, H), lip = c.rect(0, -front, L, front);
  c.fill(base); c.region(base, { panelId: 'display-base', role: 'hero', surface: 'outside', up: 'top' }); c.safeR(0, 0, L, W); c.label(L / 2, W / 2, '展示底面');
  c.fill(back); c.region(back, { panelId: 'display-back', role: 'design', surface: 'outside', up: 'top' }); c.safeR(0, W, L, H); c.label(L / 2, W + H / 2, '展示背板');
  c.fill(lip); c.region(lip, { panelId: 'display-front', role: 'structural', surface: 'outside', up: 'top' }); c.label(L / 2, -front / 2, '前挡板', 2.8);
  const left = [[0, 0], [0, W], [-H, W], [-front, 0]], right = [[L, 0], [L + front, 0], [L + H, W], [L, W]];
  c.fill(left); c.region(left, { panelId: 'display-side-left', role: 'design', surface: 'outside', up: 'right' }); c.label(-H * 0.45, W * 0.58, '侧墙', 2.8);
  c.fill(right); c.region(right, { panelId: 'display-side-right', role: 'design', surface: 'outside', up: 'left' }); c.label(L + H * 0.45, W * 0.58, '侧墙', 2.8);
  c.crease([[0, 0], [L, 0]]); c.crease([[0, W], [L, W]]); c.crease([[0, 0], [0, W]]); c.crease([[L, 0], [L, W]]);
  c.cut([[0, -front], [L, -front]]);
  c.cut([[0, W + H], [L, W + H]]);
  c.cut([[0, W], [-H, W], [-front, 0], [0, 0]]); c.cut(right);
  // 前挡/背板各带左右粘接耳，使展示态托盘成型后不是四片自由悬空墙板。
  const tab = Math.min(30, Math.max(15, H * 0.16)), inset = Math.min(5, Math.max(2, front * 0.15));
  const addTab = (pts, crease) => { c.fill(pts); c.cut(pts); c.crease(crease); };
  addTab([[0, W], [-tab, W + inset], [-tab, W + H - inset], [0, W + H]], [[0, W], [0, W + H]]);
  addTab([[L, W], [L + tab, W + inset], [L + tab, W + H - inset], [L, W + H]], [[L, W], [L, W + H]]);
  addTab([[0, -front], [-tab, -front + inset], [-tab, -inset], [0, 0]], [[0, -front], [0, 0]]);
  addTab([[L, -front], [L + tab, -front + inset], [L + tab, -inset], [L, 0]], [[L, -front], [L, 0]]);
  c.dimH(-H, L + H, W + H + 10, '' + c.fmt(L + 2 * H)); c.dimV(-front, W + H, L + H + 8, '' + c.fmt(W + H + front));
}

// FEFCO 0427 软件级滚边邮寄盒：在一片式铰链盖基础上增加左右双折加固墙、前沿翻卷和锁槽。
// 锁舌/槽位仍为 Box3D 工程近似，标准映射保持未核型。
export function genRollEndMailer(c, s, t) {
  const L = s.L + 2 * t, W = s.W + t, H = s.H + t, tk = s.glue;
  const bottom = c.rect(0, 0, L, W), back = c.rect(0, -H, L, H), lid = c.rect(0, -H - W, L, W), front = c.rect(0, W, L, H), frontRoll = c.rect(0, W + H, L, H);
  const add = (pts, panelId, role, name) => { c.fill(pts); c.region(pts, { panelId, role, surface: 'outside', up: 'top' }); c.label((Math.min(...pts.map(p => p[0])) + Math.max(...pts.map(p => p[0]))) / 2, (Math.min(...pts.map(p => p[1])) + Math.max(...pts.map(p => p[1]))) / 2, name, 2.8); };
  add(bottom, 'mailer-bottom', 'design', '底面'); add(back, 'mailer-back', 'design', '后墙'); add(lid, 'mailer-lid', 'hero', '铰链盖'); add(front, 'mailer-front', 'design', '前墙'); add(frontRoll, 'mailer-front-roll', 'structural', '前沿翻卷');
  const left = c.rect(-H, 0, H, W), leftRoll = c.rect(-2 * H, 0, H, W), right = c.rect(L, 0, H, W), rightRoll = c.rect(L + H, 0, H, W);
  add(left, 'mailer-wall-left', 'design', '左侧墙'); add(leftRoll, 'mailer-roll-left', 'structural', '左滚边'); add(right, 'mailer-wall-right', 'design', '右侧墙'); add(rightRoll, 'mailer-roll-right', 'structural', '右滚边');
  const tuck = [[0, -H - W], [4, -H - W - tk], [L - 4, -H - W - tk], [L, -H - W]]; c.fill(tuck); c.cut(tuck); c.crease([[0, -H - W], [L, -H - W]]);
  const leftWing = [[0, -H - W], [-H, -H - W + 5], [-H, -H - 5], [0, -H]], rightWing = [[L, -H - W], [L + H, -H - W + 5], [L + H, -H - 5], [L, -H]];
  c.fill(leftWing); c.cut(leftWing); c.crease([[0, -H - W], [0, -H]]); c.fill(rightWing); c.cut(rightWing); c.crease([[L, -H - W], [L, -H]]);
  for (const x of [-H, 0, L, L + H]) c.crease([[x, 0], [x, W]]);
  for (const y of [-H, 0, W, W + H]) c.crease([[0, y], [L, y]]);
  c.cut([[-2 * H, 0], [-2 * H, W], [-H, W]]); c.cut([[-H, 0], [-2 * H, 0]]);
  c.cut([[-H, 0], [0, 0]]); c.cut([[-H, W], [0, W]]);
  c.cut([[L + H, 0], [L + 2 * H, 0], [L + 2 * H, W], [L + H, W]]);
  c.cut([[L, 0], [L + H, 0]]); c.cut([[L, W], [L + H, W]]);
  // 盖两侧与侧翼的公共边是压痕，不得再作为外轮廓 CUT；盖舌和侧翼已各自给出外切线。
  c.cut([[0, -H], [0, 0]]); c.cut([[L, -H], [L, 0]]);
  c.cut([[0, W + 2 * H], [L, W + 2 * H]]); c.cut([[0, W], [0, W + 2 * H]]); c.cut([[L, W], [L, W + 2 * H]]);
  const slot = Math.min(28, L * 0.12), inset = Math.min(24, W * 0.15);
  c.cut([[inset, 1], [inset + slot, 1]]); c.cut([[L - inset - slot, 1], [L - inset, 1]]);
  c.dimH(-2 * H, L + 2 * H, W + 2 * H + 10, '' + c.fmt(L + 4 * H)); c.dimV(-H - W - tk, W + 2 * H, L + 2 * H + 8, '' + c.fmt(2 * W + 3 * H + tk));
}

// 灰板裱纸精装盒使用“分件灰板开料 + 装配预览”，不是把卡纸连片刀版换一个材料名称。
// 当前 2D 输出登记盒胚板件外表面；面纸包边、里纸、磁件孔位与胶水工艺仍需后续独立生产层。
export function rigidLayout(s, t, kind) {
  const L = s.L, W = s.W, H = s.H, v = s.glue, gap = 12, maxRow = 650;
  const parts = [], add = (w, h, panelId, name, role = 'design', up = 'top') => parts.push({ w, h, panelId, name, role, up });
  const tray = (prefix, Lt, Wt, hh, heroBottom = false) => {
    // 直拼灰板在整块底板上立墙，前后长墙包住端墙的两端。旧稿仍按原定位尺寸读取。
    const span=hasWrapTabs(s)?2*t:0;
    add(Lt+span, Wt+span, prefix === 'lid' ? 'lid-top' : `${prefix}-bottom`, `${prefix === 'lid' ? '盖面' : '底板'}`, heroBottom ? 'hero' : 'design');
    add(Lt+span, hh, `${prefix}-front`, '前墙'); add(Lt+span, hh, `${prefix}-back`, '后墙', 'design', kind==='rope-handle' && prefix==='base' ? 'bottom' : 'top');
    add(Wt, hh, `${prefix}-left`, '左墙'); add(Wt, hh, `${prefix}-right`, '右墙');
  };
  if(caseOf(s)){
    const drawer=kind==='drawer';
    tray(drawer?'drawer':'book',L,W,H);
    if(drawer)['底板','左长墙','右长墙','后端墙','前端墙'].forEach((name,i)=>parts[i].name=name);
    addCaseBoards(add,caseFit(s,t));
  } else if (kind === 'lid-base' || kind === 'rope-handle') {
    // 这里只求天地盖母体；开窗等变体的孔参数由外层负责，不冒充母型输入。
    const resolved = kind==='lid-base'?resolveTemplateParameters({tpl:'rigid-lid-base',L,W,H,glue:v,parameterValues:{lidClearance:s.parameterValues?.lidClearance??.8}},t).values:null;
    const lidH = resolved?.lidHeight??v, L2 = resolved?.lidInnerWidth??L + 2 * t + 0.8, W2 = resolved?.lidInnerDepth??W + 2 * t + 0.8;
    tray('base', L, W, H); tray('lid', L2, W2, lidH, true);
  } else if (kind === 'drawer') {
    const fit = v, Ls = L + 2 * t + fit, Ws = W + 2 * t + fit, Hs = H + t + fit;
    tray('drawer', L, W, H);
    // 延用旧工程标识。抽屉沿 X 轴抽出，外套两道长墙分别朝背面和正面。
    add(Ls, Ws, 'rigid-sleeve-top', '外套顶面', 'hero'); add(Ls, Hs, 'rigid-sleeve-left', '外套背面');
    add(Ls, Ws, 'rigid-sleeve-bottom', '外套底面'); add(Ls, Hs, 'rigid-sleeve-right', '外套正面');
  } else if (kind === 'book-magnetic') {
    add(L, W, 'book-bottom', '盒底'); add(L, H, 'book-front', '前墙'); add(L, H, 'book-back', '书脊墙');
    add(W, H, 'book-left', '左墙'); add(W, H, 'book-right', '右墙');
    add(L, W, 'book-lid', '翻盖', 'hero'); add(L, v, 'book-magnetic-flap', '磁吸前襟', 'structural');
  } else if (kind === 'shoulder-neck') {
    const lidH = Math.max(20, H * 0.45), L2 = L + 2 * t + 0.8, W2 = W + 2 * t + 0.8, neckInset = Math.max(1, t * 0.5), Ln = L - 2 * neckInset, Wn = W - 2 * neckInset;
    tray('base', L, W, H); add(Ln, v, 'neck-front', '前肩颈', 'structural'); add(Ln, v, 'neck-back', '后肩颈', 'structural');
    add(Wn, v, 'neck-left', '左肩颈', 'structural'); add(Wn, v, 'neck-right', '右肩颈', 'structural'); tray('lid', L2, W2, lidH, true);
  } else if (kind === 'collapsible') {
    const flap = Math.max(24, H * 0.38), wallW = Math.max(10, W - v);
    add(L, W, 'collapsible-bottom', '盒底'); add(L, H, 'collapsible-front', '可折前墙'); add(L, H, 'collapsible-back', '书脊墙');
    add(wallW, H, 'collapsible-left', '可折左墙'); add(wallW, H, 'collapsible-right', '可折右墙');
    add(L, W, 'collapsible-lid', '翻盖', 'hero'); add(L, flap, 'collapsible-magnetic-flap', '磁吸前襟', 'structural');
  } else throw new Error(`未知精装盒布局：${kind}`);
  let x = 0, y = 0, rowH = 0;
  for (const part of parts) {
    if (x && x + part.w > maxRow) { x = 0; y += rowH + gap; rowH = 0; }
    part.x = x; part.y = y; x += part.w + gap; rowH = Math.max(rowH, part.h);
  }
  return { parts, width: Math.max(0, ...parts.map(p => p.x + p.w)), height: y + rowH };
}

export function genRigidSetUp(c, s, t, kind) {
  const layout = rigidLayout(s, t, kind);
  for (const p of layout.parts) {
    const pts = c.rect(p.x, p.y, p.w, p.h); c.fill(pts); c.cut([...pts, pts[0]]);
    const holes = ropeHolesOf(s, p.panelId).map(h => ({ ...h, cx: p.x + h.cx, cy: p.y + h.cy, panelId: p.panelId }));
    for (const hole of holes) c.hole(hole);
    if (holes.length === 2) {
      const [a,b] = holes;
      c.dimH(a.cx, b.cx, a.cy + a.r + 8, `孔距 ${c.fmt(b.cx-a.cx)} · Ø${c.fmt(a.r*2)}`);
    }
    if (p.panelId) c.region(pts, { panelId: p.panelId, role: p.role, surface: 'outside', up: p.up,
      ...(hasWrapTabs(s)?{label:caseOf(s)?p.name:(p.panelId.startsWith('lid-')?'上盖':'底盒')+' · '+p.name}:{}), ...(holes.length ? { holes } : {}) });
    c.safeR(p.x, p.y, p.w, p.h); c.label(p.x + p.w / 2, p.y + p.h / 2, p.name, Math.min(4, p.h * 0.22));
  }
  c.dimH(0, layout.width, layout.height + 10, '' + c.fmt(layout.width));
  c.dimV(0, layout.height, layout.width + 8, '' + c.fmt(layout.height));
}

// 内件首版均作为独立结构工程：不在这里伪造与外盒的定位、配合或缓冲性能。
export function genFitment(c, s, t, kind) {
  const L = s.L, W = s.W, H = s.H, gap = 18;
  if (kind === 'divider') {
    const slot = Math.min(Math.max(t + s.glue, t), Math.max(1, Math.min(L, W) * 0.35));
    const profile = (x, len, fromTop, panelId, name, role) => {
      const cx = x + len / 2, y = 0, half = H / 2;
      const pts = fromTop
        ? [[x, y], [x + len, y], [x + len, y + H], [cx + slot / 2, y + H], [cx + slot / 2, y + half], [cx - slot / 2, y + half], [cx - slot / 2, y + H], [x, y + H]]
        : [[x, y], [cx - slot / 2, y], [cx - slot / 2, y + half], [cx + slot / 2, y + half], [cx + slot / 2, y], [x + len, y], [x + len, y + H], [x, y + H]];
      const side = (len - slot) / 2, heroRegion = role === 'hero' ? [0, 0, 0.5 - slot / (2 * len), 1] : undefined, heroBox = role === 'hero' ? [x, y, x + side, y + H] : undefined;
      c.fill(pts); c.cut([...pts, pts[0]]); c.region(pts, { panelId, role, surface: 'outside', up: 'top', ...(heroRegion ? { heroRegion, heroBox } : {}) });
      // 槽口不是材料，安全区按左右实体区分开，默认 C 位也落在左侧实体区。
      c.safeR(x, y, side, H); c.safeR(cx + slot / 2, y, side, H);
      c.label(x + side / 2, H * 0.74, name, 3.4);
    };
    profile(0, L, false, 'divider-long', '纵向隔板 · 下开槽', 'hero');
    profile(L + gap, W, true, 'divider-cross', '横向隔板 · 上开槽', 'structural');
    c.dimH(0, L, H + 10, '' + c.fmt(L)); c.dimH(L + gap, L + gap + W, H + 10, '' + c.fmt(W)); c.dimV(0, H, L + gap + W + 8, '' + c.fmt(H));
    return;
  }
  if (kind === 'folded-insert') {
    const ear = s.glue, earInset = Math.min(3, H * 0.25), x0 = H, y0 = H, x1 = x0 + L, y1 = y0 + W;
    const add = (pts, id, name, role = 'design', up = 'top') => { c.fill(pts); c.region(pts, { panelId: id, role, surface: 'outside', up }); c.safeR(Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])) - Math.min(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]))); c.label((Math.min(...pts.map(p => p[0])) + Math.max(...pts.map(p => p[0]))) / 2, (Math.min(...pts.map(p => p[1])) + Math.max(...pts.map(p => p[1]))) / 2, name, 3.2); };
    add(c.rect(x0, y0, L, W), 'insert-bed', '承托底面', 'hero');
    add(c.rect(x0, 0, L, H), 'insert-front', '前围边'); add(c.rect(x0, y1, L, H), 'insert-back', '后围边');
    add(c.rect(0, y0, H, W), 'insert-left', '左围边', 'design', 'right'); add(c.rect(x1, y0, H, W), 'insert-right', '右围边', 'design', 'left');
    // 四枚角耳占据前/后围边的侧边，主外轮廓在这些共边处留给压痕，避免 CUT/CREASE 重合。
    c.cut([[x0, 0], [x1, 0]]); c.cut([[x1, y0], [x1 + H, y0], [x1 + H, y1], [x1, y1]]);
    c.cut([[x1, y1 + H], [x0, y1 + H]]); c.cut([[x0, y1], [0, y1], [0, y0], [x0, y0]]);
    for (const [pts, crease] of [
      [[[x0, 0], [x0 - ear, earInset], [x0 - ear, H - earInset], [x0, H]], [[x0, 0], [x0, H]]],
      [[[x1, 0], [x1 + ear, earInset], [x1 + ear, H - earInset], [x1, H]], [[x1, 0], [x1, H]]],
      [[[x0, y1], [x0 - ear, y1 + earInset], [x0 - ear, y1 + H - earInset], [x0, y1 + H]], [[x0, y1], [x0, y1 + H]]],
      [[[x1, y1], [x1 + ear, y1 + earInset], [x1 + ear, y1 + H - earInset], [x1, y1 + H]], [[x1, y1], [x1, y1 + H]]]
    ]) { c.fill(pts); c.cut(pts); c.crease(crease); }
    c.crease([[x0, y0], [x1, y0]]); c.crease([[x0, y1], [x1, y1]]); c.crease([[x0, y0], [x0, y1]]); c.crease([[x1, y0], [x1, y1]]);
    const outerX0 = Math.min(0, x0 - ear), outerX1 = Math.max(x1 + H, x1 + ear);
    c.dimH(outerX0, outerX1, y1 + H + 10, '' + c.fmt(outerX1 - outerX0)); c.dimV(0, y1 + H, outerX1 + 8, '' + c.fmt(W + 2 * H));
    return;
  }
  if (kind === 'cushion') {
    const one = (ox, prefix, label, hero = false) => {
      const front = c.rect(ox, 0, L, H), bed = c.rect(ox, H, L, W), back = c.rect(ox, H + W, L, H);
      for (const [pts, id, name, role] of [[front, `${prefix}-front`, '前缓冲翼', 'structural'], [bed, `${prefix}-bed`, label, hero ? 'hero' : 'design'], [back, `${prefix}-back`, '后缓冲翼', 'structural']]) {
        c.fill(pts); c.region(pts, { panelId: id, role, surface: 'outside', up: 'top' }); c.safeR(ox, Math.min(...pts.map(p => p[1])), L, Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]))); c.label(ox + L / 2, (Math.min(...pts.map(p => p[1])) + Math.max(...pts.map(p => p[1]))) / 2, name, 3.2);
      }
      c.cut([[ox, 0], [ox + L, 0], [ox + L, 2 * H + W], [ox, 2 * H + W], [ox, 0]]);
      c.crease([[ox, H], [ox + L, H]]); c.crease([[ox, H + W], [ox + L, H + W]]);
    };
    one(0, 'cushion-a', '端撑 A 底面', true); one(L + gap, 'cushion-b', '端撑 B 底面');
    c.dimH(0, 2 * L + gap, 2 * H + W + 10, '' + c.fmt(2 * L + gap)); c.dimV(0, 2 * H + W, 2 * L + gap + 8, '' + c.fmt(2 * H + W));
    return;
  }
  throw new Error(`未知内件布局：${kind}`);
}

// 自动底 / 1-2-3 锁底：共用管式盒身与插口顶盖；底部为软件级参数化近似，待专家核型和打样。
export function genBottomCarton(c, s, t, kind) {
  const L = s.L, W = s.W, H = s.H, glue = s.glue, bh = H + t;
  const rootCuts=[],rootCut=cartonTuckRootCutOf(s);
  const cols = [W + t, L + t, W + t, L + 2 * t], xs = [0]; cols.forEach(w => xs.push(xs[xs.length - 1] + w));
  const names = ['侧面', '正面', '侧面', '背面'], panelIds = ['side-left', 'front', 'side-right', 'back'];
  for (let i = 0; i < 4; i++) {
    const pts = c.rect(xs[i], 0, cols[i], bh); c.fill(pts);
    c.region(pts, { panelId: panelIds[i], role: i === 1 ? 'hero' : 'design', surface: 'outside', up: 'top' });
    c.label(xs[i] + cols[i] / 2, bh / 2, names[i]); c.safeR(xs[i], 0, cols[i], bh);
  }
  const gp = cartonGlueProfile(glue, bh);
  c.fill(gp); c.cut(gp); c.label(-glue / 2, bh / 2, '糊口', 2.8); c.crease([[0, 0], [0, bh]]);
  for (let i = 1; i < 4; i++) c.crease([[xs[i], 0], [xs[i], bh]]);
  c.cut([[xs[4], 0], [xs[4], bh]]);

  const lidH = W + t, tk = Math.min(16, W * 0.55), dh = Math.min(W * 0.75, 32), lid = 3;
  for (let i = 0; i < 4; i++) {
    const x0 = xs[i], x1 = xs[i + 1];
    if (i === lid) {
      rootCuts.push(...flapLid(c, x0, x1, 0, -1, lidH, tk,rootCut,s.parameterValues));
      c.region([[x0, 0], [x0, -lidH], [x1, -lidH], [x1, 0]], { panelId: 'top', role: 'structural', surface: 'outside', up: 'top' });
    } else if (i % 2 === 0) flapDust(c, x0, x1, 0, -1, dh);
    else c.cut([[x0, 0], [x1, 0]]);
  }

  const gap = Math.min(1.5, Math.max(0.6, Math.min(L, W) * 0.04));
  const addFlap = (x0, x1, depth, shape, panelId, label, mirror) => {
    const a = x0 + gap, b = x1 - gap, pts = cartonBottomProfile(x0, x1, bh, depth, shape, L, W, gap);
    c.fill(pts); c.cut(pts); c.crease([[a, bh], [b, bh]]); c.cut([[x0, bh], [a, bh]]); c.cut([[b, bh], [x1, bh]]);
    if (panelId) c.region(pts, { panelId, role: 'structural', surface: 'outside', up: 'top' });
    c.label((x0 + x1) / 2, bh + depth * 0.55, label, 2.8);
    if (shape === 'auto-main') {
      const run = Math.min((b - a) * 0.45, depth * 0.9);
      c.crease(mirror ? [[b, bh], [b - run, bh + depth]] : [[a, bh], [a + run, bh + depth]]);
    }
    if (shape === 'lock-first') {
      const slotW = Math.min(b - a - 4, Math.max(8, L * 0.3)), cy = bh + depth * 0.72, cx = (a + b) / 2;
      c.cut([[cx - slotW / 2, cy], [cx + slotW / 2, cy]]);
    }
  };
  if (kind === 'auto') {
    const D = Math.min(W - 2 * gap, Math.max(7, W * 0.55 + 2 * t)), wingD = Math.min(D - 2, Math.max(5, W * 0.44 + t));
    addFlap(xs[0], xs[1], wingD, 'auto-wing', null, '内封翼', false);
    addFlap(xs[1], xs[2], D, 'auto-main', 'bottom-front', '预糊闭合片', false);
    addFlap(xs[2], xs[3], wingD, 'auto-wing', null, '预粘翼', true);
    addFlap(xs[3], xs[4], D, 'auto-main', 'bottom-back', '闭合片', true);
  } else {
    const D = Math.min(W - 2 * gap, Math.max(7, W * 0.58 + 2 * t)), secondD = Math.min(D - 2, Math.max(5, W * 0.42 + t));
    addFlap(xs[0], xs[1], secondD, 'lock-second', null, '②', false);
    addFlap(xs[1], xs[2], D, 'lock-first', 'bottom-front', '① 第一闭合片', false);
    addFlap(xs[2], xs[3], secondD, 'lock-second', null, '②', true);
    addFlap(xs[3], xs[4], D, 'lock-third', 'bottom-back', '③ 锁舌片', true);
  }
  c.dimH(-glue, xs[4], bh + W + 12, '' + c.fmt(xs[4] + glue)); c.dimV(0, bh, xs[4] + 8, '' + c.fmt(bh));
  rootCuts.forEach(pts=>c.cut(pts));
}

// 独立套筒：L 为套筒深度，W/H 为截面内尺寸，两端均开口。
export function genOpenSleeve(c, s, t) {
  const {band,cols,tab:gp}=sleeveProfile(s,t), xs = [0]; cols.forEach(w => xs.push(xs[xs.length - 1] + w));
  const ids = ['sleeve-side-left', 'sleeve-front', 'sleeve-side-right', 'sleeve-back'], names = ['侧面', '主展示面', '侧面', '背面'];
  for (let i = 0; i < 4; i++) {
    const pts = c.rect(xs[i], 0, cols[i], band); c.fill(pts);
    c.region(pts, { panelId: ids[i], role: i === 1 ? 'hero' : 'design', surface: 'outside', up: i===0?'right':'left' });
    c.label(xs[i] + cols[i] / 2, band / 2, names[i]); c.safeR(xs[i], 0, cols[i], band);
  }
  c.fill(gp); c.cut(gp); c.crease([[0, 0], [0, band]]); c.label(-s.glue / 2, band / 2, '糊口', 2.8);
  for (let i = 1; i < 4; i++) c.crease([[xs[i], 0], [xs[i], band]]);
  c.cut([[xs[4], 0], [xs[4], band]]); c.cut([[0, 0], [xs[4], 0]]); c.cut([[0, band], [xs[4], band]]);
  c.dimH(-s.glue, xs[4], band + 9, '' + c.fmt(xs[4] + s.glue)); c.dimV(0, band, xs[4] + 8, '' + c.fmt(band));
}

// 枕头盒：两片连续曲面共用纵向糊口；端部外轮廓与月牙压痕均保留为弧线。
export function genPillow(c, s, t) {
  const pw = s.L + t, bodyH = s.H + t, endD = Math.min(pw * 0.45, bodyH * 0.22, Math.max(8, s.W * 0.55));
  for (let i = 0; i < 2; i++) {
    const x0 = i * pw, x1 = x0 + pw, mid = (x0 + x1) / 2;
    const topOuter = c.arc([x0, 0], [mid, -endD], [x1, 0], 'pillow-outer');
    const bottomOuter = c.arc([x1, bodyH], [mid, bodyH + endD], [x0, bodyH], 'pillow-outer');
    const poly = topOuter.concat([[x1, bodyH]], bottomOuter.slice(1), [[x0, 0]]);
    c.fill(poly); c.cut(topOuter); c.cut(bottomOuter);
    c.crease(c.arc([x0, 0], [mid, endD], [x1, 0], 'pillow-crease'));
    c.crease(c.arc([x1, bodyH], [mid, bodyH - endD], [x0, bodyH], 'pillow-crease'));
    const body = c.rect(x0, 0, pw, bodyH);
    c.region(body, { panelId: i === 1 ? 'pillow-front' : 'pillow-back', role: i === 1 ? 'hero' : 'design', surface: 'outside', up: 'top' });
    c.safeR(x0, endD * 0.35, pw, bodyH - endD * 0.7); c.label(mid, bodyH / 2, i === 1 ? '正面曲面' : '背面曲面');
  }
  c.crease([[pw, 0], [pw, bodyH]]); c.cut([[2 * pw, 0], [2 * pw, bodyH]]);
  const gp = [[0, 0], [-s.glue, Math.min(5, bodyH * 0.08)], [-s.glue, bodyH - Math.min(5, bodyH * 0.08)], [0, bodyH]];
  c.fill(gp); c.cut(gp); c.crease([[0, 0], [0, bodyH]]); c.label(-s.glue / 2, bodyH / 2, '糊口', 2.8);
  c.dimH(-s.glue, 2 * pw, bodyH + endD + 9, '' + c.fmt(2 * pw + s.glue)); c.dimV(-endD, bodyH + endD, 2 * pw + 8, '' + c.fmt(bodyH + 2 * endD));
}

function flapLid(c, x0, x1, yb, sgn, lidH, tk,rootCut=0,options={}) {
  const y1 = yb + sgn * lidH, a = x0, b = x1;
  const pts = cartonLidProfile(x0, x1, yb, sgn, lidH, tk, c.q,options);
  c.cut(pts); c.fill(pts);
  const root=cartonTuckRootProfile(a,b,y1,rootCut,{...options,sign:sgn});
  c.crease([[x0, yb], [x1, yb]]); c.crease(root.crease);
  return root.cuts;
}

function flapDust(c, x0, x1, yb, sgn, dh) {
  const w = x1 - x0, edge = Math.min(1.5, w * 0.1), pts = cartonDustProfile(x0, x1, yb, sgn, dh);
  c.cut(pts); c.fill(pts); c.crease([[x0 + edge, yb], [x1 - edge, yb]]);
  c.cut([[x0, yb], [x0 + edge, yb]]); c.cut([[x1 - edge, yb], [x1, yb]]);
}

// 飞机盒：一片成型免胶，侧耳折入
export function genMailer(c, s, t) {
  const L = s.L, W = s.W, H = s.H, Lc = L + 2 * t;
  const tk = Math.min(H * 0.7, 28), Wl = W + 3 * t, Hb = H + t, Wb = W + t, Hf = H, Sw = H + t;
  const y1 = Wl, y2 = y1 + Hb, y3 = y2 + Wb, y4 = y3 + Hf;
  const rows = [[0, y1, '盖（外面）', 'mailer-lid'], [y1, y2, '背面', 'mailer-back'], [y2, y3, '底面', 'mailer-bottom'], [y3, y4, '正面', 'mailer-front']];
  for (let i = 0; i < rows.length; i++) { const rr = rows[i], pts = c.rect(0, rr[0], Lc, rr[1] - rr[0]); c.fill(pts); c.region(pts, { panelId: rr[3], role: i === 0 ? 'hero' : 'design', surface: 'outside', up: 'top' }); c.label(Lc / 2, (rr[0] + rr[1]) / 2, rr[2]); c.safeR(0, rr[0], Lc, rr[1] - rr[0]); }
  const rt = 5;
  const tp = [[4, 0], [4, -tk + rt]].concat(c.q([4, -tk + rt], [4, -tk], [4 + rt, -tk], 'tr').slice(1)).concat([[Lc - 4 - rt, -tk]]).concat(c.q([Lc - 4 - rt, -tk], [Lc - 4, -tk], [Lc - 4, -tk + rt], 'tr').slice(1)).concat([[Lc - 4, 0]]);
  c.cut(tp); c.fill(tp); c.crease([[4, 0], [Lc - 4, 0]]); c.cut([[0, 0], [4, 0]]); c.cut([[Lc - 4, 0], [Lc, 0]]);
  c.crease([[0, y1], [Lc, y1]]); c.crease([[0, y2], [Lc, y2]]); c.crease([[0, y3], [Lc, y3]]);
  c.cut([[0, y4], [Lc, y4]]); c.cut([[0, y3], [0, y4]]); c.cut([[Lc, y3], [Lc, y4]]);
  c.cut([[0, y1], [0, y2]]); c.cut([[Lc, y1], [Lc, y2]]);
  const dw = Math.min(H * 0.8, 26);
  const dl = [[0, 2], [-dw + 5, 4.5], [-dw, 11], [-dw, y1 - 10], [-5, y1 - 3.5], [0, y1 - 2]];
  const mir = pts => pts.map(p => [Lc - p[0], p[1]]);
  c.cut(dl); c.fill(dl); c.crease([[0, 2], [0, y1 - 2]]); c.cut([[0, 0], [0, 2]]); c.cut([[0, y1 - 2], [0, y1]]);
  c.cut(mir(dl)); c.fill(mir(dl)); c.crease([[Lc, 2], [Lc, y1 - 2]]); c.cut([[Lc, 0], [Lc, 2]]); c.cut([[Lc, y1 - 2], [Lc, y1]]);
  const wallL = c.rect(-Sw, y2, Sw, Wb);
  c.fill(wallL); c.region(wallL, { panelId: 'mailer-wall-left', surface: 'outside', up: 'top' }); c.label(-Sw / 2, y2 + Wb / 2, '侧墙', 3.2);
  c.crease([[0, y2], [0, y3]]);
  c.cut([[-Sw, y2], [0, y2]]); c.cut([[-Sw, y2], [-Sw, y3]]);
  c.cut([[-Sw, y3], [-Sw + 1, y3]]); c.cut([[-1, y3], [0, y3]]); c.crease([[-Sw + 1, y3], [-1, y3]]);
  // 耳宽扣除两端各 1 mm、内角 3 mm 和直边 0.5 mm，浅墙才需要缩小外角。
  const earWidth = Sw - 2, eh = Math.min(Hf - 1, Sw * 0.95);
  const re = Math.min(6, earWidth - 3 - 0.5);
  const ear = [[-Sw + 1, y3], [-Sw + 1, y3 + eh - re]].concat(c.q([-Sw + 1, y3 + eh - re], [-Sw + 1, y3 + eh], [-Sw + 1 + re, y3 + eh], 'tr').slice(1)).concat([[-4, y3 + eh]]).concat(c.q([-4, y3 + eh], [-1, y3 + eh], [-1, y3 + eh - 3], 'tr').slice(1)).concat([[-1, y3]]);
  c.cut(ear); c.fill(ear);
  const wallR = c.rect(Lc, y2, Sw, Wb);
  c.fill(wallR); c.region(wallR, { panelId: 'mailer-wall-right', surface: 'outside', up: 'top' }); c.label(Lc + Sw / 2, y2 + Wb / 2, '侧墙', 3.2);
  c.crease([[Lc, y2], [Lc, y3]]);
  c.cut([[Lc, y2], [Lc + Sw, y2]]); c.cut([[Lc + Sw, y2], [Lc + Sw, y3]]);
  c.cut([[Lc + Sw - 1, y3], [Lc + Sw, y3]]); c.cut([[Lc, y3], [Lc + 1, y3]]); c.crease([[Lc + 1, y3], [Lc + Sw - 1, y3]]);
  c.cut(mir(ear)); c.fill(mir(ear));
  c.dimH(0, Lc, -tk - 7, '' + c.fmt(Lc));
  c.dimH(-Sw, Lc + Sw, y4 + 10, '' + c.fmt(Lc + 2 * Sw));
  c.dimV(-tk, y4, Lc + Sw + 8, '' + c.fmt(y4 + tk));
}

// 托盘（天地盖底/盖、抽屉盒内盒共用）
export function genTray(c, Lt, Wt, hh, ox, nm, panelConfig = {}) {
  const cx1 = ox + hh, cx2 = ox + hh + Lt, cy1 = hh, cy2 = hh + Wt;
  const TW = 2 * hh + Lt, TH = 2 * hh + Wt;
  const surface = panelConfig.surface || 'outside';
  const prefix = panelConfig.prefix || 'tray', center = c.rect(cx1, cy1, Lt, Wt);
  c.fill(center); c.region(center, { panelId: panelConfig.centerId || `${prefix}-bottom`, surface, up: 'top', ...(panelConfig.centerMeta || {}) }); c.label(cx1 + Lt / 2, cy1 + Wt / 2, prefix==='lid'?'顶面':'底面'); c.safeR(cx1, cy1, Lt, Wt);
  const back = c.rect(cx1, 0, Lt, hh), front = c.rect(cx1, cy2, Lt, hh), left = c.rect(ox, cy1, hh, Wt), right = c.rect(cx2, cy1, hh, Wt);
  const lid=prefix==='lid';
  c.fill(back); c.region(back, { panelId: `${prefix}-back`, surface, up: lid?'bottom':'top' });
  c.fill(front); c.region(front, { panelId: `${prefix}-front`, surface, up: lid?'top':'bottom' });
  c.fill(left); c.region(left, { panelId: `${prefix}-left`, surface, up: lid?'right':'left' });
  c.fill(right); c.region(right, { panelId: `${prefix}-right`, surface, up: lid?'left':'right' });
  c.label(ox + TW / 2, -8, nm, 4.5);
  c.crease([[cx1, cy1], [cx2, cy1]]); c.crease([[cx1, cy2], [cx2, cy2]]);
  c.crease([[cx1, cy1], [cx1, cy2]]); c.crease([[cx2, cy1], [cx2, cy2]]);
  c.cut([[cx1, 0], [cx2, 0]]); c.cut([[cx1, cy2 + hh], [cx2, cy2 + hh]]);
  c.cut([[ox, cy1], [ox, cy2]]); c.cut([[ox + TW, cy1], [ox + TW, cy2]]);
  c.cut([[ox, cy1], [cx1, cy1]]); c.cut([[ox, cy2], [cx1, cy2]]);
  c.cut([[cx2, cy1], [ox + TW, cy1]]); c.cut([[cx2, cy2], [ox + TW, cy2]]);
  const earTL = [[cx1, 0.6], [ox + 3, 0.6], [ox + 0.8, 3.5], [ox + 0.8, hh - 0.6], [cx1, hh - 0.6]];
  const mirX = pts => pts.map(p => [2 * ox + TW - p[0], p[1]]);
  const mirY = pts => pts.map(p => [p[0], TH - p[1]]);
  for (const [end,side,e] of [
    ['back','left',earTL], ['back','right',mirX(earTL)],
    ['front','left',mirY(earTL)], ['front','right',mirX(mirY(earTL))]
  ]) {
    c.trayEar(`${prefix}-${end}-${side}`, `${prefix}-${end}`, `${prefix}-${side}`, e);
    const xh = e[0][0], ya = Math.min(e[0][1], e[4][1]), yb2 = Math.max(e[0][1], e[4][1]);
    c.crease([[xh, ya], [xh, yb2]]);
    const yEdge = ya < hh ? 0 : TH;
    c.cut([[xh, yEdge], [xh, yEdge === 0 ? 0.6 : TH - 0.6]]);
    c.cut([[xh, yEdge === 0 ? hh - 0.6 : cy2 + 0.6], [xh, yEdge === 0 ? hh : cy2]]);
  }
  c.dimH(ox, ox + TW, TH + 9, '' + c.fmt(TW));
  c.dimV(0, TH, ox - 8, '' + c.fmt(TH));
  return TW;
}

// 抽屉盒套筒
export function genSleeve(c, s, t, ox) {
  const {band,cols,tab,glue:g}=sleeveProfile(s,t,true);
  const xs = [ox]; cols.forEach(w => xs.push(xs[xs.length - 1] + w));
  const names = ['侧面', '顶面', '侧面', '底面'], panelIds = ['sleeve-side-left', 'sleeve-top', 'sleeve-side-right', 'sleeve-bottom'];
  for (let i = 0; i < 4; i++) { const pts = c.rect(xs[i], 0, cols[i], band); c.fill(pts); c.region(pts, { panelId: panelIds[i], role: i === 1 ? 'hero' : 'design', surface: 'outside', up: i===0?'right':'left' }); c.label(xs[i] + cols[i] / 2, band / 2, names[i], 3.6); c.safeR(xs[i], 0, cols[i], band); }
  c.label(ox + (xs[4] - ox) / 2, -8, '套筒（外套）', 4.5);
  const gp=tab.map(([x,y])=>[ox+x,y]);
  c.fill(gp); c.cut(gp); c.crease([[ox, 0], [ox, band]]);
  for (let i = 1; i < 4; i++) c.crease([[xs[i], 0], [xs[i], band]]);
  c.cut([[xs[4], 0], [xs[4], band]]);
  c.cut([[ox, 0], [xs[4], 0]]); c.cut([[ox, band], [xs[4], band]]);
  c.dimH(ox - g, xs[4], band + 9, '' + c.fmt(xs[4] - ox + g));
  c.dimV(0, band, xs[4] + 8, '' + c.fmt(band));
}
