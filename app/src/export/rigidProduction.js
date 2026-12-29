import { printPlanOf } from './printPlan.js';
import { hasCoverage } from '../design/artworkStatus.js';
import { rigidPartState, rigidPaperIssue, rigidBleedNotes } from '../design/rigidPaper.js';
import {geomOf} from '../dieline/geom.js';
import {rigidPartGeometry} from '../dieline/rigidProduction.js';
import {layoutSVG} from '../layout/model.js';
import {vectorMaskLayout} from './vectorMask.js';
import {exportPDF} from './pdf.js';
import {exportSeparations} from './separations.js';
import {downloadFile} from './download.js';

// 以工程级配方区分每个工艺版，同一编号贯穿整份清单、各纸件 PDF 和转曲 SVG。
function paperPlates(plates,state){
  const ids=new Set(state.layers.map(l=>l.id));
  return plates.map(({key,process,layerIds})=>({key,process,layerIds:layerIds.filter(id=>ids.has(id))})).filter(p=>p.layerIds.length);
}
export function rigidProductionManifest(s,g) {
  const {plates}=printPlanOf(s);
  return {schema:'box3d-rigid-production',schemaVersion:1,productionStatus:'DRAFT_UNVERIFIED',productionAllowed:false,unit:'mm',projectId:s.projectId||null,
    ...g.rigidProduction,bleedChecks:rigidBleedNotes(s,g),
    ...(g.rigidProduction.fit?.kind&&{pdfProofHeaderMm:6,dimensionBasis:'TrimBox',registration:g.rigidProduction.fit.kind==='book'?'紫色虚圈仅标示磁位，不开孔。磁装工艺待签样。':undefined}),
    // The geometry uses fit.boardMm. Keep absent manufacturing evidence unknown.
    boardThicknessMm:s.manufacturing?.material?.caliperMm??null,materialEvidence:s.manufacturing?.material?.evidence??null,
    outputs:{print:'每张裱纸/内贴独立 1:1 PDF，300 ppi DeviceCMYK，无 ICC，无刀线。页边不代表已有实际出血，按 bleedChecks 逐件核对',foil:'每个纸件按工艺配方编号输出 1:1 DeviceGray 校对 PDF，纯转曲烫金另附黑色矢量 SVG，与四色同一页面原点和出血',cut:g.rigidProduction.fit?'分件灰板及内托的尺寸参考见 DXF。SVG 表示整纸修角与搭口，蓝线仅定位，不得制刀。':'灰板及已选内托另导 DXF。裱纸矩形毛坯 SVG 仅供校对，定位线不可用于压痕或修角'},
    parts:g.rigidProduction.parts.map(p=>{
      const state=rigidPartState(s,p);
      return {...p,artwork:state.layers.filter(hasCoverage).map(l=>({id:l.id,finish:l.finish||'none',kind:l.kind})),
        plates:paperPlates(plates,state),
        dimensionStatus:p.kind==='insert'||(p.kind==='liner'&&p.id!=='case-liner')||(p.id==='base-wrap'&&!p.outline)?'assumed':'nominal-design-verify-source'};
    })};
}
// 只对已转曲且无位图/滤镜/渐变的 alpha 覆盖输出纯黑矢量；其它工艺仍用明确标为栅格的 PDF。
export function outlinedFoilSVG(s,part,plate) {
  if(!plate){
    const foils=printPlanOf(s).plates.filter(p=>p.process==='foil');
    if(foils.length!==1)return null;
    plate=foils[0];
  }
  const layers=s.layers.filter(l=>hasCoverage(l)&&l.finish==='foil'&&plate.layerIds.includes(l.id));
  if(!layers.length)return null;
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
  const clip=part.outline?`<polygon points="${part.outline.join(' ')}" transform="translate(${b} ${b})"/>`:`<rect x="${b}" y="${b}" width="${part.w}" height="${part.h}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><title>${part.id} FOIL DRAFT_UNVERIFIED; black=coverage; trim ${part.w}x${part.h}mm; bleed ${b}mm</title><defs><clipPath id="part-clip">${clip}</clipPath></defs><g clip-path="url(#part-clip)">${out.join('')}</g></svg>`;
}
export function rigidBlankSVG(part) {
  const {w,h}=part;let refs='';
  if(part.outline){
    const lines=part.guides.map(([a,b])=>'M'+a+'L'+b).join(' ');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">
<title>${part.id} DRAFT_UNVERIFIED · L1 proof only. Blue positioning guides. No press or die approval.</title>
<polygon points="${part.outline.join(' ')}" fill="none" stroke="red" stroke-width="0.15"/>
<path d="${lines}" fill="none" stroke="blue" stroke-width="0.1" stroke-dasharray="2 1"/>
${(part.registration??[]).map(([cx,cy,r])=>`<circle cx="${cx}" cy="${cy}" r="${r}" stroke="#b43ead" stroke-width="0.15" stroke-dasharray="2 1" fill="none"><title>Magnet reference only - DO NOT CUT</title></circle>`).join('')}
<text x="${w/2}" y="${h/2}" font-size="3" text-anchor="middle" fill="#a3331f">L1 · PROOF ONLY</text>
<text x="${w/2}" y="${h/2+5}" font-size="3" text-anchor="middle" fill="#a3331f">NOT FOR PRODUCTION</text></svg>`;
  }
  if(part.guides)refs=part.guides.map(([a,b])=>'M'+a+'L'+b).join(' ');
  else if(part.kind==='wrap'){
    refs=[part.turn,part.margin,w-part.margin,w-part.turn].map(x=>`M${x} 0V${h}`).join(' ')+[part.turn,part.margin,h-part.margin,h-part.turn].map(y=>`M0 ${y}H${w}`).join(' ');
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><title>${part.id} DRAFT_UNVERIFIED: red = rectangular stock cut; blue = positioning reference, not cutting or creasing. Corner trimming unverified.</title><rect x="0" y="0" width="${w}" height="${h}" fill="none" stroke="red" stroke-width="0.15"/><path d="${refs}" fill="none" stroke="blue" stroke-width="0.1" stroke-dasharray="2 1"/></svg>`;
}
export async function exportRigidProduction(s,mat,mode='print',{output=downloadFile}={}) {
  const g=geomOf(s,mat.t);if(!g.rigidProduction)throw Error('请先使用整纸校对副本');
  const error=rigidPaperIssue(s,g);if(error)throw Error(error);
  const {plates,errors}=printPlanOf(s);
  const mm=n=>g.rigidProduction.fit?.kind?Number(n.toFixed(5)):n.toFixed(2);
  const invalid=errors.find(e=>['UNKNOWN_FINISH','LINKED_INK'].includes(e.code));
  if(invalid)throw Error(invalid.message);
  if(mode!=='print'&&!plates.length)throw Error('裱纸和内贴没有可导出的工艺层');
  const plateKeys=new Map(plates.map(p=>[p.recipeKey,p.key]));
  for(const part of g.rigidProduction.parts.filter(p=>p.kind!=='insert')){
    const state=rigidPartState(s,part),geometry=rigidPartGeometry(g,part),base=`${part.id}_${mm(part.w)}x${mm(part.h)}_DRAFT_UNVERIFIED`;
    if(mode==='print'){
      await exportPDF(state,mat,'professional',{geometry,output,filename:`${base}_CMYK.pdf`});
      await output(new Blob([rigidBlankSVG(part)],{type:'image/svg+xml'}),`${base}_blank-reference.svg`);
    }else{
      const local=paperPlates(plates,state);
      if(!local.length)continue;
      await exportSeparations(state,mat,{geometry,output,filenamePrefix:base,plateKeys});
      for(const plate of local.filter(p=>p.process==='foil')){
        const svg=outlinedFoilSVG(state,part,plate);
        if(svg)await output(new Blob([svg],{type:'image/svg+xml'}),`${base}_${plate.key}-vector.svg`);
      }
    }
  }
  await output(new Blob([JSON.stringify(rigidProductionManifest(s,g),null,2)],{type:'application/json'}),'rigid-production-DRAFT_UNVERIFIED.json');
}
