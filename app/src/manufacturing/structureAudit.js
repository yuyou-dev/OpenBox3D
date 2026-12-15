// 只读证据：绑定实际刀线与面板，不用包围盒伪造胶区、包边或制造通过状态。
const onSegment=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);return len>1e-8&&Math.abs((p[0]-a[0])*dy-(p[1]-a[1])*dx)/len<1e-5&&(p[0]-a[0])*dx+(p[1]-a[1])*dy>=-1e-5&&(p[0]-b[0])*dx+(p[1]-b[1])*dy<=1e-5;};
export function structureBoundariesOf(g){
 const edges=g.panels.flatMap(p=>p.pts.map((a,i)=>({panelId:p.panelId,a,b:p.pts[(i+1)%p.pts.length]}))),records=[];
 for(let i=0;i<g.segs.length;i++){const seg=g.segs[i];for(let j=1;j<seg.pts.length;j++){
  const a=seg.pts[j-1],b=seg.pts[j],ids=[...new Set(edges.filter(e=>onSegment(a,e.a,e.b)&&onSegment(b,e.a,e.b)).map(e=>e.panelId))];
  records.push({id:`line-${i}-${j}`,type:seg.t==='crease'?'crease':seg.t==='cut'?'cut':'unknown',sourceSegment:i,points:[a,b],panelIds:ids,holeId:seg.holeId||null,connectionStatus:seg.t==='crease'&&ids.length===2?'shared-panel-boundary':'unresolved'});
 }}return records;
}
export function structureAuditOf(g){
 const boundaries=structureBoundariesOf(g),errors=[];
 for(const b of boundaries){if(b.type==='unknown')errors.push(`未知线型 ${b.id}`);if(b.points.flat().some(x=>!Number.isFinite(x)))errors.push(`无效坐标 ${b.id}`);if(Math.hypot(b.points[1][0]-b.points[0][0],b.points[1][1]-b.points[0][1])<1e-6)errors.push(`零长线 ${b.id}`);}
 const crease=boundaries.filter(b=>b.type==='crease');
 return {boundaries,errors,sharedCreases:crease.filter(b=>b.connectionStatus==='shared-panel-boundary').length,unresolvedCreases:crease.filter(b=>b.connectionStatus!=='shared-panel-boundary').length,scope:'仅线型、有限坐标、零长线和面板关联；未检查自交、碰撞或胶接可行性'};
}
export function productionLayerOf(type){if(type==='cut')return 'CUT';if(type==='crease')return 'CREASE';throw Error(`未映射的生产线型：${type}；禁止将辅助/未知线型自动导出为压痕`);}
