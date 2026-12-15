import {mm,meta,rect,flatten,features,validParams,annotateTree,drawPanels} from './plannedPanelTools.js';
import {tubeBody,addEnd,tubePieces,tubePanels,drawTube} from './cartonTubeFamily.js';
const parameters=name=>({title:`${name}压线制造基准 · mm`,convention:'manufacturing',dimensions:[mm('L','基准长 L','底面长向压线中心距，非保证净内长',100,800,240),mm('W','基准宽 W','底面短向压线中心距，非保证净内宽',60,600,160),mm('H','基准高 H','底面至完整墙顶的压线中心距',25,400,80)],construction:[]});
const rows=[['0421','端壁滚折插盖瓦楞盒','folder',51,'两短端外墙与内返墙夹持角耳，锁舌落入底板槽；后长墙连接整盖和插襟。'],['0436','锁角堆码瓦楞托盘','tray',57,'长边带向内折的平台及端耳，短端墙含堆码定位凸舌与底缘槽口。'],['0504','双向套筒组合瓦楞箱','slide',77,'垂直四面围套与横向四面套筒正交套合，分别按纸厚和余量放大。'],['0711','自动底对口盖瓦楞箱','ready-glued',92,'四片摇盖对口封合；底部为带斜折预粘片的自动底，非普通全矩形摇盖。'],['0713','自动底长插盖瓦楞盒','ready-glued',93,'同一预粘自动底家族，上口采用长主盖、插襟和两侧内翼。'],['0801','自动底斜口陈列箱','tray',106,'高后壁、斜长侧墙、低前墙内滚补强，底部为斜折预粘撑开结构。']];
export const entries=rows.map(([code,name,familyId,sourcePage,summary])=>({id:`fefco-${code}`,code,name,sourcePage,standardCode:code,productClass:'corrugated-case',familyId,materialSystemIds:['corrugated-board'],defaultMatId:'fluteE',summary,parameters:parameters(name),featureSpecs:code==='0421'?[mm('tuckDepth','插襟深度','后连盖末端插入前墙内的深度',8,55,22),mm('lockWidth','滚壁锁舌宽','每个短端两枚底锁舌的宽度',8,40,18),mm('lockDepth','滚壁锁舌深','内返墙末端穿入底板槽的舌长',2,12,4,.5),mm('slotClearance','锁槽总余量','底板槽比锁舌宽度增加的总量；厚向槽宽由纸厚加余量决定',.2,4,.8,.1)]:code==='0436'?[mm('platformDepth','内折平台深 V','长墙顶缘向内折的平台深度',10,80,28),mm('stackTabWidth','堆码舌宽','短端上缘两枚定位舌的宽度',8,45,20),mm('stackTabHeight','堆码舌高','短端上缘定位舌露出高度；非CFQ认证尺寸',3,20,8),mm('stackClearance','堆码槽总余量','对应底缘槽比上缘舌增加的总宽/高',.2,5,1,.1)]:code==='0504'?[mm('fitGap','套筒配合总余量','外围套相对内套外廓增加的总间隙',.4,12,2,.1)]:[mm('bottomOverlap','底片搭接量','主底片深超过半跨距的名义量；预糊与压溃需核型',4,30,12),...(code==='0713'?[mm('tuckDepth','长盖插襟深','整盖末端插入对墙内的深度',8,55,22)]:code==='0801'?[mm('frontHeight','低前墙高 V','陈列开口前墙由底面起的实际高度',15,180,32),mm('frontRollDepth','前墙内返深','低前墙上缘向内翻180°的补强片深度',8,100,24)]:[])],constructionPieceCount:code==='0504'?2:1,manufacturingProcess:'die-cut-fold',closureTypes:code==='0504'?['orthogonal-slide']:code==='0436'?['stack-tab-slot']:code==='0421'?['roll-lock','tuck']:['pre-glued-crash-bottom',code==='0711'?'slotted-top':code==='0713'?'tuck-top':'open-display'],manufacturingLimit:`依据 FEFCO 第12版印刷页${sourcePage}结构示意建立的制造基准草案；映射未核型，不是协会认证。${['0711','0713','0801'].includes(code)?'斜折及预粘区已定义，3D展示成底装配，不是糊盒机撑开动力学仿真。':''}${code==='0436'?'堆码舌槽非CFQ认证尺寸；堆码载荷须试验。':''}纸厚补偿、压溃、胶区与样品另核；仅RGB/DXF参考。`}));
for(const e of entries)if(['0504','0711','0713','0801'].includes(e.code))e.parameters.construction=[mm('glue','接头展开宽 G','围筒接头纸片宽度，不是胶水涂布量',10,55,25)];
const entryOf=s=>entries.find(e=>e.id===s.tpl);
export function validate(s){const e=entryOf(s);if(!e)return '';const err=validParams(s,e);if(err)return err;const v=features(s,e);if(s.L<s.W)return '本家族要求 L≥W';if(s.H>=Math.min(s.L,s.W)*.9&&['0421','0436'].includes(e.code))return '滚壁托盒高度须小于短边的90%，避免角耳交叠';if(v.tuckDepth&&v.tuckDepth>=Math.min(s.W,s.H)-3)return '插襟深须小于宽度和墙高减3mm';if(v.lockWidth&&v.lockWidth>s.W/4)return '底锁舌宽须不超过短端宽度的四分之一';if(v.platformDepth&&v.platformDepth>=s.W/3)return '平台深度须小于短跨距的三分之一';if(v.stackTabWidth&&v.stackTabWidth>s.W/5)return '堆码舌宽须不大于短端宽度的五分之一';if(v.frontHeight&&v.frontHeight>=s.H-8)return '低前墙须比后墙至少低8mm';if(v.frontRollDepth&&v.frontRollDepth>=v.frontHeight)return '前墙返片深须小于低前墙高';if(v.bottomOverlap&&v.bottomOverlap>=s.W/4)return '底片搭接须小于短跨距的四分之一';return '';}
const node=(id,uv,extra={})=>({...meta(id),uv,...extra});
function tray(s,t,v,stack){
 const {L,W,H}=s,tree={lx:L,ly:W,...node('case-bottom',[0,0,L,W],{role:'hero'}),kids:[]};
 const wall=(edge,id,uv,attach,len)=>{const n=node(id,uv,{edge,out:H,attach,kids:[]});tree.kids.push(n);return n;};
 const front=wall('near','case-front',[0,-H,L,H],'t',L),back=wall('far','case-back',[0,W,L,H],'b',L),left=wall('xmin','case-left',[-H,0,H,W],'l',W),right=wall('xmax','case-right',[L,0,H,W],'r',W);
 if(!stack){
  const D=v.lockDepth,K=v.lockWidth;tree.cutouts=[];
  for(const [wall,side]of[[left,-1],[right,1]]){const x=side<0?-2*H-D:L+H;const r=node(`${wall.panelId}-inner`,[x,0,H+D,W],{edge:'far',out:H+D,attach:side<0?'l':'r',angle:180,sheetOffset:2.1*t,outline:[[0,0],[W,0],[W,H],[W*.75+K/2,H],[W*.75+K/2,H+D],[W*.75-K/2,H+D],[W*.75-K/2,H],[W*.25+K/2,H],[W*.25+K/2,H+D],[W*.25-K/2,H+D],[W*.25-K/2,H],[0,H]],role:'structural'});wall.kids.push(r);
   const sw=t+v.slotClearance;for(const [j,c]of[W*.25,W*.75].entries())tree.cutouts.push({id:`bottom-lock-${side}-${j}`,pts:rect(sw,K+v.slotClearance).map(([a,b])=>[side<0?t+a:L-t-sw+a,c-(K+v.slotClearance)/2+b])});
  }
  // 四枚独立连片角耳被端部内返墙夹持，不伪装成另切的灰板墙。
  for(const [w,top]of[[front,true],[back,false]])for(const [edge,sgn]of[['xmin',-1],['xmax',1]])w.kids.push(node(`${w.panelId}-ear-${edge}`,[sgn<0?-H:L,top?-H:W,H,H],{edge,out:H,attach:sgn<0?'l':'r',role:'structural',sheetOffset:-t}));
  back.kids.push(node('case-lid',[0,W+H,L,W],{edge:'far',out:W,attach:'b',angle:90,role:'design',kids:[node('case-tuck',[0,W+H+W,L,v.tuckDepth],{edge:'far',out:v.tuckDepth,attach:'b',outline:[[0,0],[3,v.tuckDepth],[L-3,v.tuckDepth],[L,0]],role:'structural'})]}));
 }else{
  const V=v.platformDepth,K=v.stackTabWidth,D=v.stackTabHeight,C=v.stackClearance;
  // 短端定位舌与下缘接收缺口属于墙轮廓，3D 不以印刷线假装开槽。
  for(const [w,side]of[[left,-1],[right,1]]){w.out=H+D;w.uv=side<0?[-H-D,0,H+D,W]:[L,0,H+D,W];w.outline=[[0,0],[W*.25-(K+C)/2,0],[W*.25-(K+C)/2,D+C],[W*.25+(K+C)/2,D+C],[W*.25+(K+C)/2,0],[W*.75-(K+C)/2,0],[W*.75-(K+C)/2,D+C],[W*.75+(K+C)/2,D+C],[W*.75+(K+C)/2,0],[W,0],[W,H],[W*.75+K/2,H],[W*.75+K/2,H+D],[W*.75-K/2,H+D],[W*.75-K/2,H],[W*.25+K/2,H],[W*.25+K/2,H+D],[W*.25-K/2,H+D],[W*.25-K/2,H],[0,H]];}
  for(const [w,top]of[[front,true],[back,false]]){const p=node(`${w.panelId}-platform`,[0,top?-H-V:W+H,L,V],{edge:'far',out:V,attach:top?'t':'b',role:'structural',kids:[]});w.kids.push(p);for(const [edge,sgn]of[['xmin',-1],['xmax',1]]){w.kids.push(node(`${w.panelId}-corner-${edge}`,[sgn<0?-H:L,top?-H:W,H,H],{edge,out:H,attach:sgn<0?'l':'r',role:'structural',sheetOffset:-1.1*t}));p.kids.push(node(`${p.panelId}-lock-${edge}`,[sgn<0?-V:L,top?-H-V:W+H,V,V],{edge,out:V,attach:sgn<0?'l':'r',outline:[[0,0],[V,0],[V*.8,V],[0,V]],role:'structural',sheetOffset:-2.2*t}));}}
 }
 annotateTree(tree);return [{tree,sign:-1,lift:H,off:[0,0],flip:1}];
}
function sleeve(s,t,v){const {L,W,H,glue}=s,parts=[],gap=35;
 const make=(prefix,a,b,depth,ox,stand,pose,hero)=>{const us=[0,a,a+b,2*a+b],widths=[a,b,a,b];let last;const root=node(`${prefix}-0`,[ox,0,a,depth],{lx:a,ly:depth,role:hero?'hero':'design',kids:[]});last=root;for(let i=1;i<4;i++){const q=node(`${prefix}-${i}`,[ox+us[i],0,widths[i],depth],{edge:i===1?'xmax':'far',out:widths[i],attach:'r',kids:[]});last.kids.push(q);last=q;}
 last.kids.push(node(`${prefix}-joint`,[ox+2*(a+b),0,glue,depth],{edge:'far',out:glue,attach:'r',sheetOffset:-t,role:'glue'}));annotateTree(root);parts.push({tree:root,sign:-1,off:[ox,0],lift:0,stand,pose});};
 // 内套截面 L×H，沿W开口；外套截面(L+纸厚+余量)×(W+纸厚+余量)，沿H开口。
 make('inner-sleeve',L,H,W,0,false,{x:0,y:H,z:0},false);const ox=2*(L+H)+glue+gap;make('outer-sleeve',L+2*t+v.fitGap,W+2*t+v.fitGap,H+2*t,ox,true,{x:-t-v.fitGap/2,y:0,z:t+v.fitGap/2},true);return parts;
}
function autoLayout(s,t,v,code){
 const display=code==='0801',b=tubeBody(display?{...s,L:s.W,W:s.L}:s),deep=s.W/2+v.bottomOverlap;
 for(let col=0;col<4;col++){const w=b.widths[col],isLong=display?col%2===0:col%2===1,d=isLong?deep:s.W/2,r=Math.min(3,w*.05),notch=Math.min(10,w*.12);let outline=isLong?[[0,0],[r,d],[w*.42,d],[w*.52,d-notch],[w*.65,d-notch],[w*.75,d],[w-r,d],[w,0]]:[[0,0],[r,d],[w-d*.65,d],[w,0]];
  const p=addEnd(b,{column:col,top:false,depth:d,kind:'pre-glued-bottom',outline,layer:col*.65});p.localCreases=isLong?[[[w,0],[w-d,d]]]:[];
 }
 if(!display){for(let col=0;col<4;col++)if(code==='0711')addEnd(b,{column:col,top:true,depth:s.W/2,kind:'seal',layer:col%2===0?-2:col===1?0:-1});else if(col===1)addEnd(b,{column:col,top:true,depth:s.W,tongueDepth:v.tuckDepth,kind:'cover'});else if(col===0||col===2)addEnd(b,{column:col,top:true,depth:s.W/2,kind:'dust',layer:-1});}
 b.panels=tubePanels(b);const pcs=tubePieces(b,t),nodes=pcs.flatMap(p=>flatten(p.tree));
 for(const p of b.ends){const n=nodes.find(n=>n.panelId===p.panelId);if(p.localCreases)n.localCreases=p.localCreases;}
 if(display){
  // 后短墙是根，前短墙仅V高。侧墙保留完整外接框，以斜轮廓形成取物开口。
  const root=pcs[0].tree,sideL=root.kids[0],sideR=root.kids[1],front=sideR.kids.find(n=>n.panelId==='back'),F=v.frontHeight;
  // 长侧墙在局部 x 方向对应高度，局部 y 方向对应箱长；轮廓基于当前UV旋转统一还原。
  sideL.outline=[[0,0],[s.H,0],[F,s.L],[0,s.L]];sideR.outline=[[0,0],[s.H-F,s.L],[s.H,s.L],[s.H,0]];
  front.outline=[[0,0],[F,0],[F,s.W],[0,s.W]];front.out=s.W;front.len=s.H;front.uv=[b.xs[3],s.H-F,s.W,F];front.uvFrame={rotation:270,flip:''};
  // 前墙轮廓独立裁短，纹理必须用实际 F 范围，不能把整 H 强行映射压缩。
  front.len=F;front.outline=rect(F,s.W);front.edge='far';
  // 侧墙far连接的短前墙端点是H顶，沿局部根边缩短后回移到墙底对齐。
  front.hingeShift=s.H-F;
  const joint=sideL.kids.find(n=>n.panelId==='tube-glue');joint.len=F;joint.uv=[-s.glue,s.H-F,s.glue,F];joint.outline=[[0,0],[F,0],[F-3,s.glue],[3,s.glue]];
  const r=node('display-front-roll',[b.xs[3],s.H-F-v.frontRollDepth,s.W,v.frontRollDepth],{edge:'xmin',out:v.frontRollDepth,attach:'t',angle:180,role:'structural',sheetOffset:t});front.kids.push(r);
 }
 for(const pc of pcs)annotateTree(pc.tree);return pcs;
}
export function layout(s,t){const e=entryOf(s),err=validate(s);if(err)throw new Error(err);if(!e)throw new Error('未知新增瓦楞结构');if(!(t>0&&t<=7))throw new Error('瓦楞材料厚度须在0–7mm之间');const v=features(s,e);return e.code==='0504'?sleeve(s,t,v):['0421','0436'].includes(e.code)?tray(s,t,v,e.code==='0436'):autoLayout(s,t,v,e.code);}
export const pieces=(s,t)=>layout(s,t);
export const generate=(c,s,t)=>drawPanels(c,layout(s,t).flatMap(p=>flatten(p.tree)));
