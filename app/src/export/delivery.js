import {rigidReviewNote} from '../catalog/rigidReview.js';
import { boxCatalogEntryOf } from '../catalog/boxCatalog.js';
import { specialtyEntryOf } from '../dieline/specialtyRegistry.js';
import { expansionEntryOf } from '../dieline/expansionRegistry.js';
import { manufacturingMaterialOf } from '../manufacturing/materialProfile.js';

// 工作台可见的草案格式。投影说明页边与可印刷出血必须分开。
export const pageMarginMm = (s,g) => g.geometryKind === 'projection' ? 12 : s.bleed;

export function draftOutputOf(s, g) {
  const type = boxCatalogEntryOf(s.tpl)?.productClass;
  const special = specialtyEntryOf(s.tpl)?.outputPolicy;
  const insert = type === 'fitment-accessory';
  const folded = (expansionEntryOf(s.tpl)?.baseTpl || s.tpl) === 'fitment-folded-insert';
  const reference = type === 'rigid-set-up-box' || insert || !!special;
  const note = rigidReviewNote(s.tpl,g.rigidProduction);
  const projection = g.geometryKind === 'projection';
  const [x,y,X,Y] = g.sbb, margin = pageMarginMm(s,g);
  return {
    ...(type==='rigid-set-up-box' && {proofOnly:true,productionAllowed:false,
      ...(note?{rigidReviewNote:note}:{designProfile:g.rigidProduction.designProfile})}),
    projection, dxf: !projection && special?.dxf !== false,
    pdfModes: special?.pdfModes ?? (insert && !folded ? [] : reference ? ['rgb'] : ['rgb','cmyk','professional']),
    pageMm:[X-x+2*margin, Y-y+2*margin], pageMarginMm:margin, printBleedMm:projection || type==='rigid-set-up-box' ? null : s.bleed,
    separations: !reference, rigidParts: !!g.rigidProduction, productionStatus:'unverified'
  };
}

export function deliveryOf(s, g) {
  const outputPolicy=draftOutputOf(s,g);
  const entry=boxCatalogEntryOf(s.tpl), reasons=[];
  if (entry && !entry.materialSystems.includes(manufacturingMaterialOf(s).materialSystemId))
    reasons.push('结构基材与盒型不兼容');
  return { review:true, outputPolicy, pressEligible:false, reasons, sheetMm:outputPolicy.pageMm,
    requires:['交付为草案。请核对刀版、纸厚、色彩和工艺，并另行打样。'] };
}

// 扇匣只定义直径 L 和单半托深 H。工程兼容位 W 不参与开料，也不能出现在尺寸标注中。
export function reviewSizeOf({tpl,L,W,H,parameterValues}) {
  if (tpl==='custom-moon-fan') {
    const board=parameterValues?.moonFanDimensionMode===0;
    return {
      dimensionsMm:[L,H], dimensionAxes:['diameter','halfDepth'], dimensionBasis:board?'board':'wrapped',
      label:`${board?'灰板':'含裱纸'} · 直径 ${L} mm · 单半托深 ${H} mm`,
      filename:`${board?'board':'wrapped'}-D${L}-halfDepth${H}`,
      legend:`${board?'BOARD':'WRAPPED'} DIA=${L}mm HALF-DEPTH=${H}mm`
    };
  }
  const dimensionsMm=[L,W,H], filename=dimensionsMm.join('x');
  return {dimensionsMm,filename,label:dimensionsMm.join('×')+' mm',legend:filename+'mm'};
}
