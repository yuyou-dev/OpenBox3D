// DXF 导出：R12（AC1009），单位 mm，1:1，CUT/CREASE 分层
// 圆角以真 ARC 实体输出（geom.arcRuns 还原，含手动编辑位移后的重拟合），其余 LINE
import {boxCatalogEntryOf,reviewOnly} from '../catalog/boxCatalog.js';
import { geomOf } from '../dieline/geom.js';
import { rigidManufacturingView } from '../dieline/rigidProduction.js';
import { segToEntities } from '../dieline/arcs.js';
import { specialtyEntryOf } from '../dieline/specialtyRegistry.js';
import { productionLayerOf } from '../manufacturing/structureAudit.js';
import { coveredIntervals, dielineAuditOf } from '../manufacturing/dielineAudit.js';
import { downloadFile } from './download.js';
import { reviewSizeOf } from './delivery.js';

export function dxfDocument(s, mat) {
  if(specialtyEntryOf(s.tpl)?.outputPolicy.dxf===false)throw new Error('本款为模塑形面参考，不存在可直接展开的刀版；不开放 DXF 刀模导出');
  let g = geomOf(s, mat.t);
  // 书壳含 1/16 英寸出边。不能先把每个端点舍入到百分位，否则同宽板会相差 0.01 mm。
  const scale = g.rigidProduction?.fit?.kind ? 1e6 : 100;
  const coordinate = v => Math.round(v * scale) / scale;
  if(g.rigidProduction)g=rigidManufacturingView(g,'board');
  const blocking = dielineAuditOf(g).issues.filter(i => i.severity === 'error');
  if (blocking.length) throw new Error('刀版预检未通过，未导出 DXF：' + blocking.map(i => i.message).join('；'));
  let ent = '', lineN = 0, arcN = 0;
  const deg = r => ((r * 180 / Math.PI) % 360 + 360) % 360;
  // 共线重叠只出一刀：先裁切后压痕，扣除已输出直线覆盖的部分（圆弧原样输出）。
  const entities = {CUT:[], CREASE:[]};
  const kept = [], line = (lay, a, b) => {
    entities[lay].push({a,b});
    lineN++;
    ent += '0\nLINE\n8\n' + lay + '\n10\n' + coordinate(a[0]) + '\n20\n' + coordinate(-a[1]) + '\n30\n0\n11\n' + coordinate(b[0]) + '\n21\n' + coordinate(-b[1]) + '\n31\n0\n';
  };
  for (const sg of [...g.segs.filter(x => x.t === 'cut'), ...g.segs.filter(x => x.t !== 'cut')]) {
    const lay = productionLayerOf(sg.t);
    for (const e of segToEntities(g, sg)) {
      if (e.type === 'line') {
        const { L, out } = coveredIntervals(e.a, e.b, kept), at = d => [e.a[0] + (e.b[0] - e.a[0]) * d / L, e.a[1] + (e.b[1] - e.a[1]) * d / L];
        let from = 0;
        for (const [s0, s1] of [...out, [L, L]]) { if (s0 - from > 0.05) line(lay, at(from), at(s0)); from = Math.max(from, s1); }
        kept.push([e.a, e.b]);
      } else {
        arcN++;
        // DXF y 取反：原坐标系顺时针 → DXF 逆时针（ARC 恒逆时针）；原逆时针则交换起终点
        const a0 = deg(Math.atan2(-(e.a[1] - e.ctr[1]), e.a[0] - e.ctr[0]));
        const a1 = deg(Math.atan2(-(e.c[1] - e.ctr[1]), e.c[0] - e.ctr[0]));
        const st = e.cw ? a0 : a1, en = e.cw ? a1 : a0;
        entities[lay].push({a:e.a,b:e.c,r:e.r,large:(en-st+360)%360>180,sweep:!e.cw});
        ent += '0\nARC\n8\n' + lay + '\n10\n' + coordinate(e.ctr[0]) + '\n20\n' + coordinate(-e.ctr[1]) + '\n30\n0\n40\n' + coordinate(e.r) + '\n50\n' + st.toFixed(2) + '\n51\n' + en.toFixed(2) + '\n';
      }
    }
  }
  const note=reviewOnly(boxCatalogEntryOf(s.tpl))?'999\nDRAFT_UNVERIFIED - board reference only - NOT FOR PRODUCTION\n':'';
  const dxf = note + '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n2\n0\nLAYER\n2\nCUT\n70\n0\n62\n1\n6\nCONTINUOUS\n0\nLAYER\n2\nCREASE\n70\n0\n62\n3\n6\nCONTINUOUS\n0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n' + ent + '0\nENDSEC\n0\nEOF\n';
  return { dxf, lineN, arcN, entities };
}
export function exportDXF(s, mat, {output} = {}) {
  const {dxf,lineN,arcN}=dxfDocument(s,mat);
  const saved = (output || downloadFile)(new Blob([dxf], { type: 'application/dxf' }), s.tpl + '_' + reviewSizeOf(s).filename + '_DRAFT_UNVERIFIED.dxf');
  return output ? Promise.resolve(saved).then(() => ({ lineN, arcN })) : { lineN, arcN };
}
