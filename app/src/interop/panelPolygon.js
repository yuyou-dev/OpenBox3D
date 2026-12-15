// 面板的单一简单外环：内部三角片只供渲染/面积相交，不生成结构边。
import {ShapeUtils,Vector2} from 'three';
const fail=(label,message)=>{throw new Error('面板互通校验：'+label+' '+message);};
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
export const panelArea=pts=>pts.reduce((sum,p,i)=>sum+cross(pts[0],p,pts[(i+1)%pts.length]),0)/2;
const onSegment=(a,b,p)=>Math.abs(cross(a,b,p))<=1e-6&&p[0]>=Math.min(a[0],b[0])-1e-6&&p[0]<=Math.max(a[0],b[0])+1e-6&&p[1]>=Math.min(a[1],b[1])-1e-6&&p[1]<=Math.max(a[1],b[1])+1e-6;
function intersects(a,b,c,d){
  const abC=cross(a,b,c),abD=cross(a,b,d),cdA=cross(c,d,a),cdB=cross(c,d,b);
  return ((abC>0&&abD<0||abC<0&&abD>0)&&(cdA>0&&cdB<0||cdA<0&&cdB>0))||onSegment(a,b,c)||onSegment(a,b,d)||onSegment(c,d,a)||onSegment(c,d,b);
}

export function triangulatePanelContour(pts,label='面片'){
  if(!Array.isArray(pts)||pts.length<3||pts.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v))))fail(label,'轮廓坐标无效。');
  for(let i=0;i<pts.length;i++){
    const a=pts[i],b=pts[(i+1)%pts.length],c=pts[(i+2)%pts.length];
    if(Math.hypot(b[0]-a[0],b[1]-a[1])<.2)fail(label,'含小于 0.2 mm 的边。');
    if(Math.abs(cross(a,b,c))<=1e-6)fail(label,'含共线冗余点或退化折返边。');
    for(let j=i+1;j<pts.length;j++){
      if(j===i+1||i===0&&j===pts.length-1)continue;
      if(intersects(a,b,pts[j],pts[(j+1)%pts.length]))fail(label,'轮廓自交、重复触点或边重叠。');
    }
  }
  const area=panelArea(pts);
  if(Math.abs(area)<5e-5)fail(label,'面积退化。');
  const triangles=ShapeUtils.triangulateShape(pts.map(p=>new Vector2(...p)),[]);
  let triangleArea=0;
  for(const triangle of triangles){
    const signed=cross(...triangle.map(i=>pts[i]))/2;
    if(Math.abs(signed)<=1e-8)fail(label,'三角化产生退化面。');
    triangleArea+=Math.abs(signed);
    // Earcut 的输出朝向不作为面板朝向；沿原外环恢复外表面及 UV 手性。
    if(signed*area<0)[triangle[1],triangle[2]]=[triangle[2],triangle[1]];
  }
  if(triangles.length!==pts.length-2||Math.abs(triangleArea-Math.abs(area))>Math.max(1e-5,Math.abs(area)*1e-9))fail(label,'三角化未完整覆盖原轮廓。');
  return triangles;
}

const bounds=pts=>[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))];
function convexOverlap(a,b){
  for(const poly of [a,b])for(let i=0;i<poly.length;i++){
    const p=poly[i],q=poly[(i+1)%poly.length],nx=q[1]-p[1],ny=p[0]-q[0];
    const pa=a.map(v=>v[0]*nx+v[1]*ny),pb=b.map(v=>v[0]*nx+v[1]*ny);
    if(Math.min(Math.max(...pa),Math.max(...pb))-Math.max(Math.min(...pa),Math.min(...pb))<=1e-5*Math.hypot(nx,ny))return false;
  }return true;
}
export function panelContoursOverlap(a,b){
  const aa=bounds(a.pts),bb=bounds(b.pts);
  if(Math.min(aa[2],bb[2])-Math.max(aa[0],bb[0])<=1e-5||Math.min(aa[3],bb[3])-Math.max(aa[1],bb[1])<=1e-5)return false;
  // 凹区留白不是纸面；只对合法三角片使用 SAT，共边/共点的零面积接触允许。
  return a.triangles.some(at=>b.triangles.some(bt=>convexOverlap(at.map(i=>a.pts[i]),bt.map(i=>b.pts[i]))));
}
