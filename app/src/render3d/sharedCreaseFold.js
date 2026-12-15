// 公共直线折边预览：权威二维 CREASE 与真实树铰链同时确认；不推断胶接、180° 回折或生产闭合。
// 只选择互不相交的完整折带。交角仍用原网格并明确报告，不能用最近折带择一造成撕裂/翻面。
import {prepareTrayFolds,applyTrayFolds} from './trayFold.js';
import {splitCreaseMesh} from './creaseMesh.js';
const EPS=1e-5;
const cross2=(a,b)=>a[0]*b[1]-a[1]*b[0];
const minus=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const indices=g=>g.index?g.index.array:Array.from({length:g.attributes.position.count},(_,i)=>i);

export function prepareSharedCreases(T,nodes,root,t,sourceSegs=[]){
  root.updateMatrixWorld(true);
  const trayWalls=[],candidates=[],skipped=[],records=new Map(),joins=[],protectedRoots=[];
  // 分层闭合与独立装配仍遵循已校验的原纸层：单独把一个盖做圆带会侵入相邻层。
  // 在没有实际实体碰撞/接收面求解前，不以“只保留原 offset”宣称分层安全。
  const assembled=nodes.some(n=>n.piece?.pose||n.piece?.asm),layeredPieces=new Set(nodes.filter(n=>n.spec.sheetOffset||n.spec.offsetZ||n.parentMesh?._previewSpec?.sheetOffset||n.parentMesh?._previewSpec?.offsetZ).map(n=>n.piece));
  // 未适配连接也有真实父根，不能让另一条弯带移动它而只检查已选接缝。
  // 即使二维映射/大回折暂不支持，完整树根线仍作为不可侵入边界保留。
  for(const node of nodes){
    const {parentMesh:parent,mesh:child,frame:f}=node;if(!parent||!child||!f)continue;
    const c=Math.cos(f.rz),s=Math.sin(f.rz),x=f.px-parent.position.x,y=f.py-parent.position.y;
    protectedRoots.push({node,mesh:parent,box:[Math.min(x,x+c*f.len),Math.min(y,y+s*f.len),Math.max(x,x+c*f.len),Math.max(y,y+s*f.len)]});
    if(child._previewSize)protectedRoots.push({node,mesh:child,box:[0,0,child._previewSize[0],0]});
  }
  const overlap=(a,b)=>a[0]<=b[2]+EPS&&a[2]>=b[0]-EPS&&a[1]<=b[3]+EPS&&a[3]>=b[1]-EPS;
  const skip=(node,reason)=>skipped.push({panelId:node.spec.panelId||null,edge:node.spec.edge,reason});
  for(const node of nodes){
    const parent=node.parentMesh,child=node.mesh,pm=parent?._previewMap,cm=child?._previewMap;
    if(!pm||!cm||node.spec.bodyCrease)continue;
    const pair=[node.spec,parent._previewSpec];
    if(pair.some(face=>face?.autoLidDetail))continue;
    // 一个根边只能交给一个弯曲模型。两端任一面已由箱身纵折驱动便记录交角。
    if(pair.some(face=>face?.bodyBendEdges)) {
      skip(node,'body-bend-intersection-unverified');
      continue;
    }
    // 装配件只接受独立封套和外折托盘。角耳、活动内件和分层盖保留原有偏移。
    const sleeveSpan=node.piece?.tree.assemblySleeveSpan;
    const trayWall=node.spec.trayFold && child._bendRect && node.sign*node.angle===-Math.PI/2;
    if(assembled&&!sleeveSpan&&!trayWall){skip(node,'assembly-envelope-unverified');continue;}
    if(layeredPieces.has(node.piece)){skip(node,'layered-closure-unverified');continue;}
    if(Math.abs(node.angle)<1e-6)continue;
    if(Math.abs(node.angle)>Math.PI*.56){skip(node,'large-return-angle');continue;}
    // 正向 90° 时 h=1.5t 的 Hermite 内层中点导数为零；2t 保留实际内弯半径。
    // 窄片不能硬压成尖点，100° 上限下至少留 1.9t 的半带宽。
    const f=node.frame,c=Math.cos(f.rz),s=Math.sin(f.rz),len=child._previewSize[0];
    // 套筒四边受最短片（含糊舌）共同限制，保证内托上下净空对称。
    const span=sleeveSpan??Math.min(parent._previewSize[Math.abs(s)>.5?0:1],child._previewSize[1]);
    const h=Math.min(2*t,span/8);
    if(Math.abs(f.len-len)>EPS||h<t*1.9){skip(node,'partial-root-or-narrow-panel');continue;}
    // 以实际平展空间为对应关系，二维 UV 的正反方向只用于识别压痕，绝不翻转物理 x。
    const inv=parent.matrixWorld.clone().invert(),childRoot=new T.Vector3(0,0,0).applyMatrix4(child.matrixWorld).applyMatrix4(inv);
    const origin=[f.px-parent.position.x,f.py-parent.position.y],alongDir=new T.Vector3(1,0,0).transformDirection(child.matrixWorld).transformDirection(inv);
    if(Math.hypot(childRoot.x-origin[0],childRoot.y-origin[1])>EPS||alongDir.distanceTo(new T.Vector3(c,s,0))>EPS||Math.abs(childRoot.z)>t*1.2){skip(node,'spatial-frame-mismatch');continue;}
    const p0=pm(...origin),p1=pm(origin[0]+c*len,origin[1]+s*len),delta=minus(p1,p0),length=Math.hypot(...delta),dir=delta.map(v=>v/length),q0=cm(0,0),q1=cm(len,0);
    if(length<EPS){skip(node,'degenerate-source-edge');continue;}
    const off=p=>Math.abs(cross2(minus(p,p0),dir)),project=p=>dot(minus(p,p0),dir);
    if(off(q0)>EPS||off(q1)>EPS||Math.abs(Math.min(project(q0),project(q1)))>EPS||Math.abs(Math.max(project(q0),project(q1))-length)>EPS){skip(node,'source-edge-mismatch');continue;}
    const ranges=[];
    for(const seg of sourceSegs)if(seg.t==='crease')for(let i=1;i<seg.pts.length;i++){
      const a=seg.pts[i-1],b=seg.pts[i];if(off(a)>EPS||off(b)>EPS)continue;
      const from=Math.max(0,Math.min(project(a),project(b))),to=Math.min(length,Math.max(project(a),project(b)));if(to-from>EPS)ranges.push([from,to]);
    }
    ranges.sort((a,b)=>a[0]-b[0]);let covered=0;
    for(const [a,b]of ranges){if(a>covered+EPS)break;covered=Math.max(covered,b);}
    if(covered<length-EPS){skip(node,'partial-or-no-authoritative-crease');continue;}
    // 托盘的四面外折只在侧墙一边卷纸，母面和内角不发生位移。
    if(trayWall){
      if(Math.abs(childRoot.z)>EPS || project(q1)<project(q0)){skip(node,'spatial-frame-mismatch');continue;}
      trayWalls.push(node);continue;
    }
    const join={node,parent,child,f,c,s,origin,len,h,length,sourceReversed:project(q1)<project(q0)};
    join.coordinate=(isParent,x,y)=>isParent?{u:-s*(x-origin[0])+c*(y-origin[1]),along:c*(x-origin[0])+s*(y-origin[1])}:{u:y,along:x};
    join.bands=[[parent,true],[child,false]].map(([mesh,isParent])=>{
      const points=isParent?[[0,0],[len,0],[0,-h],[len,-h]].map(([x,y])=>[origin[0]+c*x-s*y,origin[1]+s*x+c*y]):[[0,0],[len,0],[0,h],[len,h]];
      return {join,mesh,isParent,box:[Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))]};
    });
    if(join.bands.some(b=>protectedRoots.some(p=>p.node!==node&&p.mesh===b.mesh&&overlap(p.box,b.box)))){skip(node,'intersecting-hinge-root');continue;}
    // 真正根边应有整条纸芯封口；缺口根边/轮廓缩进不自动补纸。
    let complete=true;
    for(const band of join.bands){
      const geo=band.mesh.geometry,p=geo.attributes.position,n=geo.attributes.normal,ids=indices(geo);let capArea=0;
      for(let k=0;k<ids.length;k+=3){if(Math.abs(n.getZ(ids[k]))>=.1)continue;const tri=Array.from(ids.slice(k,k+3));if(!tri.every(i=>Math.abs(join.coordinate(band.isParent,p.getX(i),p.getY(i)).u)<EPS&&Math.abs(n.getZ(i))<.1))continue;
        const a=new T.Vector3().fromBufferAttribute(p,tri[0]),b=new T.Vector3().fromBufferAttribute(p,tri[1]),z=new T.Vector3().fromBufferAttribute(p,tri[2]);capArea+=b.sub(a).cross(z.sub(a)).length()/2;
      }
      if(Math.abs(capArea-len*t)>Math.max(EPS,len*t*1e-5))complete=false;
    }
    if(!complete){skip(node,'incomplete-root-cap');continue;}
    candidates.push(join);
  }
  // 长边优先保留箱身；同面相交折带保留原件。排序稳定，不随帧变化。
  candidates.sort((a,b)=>b.len-a.len);
  for(const j of candidates){
    const intersects=j.bands.some(b=>(records.get(b.mesh)?.bands||[]).some(a=>overlap(a.box,b.box)));
    if(intersects){skip(j.node,'intersecting-bend-band');continue;}
    joins.push(j);for(const b of j.bands){if(!records.has(b.mesh))records.set(b.mesh,{mesh:b.mesh,bands:[]});records.get(b.mesh).bands.push(b);}
  }
  for(const r of records.values()){
    const planes=[];
    for(const b of r.bands){const j=b.join,normalAxis=b.isParent&&Math.abs(j.s)>.5?0:1,edge=b.isParent?j.origin[normalAxis]:0,sign=b.isParent?(normalAxis===0?-j.s:j.c):-1;for(let k=0;k<=12;k++)planes.push([normalAxis,edge-sign*j.h*k/12]);}
    // 矩形压纹板直接在弯带插入等密度网格，避免把整版高细分三角形逐个拆散。
    const edges=Object.fromEntries(r.bands.map(b=>[b.isParent?b.join.node.spec.edge:'near',b.join.h]));
    const old=r.mesh.geometry,geo=r.mesh._bendRect?.(edges)??splitCreaseMesh(T,old,planes,tri=>r.bands.some(b=>tri.every(v=>Math.abs(b.join.coordinate(b.isParent,...v.position).u)<EPS&&Math.abs(v.normal[2])<.1)));
    r.mesh.geometry=geo;old.dispose();r.base=Float32Array.from(geo.attributes.position.array);r.normals=Float32Array.from(geo.attributes.normal.array);r.samples=[];
    for(let i=0;i<geo.attributes.position.count;i++){
      const xyz=[r.base[3*i],r.base[3*i+1],r.base[3*i+2]];
      for(const band of r.bands){const q=band.join.coordinate(band.isParent,...xyz);if((band.isParent?q.u>=-band.join.h-EPS&&q.u<=EPS:q.u>=-EPS&&q.u<=band.join.h+EPS)&&q.along>=-EPS&&q.along<=band.join.len+EPS){r.samples.push({i,xyz,...q,band});break;}}
    }
  }
  return {T,t,root,joins,records:[...records.values()],skipped,trayFolds:prepareTrayFolds(trayWalls,t)};
}

export function applySharedCreases(state){
  if(!state)return;
  applyTrayFolds(state.trayFolds,state.t);
  if(!state.joins.length)return;
  const {T,root}=state;root.updateMatrixWorld(true);
  for(const j of state.joins){
    j.pm=j.parent.matrixWorld.clone();j.cm=j.child.matrixWorld.clone();j.pi=j.pm.clone().invert();j.ci=j.cm.clone().invert();
    j.pa=new T.Vector3(j.c,j.s,0).transformDirection(j.pm);j.ca=new T.Vector3(1,0,0).transformDirection(j.cm);
    j.pu=new T.Vector3(-j.s,j.c,0).transformDirection(j.pm);j.cu=new T.Vector3(0,1,0).transformDirection(j.cm);
    j.pz=new T.Vector3(0,0,1).transformDirection(j.pm);j.cz=new T.Vector3(0,0,1).transformDirection(j.cm);
  }
  for(const r of state.records){
    const geo=r.mesh.geometry,p=geo.attributes.position,n=geo.attributes.normal;p.array.set(r.base);n.array.set(r.normals);
    for(const sample of r.samples){
      const {i,xyz,along:x,u,band}=sample,j=band.join,q=Math.max(0,Math.min(1,(u+j.h)/(2*j.h))),q2=q*q,q3=q2*q;
      const A=new T.Vector3(j.origin[0]+j.c*x+j.s*j.h,j.origin[1]+j.s*x-j.c*j.h,xyz[2]).applyMatrix4(j.pm),B=new T.Vector3(x,j.h,xyz[2]).applyMatrix4(j.cm);
      const a=2*q3-3*q2+1,b=-2*q3+3*q2,c=q3-2*q2+q,d=q3-q2;
      const point=A.clone().multiplyScalar(a).addScaledVector(j.pu,2*j.h*c).addScaledVector(B,b).addScaledVector(j.cu,2*j.h*d);
      const trans=A.clone().multiplyScalar((6*q2-6*q)/(2*j.h)).addScaledVector(j.pu,3*q2-4*q+1).addScaledVector(B,(-6*q2+6*q)/(2*j.h)).addScaledVector(j.cu,3*q2-2*q);
      const axis=j.pa.clone().multiplyScalar(a).addScaledVector(j.ca,b),depth=j.pz.clone().multiplyScalar(a).addScaledVector(j.cz,b);
      const nx=r.normals[i*3],ny=r.normals[i*3+1],nz=r.normals[i*3+2],na=band.isParent?j.c*nx+j.s*ny:nx,nu=band.isParent?-j.s*nx+j.c*ny:ny;
      const normal=trans.clone().cross(depth).multiplyScalar(na).addScaledVector(depth.clone().cross(axis),nu).addScaledVector(axis.clone().cross(trans),nz).normalize();
      const inverse=band.isParent?j.pi:j.ci;point.applyMatrix4(inverse);normal.transformDirection(inverse);p.setXYZ(i,point.x,point.y,point.z);n.setXYZ(i,normal.x,normal.y,normal.z);
    }
    p.needsUpdate=true;n.needsUpdate=true;geo.computeBoundingBox();geo.computeBoundingSphere();
  }
}
