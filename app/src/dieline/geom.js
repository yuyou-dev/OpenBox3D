import {caseOf} from '../dieline/rigidCase.js';
import {trayFitOf} from './trayFit.js';
// 几何求值：刀版几何是全系统唯一权威数据。
// 结构/设计/图集/导出由本函数派生；3D 实体仍由共享模板布局的 makePieces 派生，不能据此宣称折痕拓扑完全统一。
// 手动编辑存为覆盖指令流（ovr 节点位移、typeOvr 线型切换），在模板求值结果上重放。
import { genBottomCarton, genFitment, genFivePanelFolder, genOpenSleeve, genPillow, genRetailDisplay, genRigidSetUp, genRollEndMailer, genSlottedCase, genTuck, genMailer, genTray, genSleeve, genTube } from './templates.js';
import { assertFeatureParameters } from './featureParameters.js';
import { expansionEntryOf, expansionGenerate, expansionHolesFor } from './expansionRegistry.js';
import { specialtyEntryOf, specialtyGenerate } from './specialtyRegistry.js';
import { splitPreview } from './previewParameters.js';
import { appendRigidProduction, rigidReturnOf } from './rigidProduction.js';

let _key = null, _val = null;

export function geomOf(s, t) {
  const { geometry, poseKey } = splitPreview(s.tpl, s.parameterValues);
  const key = JSON.stringify([s.tpl, s.L, s.W, s.H, t, s.bleed, s.glue, geometry, s.ovr || {}, s.typeOvr || {}]);
  // 姿态不参与下料缓存，但其活动范围和开盖顺序仍须逐次校验。
  if (key !== _key || poseKey) assertFeatureParameters(s,(s.tpl==='rigid-lid-base'||caseOf(s))?t:undefined);
  if (key === _key) return _val;
  const originalState=s, expansion=expansionEntryOf(s.tpl);
  if(expansion?.baseTpl)s={...s,tpl:expansion.baseTpl,ovr:{},typeOvr:{}};
  const r2 = v => Math.round(v * 100) / 100;
  const o = { segs: [], fills: [], panels: [], holes: [], safes: [], labels: [], dims: [], arcRuns: [], sbb: [1e9, 1e9, -1e9, -1e9], vbb: [1e9, 1e9, -1e9, -1e9] };
  const tr = (pts, bb) => { for (const p of pts) { if (p[0] < bb[0]) bb[0] = p[0]; if (p[1] < bb[1]) bb[1] = p[1]; if (p[0] > bb[2]) bb[2] = p[0]; if (p[1] > bb[3]) bb[3] = p[1]; } };
  const cut = pts => { tr(pts, o.sbb); tr(pts, o.vbb); o.segs.push({ t: 'cut', pts }); };
  const crease = pts => { tr(pts, o.sbb); tr(pts, o.vbb); o.segs.push({ t: 'crease', pts }); };
  const fill = pts => { tr(pts, o.sbb); tr(pts, o.vbb); o.fills.push(pts); };
  // panel 用于“板件填充 + 可设计面”同时生成；region 仅登记可设计面，
  // 供已经由模板写入 fills 的主体板复用，避免为了补面板语义重复填充。
  const region = (pts, meta) => { tr(pts, o.sbb); tr(pts, o.vbb); o.panels.push({ role: 'design', surface: 'outside', ...meta, pts }); };
  const panel = (pts, meta) => { fill(pts); region(pts, meta); };
  const safeR = (x, y, w, h, m) => { m = m ?? Math.min(3, w / 4, h / 4); o.safes.push([x + m, y + m, w - 2 * m, h - 2 * m]); };
  const label = (x, y, name, fs) => o.labels.push({ x: r2(x), y: r2(y + 1.4), name, fs: fs || 4 });
  const dimH = (x1, x2, y, txt) => { o.dims.push({ gtf: 'translate(' + r2(x1) + ' ' + r2(y) + ')', len: r2(x2 - x1), mid: r2((x2 - x1) / 2), label: txt }); tr([[x1, y - 5], [x2, y + 3]], o.vbb); };
  const dimV = (y1, y2, x, txt) => { o.dims.push({ gtf: 'translate(' + r2(x) + ' ' + r2(y2) + ') rotate(-90)', len: r2(y2 - y1), mid: r2((y2 - y1) / 2), label: txt }); tr([[x - 5, y1], [x + 3, y2]], o.vbb); };
  // 二次贝塞尔采样；带 tag 的调用保留旧圆角拟合信息。
  const q = (p0, pc, p1, tag, n) => {
    n = n || 5; const out = [];
    for (let i = 0; i <= n; i++) { const u = i / n, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c2 = u * u; out.push([a * p0[0] + b * pc[0] + c2 * p1[0], a * p0[1] + b * pc[1] + c2 * p1[1]]); }
    if (tag) o.arcRuns.push({ pts: out, p0, pc, p1 });
    return out;
  };
  // 三点真圆弧：2D/PDF 使用同一圆弧采样，DXF 直接复用圆心/半径，避免贝塞尔与 ARC 失配。
  const arc = (p0, pm, p1, tag, n = 24) => {
    const d = 2 * (p0[0] * (pm[1] - p1[1]) + pm[0] * (p1[1] - p0[1]) + p1[0] * (p0[1] - pm[1]));
    if (Math.abs(d) < 1e-9) return q(p0, pm, p1, tag, n);
    const p02 = p0[0] ** 2 + p0[1] ** 2, pm2 = pm[0] ** 2 + pm[1] ** 2, p12 = p1[0] ** 2 + p1[1] ** 2;
    const ctr = [(p02 * (pm[1] - p1[1]) + pm2 * (p1[1] - p0[1]) + p12 * (p0[1] - pm[1])) / d, (p02 * (p1[0] - pm[0]) + pm2 * (p0[0] - p1[0]) + p12 * (pm[0] - p0[0])) / d];
    const a0 = Math.atan2(p0[1] - ctr[1], p0[0] - ctr[0]), am = Math.atan2(pm[1] - ctr[1], pm[0] - ctr[0]), a1 = Math.atan2(p1[1] - ctr[1], p1[0] - ctr[0]);
    const ccw = (a, b) => ((b - a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const ccwSpan = ccw(a0, a1), useCcw = ccw(a0, am) <= ccwSpan + 1e-9, span = useCcw ? ccwSpan : -(Math.PI * 2 - ccwSpan), r = Math.hypot(p0[0] - ctr[0], p0[1] - ctr[1]);
    const out = Array.from({ length: n + 1 }, (_, i) => { const a = a0 + span * i / n; return [ctr[0] + r * Math.cos(a), ctr[1] + r * Math.sin(a)]; });
    out[0] = [...p0]; out[n] = [...p1];
    if (tag) o.arcRuns.push({ kind: 'circle', pts: out, p0, pc: pm, p1, ctr, r, cw: span < 0 });
    return out;
  };
  const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const fmt = v => Math.round(v * 10) / 10;
  const hole = h => {
    if(h.pts){
      // 填充多边形会隐式闭合，刀线则逐边输出，必须包含末点返回起点的一刀。
      const {pts}=h, [x,y]=pts[0], [u,v]=pts.at(-1);
      o.holes.push({...h});
      cut(x===u&&y===v ? pts : [...pts,pts[0]]);
      o.segs[o.segs.length-1].holeId=h.id;
      return;
    }
    const { cx: x, cy: y, r } = h;
    const a = arc([x+r,y], [x,y+r], [x-r,y], true, 32), b = arc([x-r,y], [x,y-r], [x+r,y], true, 32);
    b[0] = a[a.length - 1];
    const pts = [...a, ...b.slice(1)];
    o.holes.push({ ...h, pts }); cut(pts);
    o.segs[o.segs.length - 1].holeId = h.id;
  };
  const reference = pts => { (o.referenceLines ||= []).push(pts); };
  const trayEar = (id, rootPanelId, receiverPanelId, pts) => {
    (o.trayEars ??= {})[id] = {index:o.fills.length, rootPanelId, receiverPanelId};
    cut(pts); fill(pts);
  };
  const ctx = { cut, crease, fill, trayEar, panel, region, hole, cutout:hole, reference, safeR, label, dimH, dimV, q, arc, rect, fmt };

  if (specialtyEntryOf(s.tpl)) specialtyGenerate(ctx,s,t);
  else if (expansion && !expansion.baseTpl) expansionGenerate(ctx,s,t);
  else if (s.tpl === 'rte' || s.tpl === 'ste') genTuck(ctx, s, t, s.tpl === 'rte');
  else if (s.tpl === 'auto-bottom' || s.tpl === 'lock-bottom') genBottomCarton(ctx, s, t, s.tpl === 'auto-bottom' ? 'auto' : 'lock');
  else if (s.tpl === 'open-sleeve') genOpenSleeve(ctx, s, t);
  else if (s.tpl === 'pillow') genPillow(ctx, s, t);
  else if (s.tpl === 'mailer') genMailer(ctx, s, t);
  else if (['fefco-0200', 'fefco-0201', 'fefco-0202', 'fefco-0203', 'fefco-0204'].includes(s.tpl)) genSlottedCase(ctx, s, t, s.tpl.slice(-4));
  else if (s.tpl === 'fefco-0409') genFivePanelFolder(ctx, s, t);
  else if (s.tpl === 'fefco-0427') genRollEndMailer(ctx, s, t);
  else if (s.tpl === 'corrugated-retail-display') genRetailDisplay(ctx, s, t);
  else if (s.tpl === 'rigid-lid-base') genRigidSetUp(ctx, s, t, 'lid-base');
  else if (s.tpl === 'rigid-rope-handle') genRigidSetUp(ctx, s, t, 'rope-handle');
  else if (s.tpl === 'rigid-drawer') genRigidSetUp(ctx, s, t, 'drawer');
  else if (s.tpl === 'rigid-book-magnetic') genRigidSetUp(ctx, s, t, 'book-magnetic');
  else if (s.tpl === 'rigid-shoulder-neck') genRigidSetUp(ctx, s, t, 'shoulder-neck');
  else if (s.tpl === 'rigid-collapsible') genRigidSetUp(ctx, s, t, 'collapsible');
  else if (s.tpl === 'fitment-divider') genFitment(ctx, s, t, 'divider');
  else if (s.tpl === 'fitment-folded-insert') genFitment(ctx, s, t, 'folded-insert');
  else if (s.tpl === 'fitment-cushion') genFitment(ctx, s, t, 'cushion');
  else if (s.tpl === 'cyl') genTube(ctx, s, t, 24, Math.PI * s.L / 24);
  else if (s.tpl === 'hex') genTube(ctx, s, t, 6, s.W);
  else if (s.tpl === 'lidbase') {
    const w1 = genTray(ctx, s.L, s.W, s.H, 0, '底盒', { prefix: 'base', centerId: 'base-bottom' });
    genTray(ctx, s.L + 2 * t + 1, s.W + 2 * t + 1, Math.max(14, s.H * 0.45), w1 + 28, `盒盖（长宽各加 ${+(2*t+1).toFixed(3)} mm）`, { prefix: 'lid', centerId: 'lid-top', centerMeta: { role: 'hero', surface: 'outside', up: 'top' } });
  } else if (s.tpl === 'drawer') {
    const w1 = genTray(ctx, s.L, s.W, s.H, 0, '内盒（抽屉）', { prefix: 'drawer', centerId: 'drawer-bottom', surface: 'inside' });
    genSleeve(ctx, s, t, w1 + 28);
  }

  if(caseOf(originalState)){
    const allowance=originalState.parameterValues.wrapTurnIn;
    o.rigidReturn={allowance,board:t,base:allowance-t};
  }
  if(originalState.tpl==='rigid-lid-base')o.rigidReturn=rigidReturnOf(s,t);
  appendRigidProduction(ctx,o,s,t);
  if(specialtyEntryOf(s.tpl)?.outputPolicy.dxf===false){o.displayOnly=true;o.geometryKind='projection';}
  if(expansion?.baseTpl)for(const p of o.panels){
    const xs=p.pts.map(v=>v[0]),ys=p.pts.map(v=>v[1]),x=Math.min(...xs),y=Math.min(...ys),uv=[x,y,Math.max(...xs)-x,Math.max(...ys)-y];
    p.holes=expansionHolesFor(originalState,p.panelId,uv).map(h=>({...h,cx:x+h.cx,cy:y+h.cy,panelId:p.panelId}));
    for(const h of p.holes)hole(h);
  }
  if((expansion||specialtyEntryOf(s.tpl))&&(Object.keys(originalState.ovr||{}).length||Object.keys(originalState.typeOvr||{}).length))throw new Error('新增图册盒型请使用参数编辑；手动刀线覆盖尚未通过同步验收');
  // 覆盖指令流重放：线型切换、节点位移（位移就地修改，保持点对象引用——arcRuns 圆弧还原依赖引用同一性）
  if (s.tpl === 'rigid-rope-handle' && (Object.keys(s.ovr || {}).length || Object.keys(s.typeOvr || {}).length)) throw new Error('穿绳礼盒请通过参数编辑孔位与板件，当前不支持手动线型或节点覆盖');
  Object.entries(s.typeOvr || {}).forEach(pair => { const sg = o.segs[+pair[0]]; if (sg) sg.t = pair[1]; });
  Object.entries(s.ovr || {}).forEach(pair => {
    const ix = pair[0].split('-'), sg = o.segs[+ix[0]];
    const point=sg?.pts[+ix[1]];
    if (point) {
      point[0] += pair[1][0]; point[1] += pair[1][1];
      // 保留原裁片与面板的范围，同时让移出边界的刀线在视图和导出页中完整可见。
      tr([point],o.sbb); tr([point],o.vbb);
    }
  });
  const toPath = ty => o.segs.filter(g => g.t === ty).map(g => 'M' + g.pts.map(p => r2(p[0]) + ' ' + r2(p[1])).join('L')).join(' ');
  o.cutPath = toPath('cut'); o.creasePath = toPath('crease');
  o.referencePath = (o.referenceLines || []).map(pts=>'M'+pts.map(p=>r2(p[0])+' '+r2(p[1])).join('L')).join(' ');
  o.fillPath = o.fills.map(pts => 'M' + pts.map(p => r2(p[0]) + ' ' + r2(p[1])).join('L') + 'Z').join(' ');
  o.holePath = o.holes.map(h => 'M' + h.pts.map(p => r2(p[0]) + ' ' + r2(p[1])).join('L') + 'Z').join(' ');
  if (o.holes.length) o.fillPath += ' ' + o.holePath;
  o.safePath = o.safes.map(r => 'M' + r2(r[0]) + ' ' + r2(r[1]) + 'h' + r2(r[2]) + 'v' + r2(r[3]) + 'h' + r2(-r[2]) + 'Z').join(' ');
  const len = ty => o.segs.filter(g => g.t === ty).reduce((a, g) => { let l = 0; for (let i = 0; i < g.pts.length - 1; i++) l += Math.hypot(g.pts[i + 1][0] - g.pts[i][0], g.pts[i + 1][1] - g.pts[i][1]); return a + l; }, 0);
  o.cutLen = len('cut'); o.creaseLen = len('crease');
  o.cutN = o.segs.filter(g => g.t === 'cut').length; o.creaseN = o.segs.filter(g => g.t === 'crease').length;
  if(o.trayEars)o.trayFit=trayFitOf(o,t);
  _key = key; _val = o; return o;
}

export function creaseSegsOf(g) {
  const out = [];
  g.segs.forEach(sg => { if (sg.t !== 'crease') return; for (let i = 0; i < sg.pts.length - 1; i++) out.push([sg.pts[i], sg.pts[i + 1]]); });
  return out;
}
