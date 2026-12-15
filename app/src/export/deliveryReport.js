import { hasCoverage } from '../design/artworkStatus.js';
import {isCompositeBag} from '../dieline/compositeBagTemplates.js';
import {manufacturingConnectionsOf} from '../manufacturing/connections.js';
import {manufacturingProcessOf} from '../manufacturing/processPlan.js';
import { printPlanOf } from './printPlan.js';
import {draftOutputOf} from './delivery.js';
import {inspectMaterials} from '../materials/library.js';
import {layoutDiagnostics} from '../layout/model.js';
import {physicalReferenceOf} from '../manufacturing/materialProfile.js';
import {downloadFile} from './download.js';
import {preflightOf} from './preflight.js';
import {geomOf} from '../dieline/geom.js';
// t 为结构厚度；未给出时不做几何预检（如排版单独导出）。
export function deliveryReportOf(state,t=null){
 const geometry=t==null?null:geomOf(state,t);
 const preflight=geometry&&preflightOf(state,geometry,t);
 return {
  schema:'box3d-delivery-report',schemaVersion:2,projectId:state.projectId||null,
  productionStatus:'unverified',exportAllowed:!preflight||!preflight.errors.length,preflight,physicalReference:physicalReferenceOf(state),
  outputPolicy:geometry&&draftOutputOf(state,geometry),
  ...(geometry&&isCompositeBag(state.tpl)?{assembly:manufacturingConnectionsOf(state,t,geometry),process:manufacturingProcessOf(state,t,geometry)}:{}),
  materials:inspectMaterials(state).report,
  print:printPlanOf(state),
  layout:state.layers.filter(l=>l.kind==='layout').map(layoutDiagnostics),
  ...(geometry?.rigidProduction?{rigidProduction:geometry.rigidProduction}:{}),
  limitations:['exportAllowed 仅表示本次草案检查未发现阻断项，实际可选格式见 outputPolicy。工艺配方不等于已生成分版或生产放行。','兼容 CMYK 不含 ICC，不声明 PDF/X。工艺覆盖和材料参数须由印厂核验。']
};}
export function exportDeliveryReport(state,t=null,{output=downloadFile}={}) {
  const report = deliveryReportOf(state,t);
  const missing = state.layers.filter(l=>hasCoverage(l) && l.kind==='image' && !l.img);
  if (missing.length) {
    report.exportAllowed = false;
    report.missingImageLayerIds = missing.map(l=>l.id);
    report.limitations.push('存在未加载图片，评审稿可能缺图，请补齐后重新生成。');
  }
  return output(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),`${state.tpl}-delivery-unverified.json`);
}
