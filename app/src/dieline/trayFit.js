import {bboxOfPts,frameOf,panelName,sheetPoint} from '../design/panelSpace.js';

// Matches the preview's nominal seating height. Compression and glue require a white sample.
export const lidSeatOffset=t=>t-.05;

export function trayFitOf(g,t) {
  const warnings=[],covered={};
  const panels=new Map(g.panels.map(p=>[p.panelId,p]));
  const reach=new Map();
  for(const {index,receiverPanelId:id} of Object.values(g.trayEars)){
    const [x,,X]=bboxOfPts(g.fills[index]);
    if(!reach.has(id))reach.set(id,[]);
    reach.get(id).push(X-x);
  }
  for(const [panelId,lengths] of reach){
    const depth=frameOf(panels.get(panelId)).width;
    const overrunMm=Math.max(...lengths)-depth;
    const overlapMm=lengths.reduce((sum,n)=>sum+Math.min(n,depth),0)-depth;
    if(overlapMm<=1e-6&&overrunMm<=1e-6)continue;
    const over=overrunMm>1e-6;
    const risk=over?`单片角耳超出侧墙约 ${overrunMm.toFixed(2)} mm`:`两端角耳叠合约 ${overlapMm.toFixed(2)} mm`;
    warnings.push({code:over?'TRAY_TAB_OVERRUN':'TRAY_TAB_OVERLAP',panelId,overlapMm,
      ...(over&&{overrunMm}),message:`${panelName(panelId)}${risk}，请减小墙高、增大净宽或交结构师复核。`});
  }
  const fit={warnings,covered};
  if(panels.has('lid-top')){
    const width=id=>frameOf(panels.get(id)).width;
    // 盖内尺寸减底盒外尺寸，再按两侧均分。角耳所在处另占一层纸厚。
    const gap=(lid,base)=>+((width(lid)-width(base))/2-t).toFixed(6);
    const sideGapMm=gap('lid-top','base-bottom'),endGapMm=gap('lid-left','base-left');
    const gapMm=+(sideGapMm-t).toFixed(6);
    fit.lidFit={boardMm:t,sideGapMm,endGapMm,cornerGapMm:gapMm};
    if(gapMm<=1e-6)warnings.push({code:'LID_TAB_CLEARANCE',panelId:'lid-top',gapMm,
      message:`盖内角耳与底盒端墙单边名义余隙 ${gapMm.toFixed(2)} mm，未计胶层和压溃，请核实纸厚并做白样试套。`});
    // The base flips around X before seating. Its front meets the lid's back.
    for(const [id,coveredBy] of [['base-back','lid-front'],['base-front','lid-back'],['base-left','lid-left'],['base-right','lid-right']]){
      const f=frameOf(panels.get(id));
      const h=Math.min(f.height,frameOf(panels.get(coveredBy)).height-lidSeatOffset(t));
      covered[id]={coveredBy,coveredFromTopMm:h,pts:[[0,0],[f.width,0],[f.width,h],[0,h]].map(([u,v])=>sheetPoint(f,u,v))};
    }
  }
  return fit;
}
