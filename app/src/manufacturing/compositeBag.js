import {layout,glueZones} from '../dieline/compositeBagTemplates.js';
export function addCompositeBagConnections(graph,s,t,g,validateZone){
 const b=layout(s),parts=new Map(graph.parts.map(p=>[p.panelId,p]));graph.templateId=s.tpl;
 graph.stages.splice(-1,0,{id:'attach-overlays',label:'外饰片胶接定位',dependsOn:['top-turn'],status:'unknown'});
 graph.stages.find(n=>n.id==='fill').dependsOn=['attach-overlays'];
 graph.cutPieces=[{id:'bag-body',label:'完整承重内袋',quantity:1,thicknessMm:t,panelIds:b.panels.filter(n=>n.bagZone!=='overlay').map(n=>n.panelId)},...b.panels.filter(n=>n.bagZone==='overlay').map(n=>({id:n.partId,label:n.label,quantity:1,thicknessMm:n.thickness,panelIds:[n.panelId]}))];
 for(const n of b.panels.filter(n=>n.bagZone==='overlay')){
  const from=parts.get(n.panelId),body=b.panels.find(p=>p.bagZone==='body'&&p.bagColumn===n.bagColumn),to=parts.get(body.panelId),endpoint=(p,side)=>({partId:p.id,panelId:p.panelId,side});
  for(const [i,local] of glueZones(n,b.p).entries()){
   const id=`${n.panelId}:glue-${i+1}`,a=local.map(([x,y])=>[x+n.uv[0],y+n.uv[1]]),z=local.map(([x,y])=>[x+n.attachX+body.uv[0],y+n.attachY+body.uv[1]]);
   const zones=[['glue',from,'inside',a],['receiver',to,'outside',z]].map(([kind,p,side,pts])=>({id:`${id}:${kind}`,partId:p.id,panelId:p.panelId,side,pts,kind,status:'model-proposal',production:false}));
   for(const q of zones){const result=validateZone(q.pts,parts.get(q.panelId).pts,g.holes.filter(h=>h.panelId===q.panelId));if(result.status!=='passed')throw Error(`${id}: ${result.reason}`);}
   graph.joints.push({id,kind:'adhesive',label:'外饰片侧胶条建议',from:endpoint(from,'inside'),to:endpoint(to,'outside'),stage:'attach-overlays',status:'model-proposal',reason:'显式胶接区域，避开绳孔与底糊；胶厚、粘合强度及起翘须实样核定',zones:[...zones,...zones.filter(z=>z.side==='outside').map(z=>({...z,id:z.id+':no-print',kind:'no-print'}))]});
  }
 }
 graph.issues.push({id:'overlay-material',status:'unknown',message:'独立饰片纸厚已登记，胶层间隔为推定；花冠抗折、镂空料桥、纸纹与承重待打样'});
 return graph;
}
