import {panelBoundaryLines} from './panelBoundaryLines.js';
// 局部平面图：按照 Folder 的铰接坐标展开，2D、UV、真实异形轮廓不再各写一份。
export const meta=(panelId,role='structural')=>({panelId,role,surface:'outside',up:'top'});
export const rect=(w,h)=>[[0,0],[w,0],[w,h],[0,h]];
export const node=(panelId,edge,out,extra={})=>({...meta(panelId),edge,out,kids:[],...extra});
export const root=(panelId,lx,ly,extra={})=>({...meta(panelId,'hero'),lx,ly,kids:[],...extra});
const round=n=>Math.round(n*1e8)/1e8;
const transform=(m,p)=>[round(m[0]*p[0]+m[2]*p[1]+m[4]),round(m[1]*p[0]+m[3]*p[1]+m[5])];
const compose=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
const frames=(w,h)=>({far:[1,0,0,1,0,h],near:[-1,0,0,-1,w,0],xmin:[0,1,-1,0,0,0],xmax:[0,-1,1,0,w,h]});
const rotations={far:0,near:180,xmin:90,xmax:270};
export function panelGraph(parts){
 const panels=[];let offset=0;
 for(const pc of parts){
  const local=[];
  function walk(n,w,h,m,rotation){
   if(n.hingeShift)m=compose(m,[1,0,0,1,n.hingeShift,0]);
   const outline=n.outline||rect(w,h),meshFrame=compose(m,[1,0,0,1,n.edgeShift||0,0]),pts=outline.map(p=>transform(meshFrame,p));
   // 使用完整局部矩形的框，保留异形板的真实归一化坐标，不会把三角形拉伸成方形。
   const corners=rect(w,h).map(p=>transform(meshFrame,p)),xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
   n.uv=[Math.min(...xs),Math.min(...ys),Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)];n.uvFrame={rotation,flip:''};
   const holes=(n.localHoles||[]).map((p,i)=>{const [cx,cy]=transform(meshFrame,[p.cx,p.cy]);return {...p,id:`${n.panelId}-hole-${i+1}`,panelId:n.panelId,cx,cy};});
   n.holes=holes.map(p=>({...p,cx:p.cx-n.uv[0],cy:p.cy-n.uv[1]}));
   local.push({node:n,pts,holes,creases:(n.localCreases||[]).map(line=>line.map(p=>transform(meshFrame,p))),slits:(n.localSlits||[]).map(line=>line.map(p=>transform(meshFrame,p)))});
   for(const child of n.kids||[]){const len=child.len??(['xmin','xmax'].includes(child.edge)?h:w);walk(child,len,child.out,compose(m,frames(w,h)[child.edge]),(rotation+rotations[child.edge])%360);}
  }
  walk(pc.tree,pc.tree.lx,pc.tree.ly,[1,0,0,-1,0,0],0);
  const minX=Math.min(...local.flatMap(p=>p.pts.map(q=>q[0]))),maxX=Math.max(...local.flatMap(p=>p.pts.map(q=>q[0]))),minY=Math.min(...local.flatMap(p=>p.pts.map(q=>q[1]))),shift=[offset-minX,-minY];
  for(const p of local){p.node.uv[0]+=shift[0];p.node.uv[1]+=shift[1];for(const pts of [p.pts,...p.creases,...p.slits])for(const q of pts){q[0]+=shift[0];q[1]+=shift[1];}for(const h of p.holes){h.cx+=shift[0];h.cy+=shift[1];}panels.push(p);}
  pc.off=[offset,0];offset+=maxX-minX+24;
 }
 return {parts,panels};
}
// 按实际铰接关系生成共边线型；独立翼片接触时仍裁开。
export function drawPanelGraph(ctx,g){
 const extra=[];
 for(const p of g.panels){const n=p.node;ctx.fill(p.pts);ctx.region(p.pts,meta(n.panelId,n.role));for(const h of p.holes)ctx.hole(h);ctx.label(n.uv[0]+n.uv[2]/2,n.uv[1]+n.uv[3]/2,n.label||n.panelId,2.4);extra.push(...p.creases.map(pts=>({pts,crease:true})),...p.slits.map(pts=>({pts,crease:false})));}
 for(const l of panelBoundaryLines(g.panels))ctx[l.t](l.pts);
 for(const l of extra)(l.crease?ctx.crease:ctx.cut)(l.pts);
 const xs=g.panels.flatMap(p=>p.pts.map(q=>q[0])),ys=g.panels.flatMap(p=>p.pts.map(q=>q[1]));ctx.dimH(Math.min(...xs),Math.max(...xs),Math.max(...ys)+12,`展开 ${ctx.fmt(Math.max(...xs)-Math.min(...xs))}`);ctx.dimV(Math.min(...ys),Math.max(...ys),Math.max(...xs)+10,`展开 ${ctx.fmt(Math.max(...ys)-Math.min(...ys))}`);
}
