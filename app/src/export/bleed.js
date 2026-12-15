// 印刷裁切与预览裁切分开：保留外切边已有的出血图稿，不跨入别的板件。
// 只增加裁切区域，不拉伸图片或自动补造边缘像素。工艺版仍使用原面板。
import { ShapeUtils, Vector2 } from 'three';
import { coveredIntervals } from '../manufacturing/dielineAudit.js';
import { clipPtsOf } from '../design/containers.js';
const edges = poly => poly.map((a, i) => [a, poly[(i + 1) % poly.length]]);
const cross = (a, b, p) => (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
const area = poly => poly.reduce((n,p,i)=>n+cross([0,0],p,poly[(i+1)%poly.length]),0)/2;
const positive = poly => area(poly)<0 ? [...poly].reverse() : poly;
const triangles = poly => ShapeUtils.triangulateShape(poly.map(p=>new Vector2(...p)),[]).map(ids=>positive(ids.map(i=>poly[i])));
function halfPlane(poly,a,b,keepInside) {
  const out=[];
  for(const [p,q] of edges(poly)) {
    const dp=cross(a,b,p),dq=cross(a,b,q),pin=keepInside?dp>=0:dp<=0,qin=keepInside?dq>=0:dq<=0;
    if(pin)out.push(p);
    if(pin!==qin){const u=dp/(dp-dq);out.push([p[0]+u*(q[0]-p[0]),p[1]+u*(q[1]-p[1])]);}
  }
  return out;
}
function subtract(poly,triangle) {
  const out=[];
  for(const [a,b] of edges(triangle)) {
    const outside=halfPlane(poly,a,b,false);
    if(Math.abs(area(outside))>1e-8)out.push(outside);
    poly=halfPlane(poly,a,b,true);
    if(!poly.length)break;
  }
  return out;
}
const bounds = poly => [Math.min(...poly.map(p=>p[0])),Math.min(...poly.map(p=>p[1])),Math.max(...poly.map(p=>p[0])),Math.max(...poly.map(p=>p[1]))];
const overlap = (a,b) => a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];

export function printClipPolygons(g,layer,bleed) {
  const panel=clipPtsOf(g.panels,layer);
  if(!panel)return null;
  if(!(bleed>0))return [positive(panel)];
  const others=g.panels.filter(p=>p.pts!==panel).map(p=>p.pts);
  const shared=others.flatMap(edges), cuts=g.segs.filter(s=>s.t==='cut').flatMap(s=>s.pts.slice(1).map((b,i)=>[s.pts[i],b]));
  const patches=[],sign=Math.sign(area(panel));
  for(const [a,b] of edges(panel)) {
    const {L,out:cut}=coveredIntervals(a,b,cuts), sharedCoverage=coveredIntervals(a,b,shared).out;
    if(L<1e-8)continue;
    const ux=(b[0]-a[0])/L,uy=(b[1]-a[1])/L,nx=sign*uy*bleed,ny=-sign*ux*bleed;
    for(const [start,end] of cut) {
      let from=start;
      for(const [s,e] of [...sharedCoverage,[end,end]]) {
        const to=Math.min(s,end);
        if(to-from>0.05){
          const p=[a[0]+ux*(from-bleed),a[1]+uy*(from-bleed)],q=[a[0]+ux*(to+bleed),a[1]+uy*(to+bleed)];
          patches.push(positive([p,q,[q[0]+nx,q[1]+ny],[p[0]+nx,p[1]+ny]]));
        }
        from=Math.max(from,e);if(from>=end)break;
      }
    }
  }
  // 裁掉邻面、糊口及凹口对侧板件；三角分割支持凹面，不要求整个刀版凸包。
  const blockers=(g.fills || g.panels.map(p=>p.pts)).map(poly=>({box:bounds(poly),triangles:triangles(poly)}));
  const clipped=patches.flatMap(patch=>{
    let pieces=[patch];const box=bounds(patch);
    for(const other of blockers)if(overlap(box,other.box))for(const triangle of other.triangles)pieces=pieces.flatMap(p=>subtract(p,triangle));
    return pieces;
  });
  return [positive(panel),...clipped.map(positive)];
}
