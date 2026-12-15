// Display-only projection of server-provided manufacturing zones.
import {mapPoint} from '../design/overview.js';
export function manufacturingZonesOf(graph,layout=null,jointId=''){
 return graph.joints.filter(j=>!jointId||j.id===jointId).flatMap(j=>(j.zones||[]).flatMap(z=>{
  if(!z.pts?.length)return [];
  const part=graph.parts.find(p=>p.id===z.partId),panelId=z.panelId||part?.panelId;
  // 整体设计排版只映射已有真实面；未绑定的补充裁片不能原坐标混入排版。
  const mapping=layout?.maps.get(panelId);if(layout&&!mapping)return [];
  return [{...z,jointId:j.id,label:j.label,pts:z.pts.map(p=>layout?mapPoint(mapping,p):[...p])}];
 }));
}
