import {manufacturingZonesOf} from './zoneProjection.js';
export {manufacturingZonesOf} from './zoneProjection.js';
// 制造说明只投影到画布，不进入 geom.segs、图集或生产文件。
import {rotateVector} from '../design/overview.js';
import {bboxOf} from '../design/layers.js';
import {panelContoursOverlap,triangulatePanelContour} from '../interop/panelPolygon.js';

export function artworkZoneWarningsOf(s,graph,g){
 const zones=manufacturingZonesOf(graph).filter(z=>z.kind==='no-print'&&z.side==='outside'),warnings=[];
 for(const layer of s.layers||[]){
  if(layer.visible === false||layer.opacity===0)continue;
  const [x,y,w,h]=bboxOf(layer);if(!(w>0&&h>0))continue;
  const centre=[x+w/2,y+h/2],pts=[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(p=>{const q=rotateVector(p,layer.rot||0);return [q[0]+centre[0],q[1]+centre[1]];});
  // 与 bake/PDF 的 clipPtsOf 一致：只有有效的显式 panelId 才裁切，旧未绑定图层仍全局绘制。
  const bound=g?g.panels.find(p=>p.panelId===layer.panelId):layer.panelId?{panelId:layer.panelId}:null;
  for(const zone of zones){
   if(bound&&bound.panelId!==zone.panelId)continue;
   try{
   if(panelContoursOverlap({pts,triangles:triangulatePanelContour(pts)},{pts:zone.pts,triangles:triangulatePanelContour(zone.pts)}))warnings.push({layerId:layer.id,zoneId:zone.id,jointId:zone.jointId,status:'warning',message:`图层 ${layer.name||layer.id} 包络进入 ${zone.label} 的外面禁印建议区`});
  }catch{warnings.push({layerId:layer.id,zoneId:zone.id,jointId:zone.jointId,status:'unknown',message:`图层 ${layer.name||layer.id} 与胶区的包络检查未完成`});}}
 }
 return warnings;
}
