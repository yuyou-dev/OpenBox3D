import {mm,meta,rect,flatten,features,validParams,annotateTree,drawPanels} from './plannedPanelTools.js';
const parameters=name=>({title:`${name}灰板开料基准 · mm`,convention:'manufacturing',dimensions:[mm('L','主体底板长 L','底盒底板开料长；不含外围裱纸与外部配件',100,650,220),mm('W','主体底板宽 W','底盒底板开料宽；不保证成品净内宽',80,500,150),mm('H','主体墙板高 H','底盒侧墙灰板开料高；不含底板与盖板厚',25,250,65)],construction:[]});
const common={productClass:'rigid-set-up-box',materialSystemIds:['greyboard-wrap'],defaultMatId:'grey20',standardCode:null,manufacturingProcess:'cut-board-assemble-wrap',manufacturingLimit:'分件灰板开料与装配参考，非卡纸连片刀版；独立裱纸、包角、内衬与胶层未输出。所有门缝、插锁、抽屉配合及五金承重须核型和打样；仅RGB/DXF参考。'};
const gap=()=>mm('fitGap','总配合余量','套合两侧合计的总间隙，不包含两层灰板厚',.4,10,2,.1);
export const entries=[
 {...common,id:'rigid-double-door',code:'RDD',name:'双门对开精装盒',familyId:'book-style',summary:'左右独立书脊与半幅硬盖对合；中央门缝与下层止挡条独立定义，非一片翻盖换名称。',parameters:parameters('双门对开盒'),featureSpecs:[mm('doorGap','对合门缝','左右硬盖游离边之间的总间隙',1,12,3,.5),mm('hingeGap','书脊铰接留缝','书脊外移与盖边转折的结构留量，裱纸铰接层另核',1,8,2,.5),mm('stopWidth','中央止挡条宽','门缝下方独立承托条的开料宽度',8,45,18)],constructionPieceCount:10,closureTypes:['double-hinge','centre-stop']},
 {...common,id:'rigid-opposed-drawers',code:'ROD',name:'双向抽拉精装盒',familyId:'slide',summary:'两只浅抽屉从中央外套相反方向拉开；套内中央隔板和抽屉止挡凸条形成独立配合关系。',parameters:parameters('双向抽屉盒'),featureSpecs:[gap(),mm('centreGap','中央隔板留量','两只抽屉闭合时两端基准之间的间距；需容纳双墙、双止挡及中央隔板，至少6倍灰板厚加0.4mm',6,30,14),mm('stopProjection','止挡凸条突出量','抽屉后墙外侧止挡条超出墙顶的高度',2,12,4),mm('displayTravel','展示抽出行程','两只抽屉从闭合位分别向外平移的距离；不可超过套内止挡有效行程',0,90,28)],constructionPieceCount:19,closureTypes:['opposed-slide','physical-stop']},
 {...common,id:'rigid-friction-hinged',code:'RFH',name:'无磁插锁翻盖精装盒',familyId:'book-style',summary:'纸质锁襟插入前墙双层结构的接收槽，利用配合摩擦闭合；不含磁铁。',parameters:parameters('无磁插锁盒'),featureSpecs:[mm('lockWidth','插锁舌宽','前盖纸质插锁舌的有效宽度',15,90,42),mm('lockDepth','插锁舌深','插锁舌伸入前墙接收袋的深度',8,45,20),mm('lockClearance','接收槽总余量','锁槽比舌宽和纸厚增加的总量',.3,5,1,.1),mm('receiverHeight','接收夹层高','前墙内侧独立接收袋背板高度',15,80,35)],constructionPieceCount:10,closureTypes:['paper-friction-tuck']},
 {...common,id:'rigid-case-handle',code:'RCH',name:'铰链扣件手提箱式礼盒',familyId:'book-style',summary:'上下独立硬壳配后部双铰链、前部双搭扣及桥式提手；安装孔落入真实板件，五金只作采购装配参考。',parameters:parameters('五金手提箱'),featureSpecs:[mm('lidDepth','上硬壳墙高','上壳独立围墙的开料高度',15,100,30),mm('mountPitch','五金安装中心距','前后每对搭扣/铰链沿长边的中心距',50,400,120),mm('mountHoleDiameter','安装孔直径','五金安装孔直径，须以采购件工程图校核',2,8,3,.5),mm('mountInset','安装孔距接缝','上壳/下壳安装孔中心距两壳对合缝的距离',6,30,12),mm('handlePitch','提手底座孔距','桥式提手两底座孔中心距',35,250,85),mm('handleRise','提手净拱高','提手抓握弧相对前墙安装基面的外伸高度',15,90,36)],constructionPieceCount:10,closureTypes:['purchased-hinge','purchased-latch'],manufacturingLimit:common.manufacturingLimit+' 五金外形为示意占位，型号、螺钉、垫片、孔距、铰链轴与承载需采购工程图；五金不进入纸件DXF。'},
 {...common,id:'rigid-octagonal',code:'ROC',name:'八边形精装套盖盒',familyId:'lid-base',summary:'八边形底板与盖板各自配八条独立硬墙，四角切角长度决定真实八边轮廓，非八面卡纸筒。',parameters:parameters('八边形套盖盒'),featureSpecs:[mm('cornerCut','底板切角 C','矩形四角沿两邻边切去的等长距离；斜边长为√2×C',15,100,35),mm('lidDepth','上盖墙高','八边上盖八片独立墙板的开料高度',15,100,28),gap()],constructionPieceCount:18,closureTypes:['octagonal-telescope']}
];
const entryOf=s=>entries.find(e=>e.id===s.tpl);
export function validate(s){const e=entryOf(s);if(!e)return '';const err=validParams(s,e);if(err)return err;const v=features(s,e);if(v.doorGap&&v.stopWidth<=v.doorGap+4)return '中央止挡宽须比门缝至少大4mm';if(v.cornerCut&&2*v.cornerCut>=Math.min(s.L,s.W)-10)return '切角须为短边保留至少10mm直边';if(v.centreGap&&v.centreGap>=s.L/4)return '中央隔板留量须小于总长四分之一';if(v.displayTravel!=null&&v.displayTravel>(s.L-v.centreGap)/2-20)return '抽出行程须保留至少20mm套内止挡接触段';if(v.lockWidth&&v.lockWidth>=s.L-20)return '插锁舌两侧各须保留至少10mm墙料';if(v.lockDepth&&v.lockDepth>=v.receiverHeight-5)return '接收夹层须比插舌至少深5mm';if(v.receiverHeight&&v.receiverHeight>s.H-5)return '接收夹层须放得进前墙高度';if(v.mountPitch&&v.mountPitch>=s.L-40)return '五金左右中心须距长边端部至少20mm';if(v.handlePitch&&v.handlePitch>=s.L-40)return '提手孔须距墙边至少20mm';if(v.mountInset&&v.mountInset>=Math.min(v.lidDepth,s.H)-4)return '安装孔距接缝须小于两壳墙高减4mm';return '';}
function boards(){let x=0,y=0,row=0;const parts=[],pcs=[];
 const add=(id,w,h,name,role='design',outline)=>{if(x&&x+w>800){x=0;y+=row+14;row=0;}const n={...meta(id,role),name,lx:w,ly:h,uv:[x,y,w,h],...(outline?{outline}:{})};x+=w+14;row=Math.max(row,h);parts.push(n);return n;};
 const put=(n,pose,stand=false,extra={})=>{const ry=pose.ry||0,placed=stand?{...pose,x:pose.x-.5*Math.sin(ry),z:pose.z-.5*Math.cos(ry)}:pose;pcs.push({tree:n,sign:1,lift:0,off:[n.uv[0],n.uv[1]],pose:placed,stand,...extra});return n;};
 const flat=(id,w,d,name,pose,role='design',outline)=>put(add(id,w,d,name,role,outline),pose);
 const wall=(id,w,h,name,pose,role='design')=>put(add(id,w,h,name,role),pose,true);
 const tray=(id,L,W,H,x=0,y=0,z=0,role='design')=>{
  const bottom=flat(`${id}-bottom`,L,W,`${id}·底板`,{x,y,z},role),front=wall(`${id}-front`,L,H,`${id}·前墙`,{x,y,z}),back=wall(`${id}-back`,L,H,`${id}·后墙`,{x:x+L,y,z:z-W,ry:Math.PI}),left=wall(`${id}-left`,W,H,`${id}·左墙`,{x,y,z:z-W,ry:-Math.PI/2}),right=wall(`${id}-right`,W,H,`${id}·右墙`,{x:x+L,y,z,ry:Math.PI/2});return{bottom,front,back,left,right};};
 return {parts,pcs,add,put,flat,wall,tray};
}
export function layout(s,t){const e=entryOf(s),err=validate(s);if(err)throw new Error(err);if(!e)throw new Error('未知新增精装结构');if(!(t>=.8&&t<=5))throw new Error('精装灰板厚度须为0.8–5mm');const v=features(s,e),{L,W,H}=s,b=boards();
 if(e.id==='rigid-double-door'){
  b.tray('base',L,W,H);const inset=t+v.hingeGap,span=(L-v.doorGap)/2+inset;
  for(const [side,x,z,ry]of[['left',-inset,-W,-Math.PI/2],['right',L+inset,0,Math.PI/2]]){const spine=b.add(`door-${side}-spine`,W,H+t,`${side}·独立书脊`),lid=b.add(`door-${side}-lid`,W,span,`${side}·硬盖`,side==='left'?'hero':'design');lid.up=side;lid.edge='far';lid.out=span;lid.attach='t';lid.angle=90;lid.uvFrame={rotation:0,flip:''};delete lid.lx;delete lid.ly;spine.kids=[lid];b.put(spine,{x,y:0,z,ry},true,{sign:-1});}
  b.flat('door-centre-stop',v.stopWidth,W,'门缝下承托止挡',{x:(L-v.stopWidth)/2,y:H-.5,z:0},'structural');
 }else if(e.id==='rigid-opposed-drawers'){
  if(v.centreGap<6*t+.4)throw new Error('中央留量须至少为6倍灰板厚加0.4mm，以容纳双墙、双止挡和中央隔板');
  const a=(L-v.centreGap)/2,g=v.fitGap,outerW=W+2*t+g,outerH=H+t+Math.max(t+g,v.stopProjection+.8),move=v.displayTravel;
  b.flat('sleeve-floor',L,outerW,'外套底板',{x:0,y:-t,z:t+g/2});b.flat('sleeve-roof',L,outerW,'外套顶板',{x:0,y:outerH,z:t+g/2},'hero');b.wall('sleeve-front',L,outerH,'外套长墙一',{x:0,y:0,z:t+g/2});b.wall('sleeve-back',L,outerH,'外套长墙二',{x:L,y:0,z:-W-t-g/2,ry:Math.PI});
  b.wall('sleeve-centre-divider',W,outerH,'外套中央分隔板',{x:L/2,y:0,z:0,ry:Math.PI/2},'structural');
  b.tray('drawer-left',a,W,H,-move,t,0);b.tray('drawer-right',a,W,H,a+v.centreGap+move,t,0);
  // 后墙凸条随各抽屉一起移动；套口内止挡与凸条在最大行程相遇。不是改变普通抽屉尺寸来凑两款。
  b.wall('left-drawer-stop',W,8+v.stopProjection,'左抽屉后止挡凸条',{x:a-move+t,y:H+t-8,z:0,ry:Math.PI/2},'structural');b.wall('right-drawer-stop',W,8+v.stopProjection,'右抽屉后止挡凸条',{x:a+v.centreGap+move-t,y:H+t-8,z:-W,ry:-Math.PI/2},'structural');
  b.wall('left-sleeve-stop',W,v.stopProjection,'左套口内止挡',{x:20,y:H+t,z:0,ry:Math.PI/2},'structural');b.wall('right-sleeve-stop',W,v.stopProjection,'右套口内止挡',{x:L-20,y:H+t,z:-W,ry:-Math.PI/2},'structural');
 }else if(e.id==='rigid-friction-hinged'){
  const base=b.tray('base',L,W,H),lid=b.add('friction-lid',L,W,'独立翻盖硬板','hero'),tongue=b.add('friction-tongue',v.lockWidth,v.lockDepth,'纸质摩擦插锁舌','structural',[[0,0],[v.lockWidth,0],[v.lockWidth-2,v.lockDepth],[2,v.lockDepth]]);
  // 以独立后墙作为装配铰接轴；二维仍分别开料，不捏造灰板压线。
  lid.edge='far';lid.out=W;lid.angle=90;lid.uvFrame={rotation:180,flip:''};delete lid.lx;delete lid.ly;
  tongue.up='bottom';tongue.edge='far';tongue.out=v.lockDepth;tongue.len=v.lockWidth;tongue.hingeShift=(L-v.lockWidth)/2;tongue.angle=90;tongue.sheetOffset=-t;tongue.uvFrame={rotation:0,flip:''};delete tongue.lx;delete tongue.ly;lid.kids=[tongue];base.back.kids=[lid];b.pcs.find(p=>p.tree===base.back).sign=-1;
  const receiverZ=-t-v.lockClearance-t;b.wall('receiver-inner',v.lockWidth+12,v.receiverHeight,'接收袋背板',{x:(L-v.lockWidth-12)/2,y:H-v.receiverHeight,z:receiverZ},'structural');
  for(const [side,x]of[['left',(L-v.lockWidth)/2-6],['right',(L+v.lockWidth)/2+v.lockClearance]])b.wall(`receiver-${side}-spacer`,t+v.lockClearance,v.receiverHeight,'接收夹层侧隔条',{x,y:H-v.receiverHeight,z:-t,ry:Math.PI/2},'structural');
  // 前墙上缘窄孔是真切槽，位于舌片进入的前夹层；纸厚方向配合须打样。
  base.front.cutouts=[{id:'friction-receiver-slot',pts:rect(v.lockWidth+v.lockClearance,t+v.lockClearance).map(([x,y])=>[(L-v.lockWidth-v.lockClearance)/2+x,2+y])}];
 }else if(e.id==='rigid-case-handle'){
  const base=b.tray('case-base',L,W,H),upperY=H+v.lidDepth+t,lidTop=b.flat('case-lid-top',L,W,'上壳盖板',{x:0,y:upperY,z:0},'hero');
  const upper={front:b.wall('case-lid-front',L,v.lidDepth,'上壳前墙',{x:0,y:H+t,z:0}),back:b.wall('case-lid-back',L,v.lidDepth,'上壳后墙',{x:L,y:H+t,z:-W,ry:Math.PI}),left:b.wall('case-lid-left',W,v.lidDepth,'上壳左墙',{x:0,y:H+t,z:-W,ry:-Math.PI/2}),right:b.wall('case-lid-right',W,v.lidDepth,'上壳右墙',{x:L,y:H+t,z:0,ry:Math.PI/2})};
  const centres=[(L-v.mountPitch)/2,(L+v.mountPitch)/2],r=v.mountHoleDiameter/2;
  for(const [name,pair]of[['front',[base.front,upper.front]],['back',[base.back,upper.back]]])for(const [j,n]of pair.entries()){n.holes=centres.map((cx,i)=>({id:`${name}-${j}-mount-${i}`,cx,cy:j?v.lidDepth-v.mountInset:v.mountInset,r}));if(j===0)n.caseHardware=centres.map(cx=>({type:name==='front'?'latch':'hinge',cx,cy:v.mountInset,span:2*v.mountInset+t}));}
  const handleY=H*.58;base.front.holes.push(...[-1,1].map((side,i)=>({id:`handle-mount-${i}`,cx:L/2+side*v.handlePitch/2,cy:handleY,r})));base.front.caseHardware.push({type:'handle',cx:L/2,cy:handleY,pitch:v.handlePitch,rise:v.handleRise});
 }else{
  const C=v.cornerCut,outline=(a,d,c)=>[[c,0],[a-c,0],[a,c],[a,d-c],[a-c,d],[c,d],[0,d-c],[0,c]];
  const oct=(id,a,d,c,h,x,y,z,hero)=>{const pts=outline(a,d,c);b.flat(`${id}-plate`,a,d,`${id}·八边板`,{x,y:y+h,z},hero?'hero':'design',pts.map(([u,v])=>[u,d-v]));
   for(let i=0;i<8;i++){const p=pts[i],q=pts[(i+1)%8],dx=q[0]-p[0],dz=-(q[1]-p[1]),length=Math.hypot(dx,dz);b.wall(`${id}-wall-${i}`,length,h,`${id}·墙${i+1}`,{x:x+p[0],y,z:z-p[1],ry:Math.atan2(-dz,dx)});}
  };
  // 下盒顶面取底板y=0，上盒顶面独立落在套合高度；边线按平行偏移求外盖切角，非简单等比放大。
  const pts=outline(L,W,C);b.flat('base-plate',L,W,'底盒八边底板',{x:0,y:0,z:0},'design',pts.map(([u,v])=>[u,W-v]));for(let i=0;i<8;i++){const p=pts[i],q=pts[(i+1)%8],dx=q[0]-p[0],dy=q[1]-p[1];b.wall(`base-wall-${i}`,Math.hypot(dx,dy),H,`底墙${i+1}`,{x:p[0],y:0,z:-p[1],ry:Math.atan2(dy,dx)});}
  const delta=t+v.fitGap/2,a=L+2*delta,d=W+2*delta,c=C+delta*(2-Math.SQRT2);oct('lid',a,d,c,v.lidDepth,-delta,H-v.lidDepth+t,delta,true);
 }
 // 每片灰板使用自己的开料框，不随装配树累计旋转扭曲纹理。
 for(const pc of b.pcs){
  const n=pc.tree;
  if(n.panelId.endsWith('-bottom') || n.panelId==='base-plate' || n.panelId==='sleeve-floor'){
   // 保留原板厚占位，翻转印面朝向盒底外侧。此处底板轮廓均前后对称。
   pc.flip=1;pc.pose.z-=n.ly;pc.pose.y+=t;
  }
  annotateTree(n);
 }
 return {...b,features:v};
}
export const pieces=(s,t)=>layout(s,t).pcs;
export const generate=(c,s,t)=>drawPanels(c,layout(s,t).pcs.flatMap(p=>flatten(p.tree)));
