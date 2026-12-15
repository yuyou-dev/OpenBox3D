import {isCompositeBag,valuesOf} from '../dieline/compositeBagTemplates.js';
// 工序声明不是制造验收。只绑定权威二维面板，不从相邻位置或预览装饰件猜胶接。
import {TPLS} from '../dieline/templates.js';
import {isCustomCounter,customCounterProcessOf} from './customCounter.js';
import {manufacturingConnectionsOf} from './connections.js';
const states=['declared','unresolved'];
const area=pts=>Math.abs(pts.reduce((a,p,i)=>{const q=pts[(i+1)%pts.length];return a+p[0]*q[1]-q[0]*p[1];},0))/2;
export function manufacturingProcessOf(s,t,g){
 if(isCustomCounter(s.tpl))return customCounterProcessOf(s,t,g,manufacturingConnectionsOf(s,t,g));
 const panels=g.panels||[],ids=panels.map(p=>p.panelId),has=id=>ids.includes(id),select=re=>ids.filter(id=>re.test(id));
 const family=TPLS.find(e=>e.id===s.tpl)?.productClass,rigid=family==='rigid-set-up-box',bag=family==='paper-bag',carton=['auto-bottom','lock-bottom'].includes(s.tpl);
 const p={templateId:s.tpl,stages:[],layers:[],stacks:[],joints:[],issues:[],parts:panels.map(n=>({id:n.panelId,role:n.role,surface:n.surface,areaMm2:area(n.pts)})),scope:'工序与层材料声明 v1；阶段顺序是软件核查门槛，不是已核定制盒机操作次序。不生成新裁片，不改刀线、动画或生产权限。'};
 const issue=(id,message)=>p.issues.push({id,status:'unresolved',message});
 const stage=(id,label,dependsOn,partIds,requirements=[],action=label)=>p.stages.push({id,label,dependsOn,status:requirements.length?'unresolved':'declared',action,partIds,requirements});
 const layer=(id,label,role,partIds,thicknessMm,source)=>p.layers.push({id,label,role,partIds,thicknessMm,source,status:thicknessMm===null?'unresolved':'declared'});
 const joint=(id,label,kind,fromPartId,toPartId,reason)=>p.joints.push({id,label,kind,...(fromPartId?{fromPartId}:{}),...(toPartId?{toPartId}:{}),status:'unresolved',reason});
 const material=s.manufacturing?.material;
 layer('substrate',rigid?'灰板盒胚':'主体纸材',rigid?'board':'sheet',bag?ids.filter(id=>!/-patch-\d+$|-reinforcement$|-overlay$/.test(id)):ids,Number.isFinite(t)&&t>0?t:null,material&&material.matId===s.matId&&material.caliperMm===t?`材料档案：${material.thicknessSource}`:'当前几何材料厚度参数；非局部压溃后厚度');
 stage('prepare','核对现有裁片与压线',[],ids,[],'核对实际二维裁片标识、外轮廓及压线；declared 仅表示库存已登记');
 if(carton){
  const body=['side-left','front','side-right','back'].filter(has),bottom=select(/^bottom-/),glue=select(/glue|seam/);
  stage('side-preglue','核定侧糊口预粘',['prepare'],[...glue,...body],['接收面内外侧、胶区退让和干胶厚度须核定']);
  joint('side-seam','筒身侧糊口','adhesive',glue[0],undefined,'现有侧糊口轮廓不等于已核定接收面及胶面；不从空间相邻推断');
  if(s.tpl==='auto-bottom'){
   stage('bottom-preglue','核定自动底预粘对',['side-preglue'],bottom,['经核定刀模/样件版本','两组底糊真实预粘边、活动铰链、内外侧和压合层序']);
   stage('erect','撑开及底部闭合约束',['bottom-preglue'],[...body,...bottom],['预粘闭环约束、运动范围、层间合法接触须求解']);
   joint('bottom-preglue','自动底预粘连接待核','adhesive',undefined,undefined,'底前/后片已绑定，但真实预粘配对、斜铰链与闭环约束尚未核定');
  }else{
   stage('erect','撑开筒身',['side-preglue'],body,['实际侧缝预粘及成型净空待核']);
   stage('bottom-lock','核定顺序锁底',['erect'],bottom,['1-2-3 插入次序、锁肩配对、入口及可用行程待核；不能套用自动底预粘']);
   joint('bottom-lock','底部插锁配对待核','interlock',undefined,undefined,'当前底片轮廓不证明插入路径、弹性或啮合通过');
  }
  stage('fill','装填路径检查',[s.tpl==='auto-bottom'?'erect':'bottom-lock'],body,['产品包络、入口尺寸、装填方向及可达性']);
  stage('close','上盖封口',['fill'],select(/^top/),['舌槽、压线厚度及封口方式核定']);
  layer('side-dry-glue','侧缝干胶','dry-glue',glue,null,'未输入胶种、干胶厚度及覆盖面');
  if(s.tpl==='auto-bottom')layer('bottom-dry-glue','底糊干胶','dry-glue',bottom,null,'预粘方案未核定');
  issue('bottom-calibration','尚无已核定自动底/锁底样件输入，本计划不得标为校准完成。旧模板未登记的小底翼不能被实际面板列表覆盖掉。');
 }else if(bag){
  const body=select(/-body$/),bottom=select(/-bottom$/),turn=select(/-turn$/),patch=select(/-patch-\d+$|-reinforcement$/),seam=has('bag-side-seam')?['bag-side-seam']:[];
  const kind=s.tpl==='paper-bag-v-bottom'?'尖底折封':s.tpl==='paper-bag-return-mailer'?'平底折封':'方底菱形底糊';
  stage('side-preglue','核定纵缝预粘',['prepare'],[...seam,...body],['胶区与接收面内外侧、干胶厚度及压合来源']);
  joint('side-seam','袋身纵缝','adhesive',seam[0],undefined,'真实纵缝裁片已登记，胶区退让与接收面不能由预览位置自动确定');
  stage('bottom-plan',`核定${kind}机制`,['side-preglue'],bottom,['各底片预粘/活动铰链定义、局部层序、真实胶区与闭合方程']);
  stage('erect','开袋成底',['bottom-plan'],[...body,...bottom],['须用核定底封机制求解，当前动画是装配近似']);
  joint('bottom-seal',`${kind}连接待核`,'adhesive',undefined,undefined,'仅绑定已有底封区域，尚不声明胶点配对或底糊活动机构');
  let beforeFill='erect';
  if(turn.length){stage('top-turn','袋口翻折',['erect'],turn,['180° 翻口压溃厚度、折弯半径与胶区']);beforeFill='top-turn';}
  if(patch.length){
   stage('reinforce','提手补强贴合',[beforeFill],patch,['补强片实际材料、提手下料、胶种、受力和施工可达性']);beforeFill='reinforce';
   for(const id of patch){const front=id.includes('-front-'),to=`bag-${front?'front':'back'}-body`;joint(`attach-${id}`,'补强片内贴定位','adhesive',id,has(to)?to:undefined,'代码声明主面内侧定位；有效胶区、实际提手和接触层序仍待核');}
   layer('reinforcement','独立补强纸片','reinforcement',patch,null,'二维裁片已存在，但独立补强材料厚度未录入；不默认等于袋身纸厚');
   for(const id of patch)p.stacks.push({id:`stack-${id}`,label:'补强局部层：袋身 → 胶 → 补强片',partIds:[id,`bag-${id.includes('-front-')?'front':'back'}-body`].filter(has),layerIds:['substrate','attachment-dry-glue','reinforcement'],status:'unresolved'});
  }
  if(isCompositeBag(s.tpl)){
   const overlays=select(/-overlay$/),v=valuesOf(s);
   stage('attach-overlays','外饰片胶接定位',[beforeFill],overlays,['两条明确侧胶区、胶种/胶厚、压合、花冠与窗口抗折起翘需实样']);beforeFill='attach-overlays';
   layer('overlay-sheet','独立外饰片纸材','sheet',overlays,v.overlayThickness,'独立饰片标称纸厚参数；非采购材料认证');
   layer('overlay-glue','外饰片胶层','dry-glue',overlays,null,`装配留量 ${v.linerClearance??.1} mm 为推定，非核定干胶厚度`);
   for(const id of overlays){const body=`bag-${id.startsWith('front')?'front':'back'}-body`;joint(`attach-${id}`,'外饰片胶接','adhesive',id,body,'两侧胶条有明确接收区；制造连接图可检查，尚未实物核定');p.stacks.push({id:`stack-${id}`,label:'内袋 → 胶 → 外饰片',partIds:[body,id],layerIds:['substrate','overlay-glue','overlay-sheet'],status:'unresolved'});}
   p.cutPieces=manufacturingConnectionsOf(s,t,g).cutPieces;
  }
  stage('fill','装填与提拿检查',[beforeFill],body,['产品包络与装填方向；提手负载、绳结/纸带需独立实物验证']);
  if(has('bag-return-closure')){stage('outbound-close','首次寄送封口',['fill'],['bag-return-closure'],['胶带可用粘接范围与离型材料']);stage('reopen','易撕开启',['outbound-close'],['bag-return-closure'],['撕裂路径及纸张弹性']);stage('return-close','退货再次封口',['reopen'],['bag-return-closure'],['第二胶带可用接触区与再次装填路径']);}
  layer('attachment-dry-glue','侧缝/补强干胶','dry-glue',[...seam,...patch],null,'未输入胶种、干胶厚度；各局部实际施胶覆盖待核');
  layer('bottom-dry-glue','底封干胶','dry-glue',bottom,null,'未核定底封机制与涂胶面');
  issue('bag-bottom-mechanism',`${kind}仅登记已有区域；展开斜线和动画姿态不是可执行底糊机构。`);
 }else if(rigid){
  layer('outer-wrap','外面纸','wrap',[],null,'只有 displayOnly 包边示意；没有核定生产面纸裁片及纸厚');
  layer('outer-dry-glue','外裱干胶','dry-glue',[],null,'缺胶种、干胶厚度与涂布范围');
  layer('lining','里纸','lining',[],null,'未输入里纸裁片、纹向与厚度；是否配置需核定');
  layer('inner-dry-glue','内裱干胶','dry-glue',[],null,'未输入里纸施胶方式及干胶厚度');
  layer('soft-connection','软连接材料','soft-connection',[],null,'需按结构确认面纸桥、独立布/纸铰链或无软连接；不从灰板推断');
  p.stacks.push({id:'rigid-wall-reference',label:'平直墙候选层序：面纸 → 干胶 → 灰板 → 干胶 → 里纸（尚未核定）',partIds:ids,layerIds:['outer-wrap','outer-dry-glue','substrate','inner-dry-glue','lining'],status:'unresolved'});
  stage('board-assembly','核定灰板组胚',['prepare'],ids,['连接方式、套合基准与工装公差']);
  stage('wrap-prepare','核定面纸与角部开料',['prepare'],[],['独立面纸来源、纹向、包边宽、角切/藏角/搭角策略；出血不能当包边']);
  stage('wrap','外裱及翻边',['board-assembly','wrap-prepare'],ids,['面纸路径与转角层序、内外侧、压合顺序及干胶厚度']);
  stage('lining','里纸与软连接',['wrap'],ids,['里纸是否配置、真实软铰链材料、配对和压合层序']);
  stage('fill','装配与装填检查',['lining'],ids,['套合/翻盖/抽拉行程、产品包络与厚实体碰撞']);
  joint('board-joints','灰板组胚连接待核','adhesive',undefined,undefined,'灰板面板已登记，板边接法和胶接面尚未核定');
  if(s.tpl==='rigid-collapsible')for(let i=1;i<=4;i++)joint(`soft-corner-${i}`,`软连接角 ${i} 待核`,'soft-connection',undefined,undefined,'对应预览中的角耳意图；没有真实二维裁片与材料来源，不复制 3D 装饰件生成生产刀模');
  issue('rigid-wrap-production','整体排版与包边示意不是面纸生产展开。角部新增层数尚未知，平直墙候选堆叠不能用于角部碰撞豁免。');
 }else issue('unsupported-family','本版专项仅覆盖自动底/锁底、7 款纸袋与15 款精装盒；其他家族仅登记材料及真实面板库存。');
 return p;
}

export function validateProcessPlan(plan,g){
 const errors=[],parts=new Set((g.panels||[]).map(p=>p.panelId)),stages=new Map(),layers=new Map(),executionOrder=[];
 const addError=(code,id,message)=>errors.push({code,id,message});
 const refs=(ids,id)=>{if(!Array.isArray(ids)){addError('part-list',id,'部件引用必须为数组');return;}for(const ref of ids)if(!parts.has(ref))addError('unknown-part',id,`部件 ${ref} 不在权威二维面板中`);};
 for(const q of plan.stages||[]){if(!q.id||stages.has(q.id))addError('stage-id',q.id,'阶段标识为空或重复');stages.set(q.id,q);refs(q.partIds,q.id);if(!states.includes(q.status))addError('status',q.id,'阶段不允许声明生产通过');if(!Array.isArray(q.dependsOn)||!Array.isArray(q.requirements))addError('stage-fields',q.id,'阶段依赖/要求必须为数组');if(q.status==='declared'&&q.requirements?.length)addError('unresolved-requirements',q.id,'仍有待核要求，不能标为已声明完整阶段');}
 const visited=new Set(),visiting=new Set();
 function visit(id){if(visited.has(id))return;if(visiting.has(id)){addError('stage-cycle',id,'阶段依赖存在循环');return;}visiting.add(id);const deps=stages.get(id)?.dependsOn;for(const ref of Array.isArray(deps)?deps:[])if(!stages.has(ref))addError('unknown-stage',id,`依赖阶段 ${ref} 不存在`);else visit(ref);visiting.delete(id);visited.add(id);executionOrder.push(id);}
 for(const id of stages.keys())visit(id);
 for(const q of plan.layers||[]){if(!q.id||layers.has(q.id))addError('layer-id',q.id,'材料层标识为空或重复');layers.set(q.id,q);refs(q.partIds,q.id);if(q.thicknessMm!==null&&(!Number.isFinite(q.thicknessMm)||q.thicknessMm<=0))addError('layer-thickness',q.id,'未知厚度必须为 null，不能为 0 或无效数值');if(!states.includes(q.status))addError('status',q.id,'材料声明状态无效');}
 const jointIds=new Set();for(const q of plan.joints||[]){if(!q.id||jointIds.has(q.id))addError('joint-id',q.id,'连接标识为空或重复');jointIds.add(q.id);refs([q.fromPartId,q.toPartId].filter(Boolean),q.id);if(!states.includes(q.status))addError('status',q.id,'连接状态无效');if(q.status==='declared'&&(!q.fromPartId||!q.toPartId))addError('joint-endpoints',q.id,'已声明连接须有真实两端');}
 const stackIds=new Set(),stacks=(plan.stacks||[]).map(q=>{refs(q.partIds,q.id);if(!q.id||stackIds.has(q.id))addError('stack-id',q.id,'堆叠标识为空或重复');stackIds.add(q.id);let knownThicknessMm=0;const unknownLayerIds=[];if(!Array.isArray(q.layerIds)){addError('layer-list',q.id,'堆叠材料引用必须为数组');unknownLayerIds.push('未定义层序');}for(const id of Array.isArray(q.layerIds)?q.layerIds:[]){const n=layers.get(id);if(!n){addError('unknown-layer',q.id,`堆叠引用不存在材料层 ${id}`);unknownLayerIds.push(id);}else if(n.thicknessMm===null||!Number.isFinite(n.thicknessMm)||n.thicknessMm<=0)unknownLayerIds.push(id);else knownThicknessMm+=n.thicknessMm;}return {...q,knownThicknessMm,unknownLayerIds,totalThicknessMm:unknownLayerIds.length?null:knownThicknessMm};});
 const blockedStages=executionOrder.filter(id=>stages.get(id).status==='unresolved');
 return {valid:errors.length===0,errors,executionOrder,blockedStages,stacks,manufacturingVerified:false};
}
