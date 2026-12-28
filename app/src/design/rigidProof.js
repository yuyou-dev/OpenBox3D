import {allocateLayerIds} from './identity.js';
import {placeLayer,wrapFrame} from './panelPlacement.js';

// An optional, editable press-orientation check. Every mark lives in a real
// artwork layer, so saving, reopening, exporting and previewing use the same path.
export function addRigidProof(state,g) {
  const paper=g.rigidProduction;
  if(!paper?.fit||state.layers.length)return null;
  const layers=[];
  const ink=(placement,layer)=>layers.push(placeLayer({placement,finish:'none',visible:true,...layer},g));
  const block=(panelId,name,color,u,v,widthRatio,heightRatio)=>
    ink({panelId,area:'stock',u,v,widthRatio,heightRatio},{kind:'shape',content:name,name,color});
  const label=(placement,content,size,color)=>ink(placement,{kind:'text',content,size,color,font:'Arial'});
  for(const p of paper.parts.filter(p=>p.kind!=='insert')){
    const lid=p.id.startsWith('lid'),wrap=p.kind==='wrap';
    const navy='#173557',cream='#faf6e9',coral='#ff805c';
    block(p.id,'校样 · 满版出血',wrap?(lid?navy:'#0b625e'):cream,.5,.5,1,1);
    if(!wrap){
      label({panelId:p.id},lid?'IN  A1  ↑':'IN  B2  ↑',Math.min(13,p.w/9,p.h/4),navy);
      block(p.id,'内贴左标',coral,.17,.5,.03,.38);
      continue;
    }
    // One continuous two-colour ribbon across both edges, the rim and return.
    // One physical datum for both sheets, independent of the lid overhang.
    const width=paper.fit.baseOutsideMm[0];
    const band=(name,color,x,w)=>ink({panelId:p.id,area:'stock',dxMm:x*width,heightRatio:1},
      {kind:'shape',w:w*width,content:name,name,color});
    band('跨棱线 · 宽带',lid?coral:'#d8ed74',-.35,.067);
    band('跨棱线 · 细带',cream,-.29,.015);
    for(const f of paper.faces.filter(f=>f.panelId===p.id)){
      const face=f.id.split('-')[1],main=face==='top'||face==='bottom';
      const text={top:'LID  A1',bottom:'BASE  B2',front:'F  01',back:'B  02',left:'L  03',right:'R  04'}[face];
      const area=f.coveredFromTopMm?'visible':'full';
      if(f.coveredFromTopMm>=p.side-.001)continue;
      const frame=wrapFrame(g,p.id,f.id,area);
      if(frame.height<10)continue;
      const size=Math.min(main?19:10,(frame.width-10)/(main?10:8),(frame.height-6)*.42);
      label({panelId:p.id,faceId:f.id,area,u:main ? .56 : .52},text+'  ↑',size,cream);
    }
  }
  const {ids,seq}=allocateLayerIds(state,layers.length);
  return {seq,sel:null,layers:layers.map((l,i)=>({...l,id:ids[i]}))};
}
