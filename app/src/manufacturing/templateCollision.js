// 真实二维外环 + 已声明折叠树角度的刚性中面参考；不读取渲染网格和消闪偏移。
import {Matrix4} from 'three';
import {makePieces} from '../render3d/fold.js';
import {thickPanelSolid,detectThickPanelCollisions} from './collision.js';
const ROT={far:0,near:180,xmin:90,xmax:270},OUT={0:'+v',90:'-u',180:'-v',270:'+u'},clamp=v=>Math.max(0,Math.min(1,v)),smooth=v=>{v=clamp(v);return v*v*(3-2*v);};
const frame=(x,y,edge)=>edge==='far'?[0,y,0]:edge==='near'?[x,0,Math.PI]:edge==='xmax'?[x,y,-Math.PI/2]:[0,0,Math.PI/2];
const bounds=pts=>[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0]))-Math.min(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))-Math.min(...pts.map(p=>p[1]))];
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],EPS=1e-7;
// 用边界交点切分线段，再检查每个开区间；不以包围盒或单个中点猜测凹多边形内部。
function entersInterior(a,b,pts){
 const d=sub(b,a),cuts=[0,1];if(Math.hypot(...d)<=EPS)return false;
 const inside=p=>{let yes=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){
  const x=pts[j],y=pts[i],e=sub(y,x),q=sub(p,x);
  if(Math.abs(cross(e,q))<=EPS*Math.max(1,Math.hypot(...e))&&p[0]>=Math.min(x[0],y[0])-EPS&&p[0]<=Math.max(x[0],y[0])+EPS&&p[1]>=Math.min(x[1],y[1])-EPS&&p[1]<=Math.max(x[1],y[1])+EPS)return false;
  if((x[1]>p[1])!==(y[1]>p[1])&&p[0]<(y[0]-x[0])*(p[1]-x[1])/(y[1]-x[1])+x[0])yes=!yes;
 }return yes;};
 for(let i=0;i<pts.length;i++){const p=pts[i],e=sub(pts[(i+1)%pts.length],p),den=cross(d,e);if(Math.abs(den)<=EPS)continue;const q=sub(p,a),u=cross(q,e)/den,v=cross(q,d)/den;if(u>0&&u<1&&v>=-EPS&&v<=1+EPS)cuts.push(u);}
 cuts.sort((x,y)=>x-y);return cuts.slice(1).some((u,i)=>u-cuts[i]>EPS&&inside([a[0]+d[0]*(u+cuts[i])/2,a[1]+d[1]*(u+cuts[i])/2]));
}
function internalFeatures(g,parts){
 const lines=(g.segs||[]).flatMap((seg,segmentIndex)=>{
  if(!['cut','crease'].includes(seg.t)||seg.holeId)return [];
  const partIds=parts.filter(p=>seg.pts.slice(1).some((b,i)=>entersInterior(seg.pts[i],b,p.pts))).map(p=>p.id||p.panelId);
  if(!partIds.length)return [];
  return [{code:seg.t==='cut'?'internal-cut-unmodeled':'internal-crease-unmodeled',segmentIndex,lineType:seg.t,partIds,pts:seg.pts.map(p=>[...p]),status:'unsupported',effect:'exclude-whole-panel',message:seg.t==='cut'?'内部裁切尚未成为分缝实体，整面不参加厚片检查':'内部压痕尚未拆分活动片，整面不参加厚片检查'}];
 });
 // 当前厚片内核不支持孔。没有所属面时按未知归属处理，不能把孔静默填实。
 return [...lines,...(g.holes||[]).map((hole,holeIndex)=>({code:'hole-solid-unsupported',holeId:hole.id||null,holeIndex,partIds:parts.filter(p=>!hole.panelId||p.panelId===hole.panelId).map(p=>p.id||p.panelId),status:'unsupported',effect:'exclude-whole-panel',message:'孔尚未进入厚片实体，所属面不参加检查；未绑定面板的孔需先明确归属'}))];
}
// 指纹只识别本算法输入过期，不是签名；覆盖实际刀线/外环、裁片映射、姿态与检查预算。
export function templateCollisionInputKey(s,t,g,{foldPercent=100,maxPairTests=50000,parts=g.panels}={}){
 const data=JSON.stringify([2,s.tpl,s.L,s.W,s.H,s.glue,s.parameterValues||{},s.ovr||{},s.typeOvr||{},t,foldPercent,maxPairTests,g.segs,g.holes,parts]);let a=2166136261,b=5381;
 for(let i=0;i<data.length;i++){a=Math.imul(a^data.charCodeAt(i),16777619);b=Math.imul(b,33)^data.charCodeAt(i);}return `collision-v2-${(a>>>0).toString(16)}-${(b>>>0).toString(16)}`;
}
export function sampleTemplateCollisions(s,t,g,{foldPercent=100,maxPairTests=50000,parts=g.panels}={}){
 const started=performance.now(),scope='刚性中面均厚参考；只检测当前采样姿态，不含压溃/折弯带/胶层/装填扫掠/材料变形；不使用渲染 zoff/sheetOffset';
 const inputKey=templateCollisionInputKey(s,t,g,{foldPercent,maxPairTests,parts}),unsupportedFeatures=internalFeatures(g,parts),excluded=new Set(unsupportedFeatures.flatMap(f=>f.partIds)),coverage={evaluatedPartIds:[],excludedPartIds:[...excluded],unmappedPartIds:[],unmappedFoldNodes:[],unsupportedFeatures,wholeTemplateVerified:false,continuousPathVerified:false};
 if(!['rte','ste','auto-bottom'].includes(s.tpl))return {status:'unsupported',completeness:'unsupported',penetrations:[],contacts:[],unknownReasons:['当前盒型尚未接入真实裁片折叠姿态'],coverage:{...coverage,unmappedPartIds:parts.map(p=>p.id||p.panelId),unsupportedFeatures:[{code:'template-pose-unsupported',templateId:s.tpl,status:'unsupported',message:'当前盒型没有已接入的厚片姿态适配器'},...unsupportedFeatures]},inputKey,foldPercent,scope};
 if(!Number.isFinite(foldPercent)||foldPercent<0||foldPercent>100||!Number.isFinite(t)||t<=0)return {status:'unknown',completeness:'invalid',penetrations:[],contacts:[],unknownReasons:['采样进度或纸厚无效'],coverage,inputKey,foldPercent,scope};
 const pieces=makePieces(s.tpl,s.L,s.W,s.H,t,s.glue,s.parameterValues||{}),mapped=new Set(),unknownReasons=[],solids=[],nodes=[];
 for(const feature of unsupportedFeatures)unknownReasons.push(`${feature.partIds.join('、')}：${feature.message}`);
 if(Object.keys(s.ovr||{}).length||Object.keys(s.typeOvr||{}).length)unknownReasons.push('手动刀线覆盖尚未重新核定活动铰链，以下仅原模板折叠姿态参考');
 const walk=(n,depth)=>{nodes.push({n,depth});for(const k of n.kids||[])walk(k,depth+1);};pieces.forEach(p=>walk(p.tree,0));const D=Math.max(1,...nodes.map(n=>n.depth)),k=foldPercent/100;
 const visit=(n,parentDims,parentMatrix,rot,depth,sign,path)=>{
  const rz=depth?(rot+ROT[n.edge])%360:n.uvRot||0,uv=n.uv,[width,height]=rz%180?[uv[3],uv[2]]:[uv[2],uv[3]],m=parentMatrix.clone();
  if(depth){const [x,y,angle]=frame(...parentDims,n.edge),progress=n.phase==null?smooth(clamp(k*D-(D-depth))):smooth((k-n.phase)/(n.duration||.2));m.multiply(new Matrix4().makeTranslation(x,y,0)).multiply(new Matrix4().makeRotationZ(angle)).multiply(new Matrix4().makeRotationX(sign*progress*(n.angle??90)*Math.PI/180));}
  if(n.offsetZ||n.sheetOffset||n.hingeShift||n.edgeShift)unknownReasons.push(`${n.panelId||n.shape||'未命名片'} 含未核定实体偏移，未用于避碰`);
  const candidates=parts.filter(p=>p.source?.foldNodePath?JSON.stringify(p.source.foldNodePath)===JSON.stringify(path):p.panelId&&p.panelId===n.panelId||p.source?.kind!=='fill'&&bounds(p.pts).every((v,i)=>Math.abs(v-uv[i])<1e-5));
  const p=candidates.length===1?candidates[0]:null;
  if(p&&!excluded.has(p.id||p.panelId)){const id=p.id||p.panelId;try{
   const d=OUT[rz],flipU=(d==='+u'&&n.attach==='r')||(d==='-u'&&n.attach==='l'),flipV=(d==='+v'&&n.attach==='b')||(d==='-v'&&n.attach==='t');
   const pts=p.pts.map(([x,y])=>{let u=(x-uv[0])/uv[2],v=1-(y-uv[1])/uv[3];if(flipU)u=1-u;if(flipV)v=1-v;const local=rz===0?[u,v]:rz===90?[v,1-u]:rz===180?[1-u,1-v]:[1-v,u];return [local[0]*width,local[1]*height];});
   solids.push(thickPanelSolid({id,pts,thicknessMm:t,matrix:m,holes:(g.holes||[]).filter(h=>!h.panelId||h.panelId===p.panelId)}));mapped.add(id);
  }catch(error){unknownReasons.push(`${id}：${error.message}`);}}
  else if(!p){unknownReasons.push(`折叠树 ${n.panelId||n.shape||n.edge||'根片'} 缺少唯一真实裁片对应`);coverage.unmappedFoldNodes.push({path,panelId:n.panelId||null,shape:n.shape||null});}
  (n.kids||[]).forEach((child,i)=>visit(child,[width,height],m,rz,depth+1,sign,[...path,i]));
 };
 pieces.forEach((pc,i)=>visit(pc.tree,null,new Matrix4().makeTranslation(pc.off[0],pc.off[1],0),0,0,pc.sign,[i]));
 for(const p of parts)if(!mapped.has(p.id||p.panelId)&&!excluded.has(p.id||p.panelId)){unknownReasons.push(`${p.id||p.panelId} 未映射至折叠姿态`);coverage.unmappedPartIds.push(p.id||p.panelId);}
 coverage.evaluatedPartIds=[...mapped];
 const result=detectThickPanelCollisions(solids,{maxPairTests,foldPercent});if(!result.complete)unknownReasons.push('达到凸体配对预算，未检测部分不得按通过处理');
 return {...result,status:result.penetrations.length?'penetration':unknownReasons.length?'unknown':result.status,completeness:unknownReasons.length?'partial':'sample-only',unknownReasons:[...new Set(unknownReasons)],coverage,inputKey,foldPercent,partCount:solids.length,sourcePartCount:parts.length,coordinateSystem:'template-root-mm',coordinateMeaning:'根裁片局部坐标，未加入展示用抬升/翻身/地面定位；不是当前 3D 相机世界坐标',scope,elapsedMs:performance.now()-started};
}
