// 单张微瓦楞反插计数盒：连体上下插盖，正面折回加强层也是主体的一部分。
import {tubeBody,addEnd,tubePieces} from './cartonTubeFamily.js';
import {mm,flatten,features,validParams,annotateTree,drawPanels} from './plannedPanelTools.js';
import {cameraContour} from './customDiamondSquareTemplates.js';
const outside=(key,label,min,max,value)=>({...mm(key,label,'名义成品外尺寸；压痕回弹、压溃和纸厚公差须打样',min,max,value),role:'outside-dimension'});
export const entries=[{id:'custom-diamond-counter-square-tuck',code:'DCST',name:'方形反插一体计数盒',catalogCollection:'customer-custom',productClass:'corrugated-case',familyId:'tube',materialSystemIds:['corrugated-board'],defaultMatId:'fluteE',standardCode:null,manufacturingProcess:'die-cut-fold',constructionPieceCount:1,jointMethods:['glue'],closureTypes:['reverse-tuck','integral-front-liner'],
 summary:'一张E楞微瓦楞含四墙、侧糊口、反插上下盖及正面折回加强层；正面孔32、内层42，正面朝上放倒拍摄，两端插盖取放。',
 parameters:{title:'一体反插计数盒名义外尺寸 · mm',convention:'outside',dimensions:[outside('L','外长 L',240,420,240),outside('W','外宽 W',240,420,240),outside('H','外高 H',140,350,200)],construction:[mm('glue','侧糊口宽','四面围筒一处真实粘接纸片宽',15,35,24)]},
 featureSpecs:[mm('cameraOpening','正面方孔边长','正面主墙中央圆角孔外接边长，需实拍校准',20,70,32),mm('cameraRelief','内衬孔加大量','正面折回加强层的孔边长比主墙增加的总量，默认内孔42',0,25,10),mm('cameraCornerRadius','正面孔圆角半径','正面主墙圆角半径；内层随避让扩大',1,10,4,.5),mm('tuckDepth','上下插舌深','主盖末端插入对面墙内的长度',12,35,24),mm('dustDepth','防尘翼深','左右四片防尘翼向内折入的深度，保留侧端取放空间',12,70,35),{...mm('openEnd','侧端取放口开启','仅3D预览：放倒拍摄时掀开底端插盖取放，盒身与正面加强层保持成型',0,100,0,5),unit:'%',role:'feature'}],
 outputPolicy:{dxf:true,pdfModes:['rgb'],separations:false,ar:false,manualOverrides:false},manufacturingLimit:'一张E楞1.5 mm反插盒草案；正面内折加强层与主墙同料，正面朝上拍摄、背面作钻石底；名义拍摄深度为W=240 mm。侧糊口是唯一粘接处，上下盖可插入/打开。板厚层序、压溃、插舌摩擦、开合寿命、遮光及手机偏心承载须实样；上32内42孔及镜头偏位未实拍，不宣称计数与生产可用。'}];
const entry=entries[0];
export function validate(s){if(s.tpl!==entry.id)return '';const error=validParams(s,entry);if(error)return error;const v=features(s,entry);if(v.cameraCornerRadius>v.cameraOpening/4)return '方孔圆角半径须不大于上孔边长四分之一';if(v.dustDepth>s.L/2-8)return '左右防尘翼须保留至少16 mm取放间隔';if(v.tuckDepth>=s.H/3)return '插舌深度须小于盒高三分之一';return '';}
export function layout(s,t){const error=validate(s);if(error)throw new Error(error);if(s.tpl!==entry.id)throw new Error('未知一体反插计数盒');if(!(t>=.8&&t<=1.8))throw new Error('本款仅支持0.8–1.8 mm微瓦楞，默认E楞1.5 mm');const v=features(s,entry),b=tubeBody({...s,L:s.L-2*t,W:s.W-2*t,H:s.H-2*t}),fw=b.L,depth=b.W,bh=b.H;
 for(const top of[true,false])for(const column of[0,2])addEnd(b,{column,top,depth:v.dustDepth,kind:'dust',outline:[[0,0],[3,v.dustDepth],[depth-3,v.dustDepth],[depth,0]]});
 const lid=addEnd(b,{column:3,top:true,depth:depth-t,kind:'cover',tongueDepth:v.tuckDepth}),base=addEnd(b,{column:1,top:false,depth,kind:'cover',tongueDepth:v.tuckDepth}),inner=addEnd(b,{column:1,top:true,depth:bh-2*t,kind:'front-liner',angle:180});
 const pcs=tubePieces(b,t),root=pcs[0].tree,nodes=flatten(root),map=new Map(nodes.map(n=>[n.panelId,n]));
 const innerNode=map.get(inner.panelId);innerNode.len=fw-2*t;innerNode.hingeShift=t;innerNode.uv=[inner.x+t,-(bh-2*t),fw-2*t,bh-2*t];innerNode.outline=[[0,0],[fw-2*t,0],[fw-2*t,bh-2*t],[0,bh-2*t]];innerNode.phase=.46;innerNode.duration=.18;innerNode.name='正面180°折回加强层';
 map.get(lid.panelId).name='顶端主插盖';map.get(base.panelId).name='底端主插盖';root.name='正面·拍摄时朝上';
 // 折回层直接围绕纸内表面转180度，与主墙内表面接触；没有独立零件或悬空内盖。
 for(const n of nodes){n.sheetOffset=0;n.name||=n.panelId;}
 // 厚度接头采用成对位移，展开offset相抵；折后侧糊口及插舌进入接收墙内侧。
 for(const id of['tube-glue',`${lid.panelId}-tuck`,`${base.panelId}-tuck`]){const n=map.get(id);n.offsetZ=t;n.sheetOffset=-t;}
 for(const p of b.ends.filter(p=>p.kind==='dust')){const n=map.get(p.panelId),width=depth-4*t;n.len=width;n.hingeShift=2*t;n.uv=[p.x+2*t,p.y,width,p.height];n.outline=[[0,0],[3,v.dustDepth],[width-3,v.dustDepth],[width,0]];n.offsetZ=t;n.sheetOffset=-t;}
 const relief=s.glue+2;for(const p of[lid,base]){const n=map.get(`${p.panelId}-tuck`),width=fw-2*relief;n.len=width;n.hingeShift=relief;n.uv=[p.x+relief,n.uv[1],width,v.tuckDepth];n.outline=[[0,0],[2,v.tuckDepth],[width-2,v.tuckDepth],[width,0]];}
 map.get(base.panelId).angle=90*(1-v.openEnd/100);map.get(`${base.panelId}-tuck`).angle=90*(1-v.openEnd/100);
 root.cutouts=[{id:'front-camera',pts:cameraContour(fw,bh,v.cameraOpening,v.cameraCornerRadius)}];
 innerNode.cutouts=[{id:'front-liner-camera',pts:cameraContour(fw-2*t,bh-2*t,v.cameraOpening+v.cameraRelief,v.cameraCornerRadius+v.cameraRelief/2).map(([x,y])=>[x,y-t])}];
 annotateTree(root);const gluePairs=[{id:'counter-side-seam',from:'tube-glue',to:'back',fromPts:[[2,6],[s.glue-2,6],[s.glue-2,bh-6],[2,bh-6]],toPts:[[fw-s.glue+t+2,6],[fw+t-2,6],[fw+t-2,bh-6],[fw-s.glue+t+2,bh-6]],fromSide:'outside',toSide:'inside',kind:'face-to-face',stage:'board-assembly',label:'围筒唯一侧糊口',status:'model-proposal'}];
 return {parts:nodes,pcs,gluePairs,edgeGluePairs:[],contacts:[],features:v,dimensions:{outer:[s.L,s.W,s.H],bodyCreaseMm:[fw,depth,bh],frontHeightMm:bh,cameraOpeningMm:v.cameraOpening,innerCameraOpeningMm:v.cameraOpening+v.cameraRelief,thicknessMm:t},manufacturing:{folding:'single-sheet-reverse-tuck',productionRelease:false,topRemovable:false,topOpenable:true,frontLinerIntegral:true,shootingFace:'front',shootingDepthMm:s.W,frontOutsideToBackInsideMm:s.W-t,shootingClearDepthMm:s.W-3*t},phoneReference:{nominalBodyMm:[131.5,64.2],cameraInsetAssumptionMm:[16,16],measured:false,footprintTopMm:[fw/2-16,bh/2-16,fw/2-16+131.5,bh/2-16+64.2]}};
}
// 名义几何合同由专项另以真实Folder网格复核；不作为承载或量产认证。
export function geometryCheck(s,t){const d=layout(s,t),[fw,,bh]=d.dimensions.bodyCreaseMm,p=d.phoneReference.footprintTopMm;return {outerMm:d.dimensions.outer,cutPieceCount:d.pcs.length,panelCount:d.parts.length,frontOpeningMm:d.features.cameraOpening,linerOpeningMm:d.features.cameraOpening+d.features.cameraRelief,frontCentreMm:[fw/2,bh/2],frontLaminateMm:2*t,shootingNominalDepthMm:s.W,frontOutsideToBackInsideMm:s.W-t,shootingClearDepthMm:s.W-3*t,phoneBodyInsideFront:p[0]>=0&&p[1]>=0&&p[2]<=fw&&p[3]<=bh,phoneCameraPositionMeasured:false,productionRelease:false};}
export const pieces=(s,t)=>layout(s,t).pcs;
export const gluePairs=(s,t)=>layout(s,t).gluePairs;
export function generate(c,s,t){const parts=layout(s,t).parts;drawPanels({...c,cut:()=>{},crease:()=>{}},parts);const edges=parts.flatMap(n=>n.flatPts.map((a,i)=>[a,n.flatPts[(i+1)%n.flatPts.length]])),points=edges.flat(),lines=new Map();for(const[a,b]of edges){const dx=b[0]-a[0],dy=b[1]-a[1],len2=dx*dx+dy*dy,at=p=>((p[0]-a[0])*dx+(p[1]-a[1])*dy)/len2,split=[...new Map(points.filter(p=>Math.abs((p[0]-a[0])*dy-(p[1]-a[1])*dx)<1e-6&&at(p)>=-1e-6&&at(p)<=1+1e-6).map(p=>[p.map(x=>Math.round(x*1e6)).join(','),p])).values()].sort((p,q)=>at(p)-at(q));for(let i=1;i<split.length;i++){const pts=[split[i-1],split[i]],key=pts.map(p=>p.map(x=>Math.round(x*1e6)).join(',')).sort().join('|');if(lines.has(key))lines.get(key).count++;else lines.set(key,{pts,count:1});}}for(const{pts,count}of lines.values())(count===2?c.crease:c.cut)(pts);}
