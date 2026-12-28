// 心形天地盖：固定48段轮廓的分件灰板装配草案，非连续围板生产展开。
import {mm,meta,features,validParams,annotateTree,drawPanels} from './plannedPanelTools.js';
import {offsetMoonFanContour} from './moonFanManufacturingProfile.js';
export const entries=[{id:'custom-heart-lid-base',code:'定制·心形',name:'心形精装天地盖',catalogCollection:'customer-custom',aliases:['心形礼盒'],useCases:['巧克力','浪漫礼赠'],productClass:'rigid-set-up-box',familyId:'lid-base',materialSystemIds:['greyboard-wrap'],defaultMatId:'grey15',standardCode:null,manufacturingProcess:'cut-board-assemble-wrap',jointMethods:['glue','wrap'],closureTypes:['heart-telescope'],constructionPieceCount:98,summary:'双瓣凹口与尖端心形 · 独立底盖与48段轮廓围板 · 可揭上盖',parameters:{title:'心形底板包络与墙高 · mm',convention:'manufacturing',dimensions:[mm('L','底板最大宽','心形底板横向最大开料宽，非成品净内宽',160,320,210),mm('W','底板总长','心形顶部至尖端开料长度',150,300,190),mm('H','底盒墙高','侧墙灰板开料高度，不含底板和裱纸',35,100,60)],construction:[]},featureSpecs:[mm('lidDepth','盖裙高','上盖独立墙板高度，须小于底墙高',15,45,24),mm('fitGap','单边套合间隙','盖墙内侧相对底墙外侧的法向余量，面纸和胶层另核',.4,2,1,.1),{...mm('lidOpen','揭盖程度','仅3D预览：上盖竖向移开，刀版不变',0,100,0,5),unit:'%',role:'feature'}],outputPolicy:{dxf:true,pdfModes:['rgb'],rgbRasterDpi:72,separations:false,ar:false,manualOverrides:false},manufacturingLimit:'原创心形灰板分件装配草案，48段围板为离散轮廓参考，并非连续弯曲围板或生产裱纸裁版；墙端方切退让、面纸胶层、凹口包角、内衬与盖合公差须核型打样。仅RGB/DXF参考；未建巧克力分格内托，不承诺生产释放。'}];
const entry=entries[0],N=48;
export function validate(s){const err=validParams(s,entry);if(err)return err;const v=features(s,entry);if(v.lidDepth>=s.H-5)return '盖裙须比底墙至少低5mm';if(s.L/s.W<.85||s.L/s.W>1.35)return '心形宽长比须在0.85–1.35之间';return '';}
export function heartContour(L,W){
 const curves=[[[.5,.22],[.68,-.08],[1,.02],[1,.32]],[[1,.32],[1,.57],[.73,.78],[.5,1]],[[.5,1],[.27,.78],[0,.57],[0,.32]],[[0,.32],[0,.02],[.32,-.08],[.5,.22]]];
 const raw=curves.flatMap(points=>Array.from({length:N/4},(_,i)=>{const a=i/(N/4),b=1-a;return[0,1].map(k=>b**3*points[0][k]+3*b*b*a*points[1][k]+3*b*a*a*points[2][k]+a**3*points[3][k]);}));
 const xs=raw.map(p=>p[0]),ys=raw.map(p=>p[1]),x0=Math.min(...xs),y0=Math.min(...ys),dx=Math.max(...xs)-x0,dy=Math.max(...ys)-y0;
 // 顺时针二维轮廓；凹口与尖端保持固定面板身份。
 return raw.map(([x,y])=>[(x-x0)/dx*L,(y-y0)/dy*W]);
}
export function layout(s,t=1.5){
 const err=validate(s);if(err)throw Error(err);if(t<1||t>2)throw Error('心形草案支持1–2mm灰板');const v=features(s,entry),parts=[],pcs=[];let sx=0,sy=0,row=0;
 const add=(id,w,h,name,role,outline,pose,stand=false,flip=false)=>{if(sx&&sx+w>900){sx=0;sy+=row+10;row=0;}const n={...meta(id,role),name,lx:w,ly:h,...(stand?{wrappedEdges:true}:{}),uv:[sx,sy,w,h],...(outline?{outline,uvFrame:{rotation:0,flip:''}}:{})};sx+=w+10;row=Math.max(row,h);annotateTree(n);parts.push(n);pcs.push({tree:n,sign:1,lift:0,off:n.uv.slice(0,2),pose,stand,...(flip?{flip:1}:{})});};
 const base=heartContour(s.L,s.W),lid=offsetMoonFanContour(base,-(2*t+v.fitGap));
 for(const [prefix,P,h,floor,top]of[['base',base,s.H,t,s.H+t],['lid',lid,v.lidDepth,s.H+t-v.lidDepth+v.lidOpen*.9,s.H+t+v.lidOpen*.9]]){
  const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...ys),d=Math.max(...ys),isLid=prefix==='lid';
  add(`${prefix}-plate`,b-a,d-c,isLid?'心形盖面':'心形底板',isLid?'hero':'design',P.map(([x,y])=>[x-a,isLid?y-c:d-y]),{x:a,y:(isLid?top:floor)-.5,z:isLid?-c:-d},false,!isLid);
  for(let i=0;i<N;i++){const p=P[i],q=P[(i+1)%N],dx=q[0]-p[0],dy=q[1]-p[1],length=Math.hypot(dx,dy),ry=Math.atan2(dy,dx);
   // 将墙厚完整置于轮廓外侧；小间隙避免独立板端互穿，实际端接待核。
   const trim=Math.min(.15,length*.08),w=length-2*trim;
   add(`${prefix}-wall-${i}`,w,h,`${isLid?'盖裙':'底围'} ${i+1}`,'design',null,{x:p[0]+dx*trim/length-.5*Math.sin(ry),y:floor,z:-p[1]-dy*trim/length-.5*Math.cos(ry),ry},true);
  }
 }
 // 正面朝 +Z，俯视时凹口向上，尖端朝前。旧工程的板件坐标、刀线与编号不动。
 for (const {tree,pose,stand} of pcs) {
   pose.x=s.L-pose.x;
   pose.z=-s.W-pose.z;
   pose.ry=(pose.ry||0)+Math.PI;
   if (!stand) tree.up='bottom';
 }
 return{parts,pcs,features:v,baseContour:base,lidContour:lid};
}
export const pieces=(s,t)=>layout(s,t).pcs;
export const generate=(c,s,t)=>drawPanels(c,layout(s,t).parts);
