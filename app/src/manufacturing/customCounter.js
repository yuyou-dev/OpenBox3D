// 计数盒的制造连接；仅把模板显式配对投影到权威开料坐标，不从邻近面猜胶。
import {layout as squareLayout} from '../dieline/customDiamondSquareTemplates.js';
import {customRoundConnectionsOf} from '../dieline/customDiamondRoundTemplates.js';
import {layout as squareTuckLayout} from '../dieline/customDiamondSquareTuckTemplates.js';
import {customRoundTuckConnectionsOf} from '../dieline/customDiamondRoundTuckTemplates.js';
import {layout as drawerLayout} from '../dieline/customDiamondDrawerTemplates.js';
export const isCustomCounter=id=>['custom-diamond-counter-round','custom-diamond-counter-square','custom-diamond-counter-round-tuck','custom-diamond-counter-square-tuck','custom-diamond-counter-drawer'].includes(id);
export function customCounterConnectionsOf(s,t,g,validateZone){
 let result;
 if(s.tpl==='custom-diamond-counter-round')result=customRoundConnectionsOf(s,t,g);
 else if(s.tpl==='custom-diamond-counter-round-tuck')result=customRoundTuckConnectionsOf(s,t,g);
 else {
  const tuck=s.tpl.endsWith('-tuck'),drawer=s.tpl==='custom-diamond-counter-drawer',d=(drawer?drawerLayout:tuck?squareTuckLayout:squareLayout)(s,t),parts=g.panels.map(p=>({id:`part:${p.panelId}`,panelId:p.panelId,role:p.role,label:p.label||p.panelId,pts:p.pts,source:{kind:'panel',panelId:p.panelId,geometry:'authoritative-2d'}}));
  const endpoint=(id,side)=>({partId:`part:${id}`,panelId:id,side});
  const local=(id,pts)=>{const p=d.parts.find(p=>p.panelId===id);return pts.map(([x,y])=>[x+p.uv[0],y+p.uv[1]]);};
  const joints=(d.gluePairs||[]).map((p,i)=>{const id=p.id||`face-glue-${i+1}`,from=endpoint(p.from,p.fromSide||'outside'),to=endpoint(p.to,p.toSide||'inside');return{id,kind:'adhesive',label:p.label||'板件面胶连接',from,to,stage:p.stage||'board-assembly',status:'model-proposal',reason:'模板明确面贴面配对；胶种、压合及承载须实物核定',zones:[{...from,id:`${id}:glue`,kind:'glue',pts:local(p.from,p.fromPts)},{...to,id:`${id}:receiver`,kind:'receiver',pts:local(p.to,p.toPts)}].map(z=>({...z,status:'model-proposal',production:false}))};});
  for(const [i,p] of(d.edgeGluePairs||[]).entries())joints.push({id:p.id||`edge-glue-${i+1}`,kind:'adhesive',label:p.label||'板件厚度端面连接',from:endpoint(p.from,p.fromSide||'edge'),to:endpoint(p.to,p.toSide||'inside'),stage:p.stage||'board-assembly',status:'model-proposal',zones:[],edgeContact:p,reason:'厚度端面接触单独登记；不把板边冒充宽面施胶区，强度与角缝须打样'});
  result={schemaVersion:1,templateId:s.tpl,parts,joints,stages:[{id:'prepare',label:'核对连片盒身、压线与顶盖孔位',dependsOn:[],status:'declared'},{id:'board-assembly',label:'沿底墙压线折起，四角粘舌贴到接收墙',dependsOn:['prepare'],status:'unknown'},{id:'lid',label:'双层顶盖对孔叠胶',dependsOn:['prepare'],status:'unknown'},{id:'fill',label:'取下手机和盖板装填；干式放回顶盖',dependsOn:['board-assembly','lid'],status:'unknown'}],issues:[{id:'physical-fit',status:'unknown',message:'摄像头凸台位置、孔尺寸、手机防滑、顶盖刚度和角缝强度须实机打样'}],scope:{status:'model-proposal',productionRelease:false,unit:'mm',geometrySource:'geomOf',noPrint:'visual-proposal-only',limitations:['一片式B楞盒身沿真实压线折叠；局部压溃、反弹与胶层待打样','胶层、板边接法及全程厚实体碰撞待验证','双层盖板可取下，底为固定板，没有独立托盘']}};
  if(drawer){
   result.stages=[{id:'prepare',label:'外套与抽屉两张开料压线，核对顶面双孔',dependsOn:[],status:'declared'},{id:'board-assembly',label:'外套围筒粘接糊口；抽屉四墙折起、四角粘舌贴合',dependsOn:['prepare'],status:'unknown'},{id:'lid',label:'顶面连体加强层折回、对孔',dependsOn:['board-assembly'],status:'unknown'},{id:'assemble',label:'抽屉放入固定外套，底板承滑与侧墙导向',dependsOn:['lid'],status:'unknown'},{id:'use',label:'拉出取放钻石，推回后从固定顶孔拍摄',dependsOn:['assemble'],status:'unknown'}];
   result.issues=[{id:'physical-fit',status:'unknown',message:'镜头孔、顶板偏心承载、防滑、抽拉间隙与防脱止挡须实机打样'}];
   result.scope.limitations=['外套和抽屉分别为一张可折纸件，两张真实开料，不含另加托盘','外套顶面固定承托手机，抽屉需推回后拍摄；胶区与抽拉承滑面分开登记','压溃、回弹、胶强与摩擦待核定；预览行程没有机械防脱止挡'];
   result.contacts=d.contacts;
  }
  if(tuck){
   for(const[from,to,side]of[['top-back-tuck','top-front','outside'],['bottom-front-tuck','back','inside']])joints.push({id:`${from}-pair`,kind:'tuck',label:'反插舌插入对面接收层',from:endpoint(from,'outside'),to:endpoint(to,side),stage:'close',status:'unknown',zones:[],reason:'插舌与接收层已分别登记；顶舌接收面为折回内衬，压溃、间隙与锁持力待打样'});
   result.stages=[{id:'prepare',label:'单张开料压线，核对正面两层孔位',dependsOn:[],status:'declared'},{id:'board-assembly',label:'四墙围筒，唯一侧糊口预粘',dependsOn:['prepare'],status:'unknown'},{id:'liner',label:'正面加强层沿连体压线向内折回',dependsOn:['board-assembly'],status:'unknown'},{id:'close',label:'防尘翼内折，上下反插盖闭合',dependsOn:['liner'],status:'unknown'},{id:'shoot',label:'前面朝上放倒；从侧端取放，背板承接钻石',dependsOn:['close'],status:'unknown'}];
   result.issues=[{id:'physical-fit',status:'unknown',message:'镜头孔、手机偏心承载、防滑及插盖耐用度须实机打样'}];
   result.scope.limitations=['一张E楞纸，正面加强层及上下插盖均连体；唯一侧糊口预粘','前面朝上放倒后，背面为钻石承接面；没有独立托盘','两层纸板折回接触不等于复合板强度，压溃、保持力与全程碰撞待打样'];
  }
 }
 for(const j of result.joints){
  for(const z of j.zones||[]){const p=result.parts.find(p=>p.id===z.partId),check=validateZone(z.pts,p.pts,(g.holes||[]).filter(h=>h.panelId===p.panelId));if(check.status!=='passed')throw new Error(`${j.label}：${check.reason}`);}
  // 禁印提示与胶区同源，仍只在制造覆盖层显示。
  j.zones.push(...j.zones.filter(z=>z.side==='outside'&&!j.receiverProjectionOnly).map(z=>({...z,id:`${z.id}:no-print`,kind:'no-print'})));
 }
 return result;
}
export function customCounterProcessOf(s,t,g,graph){
 const ids=g.panels.map(p=>p.panelId),round=s.tpl==='custom-diamond-counter-round',tuck=s.tpl.endsWith('-tuck'),drawer=s.tpl==='custom-diamond-counter-drawer';
 const stages=graph.stages.map(p=>({id:p.id,label:p.label,dependsOn:p.dependsOn,status:p.id==='prepare'?'declared':'unresolved',action:p.label,partIds:ids,requirements:p.id==='prepare'?[]:['胶层、工装、接触公差及实机承载待核定']}));
 const layers=[{id:'board',label:round?'筒壁与顶底芯板':'B楞盒身与双层盖板',role:'board',partIds:ids.filter(id=>id!=='seam-strip'),thicknessMm:t,source:'当前材料几何厚度；非强度认证',status:'declared'},{id:'dry-glue',label:'粘接干胶层',role:'dry-glue',partIds:ids,thicknessMm:null,source:'胶种及干胶厚度待核定',status:'unresolved'}];
 if(round)layers.push({id:'seam-paper',label:'内拼缝薄胶条',role:'reinforcement',partIds:['seam-strip'],thicknessMm:.5,source:'薄纸拼缝条的模型厚度，独立于3mm芯板',status:'declared'});
 const lidIds=drawer?['sleeve-top','sleeve-top-liner']:ids.filter(id=>/lid-|counter-top-/.test(id));
 if(drawer){
  layers[0].label='E楞固定外套、连体加强层与抽屉';
  return {templateId:s.tpl,parts:graph.parts,stages,layers,stacks:[{id:'drawer-camera-roof',label:'固定顶面 → 胶 → 连体加强层',partIds:lidIds,layerIds:['board','dry-glue','board'],status:'unresolved'}],joints:graph.joints.map(j=>({id:j.id,label:j.label,kind:j.kind,fromPartId:j.from.panelId,toPartId:j.to.panelId,status:'unresolved',reason:j.reason})),issues:[{id:'sample-required',status:'unresolved',message:'顶板承载、镜头遮挡、胶层和抽屉摩擦/防脱待实样；抽拉示意不代表计数或制造验收'}],scope:'两张可折纸件：固定开孔外套与钻石抽屉；底板承滑、侧墙导向，手机无需随抽屉移动。'};
 }
 if(tuck){
  layers[0].label='单张E楞盒身、连体加强层与反插盖';
  const frontIds=(g.holes||[]).map(h=>h.panelId);
  const frontGlue=s.tpl==='custom-diamond-counter-round-tuck';
  return {templateId:s.tpl,parts:graph.parts,stages,layers,stacks:[{id:'folded-front',label:frontGlue?'正面承托：主墙 → 胶 → 连体加强层':'正面承托：主墙 → 连体折回加强层',partIds:frontIds,layerIds:frontGlue?['board','dry-glue','board']:['board','board'],status:'unresolved'}],joints:graph.joints.map(j=>({id:j.id,label:j.label,kind:j.kind,fromPartId:j.from.panelId,toPartId:j.to.panelId,status:'unresolved',reason:j.reason})),issues:[{id:'sample-required',status:'unresolved',message:'双层纸的名义厚度不代表承载强度；镜头、手机防滑、插舌及拍摄遮挡须实物测试'}],scope:'单张反插计数盒结构与使用姿态草案；侧胶预粘，前板朝上拍摄、端盖取放，未作实物制造验收。'};
 }
 return {templateId:s.tpl,parts:graph.parts,stages,layers,stacks:[{id:'laminated-lid',label:'双层顶盖：芯板 → 胶 → 芯板',partIds:lidIds,layerIds:['board','dry-glue','board'],status:'unresolved'}],joints:graph.joints.map(j=>({id:j.id,label:j.label,kind:j.kind,fromPartId:j.from.panelId,toPartId:j.to.panelId,status:'unresolved',reason:j.reason})),issues:[{id:'sample-required',status:'unresolved',message:'孔位、端面粘接、防滑、承重与拍摄遮挡须实物测试；预览不代表可直接生产'}],scope:'计数盒的明确组装次序与已建模部件；未建模面纸包覆、胶层形变和物理装配路径，不作制造验收。'};
}
