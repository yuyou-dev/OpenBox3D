import { hasCoverage } from '../design/artworkStatus.js';
import { rigidPartState, rigidPaperIssue, rigidBleedNotes } from '../design/rigidPaper.js';
import {geomOf} from '../dieline/geom.js';
import {rigidPartGeometry} from '../dieline/rigidProduction.js';
import {layoutSVG} from '../layout/model.js';
import {vectorMaskLayout} from './vectorMask.js';
import {exportPDF} from './pdf.js';
import {exportSeparations} from './separations.js';
import {downloadFile} from './download.js';

export function rigidProductionManifest(s,g) {
  return {schema:'box3d-rigid-production',schemaVersion:1,productionStatus:'DRAFT_UNVERIFIED',productionAllowed:false,unit:'mm',projectId:s.projectId||null,
    ...g.rigidProduction,bleedChecks:rigidBleedNotes(s,g),boardThicknessMm:s.manufacturing?.material?.caliperMm??null,materialEvidence:s.manufacturing?.material?.evidence??null,
    outputs:{print:'每张裱纸/内贴独立 1:1 PDF，300 ppi DeviceCMYK，无 ICC，无刀线。页边不代表已有实际出血，按 bleedChecks 逐件核对',foil:'每张部件独立 1:1 DeviceGray PDF；纯转曲排版另外提供黑色矢量 SVG；同一页面原点和出血',cut:'灰板及已选内托另导 DXF。裱纸矩形毛坯 SVG 仅供校对，定位线不可用于压痕或修角'},
    parts:g.rigidProduction.parts.map(p=>({...p,artwork:rigidPartState(s,p).layers.filter(hasCoverage).map(l=>({id:l.id,finish:l.finish||'none',kind:l.kind})),dimensionStatus:p.kind==='insert'||p.kind==='liner'||p.id==='base-wrap'?'assumed':'nominal-design-verify-source'}))};
}
// 只对已转曲且无位图/滤镜/渐变的 alpha 覆盖输出纯黑矢量；其它工艺仍用明确标为栅格的 PDF。
export function outlinedFoilSVG(s,part) {
  const layers=s.layers.filter(l=>hasCoverage(l)&&l.finish==='foil');if(!layers.length)return null;
  const b=s.bleed,w=part.w+2*b,h=part.h+2*b,out=[];
  for(const l of layers){
    if(l.kind!=='layout'||(l.opacity??1)!==1||(l.maskMode&&l.maskMode!=='alpha'))return null;
    const mask=vectorMaskLayout(l.layout);
    if(!mask)return null;
    let svg=layoutSVG(mask,l.id,l.w,l.h);
    // 外层页面已经以 mm 为用户坐标，嵌套 SVG 必须用无单位长度，不能再次按 CSS mm 换算。
    svg=svg.replace(`width="${l.w}mm"`,`width="${l.w}"`).replace(`height="${l.h}mm"`,`height="${l.h}"`);
    const x=l.x-part.x+b,y=l.y-part.y+b;
    out.push(`<g transform="rotate(${l.rot||0} ${x+l.w/2} ${y+l.h/2}) translate(${x} ${y})">${svg}</g>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><title>${part.id} FOIL DRAFT_UNVERIFIED; black=coverage; trim ${part.w}x${part.h}mm; bleed ${b}mm</title><defs><clipPath id="part-clip"><rect x="${b}" y="${b}" width="${part.w}" height="${part.h}"/></clipPath></defs><g clip-path="url(#part-clip)">${out.join('')}</g></svg>`;
}
export function rigidBlankSVG(part) {
  const {w,h}=part;let refs='';
  if(part.kind==='wrap'){
    refs=[part.turn,part.margin,w-part.margin,w-part.turn].map(x=>`M${x} 0V${h}`).join(' ')+[part.turn,part.margin,h-part.margin,h-part.turn].map(y=>`M0 ${y}H${w}`).join(' ');
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><title>${part.id} DRAFT_UNVERIFIED: red = rectangular stock cut; blue = positioning reference, not cutting or creasing. Corner trimming unverified.</title><rect x="0" y="0" width="${w}" height="${h}" fill="none" stroke="red" stroke-width="0.15"/><path d="${refs}" fill="none" stroke="blue" stroke-width="0.1" stroke-dasharray="2 1"/></svg>`;
}
export async function exportRigidProduction(s,mat,mode='print',{output=downloadFile}={}) {
  const g=geomOf(s,mat.t);if(!g.rigidProduction)throw Error('请先使用整纸校对副本');
  const error=rigidPaperIssue(s,g);if(error)throw Error(error);
  for(const part of g.rigidProduction.parts.filter(p=>p.kind!=='insert')){
    const state=rigidPartState(s,part),geometry=rigidPartGeometry(g,part),base=`${part.id}_${part.w.toFixed(2)}x${part.h.toFixed(2)}_DRAFT_UNVERIFIED`;
    if(mode==='print'){
      await exportPDF(state,mat,'professional',{geometry,output,filename:`${base}_CMYK.pdf`});
      await output(new Blob([rigidBlankSVG(part)],{type:'image/svg+xml'}),`${base}_blank-reference.svg`);
    }else{
      if(!state.layers.some(l=>hasCoverage(l)&&l.finish&&l.finish!=='none'))continue;
      await exportSeparations(state,mat,{geometry,output,filenamePrefix:base});
      const svg=outlinedFoilSVG(state,part);
      if(svg)await output(new Blob([svg],{type:'image/svg+xml'}),`${base}_foil-vector.svg`);
    }
  }
  await output(new Blob([JSON.stringify(rigidProductionManifest(s,g),null,2)],{type:'application/json'}),'rigid-production-DRAFT_UNVERIFIED.json');
}
