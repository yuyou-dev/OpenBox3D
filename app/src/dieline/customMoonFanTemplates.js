// 双半圆灰板扇匣：18段弧围分件组胚，直径布铰链翻开180°，六个固定带盖扇形食匣。
import {mm,meta,features,validParams,annotateTree,drawPanels} from './plannedPanelTools.js';
import {MOON_FAN_PROFILE as stock, moonFanDimensionSpec, offsetMoonFanContour} from './moonFanManufacturingProfile.js';
export const entries=[{id:'custom-moon-fan',code:'定制·扇开见月',name:'扇开见月 · 半圆双瓣礼盒',aliases:['半圆折扇月饼礼盒'],useCases:['中秋月饼','高档礼赠'],catalogCollection:'customer-custom',productClass:'rigid-set-up-box',familyId:'book-style',materialSystemIds:['greyboard-wrap'],defaultMatId:'grey20',standardCode:null,manufacturingProcess:'cut-board-assemble-wrap',jointMethods:['glue','wrap'],closureTypes:['diameter-book-hinge','six-fixed-sector-caddies'],constructionPieceCount:106,summary:'闭合半月，翻开满月 · 两半托盘沿直径布铰链翻展 · 六个固定带盖扇形食匣',parameters:{title:'半圆扇匣尺寸 · mm',convention:'outside',dimensions:[mm('L','满月外径','按尺寸口径输入外裱成品直径或原始灰板直径；由直径确定半径',280,400,320),
 mm('H','单半托外深','单侧高度含底板。按成品计时同时计入外底和口沿面纸。',38,55,44)],construction:[]},featureSpecs:[
 {...mm('moonFanDimensionMode','尺寸口径','1 按外裱后的成品尺寸计算灰板，0 按旧工程板芯裁件排图。切换后请核对所有图稿坐标。',0,1,1,1),unit:'0/1'},
 mm('hingeGap','直径布桥净距','平开时两直径墙之间的实际净距；柔性布桥与夹粘补强另核',3,7,4,.5),
 mm('meetingGap','闭合口沿净缝','两半托扣合后口沿之间的总间隙',1,3,2,.5),
 mm('hubRadius','中心留白半径','食匣内侧距圆心的最小半径，留出铰链与手指空间',20,34,24),
 {...mm('wrapFinish','裱纸包边展示','仅预览：1显示连续外裱、内里包口及柔性布桥；0检查灰板接缝',0,1,1,1),unit:'0/1',role:'feature'},{...mm('fanOpen','扇匣展开程度','仅预览：0半圆闭合，100沿直径翻开成满月',0,100,0,5),unit:'%',role:'feature'},{...mm('caddyOpen','小匣盖揭开程度','仅预览：先完全平开主匣，再向上取下六片磁吸盖板',0,100,0,5),unit:'%',role:'feature'}],outputPolicy:{dxf:true,pdfModes:['rgb'],rgbRasterDpi:72,separations:false,ar:false,manualOverrides:false},manufacturingLimit:'原创灰板分件结构草案；18段弧围保留扇骨分面，非一张纸折扇或连续卷管。106片同厚灰板参考开料，3D含0.16mm面纸+0.04mm胶层包覆及0.22mm柔性布桥，均为装配参考，外裱/里纸/布桥未生成独立生产裁版；磁吸件及可卸提带未建模。六小匣底面胶接固定，独立盖磁吸保持力、口沿布桥厚度、包边、装填和提带承重未打样。仅DXF与72dpi RGB评审参考，不开放生产稿/分版。'}];
const entry=entries[0],N=18;
function openingIssue({fanOpen,caddyOpen}) {
  if (caddyOpen>0 && fanOpen<100) return '请先将扇匣完全展开，再揭开小匣盖';
  return '';
}
export function validate(s) {
  const err=validParams(s,entry);
  if(err)return err;
  const v=features(s,entry);
  if(![0,1].includes(v.moonFanDimensionMode))return '尺寸口径只能选择成品或旧板芯';
  if(v.hubRadius>s.L/8)return '中心留白半径不能超过外径的八分之一';
  return openingIssue(v);
}

// 使用上半匣真实轮廓量取外包络。直径两端是多边形转角，不能直接将 L 减两倍面纸厚度。
function measure(board, dims, axisY, t, panelCount) {
  const {boardHingeGapMm,boardMeetingGapMm,boardTopMm,boardFloorMm,coverMm} = dims;
  const wrapped=offsetMoonFanContour(board,coverMm);
  const width=poly=>poly.at(-1)[0]-poly[0][0];
  const boardHalfDepthMm=boardTopMm-boardFloorMm;
  return {
    dimensionMode:Number(dims.finished), diameterMm:width(wrapped),
    halfDepthMm:boardHalfDepthMm+2*coverMm, closedThicknessMm:2*(axisY-boardFloorMm+coverMm),
    openDiameterWithSeamMm:2*Math.max(...wrapped.map(point=>point[1])),
    finishedHingeGapMm:boardHingeGapMm-2*coverMm, finishedMeetingGapMm:boardMeetingGapMm-2*coverMm,
    boardDiameterMm:width(board), boardHalfDepthMm,
    boardClosedThicknessMm:2*(axisY-boardFloorMm),
    boardHingeGapMm, boardMeetingGapMm, hingeAxisY:axisY, boardThicknessMm:t, panelCount
  };
}

// 圆形内容物需避开外弧及两条径向墙。板厚和内裱占用相同的壁面净空。
function sectorCapacity(inner, outer, angle, height, t, lining) {
  const radius = (inner + outer) / 2;
  const distanceToWall = Math.min(outer - radius, radius * Math.sin(angle / 2));
  return {
    radius,
    nominalProductDiameterMm: (distanceToWall - t - lining) * 2,
    nominalProductHeightMm: height - t
  };
}

function buildPanels(s,t,v) {
 const dims=moonFanDimensionSpec(s,v);
 const {coverMm,boardFloorMm:baseY,boardTopMm:D,boardHingeGapMm:hingeGap,boardMeetingGapMm:meetingGap}=dims;
 const R=s.L/2, axisY=D+meetingGap/2;
 const parts=[],pcs=[],bonds=[],caddies=[],shells=[],lids=[];
 let x=0,y=0,row=0;
 const add=(id,w,h,name,role,outline)=>{if(x&&x+w>1000){x=0;y+=row+12;row=0;}const n={...meta(id,role),name,lx:w,ly:h,uv:[x,y,w,h],...(outline?{outline}:{})};x+=w+12;row=Math.max(row,h);parts.push(n);return n;};
 const put=(tree,{x,y,z,ry=0},upper,stand=false,down=false)=>{
   const [u,v] = tree.uv;
   const part = {
     tree, sign:1, lift:0, off:[u,v],
     neutralPose: {x,y,z,ry}, moonFanUpper: upper,
     moonFanLid: !stand && /-caddy-\d+-lid$/.test(tree.panelId),
     pose: {x,y,z,ry,rx:0}, stand
   };
   if (down) part.flip = 1;
   pcs.push(part);
   return tree;
 };
 // 平面多边形采用世界XZ描述；明确外底向下、食匣盖向上，UV不随书式翻转镜像。
 const plate=(id,pts,level,upper,name,role='design',down=false)=>{const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]),a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...zs),d=Math.max(...zs),outline=pts.map(([u,w])=>[u-a,down?w-c:d-w]);return put(add(id,b-a,d-c,name,role,outline),{x:a,y:level-.5,z:down?c:d},upper,false,down);};
 const wall=(id,a,b,h,level,upper,name)=>{const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),ry=Math.atan2(-dz,dx);const node=add(id,len,h,name,'design');node.coverEdge=[a,b];return put(node,{x:a[0]-Math.sin(ry)*(t+.5),y:level,z:a[1]-Math.cos(ry)*(t+.5),ry},upper,true);};
 const edgeOf=(poly,i)=>{const a=poly[i],b=poly[(i+1)%poly.length],turn=k=>{const p=poly[(k+poly.length-1)%poly.length],q=poly[k],r=poly[(k+1)%poly.length],u=[q[0]-p[0],q[1]-p[1]],v=[r[0]-q[0],r[1]-q[1]];return Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1])/Math.hypot(...u)/Math.hypot(...v))));},dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),start=t*Math.tan(turn(i)/2)+stock.wallEndClearanceMm,end=t*Math.tan(turn((i+1)%poly.length)/2)+stock.wallEndClearanceMm;if(start+end>=len-1)throw Error('围板角接避让后宽度不足');return [[a[0]+dx*start/len,a[1]+dz*start/len],[b[0]-dx*end/len,b[1]-dz*end/len]];};
 const boundary=(r,upper,count=N)=>{const side=upper?1:-1,off=side*v.hingeGap/2;return Array.from({length:count+1},(_,i)=>{const a=Math.PI*i/count;return[-r*Math.cos(a),off+side*r*Math.sin(a)];});};
 for (const upper of [true,false]) {
  const side=upper?1:-1, prefix=upper?'upper':'lower';
  const outline=boundary(R,upper);
  if(!upper)outline.reverse();
  const wallPath=dims.finished?offsetMoonFanContour(outline,-coverMm):outline;
  const outer=upper?wallPath:[...wallPath].reverse();
  shells.push({id:prefix,upper,contour:wallPath,floor:baseY,top:D,baseId:`${prefix}-base`,baseDown:true});
  const base=plate(`${prefix}-base`,outer,baseY+t,upper,upper?'外封面 · 半月主视觉':'外背面 · 半月',upper?'hero':'design',true);
  for(let i=0;i<wallPath.length;i++){const [a,b]=edgeOf(wallPath,i),n=wall(`${prefix}-wall-${i}`,a,b,D-baseY-t,baseY+t,upper,`${upper?'上':'下'}半匣 · ${i===N?'直径书脊':'扇骨围板'+(i+1)}`);bonds.push({from:n.panelId,to:base.panelId,type:'edge-to-face',side:'inside',status:'model-proposal'});}
  for(let j=0;j<3;j++){const inset=Math.asin((t+1)/v.hubRadius),start=j*Math.PI/3+inset,end=(j+1)*Math.PI/3-inset,ri=v.hubRadius,ro=R-7-2*t-baseY,off=side*hingeGap/2,point=(r,a)=>[-r*Math.cos(a),off+side*r*Math.sin(a)],poly=[point(ri,start),...Array.from({length:7},(_,k)=>point(ro,start+(end-start)*k/6)),point(ri,end)],id=`${prefix}-caddy-${j+1}`,floor=baseY+t,top=D-3-t;
   const bottom=plate(`${id}-bottom`,poly,floor,upper,`${upper?'上':'下'}${j+1}食匣 · 固定底`,'structural');bonds.push({from:bottom.panelId,to:base.panelId,type:'face-to-face',side:'inside',status:'model-proposal'});
   const contour=upper?poly:[...poly].reverse();shells.push({id,upper,contour,floor,top,baseId:id+'-bottom',baseDown:false});for(let k=0;k<contour.length;k++){const n=wall(`${id}-wall-${k}`,...edgeOf(contour,k),top-floor-t,floor+t,upper,`${j+1}食匣 · 围板${k+1}`);bonds.push({from:n.panelId,to:bottom.panelId,type:'edge-to-face',side:'inside',status:'model-proposal'});}
   // 托盘口沿与盖板内侧各有一层包纸。先建闭盖基准，升降量由当前预览姿态给出。
   const level = top + 2 * coverMm;
   const title = (upper ? '上' : '下') + (j + 1) + '食匣 · 可揭磁吸盖';
   const {panelId: lidPanelId} = plate(id + '-lid', poly, level, upper, title);
   lids.push({id: lidPanelId, upper, contour, neutralLevel: level, level});
   const {radius, ...size} = sectorCapacity(ri, ro, end - start, top - floor, t, coverMm);
   const [cx, cz] = point(radius, (start + end) / 2);
   caddies.push({id, lidPanelId, center: [cx, floor, cz], ...size});
  }
 }
 for(const p of parts)annotateTree(p);

 const anchor=stock.freeAnchorBelowRimMm+coverMm+stock.clothMm/2+stock.clothGlueMm;
 const finishing={
   ...stock,enabled:true,coverMm,axisY,alpha:0,t,R,shells,lids,hingeGap,meetingGap,
   freeBridgeLengthMm:Math.hypot(hingeGap,meetingGap)+stock.bridgeSlackMm+2*anchor
 };
 pcs[0].moonFanFinishing=finishing;
 const dimensions=measure(shells[0].contour,dims,axisY,t,parts.length);
 const dimensionConvention=dims.finished?'成品尺寸含裱纸，板芯按轮廓内退，布铰链及口沿另留包纸厚度。':'旧工程按板芯排图，成品大小另计包纸。切换口径会改变裁片和图稿位置。';
 const manufacturing={dimensionConvention,productionRelease:false,softHinge:'独立直切灰板+有松量柔性布桥；口沿外置轴不默认45°或V槽。跨缝段按sqrt(g²+c²)+0.6mm留量，另计固定锚点至口沿过渡段；纸布胶厚度为起样假设',edgeTreatment:'周向墙端方切退让=t*tan(转角/2)+0.15mm；10°弧围与95°端角分别计算，不是灰板斜切',covering:'0.16mm外裱/内里+0.04mm胶；0.22mm布桥。3D实体层参考，不是可直接生产的裱纸裁版',closures:'弧沿磁吸定位；每片食匣盖独立磁吸，磁件未建模',carrier:'闭合后环抱底部的可卸提带，开启前取下；附件未建模',fixedCaddies:true};
 return {parts,pcs,bonds,caddies,finishing,features:v,dimensions,manufacturing};
}

// 编译结果由尺寸、板厚和结构参数确定。调用方在副本上叠加开合姿态。
function seal(value) {
  if(value && typeof value==='object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(seal);
  }
  return value;
}
let recent;
export function compileMoonFan(s,t=2) {
  const problem=validate(s);
  if(problem)throw Error(problem);
  if(t<1 || t>3 || !Number.isFinite(t))throw Error('扇匣草案支持1–3mm灰板');
  const neutral={...features(s,entry),fanOpen:100,caddyOpen:0,wrapFinish:1};
  const signature=JSON.stringify([s.L,s.H,t,neutral]);
  if(recent?.signature!==signature)recent={signature,model:seal(buildPanels(s,t,neutral))};
  return recent.model;
}

// 从平放姿态直接求本帧，往返翻折不累计浮点误差。可动盖板随自己的半匣一起旋转。
export function applyMoonFanPose(pieces,{fanOpen=0,caddyOpen=0,wrapFinish=1}={}) {
  const finish=pieces?.[0]?.moonFanFinishing;
  if(!finish)return;
  const issue=openingIssue({fanOpen,caddyOpen});
  if(issue)throw Error(issue);
  const lift=caddyOpen*.45, angle=-Math.PI*(1-fanOpen/100);
  const axis=finish.axisY, cos=Math.cos(angle), sin=Math.sin(angle);
  finish.enabled=wrapFinish!==0;
  finish.alpha=angle;
  // 同一组盖板位移也用于包纸，始终从闭盖高度出发。
  finish.lids.forEach(lid => { lid.level = lift + lid.neutralLevel; });
  for (const piece of pieces) {
    const {x,y,z,ry}=piece.neutralPose;
    const level=piece.moonFanLid?y+lift:y;
    const dy=level-axis;
    piece.pose=piece.moonFanUpper
      ? {x,y:axis+dy*cos-z*sin,z:dy*sin+z*cos,ry,rx:angle}
      : {x,y:level,z,ry,rx:0};
  }
}

export function layout(s,t=2) {
  const result=structuredClone(compileMoonFan(s,t));
  result.features=features(s,entry);
  applyMoonFanPose(result.pcs,result.features);
  return result;
}
export function pieces(s,t) {
  const pcs=layout(s,t).pcs;
  // 仅调整折合后的外墙取样，内部食匣按打开后的方向阅读。旧开料与装配基准不变。
  for (const {tree} of pcs) if (tree.panelId.startsWith('upper-wall-')) tree.uvFrame={rotation:180,flip:''};
  return pcs;
}
export const generate=(c,s,t)=>drawPanels(c,compileMoonFan(s,t).parts);
