import {isCompositeBag,innerState} from '../dieline/compositeBagTemplates.js';
import {addCompositeBagConnections} from './compositeBag.js';
// 制造语义登记与侧糊口模型建议。只读取真实裁片，不修改可设计面或生产刀线。
import {isCustomCounter,customCounterConnectionsOf} from './customCounter.js';
// 填充索引是下列旧生成器的显式契约；锚点/轮廓检查失败即停止，不从空间相邻猜胶。
export const LEGACY_GLUE_TEMPLATE_IDS = ['rte','ste','drawer','auto-bottom','lock-bottom','open-sleeve','pillow','carton-rte-window','carton-ste-window','carton-auto-window',
  'fefco-0200','fefco-0201','fefco-0202','fefco-0203','fefco-0204','fefco-0205','fefco-0206','fefco-0209','fefco-0210','fefco-0211','fefco-0212','corrugated-0201-grip','corrugated-0201-vent','corrugated-retail-display'];
const PAIRED_CARTONS = new Set(['rte','ste','auto-bottom']);
const REGISTERED_JOINTS = new Set(['fefco-0205','fefco-0206','fefco-0209','fefco-0210','fefco-0211','fefco-0212']);
// 与 makePieces 的树路径显式对应，不通过 UV 包围盒或折后距离反向认领节点。
const GLUE_NODE_PATHS={drawer:[1,0,0],'open-sleeve':[0,0,0],pillow:[0,1],'fefco-0200':[0,0,1],'paper-bag-rope':[0,17]};
const EPS=1e-7, copy=pts=>pts.map(p=>[...p]), near=(a,b)=>Math.abs(a-b)<=EPS;
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const clean=pts=>pts?.length>1&&near(pts[0][0],pts.at(-1)[0])&&near(pts[0][1],pts.at(-1)[1])?pts.slice(0,-1):pts;
const edges=pts=>pts.map((p,i)=>[p,pts[(i+1)%pts.length]]);
const area=pts=>edges(pts).reduce((sum,[a,b])=>sum+a[0]*b[1]-a[1]*b[0],0)/2;
const on=(p,a,b)=>Math.abs(cross(a,b,p))<=EPS&&p[0]>=Math.min(a[0],b[0])-EPS&&p[0]<=Math.max(a[0],b[0])+EPS&&p[1]>=Math.min(a[1],b[1])-EPS&&p[1]<=Math.max(a[1],b[1])+EPS;
function inside(p,pts){let yes=false;for(const [a,b] of edges(pts)){if(on(p,a,b))return true;if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes;}return yes;}
function intersects(a,b,c,d){return cross(a,b,c)*cross(a,b,d)<-EPS&&cross(c,d,a)*cross(c,d,b)<-EPS||on(c,a,b)||on(d,a,b)||on(a,c,d)||on(b,c,d);}
function simple(raw){const p=clean(raw);if(!p||p.length<3||p.some(q=>q.length!==2||q.some(v=>!Number.isFinite(v)))||Math.abs(area(p))<=EPS)return false;
  for(let i=0;i<p.length;i++){if(Math.hypot(p[i][0]-p[(i+1)%p.length][0],p[i][1]-p[(i+1)%p.length][1])<=EPS)return false;for(let j=i+1;j<p.length;j++)if(j!==i+1&&!(i===0&&j===p.length-1)&&intersects(p[i],p[(i+1)%p.length],p[j],p[(j+1)%p.length]))return false;}return true;}
const bounds=pts=>pts.reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[Infinity,Infinity,-Infinity,-Infinity]);
// 将边按宿主边界交点分段，避免凹口/经过顶点时“端点都在里面”误判。
function segmentInside(a,b,poly){const ts=[0,1],dx=b[0]-a[0],dy=b[1]-a[1],len2=dx*dx+dy*dy;
  for(const [c,d] of edges(poly)){const ex=d[0]-c[0],ey=d[1]-c[1],den=dx*ey-dy*ex;
    if(Math.abs(den)>EPS){const t=((c[0]-a[0])*ey-(c[1]-a[1])*ex)/den,u=((c[0]-a[0])*dy-(c[1]-a[1])*dx)/den;if(t>0&&t<1&&u>=-EPS&&u<=1+EPS)ts.push(t);}
    else for(const q of [c,d])if(on(q,a,b))ts.push(((q[0]-a[0])*dx+(q[1]-a[1])*dy)/len2);}
  ts.sort((x,y)=>x-y);return ts.slice(1).every((t,i)=>inside([a[0]+dx*(t+ts[i])/2,a[1]+dy*(t+ts[i])/2],poly));}
function distanceToSegment(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],u=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(p[0]-a[0]-u*dx,p[1]-a[1]-u*dy);}
export function validateConnectionZone(zonePts,partPts,holes=[]){
  if(!simple(zonePts)||!simple(partPts))return {status:'failed',reason:'区域或宿主不是有效简单多边形'};
  const z=clean(zonePts),p=clean(partPts);
  if(!z.every(q=>inside(q,p))||!edges(z).every(([a,b])=>segmentInside(a,b,p)))return {status:'failed',reason:'区域越过真实裁片边界'};
  for(const h of holes){if(Number.isFinite(h.cx)&&Number.isFinite(h.cy)&&Number.isFinite(h.r)&&h.r>0){const center=[h.cx,h.cy];if(inside(center,z)||edges(z).some(([a,b])=>distanceToSegment(center,a,b)<=h.r+EPS))return {status:'failed',reason:'区域跨越或包含圆孔'};}
    else {const hp=clean(h.pts);if(!simple(hp))return {status:'failed',reason:'孔轮廓无效，无法排除胶区冲突'};if(hp.some(q=>inside(q,z))||z.some(q=>inside(q,hp))||edges(z).some(([a,b])=>edges(hp).some(([c,d])=>intersects(a,b,c,d))))return {status:'failed',reason:'区域跨越或包含孔/槽'};}}
  return {status:'passed',method:'simple-polygon-containment-and-hole-exclusion'};
}
// 凸胶片内退；这是视觉建议的几何算法，不是胶种、压溃或设备规范。
function insetConvex(pts,m){const p=clean(pts),sign=Math.sign(area(p));if(p.some((q,i)=>sign*cross(q,p[(i+1)%p.length],p[(i+2)%p.length])<-EPS))return null;
  const lines=edges(p).map(([a,b])=>{const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);return [[a[0]-sign*dy/len*m,a[1]+sign*dx/len*m],[dx,dy]];});
  return lines.map(([b,v],i)=>{const [a,u]=lines[(i+p.length-1)%p.length],d=u[0]*v[1]-u[1]*v[0];if(Math.abs(d)<EPS)return null;const k=((b[0]-a[0])*v[1]-(b[1]-a[1])*v[0])/d;return [a[0]+k*u[0],a[1]+k*u[1]];}).filter(Boolean);
}
function clipY(poly,min,max){let out=copy(poly);for(const [y,keep] of [[min,v=>v>=min],[max,v=>v<=max]]){const input=out;out=[];for(const [a,b] of edges(input)){const ai=keep(a[1]),bi=keep(b[1]);if(ai)out.push(a);if(ai!==bi){const f=(y-a[1])/(b[1]-a[1]);out.push([a[0]+f*(b[0]-a[0]),y]);}}}return out;}

export function manufacturingConnectionsOf(s,t,g){
  if(isCompositeBag(s.tpl))return addCompositeBagConnections(manufacturingConnectionsOf(innerState(s),t,g),s,t,g,validateConnectionZone);
  if(isCustomCounter(s.tpl))return customCounterConnectionsOf(s,t,g,validateConnectionZone);
  const parts=(g.panels||[]).map(p=>({id:`part:${p.panelId}`,panelId:p.panelId,role:p.role||'structural',label:p.panelId,pts:copy(p.pts),source:{kind:'panel',panelId:p.panelId,geometry:'authoritative-2d',roleSource:'template'}}));
  const supported=LEGACY_GLUE_TEMPLATE_IDS.includes(s.tpl)||s.tpl==='paper-bag-rope';
  const joints=[],issues=[],stages=[{id:'prepare',label:'核对现有裁片与压线',dependsOn:[],status:'declared'}];
  const stage=(id,label,dependsOn)=>stages.push({id,label,dependsOn,status:'unknown'});
  if(supported)stage('side-preglue','核定接头工艺与侧缝预粘',['prepare']);
  // 与 processPlan 的专项阶段同名同依赖；未知家族不套用筒身/底糊流程。
  if(s.tpl==='auto-bottom'){
    stage('bottom-preglue','核定自动底预粘对',['side-preglue']);stage('erect','撑开及底部闭合约束',['bottom-preglue']);stage('fill','装填路径检查',['erect']);stage('close','上盖封口',['fill']);
  }else if(s.tpl==='lock-bottom'){
    stage('erect','撑开筒身',['side-preglue']);stage('bottom-lock','核定顺序锁底',['erect']);stage('fill','装填路径检查',['bottom-lock']);stage('close','上盖封口',['fill']);
  }else if(s.tpl==='paper-bag-rope'){
    stage('bottom-plan','核定方底菱形底糊机制',['side-preglue']);stage('erect','开袋成底',['bottom-plan']);stage('top-turn','袋口翻折',['erect']);stage('fill','装填与提拿检查',['top-turn']);
  }
  const result={schemaVersion:1,templateId:s.tpl,parts,joints,stages,issues,scope:{status:'model-proposal',productionRelease:false,unit:'mm',geometrySource:'geomOf',noPrint:'visual-proposal-only',limitations:['只登记真实二维材料区域，不代表独立裁片或新的可设计面','胶种、退让、内外面、预粘及闭合路径未获样件核定','辅助区域不得进入普通图稿或 CUT/CREASE 输出']}};
  const hasEdits=Object.keys(s.ovr||{}).length||Object.keys(s.typeOvr||{}).length;
  const invalidInput=![t,s.L,s.W,s.H,...(supported?[s.glue]:[])].every(v=>Number.isFinite(v)&&v>0)||g.displayOnly===true;
  const find=id=>parts.find(p=>p.panelId===id);
  const addFill=(index,id,label,rootId,rootSide='left')=>{const pts=g.fills?.[index],root=find(rootId),rb=root&&bounds(root.pts);
    const x=rb?.[rootSide==='left'?0:2],isLeft=rootSide==='left';
    if(!root||!simple(pts)||pts.length!==4||!near(pts[0][0],x)||!near(pts[3][0],x)||!near(pts[0][1],rb[1])||!near(pts[3][1],rb[3])||!(isLeft?pts[1][0]<x&&pts[2][0]<x:pts[1][0]>x&&pts[2][0]>x)){
      issues.push({id:`source:${id}`,status:'unknown',message:`${label}的显式二维填充/锚点契约不匹配，未猜测替代裁片`});return null;}
    const p={id:`part:${id}`,role:'glue',label,pts:copy(pts),source:{kind:'fill',index,rootPanelId:rootId,geometry:'authoritative-2d',roleSource:'explicit-template-rule'}};parts.push(p);return p;};
  let glue;
  if(REGISTERED_JOINTS.has(s.tpl)){glue=find('manufacturing-joint');if(glue){glue.role='glue';glue.source.roleSource='explicit-template-rule';}}
  else if(s.tpl==='corrugated-retail-display'){
    for(const [i,id,root,side,path] of [[5,'display-back-glue-left','display-back','left',[0,0,0]],[6,'display-back-glue-right','display-back','right',[0,0,1]],[7,'display-front-glue-left','display-front','left',[0,1,0]],[8,'display-front-glue-right','display-front','right',[0,1,1]]]){const p=addFill(i,id,'展示托盘粘耳',root,side);if(p)p.source.foldNodePath=path;}
  }else if(LEGACY_GLUE_TEMPLATE_IDS.includes(s.tpl))glue=addFill(s.tpl==='drawer'?13:s.tpl==='pillow'?2:4,s.tpl==='drawer'?'sleeve-glue':'side-glue','纵向糊口',s.tpl==='drawer'?'sleeve-side-left':s.tpl==='open-sleeve'?'sleeve-side-left':s.tpl==='pillow'?'pillow-back':'side-left');
  else if(s.tpl==='paper-bag-rope')glue=find('bag-side-seam');
  if(glue)glue.source.foldNodePath=[...(GLUE_NODE_PATHS[s.tpl]||[0,0,2])];
  else if(REGISTERED_JOINTS.has(s.tpl)||s.tpl==='paper-bag-rope')issues.push({id:'source:registered-glue',status:'unknown',message:'模板已登记胶片缺失，未自动认领其他面板'});
  for(const [id,tab] of Object.entries(g.trayEars||{})){
    const [piece,end,side]=id.split('-');
    const foldNodePath=[piece==='lid'?1:0,end==='front'?1:0,side==='right'?1:0];
    parts.push({id:`part:${id}`,role:'glue',label:'托盘粘合角耳',pts:copy(g.fills[tab.index]),
      source:{kind:'fill',...tab,foldNodePath,geometry:'authoritative-2d',roleSource:'tray-ear'}});
  }
  if(hasEdits)issues.push({id:'overrides',status:'unknown',message:'存在手动节点/线型覆盖；只保留裁片登记，不套用原模板胶区和接收区建议'});
  if(invalidInput)issues.push({id:'invalid-input',status:'unknown',message:'厚度/主尺寸无效或输入是展示排版；不能生成制造区域建议'});
  const endpoint=(part,side)=>({partId:part.id,...(part.panelId?{panelId:part.panelId}:{}),side});
  const propose=(id,from,to,fromPts,dx)=>{
    const joint={id,kind:'adhesive',label:'侧糊口预粘建议',from:endpoint(from,'outside'),to:to?endpoint(to,'inside'):null,stage:'side-preglue',status:'unknown',zones:[],reason:'缺接收面或样件核定'};joints.push(joint);
    if(hasEdits||invalidInput||!to)return;
    const b=bounds(fromPts),insetMm=Math.min(1.5,(b[2]-b[0])*.12,(b[3]-b[1])*.02),z=insetConvex(fromPts,insetMm),rz=z?.map(([x,y])=>[x+dx,y]);
    const relevantHoles=part=>(g.holes||[]).filter(h=>!h.panelId||h.panelId===part.panelId);
    const a=z&&validateConnectionZone(z,from.pts,relevantHoles(from)),r=rz&&validateConnectionZone(rz,to.pts,relevantHoles(to));
    if(a?.status!=='passed'||r?.status!=='passed'){joint.reason=a?.status!=='passed'?a?.reason||'胶片无法形成有效内退区域':r?.reason||'接收区无法生成';issues.push({id:`zone:${id}`,status:'unknown',message:joint.reason});return;}
    joint.status='model-proposal';joint.reason='模板规则指定配对；内外面与退让仅建议，未证明折后接触或可制造';joint.parameters={insetMm,source:'model-proposal',rule:'min(1.5 mm, 胶片宽×12%, 当前区高×2%)',calibrated:false};
    const zone=(kind,part,side,pts)=>({id:`${id}:${kind}:${part.id}`,partId:part.id,...(part.panelId?{panelId:part.panelId}:{}),side,pts:copy(pts),kind,status:'model-proposal',production:false});
    joint.zones=[zone('glue',from,'outside',z),zone('receiver',to,'inside',rz),zone('no-print',from,'outside',z),zone('no-print',to,'inside',rz)];
  };
  if(glue&&PAIRED_CARTONS.has(s.tpl)){const receiver=find('back');propose('side-seam',glue,receiver,glue.pts,receiver?bounds(receiver.pts)[2]:0);}
  else if(glue&&s.tpl==='paper-bag-rope')for(const region of ['turn','body','bottom']){const receiver=find(`bag-left-front-${region}`),b=receiver&&bounds(receiver.pts);if(receiver)propose(`side-seam:${region}`,glue,receiver,clipY(glue.pts,b[1],b[3]),b[2]-s.glue);}
  else for(const p of parts.filter(p=>p.role==='glue'))joints.push({id:`unresolved:${p.id}`,kind:'adhesive-or-fastener',label:'制造接头待配对',from:endpoint(p,'unknown'),to:null,stage:supported?'side-preglue':'prepare',status:'unknown',reason:'已登记实际材料；接收面、内外侧及胶/钉/胶带工艺尚未显式核定',zones:[]});
  if(['auto-bottom','carton-auto-window','paper-bag-rope'].includes(s.tpl))issues.push({id:'bottom-preglue',status:'unknown',message:'底部预粘边、层序、活动铰链及装填路径未校准；不从邻近底片自动猜胶'});
  if(!LEGACY_GLUE_TEMPLATE_IDS.includes(s.tpl)&&s.tpl!=='paper-bag-rope')issues.push({id:'coverage',status:'unknown',message:'本款尚未接入专用连接规则；已有胶片角色不等于已完成胶区配对'});
  return result;
}
