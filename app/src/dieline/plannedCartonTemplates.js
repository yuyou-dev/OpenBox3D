import {meta,rect,node,root,panelGraph,drawPanelGraph} from './cartonPanelGraph.js';
// ECMA 是结构语言来源，不是本项目下列原创尺寸算法的生产认证或完整代码映射。
const mm=(key,label,meaning,min,max,value)=>({key,label,meaning,unit:'mm',role:'manufacturing',minimum:min,maximum:max,step:1,default:value});
const dims=(l=120,w=70,h=140)=>[mm('L','主基准长 L','主面或底面的压线中心距，非保证净内尺寸',40,600,l),mm('W','横向基准 W','横向压线跨度；三棱筒为截面三角形的垂直高',25,400,w),mm('H','主体基准高 H','管身轴向高或托盘围壁垂直高，不包括闭合附件',20,600,h)];
const seam=mm('glue','连接片宽 G','糊缝或角部连接片的开料宽，不是胶区宽',8,40,15);
const tuck=mm('tuckDepth','插舌深','闭合舌片从端翼末端向外的开料深度',5,40,14);
const dust=mm('dustDepth','防尘翼深','侧端翼的开料深度，须小于两侧可用跨距',5,80,22);
const rows=[
 ['carton-gable-lock','CGL','屋顶锁合手提彩盒','tube',[mm('roofRise','屋脊高','屋脊高于盒口的垂直距离；屋面斜长由 W/2 与此值勾股推导',12,100,35),mm('handleHeight','提持板高','屋脊上方双层连体提持板高度',20,80,32),mm('gripDiameter','提孔直径','提持板对合后同轴的圆形握孔直径',10,40,18),tuck]],
 ['carton-scissor-lock','CSL','剪刀锁插口彩盒','tube',[tuck,mm('lockReach','交锁翼伸入长','左右锁翼从短侧向主面内延伸的深度；两翼必须交叠',20,180,68),mm('lockNotch','交锁缺口深','锁翼中央开口槽伸入深度；槽口宽为纸厚加装配余量',4,25,12)]],
 ['carton-rosette','CRS','花瓣旋合顶彩盒','specialty',[mm('petalReach','花瓣伸入深','不对称花瓣从盒口伸入的开料深度，须越过截面中心',25,150,66),mm('petalHook','瓣端锁钩深','瓣端缺口退让深度，用于顺序叠压和解锁',3,25,9),dust]],
 ['carton-buffer-end','CBE','端部缓冲插口彩盒','tube',[mm('bufferDepth','端部缓冲空腔深','外端盖与内承托面之间的名义轴向间隔，不是缓冲等级',5,40,15),tuck,dust]],
 ['carton-four-corner-tray','CF4','四角预粘平折托盒','ready-glued',[mm('cornerRelief','角片退让量','斜折角片外缘相对围壁高的退让量',1,12,3)]],
 ['carton-six-corner-hinged','CF6','六角预粘连盖折叠盒','ready-glued',[mm('lidSkirt','连盖围边高','盖的前围边及两侧围边开料高度',10,60,24),mm('cornerRelief','角片退让量','预粘角片外缘退让量',1,12,3)]],
 ['carton-roll-end-tray','CRE','双壁锁扣卡纸托盒','tray',[mm('rollBridge','双壁顶桥宽','外墙到内墙的折返顶桥宽，用于容纳纸层',1,12,3),mm('lockTabDepth','入底锁舌深','内墙末端锁舌越过底板锁缝的伸入长度',3,20,7)]],
 ['carton-tapered-clamshell','CTC','斜壁连盖餐盒','specialty',[mm('wallSplay','单侧外斜量','盒口相对底边每侧增加的水平距离；壁斜长由此推导',3,35,12),mm('lidSkirt','盖围边斜高','盖的前、左右围边展开斜高；装配为半开参考',10,50,20),tuck]],
 ['carton-basket-carrier','CBC','隔档提梁瓶篮','specialty',[mm('dividerRise','提梁露出高','中央提梁高于围壁的垂直高度',20,140,65),mm('gripDiameter','提梁握孔直径','中央双层提梁的同轴圆孔直径，不保证手指适配或承重',12,40,26),mm('dividerHeight','分瓶隔片高','两道横向分瓶隔片高度；固定三列双排六位',15,100,40)]],
 ['carton-bottle-wrap','CBW','瓶组底锁包裹套','specialty',[mm('neckDiameter','瓶颈定位孔径','顶板六个圆孔直径；瓶型及承重须实物校核',10,55,30),mm('bottomOverlap','底锁重叠长','两片底翼在中线的重叠量',10,45,24),mm('lockTabDepth','底部锁舌深','两个原创舌槽的有效切入深度',4,25,10)]],
 ['carton-triangular-prism','CTP','三棱柱插口彩盒','specialty',[mm('endLip','三角端盖折边','三角端盖斜边的折入边开料宽；3D 为不弯折局部小折边参考',3,20,8),dust]],
 ['carton-sandwich-wedge','CSW','楔形三明治折叠盒','specialty',[tuck,mm('sideGlue','楔侧粘耳深','楔形三角侧片的后缘粘接耳开料深度',5,30,12)]]
];
const mechanismNotes={
 'carton-gable-lock':['四面管身、勾股斜屋面、双层同轴提孔及避孔双侧锁舌。','屋肩中线和双侧锁舌仅给出装配终态，未模拟材料屈曲及穿锁。'],
 'carton-scissor-lock':['上插盖下面设两片越过中心线的互补缺口交锁翼，底部普通插封。','交锁翼有真实缺口及纸层，未做弹性穿锁与抗拔力仿真。'],
 'carton-rosette':['四片不对称带钩花瓣按顺序叠合，底部插封；不是普通盖改名。','花瓣折合有分段时序，但旋转穿钩、回弹及锁止力未校准。'],
 'carton-buffer-end':['上下各设下沉壁、内承托面和回撑边，外盖与内托之间形成轴向空腔。','缓冲空腔是几何留空，不保证冲击吸能或运输保护等级。'],
 'carton-four-corner-tray':['四围壁开放托盘，四角保留由壁高派生的 45° 预粘斜折区。','45° 斜折线有真实刀版，但 3D 以整角片装配替代斜铰链纸张运动。'],
 'carton-six-corner-hinged':['四角预粘托身通过后墙连接三围边盖，盖前两角再设预粘斜折片。','六角斜折均有结构线，3D 是围壁/盖装配，不代表预粘盒的物理撑开过程。'],
 'carton-roll-end-tray':['四围边依次外墙、顶桥、内墙与入底舌，底板设置对应刀缝。','底锁缝按零刀宽参考；未校准刀缝弹开、入舌干涉及材料压溃。'],
 'carton-tapered-clamshell':['底腔四壁由外斜量生成梯形，斜边粘耳、加宽连盖及前扣舌同时联动。','斜边粘耳未逐片弯折；3D 固定半开参考，不宣称前扣闭合与防漏验收。'],
 'carton-basket-carrier':['托腔、双层有孔中央提梁、两道横隔片四件组合，形成三列双排六瓶位。','瓶篮为原创插隔装配参考；中心刀缝按零刀宽，提梁到底部承力连接与承重须打样。'],
 'carton-bottle-wrap':['六孔定位顶面与双侧壁围绕瓶组，底部两片搭接翼设原创舌槽切口。','舌槽按零刀宽参考，3D 不将局部切舌弹起；瓶型、防滑与底锁抗拔须打样。'],
 'carton-triangular-prism':['三面管身构成等腰三角截面，两端三角盖配斜边折边及防尘翼。','斜边局部小折边在 3D 保持展开参考；完整三角端口闭合、纸厚与粘合须核型。'],
 'carton-sandwich-wedge':['三角侧墙、矩形底面及后墙形成楔形腔，后墙连接勾股斜盖与前插舌。','角部搭接及前舌为几何参考，食品接触、密封和防油能力须另核。']
};
export const entries=rows.map(([id,code,name,familyId,featureSpecs])=>{
 const tray=['carton-four-corner-tray','carton-six-corner-hinged','carton-roll-end-tray','carton-tapered-clamshell','carton-basket-carrier'].includes(id),noGlue=['carton-four-corner-tray','carton-six-corner-hinged','carton-roll-end-tray','carton-bottle-wrap','carton-sandwich-wedge'].includes(id);
 const dimensions=id==='carton-triangular-prism'?dims(90,65,160):id==='carton-sandwich-wedge'?dims(110,90,95):tray?dims(180,110,id==='carton-basket-carrier'?70:40):id==='carton-bottle-wrap'?dims(210,130,170):dims();
 return {id,code,name,productClass:'folding-carton',familyId,materialSystemIds:['paperboard'],defaultMatId:'art300',standardCode:null,constructionPieceCount:id==='carton-basket-carrier'?4:1,manufacturingProcess:'卡纸模切压痕与折叠装配',closureTypes:[id.replace('carton-','')],parameters:{title:`${name}压线制造基准 · mm`,convention:'manufacturing',dimensions,construction:noGlue?[]:[seam]},featureSpecs,summary:mechanismNotes[id][0],manufacturingLimit:`${mechanismNotes[id][1]} 压线制造尺寸未含压溃与纸纹补偿，须专家核型和打样；仅 RGB / DXF 参考，未映射完整 ECMA 编号，不含生产认证。`};
});
const entry=s=>entries.find(e=>e.id===s.tpl);
export const valuesOf=s=>({...Object.fromEntries(entry(s).featureSpecs.map(p=>[p.key,p.default])),...s.parameterValues});
export function validate(s){
 const e=entry(s);if(!e)return '未知彩盒结构';const p=valuesOf(s),v={...s,...p};
 for(const f of [...e.parameters.dimensions,...e.parameters.construction,...e.featureSpecs])if(!Number.isFinite(v[f.key])||v[f.key]<f.minimum||v[f.key]>f.maximum)return `${f.label}须在 ${f.minimum}–${f.maximum} mm 范围内`;
 if(s.L<s.W*.8)return '主基准长过小，须至少为横向基准的 0.8 倍';
 if(e.parameters.construction.length&&s.glue>=Math.min(s.W,s.H)/2)return '连接片宽须小于横向基准与主体高的一半';
 if(p.tuckDepth&&p.tuckDepth>=Math.min(s.H/2,s.W/2))return '插舌深须小于 H/2 和 W/2';
 if(p.dustDepth&&p.dustDepth>=Math.min(s.L/2,s.W))return '防尘翼深须小于 L/2 和 W';
 if(s.tpl==='carton-gable-lock'&&(p.gripDiameter+10>p.handleHeight||p.gripDiameter+14>s.L))return '提孔到提持板上下至少保留 5 mm、左右至少保留 7 mm';
 if(s.tpl==='carton-scissor-lock'&&(p.lockReach<=s.L/2+3||p.lockReach>=s.L-8||p.lockNotch>=s.W/2-4))return '交锁翼须越过中心至少 3 mm 且距对壁 8 mm；缺口须小于 W/2−4 mm';
 if(s.tpl==='carton-rosette'&&(p.petalReach<=Math.max(s.L,s.W)/2||p.petalReach>=Math.min(s.L,s.W)-2||p.petalHook>=Math.min(s.W/3,p.petalReach/3)))return '花瓣须越过截面中心且距对壁至少 2 mm，钩深须小于短跨距/瓣深的三分之一';
 if(p.bufferDepth&&2*(p.bufferDepth+p.tuckDepth)>=s.H)return '两端缓冲空腔与插舌占据过多主体高度';
 if(p.cornerRelief&&p.cornerRelief>=Math.min(s.H,p.lidSkirt||s.H)/2)return '角片退让须小于围壁高与盖围边高的一半';
 if(p.rollBridge&&p.rollBridge>=s.H/3)return '双壁顶桥宽须小于围壁高的三分之一';
 if(p.lockTabDepth&&p.lockTabDepth>=Math.min(s.H/2,s.W/4))return '锁舌深过大，须小于 H/2 和 W/4';
 if(s.tpl==='carton-basket-carrier'&&(p.gripDiameter+12>p.dividerRise||p.dividerHeight>=s.H||p.gripDiameter+12>s.L/3))return '提梁孔须留 6 mm 料桥且不跨分隔连接；分瓶隔片须低于围壁';
 if(s.tpl==='carton-bottle-wrap'&&(p.neckDiameter+12>Math.min(s.L/3,s.W/2)||p.bottomOverlap>s.W/2||p.lockTabDepth>=p.bottomOverlap-3))return '瓶颈孔须留至少 6 mm 料桥，底部搭接不超过 W/2，锁舌深小于搭接量−3 mm';
 if(p.endLip&&p.endLip>=Math.min(s.L,s.W)/4)return '三角端盖折边须小于两截面基准的四分之一';
 return '';
}
const cover=(id,edge,width,tongue=0)=>node(id,edge,width,{label:'端部主盖',phase:.58,duration:.2,kids:tongue?[node(`${id}-tuck`,'far',tongue,{label:'插舌',phase:.8,duration:.2})]:[]});
const glueNode=(id,edge,depth,len)=>node(id,edge,depth,{label:'糊接片',role:'glue',outline:[[0,0],[len,0],[len-3,depth],[3,depth]],sheetOffset:-.5});
function tube(s){
 const r=root('front',s.L,s.H,{label:'正面'}),a=node('left','xmin',s.W,{label:'左侧',role:'design'}),b=node('right','xmax',s.W,{label:'右侧',role:'design'}),c=node('back','far',s.L,{label:'背面',role:'design'});b.kids.push(c);a.kids.push(glueNode('seam','far',s.glue,s.H));r.kids.push(a,b);
 return {r,walls:[r,a,b,c],top:['far','xmax','xmin','xmin'],bottom:['near','xmin','xmax','xmax']};
}
function tubeMechanism(s,t){
 const p=valuesOf(s),b=tube(s),{r,walls,top,bottom}=b,{L,W,H}=s;
 // 底口共享插盖与防尘翼，缓冲款另设下沉承托片。
 if(s.tpl!=='carton-buffer-end'){
  walls[3].kids.push(cover('bottom-cover',bottom[3],W,p.tuckDepth||12));for(const i of [1,2])walls[i].kids.push(node(`bottom-dust-${i}`,bottom[i],p.dustDepth||Math.min(W*.4,L*.24),{label:'底防尘翼',sheetOffset:-t,phase:.4,duration:.2}));
 }
 if(s.tpl==='carton-gable-lock'){
  const slope=Math.hypot(W/2,p.roofRise),a=Math.atan2(W/2,p.roofRise)*180/Math.PI;
  for(const i of [0,3]){const roof=node(`roof-${i}`,top[i],slope,{label:'斜屋面',angle:a,phase:.4,duration:.2});roof.kids.push(node(`grip-${i}`,'far',p.handleHeight,{label:'双层提持板',angle:-a,localHoles:[{cx:L/2,cy:p.handleHeight/2,r:p.gripDiameter/2}],sheetOffset:i===0?t:0,kids:i===0?[node('roof-lock','far',p.tuckDepth,{label:'屋頂双侧锁舌',angle:180,outline:[[0,0],[L,0],[L,p.tuckDepth],[L*.72,p.tuckDepth],[L*.72,3],[L*.28,3],[L*.28,p.tuckDepth],[0,p.tuckDepth]]})]:[],localSlits:i===3?[[[0,p.handleHeight-4],[L*.28,p.handleHeight-4]],[[L*.72,p.handleHeight-4],[L,p.handleHeight-4]]]:[]}));walls[i].kids.push(roof);}
  for(const i of [1,2])walls[i].kids.push(node(`gable-gusset-${i}`,top[i],p.roofRise,{label:'屋肩斜折片',outline:[[0,0],[W,0],[W/2,p.roofRise]],localCreases:[[[W/2,0],[W/2,p.roofRise]]],angle:0,phase:.3,duration:.2}));
 }else if(s.tpl==='carton-scissor-lock'){
  walls[0].kids.push(cover('top-cover',top[0],W,p.tuckDepth));
  for(const i of [1,2]){const d=p.lockReach,n=p.lockNotch,g=t+1.2,y=L/2;walls[i].kids.push(node(`scissor-wing-${i}`,top[i],d,{label:'交叉缺口锁翼',outline:i===1?[[0,0],[W,0],[W,d],[0,d],[0,y+g],[n,y+g],[n,y],[0,y]]:[[0,0],[W,0],[W,y],[W-n,y],[W-n,y+g],[W,y+g],[W,d],[0,d]],sheetOffset:i===1?-t:-2*t,phase:i===1?.3:.5,duration:.16}));}
 }else if(s.tpl==='carton-rosette'){
  for(const [order,i] of [0,2,3,1].entries()){const len=i===0||i===3?L:W,d=p.petalReach,k=p.petalHook;walls[i].kids.push(node(`petal-${order+1}`,top[i],d,{label:`第 ${order+1} 旋合瓣`,outline:[[0,0],[len,0],[len,d*.45],[len*.55,d],[len*.55-k,d-k],[len*.22,d*.65],[0,d*.4]],sheetOffset:-order*t,phase:.2+order*.16,duration:.16}));}
 }else{
  for(const end of ['top','bottom']){const edges=end==='top'?top:bottom,outer=cover(`${end}-outer`,edges[0],W,p.tuckDepth);walls[0].kids.push(outer);
   const inset=node(`${end}-buffer-wall`,edges[3],p.bufferDepth,{label:'缓冲下沉壁',angle:180,kids:[node(`${end}-buffer-bed`,'far',W,{label:'内承托面',angle:-90,kids:[node(`${end}-buffer-return`,'far',p.bufferDepth,{label:'缓冲回撑边',angle:-90})]})]});walls[3].kids.push(inset);
   for(const i of [1,2])walls[i].kids.push(node(`${end}-dust-${i}`,edges[i],p.dustDepth,{label:'内防尘翼',sheetOffset:-2*t}));
  }
 }
 return [{tree:r,sign:-1,lift:Math.max(W,p.petalReach||0),off:[0,0],stand:true}];
}
function tray(s,prefix='tray',corner=true){
 const {L,W,H}=s,r=root(`${prefix}-base`,L,W,{label:'底板'}),walls={};
 for(const [name,edge,len] of [['front','near',L],['back','far',L],['left','xmin',W],['right','xmax',W]]){const w=node(`${prefix}-${name}`,edge,H,{label:`${name==='front'?'前':name==='back'?'后':name==='left'?'左':'右'}围壁`,role:'design'});r.kids.push(w);walls[name]=w;}
 if(corner)for(const name of ['front','back'])for(const edge of ['xmin','xmax']){const c=valuesOf(s).cornerRelief||3,h=['carton-four-corner-tray','carton-six-corner-hinged'].includes(s.tpl)?H-c:s.glue;walls[name].kids.push(node(`${prefix}-${name}-${edge}-corner`,edge,h,{label:'预粘斜折角片',role:'glue',outline:[[0,0],[H,0],[H-c,h],[c,h]],localCreases:[[[0,0],[H-c,h]]],phase:.1,duration:.2,sheetOffset:-.5}));}
 return {r,walls};
}
function trayMechanism(s,t){
 const p=valuesOf(s),{L,W,H}=s,{r,walls}=tray(s,'tray',s.tpl!=='carton-roll-end-tray'&&s.tpl!=='carton-tapered-clamshell');
 if(s.tpl==='carton-six-corner-hinged'){
  const lid=cover('hinged-lid','far',W);lid.label='连体盖面';walls.back.kids.push(lid);
  for(const [name,edge,len] of [['front','far',L],['left','xmin',W],['right','xmax',W]]){const skirt=node(`lid-${name}`,edge,p.lidSkirt,{label:'盖围边',sheetOffset:t});lid.kids.push(skirt);if(name!=='front'){const h=p.lidSkirt-p.cornerRelief;skirt.kids.push(node(`lid-${name}-corner`,name==='left'?'xmax':'xmin',h,{label:'盖角预粘片',role:'glue',outline:[[0,0],[p.lidSkirt,0],[h,h],[p.cornerRelief,h]],localCreases:[[[0,0],[h,h]]]}));}}
 }else if(s.tpl==='carton-roll-end-tray'){
  r.localSlits=[];
  for(const [name,w] of Object.entries(walls)){const len=['front','back'].includes(name)?L:W,bridge=node(`roll-${name}-bridge`,'far',p.rollBridge,{label:'双壁顶桥',angle:90}),inner=node(`roll-${name}-inner`,'far',H,{label:'内翻围壁',angle:90,sheetOffset:-t}),a=len*.38,z=len*.62,d=p.lockTabDepth;
   inner.kids.push(node(`roll-${name}-lock`,'far',d,{label:'入底锁舌',angle:0,len:z-a,edgeShift:a,outline:[[0,0],[z-a,0],[z-a-2,d],[2,d]]}));bridge.kids.push(inner);w.kids.push(bridge);
   if(name==='front'||name==='back')r.localSlits.push([[L-z,name==='front'?p.rollBridge:W-p.rollBridge],[L-a,name==='front'?p.rollBridge:W-p.rollBridge]]);else r.localSlits.push([[name==='left'?p.rollBridge:L-p.rollBridge,a],[name==='left'?p.rollBridge:L-p.rollBridge,z]]);
  }
 }else if(s.tpl==='carton-tapered-clamshell'){
  const q=p.wallSplay,d=Math.hypot(H,q),angle=Math.atan2(H,q)*180/Math.PI;
  for(const [name,w] of Object.entries(walls)){const len=['front','back'].includes(name)?L:W;w.out=d;w.angle=angle;w.len=len+2*q;w.edgeShift=-q;w.outline=[[0,d],[q,0],[len+q,0],[len+2*q,d]];}
  for(const name of ['left','right']){const w=walls[name],G=s.glue;w.len=W+2*q+2*G;w.edgeShift=-q-G;w.outline=[[G+q,0],[G+q+W,0],[W+2*q+2*G,d/2],[W+2*q+G,d],[G,d],[0,d/2]];w.localCreases=[[[G+q,0],[G,d]],[[G+q+W,0],[W+2*q+G,d]]];}
  // 斜壁外展是实际多边形，盖面保留半开角避免伪造精准扣合碰撞仿真。
  const lid=node('clamshell-lid','far',W+2*q,{label:'半开连盖',len:L+2*q,hingeShift:-q,angle:50,phase:.6,duration:.3});walls.back.kids.push(lid);
  for(const [name,edge] of [['front','far'],['left','xmin'],['right','xmax']])lid.kids.push(node(`clamshell-lid-${name}`,edge,p.lidSkirt,{label:'盖围边',angle:angle,kids:name==='front'?[node('clamshell-lock','far',p.tuckDepth,{label:'前扣舌',len:L*.2,edgeShift:L*.4+q,outline:[[0,0],[L*.2,0],[L*.17,p.tuckDepth],[L*.03,p.tuckDepth]]})]:[]}));
  walls.front.localSlits=[[[L*.4,d*.6],[L*.6,d*.6]]];
 }
 return [{tree:r,sign:-1,lift:H,off:[0,0],flip:1}];
}
function basket(s,t){
 const p=valuesOf(s),{L,W,H}=s,{r}=tray(s,'basket',true),out=[{tree:r,sign:-1,lift:H,off:[0,0],flip:1}],dh=H+p.dividerRise;
 const handle=root('basket-spine',L,dh,{label:'中央提梁',role:'design',localHoles:[{cx:L/2,cy:dh-p.dividerRise/2,r:p.gripDiameter/2}],localSlits:[[[L/3,0],[L/3,p.dividerHeight/2]],[[2*L/3,0],[2*L/3,p.dividerHeight/2]]],kids:[node('basket-spine-double','far',dh,{label:'提梁对折补强',angle:180,localHoles:[{cx:L/2,cy:p.dividerRise/2,r:p.gripDiameter/2}],localSlits:[[[L/3,dh],[L/3,dh-p.dividerHeight/2]],[[2*L/3,dh],[2*L/3,dh-p.dividerHeight/2]]],sheetOffset:t})]});
 out.push({tree:handle,sign:1,off:[0,0],stand:true,pose:{x:0,z:-W/2,y:t}});
 for(let i=1;i<=2;i++){const d=root(`basket-divider-${i}`,W,p.dividerHeight,{label:'横向分瓶隔片',role:'structural',outline:[[0,0],[W,0],[W,p.dividerHeight],[W/2+t,p.dividerHeight],[W/2+t,p.dividerHeight/2],[W/2-t,p.dividerHeight/2],[W/2-t,p.dividerHeight],[0,p.dividerHeight]]});out.push({tree:d,sign:1,off:[0,0],stand:true,pose:{x:L*i/3,y:t,z:0,ry:Math.PI/2}});}
 return out;
}
function bottleWrap(s,t){
 const p=valuesOf(s),{L,W,H}=s,r=root('bottle-top',L,W,{label:'六位瓶颈定位顶板',localHoles:[]});for(let i=0;i<3;i++)for(let j=0;j<2;j++)r.localHoles.push({cx:L*(i+.5)/3,cy:W*(j+.5)/2,r:p.neckDiameter/2});
 for(const edge of ['near','far']){const side=node(`bottle-${edge}-side`,edge,H,{label:'包裹侧壁',role:'design'}),dep=(W+p.bottomOverlap)/2,base=node(`bottle-${edge}-bottom`,'far',dep,{label:edge==='far'?'受锁底翼':'带舌底翼',sheetOffset:edge==='far'?-t:0,localSlits:[]});
  for(const cx of [L/3,2*L/3])if(edge==='far')base.localSlits.push([[cx-8,dep-p.bottomOverlap+p.lockTabDepth],[cx+8,dep-p.bottomOverlap+p.lockTabDepth]]);else base.localSlits.push([[cx-8,dep-p.lockTabDepth],[cx-8,dep-2],[cx+8,dep-2],[cx+8,dep-p.lockTabDepth]]);
  side.kids.push(base);r.kids.push(side);
 }
 return [{tree:r,sign:-1,lift:H,off:[0,0]}];
}
function triangular(s,t){
 const p=valuesOf(s),{L,W,H}=s,a=Math.atan2(W,L/2)*180/Math.PI,sl=Math.hypot(W,L/2),r=root('prism-base-wall',L,H,{label:'三棱筒底主面'});
 const left=node('prism-left','xmin',sl,{label:'三棱筒左斜面',role:'design',angle:180-a}),right=node('prism-right','xmax',sl,{label:'三棱筒右斜面',role:'design',angle:180-a});right.kids.push(glueNode('prism-seam','far',s.glue,H));right.kids[0].angle=2*a;r.kids.push(left,right);
 for(const edge of ['near','far']){const k=p.endLip,tri=node(`prism-${edge}-end`,edge,W,{label:'三角端盖及折边',outline:[[0,0],[L,0],[L/2+k,W-k],[L/2,W],[0,0]],localCreases:[[[L,0],[L/2,W]]],phase:.65,duration:.2});r.kids.push(tri);for(const [i,w] of [left,right].entries())w.kids.push(node(`prism-${edge}-dust-${i}`,edge==='far'?(i===0?'xmax':'xmin'):(i===0?'xmin':'xmax'),p.dustDepth,{label:'三角端防尘翼',outline:[[0,0],[sl,0],[sl-4,p.dustDepth],[4,p.dustDepth]],sheetOffset:-t,phase:.4,duration:.2}));}
 return [{tree:r,sign:-1,lift:W,off:[0,0],stand:true}];
}
function wedge(s,t){
 const p=valuesOf(s),{L,W,H}=s,r=root('wedge-base',L,W,{label:'楔形底板'}),back=node('wedge-back','far',H,{label:'楔形背墙',role:'design'}),slope=Math.hypot(W,H),a=Math.atan2(H,W)*180/Math.PI;
 back.kids.push(node('wedge-lid','far',slope,{label:'斜面连盖',role:'design',angle:90+a,phase:.6,duration:.25,kids:[node('wedge-tuck','far',p.tuckDepth,{label:'前缘插舌',angle:90-a,len:L*.6,edgeShift:L*.2})]}));r.kids.push(back);
 for(const [id,edge] of [['left','xmin'],['right','xmax']]){const side=node(`wedge-${id}`,edge,H,{label:'楔形三角侧墙',outline:id==='left'?[[0,0],[W,0],[W,H]]:[[0,0],[W,0],[0,H]],localCreases:[],role:'design'});side.kids.push(node(`wedge-${id}-glue`,id==='left'?'xmax':'xmin',p.sideGlue,{label:'楔侧粘耳',role:'glue',sheetOffset:-t}));r.kids.push(side);}
 r.localSlits=[[[L*.2,4],[L*.8,4]]];return [{tree:r,sign:-1,lift:H,off:[0,0],flip:1}];
}
export function layout(s,t=.35){const error=validate(s);if(error)throw new Error(error);if(!Number.isFinite(t)||t<=0||t>1)throw new Error('本家族纸厚须大于 0 且不超过 1 mm');let parts;
 if(['carton-gable-lock','carton-scissor-lock','carton-rosette','carton-buffer-end'].includes(s.tpl))parts=tubeMechanism(s,t);
 else if(s.tpl==='carton-basket-carrier')parts=basket(s,t);else if(s.tpl==='carton-bottle-wrap')parts=bottleWrap(s,t);else if(s.tpl==='carton-triangular-prism')parts=triangular(s,t);else if(s.tpl==='carton-sandwich-wedge')parts=wedge(s,t);else parts=trayMechanism(s,t);
 return panelGraph(parts);
}
export const pieces=(s,t)=>layout(s,t).parts;
export const generate=(ctx,s,t)=>drawPanelGraph(ctx,layout(s,t));
