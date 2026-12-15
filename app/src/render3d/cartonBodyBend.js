// 管式彩盒箱身的三条明确纵向压痕。仅改变预览网格，不改变刀模、折叠树或制造碰撞代理。
// 两片各让出半条带，共用同一个圆心和厚度层；不是在封闭切边上叠一根圆管。
// 固定退让宽度是视觉近似，尚非保持中性层长度的压溃/回弹求解。
import {splitCreaseMesh} from './creaseMesh.js';
export function bindCartonBodyBends(parts, t) {
  for (const pc of parts) {
    const front=pc.tree, left=front.kids.find(n=>n.edge==='xmin'), right=front.kids.find(n=>n.edge==='xmax');
    const back=right.kids.find(n=>n.edge==='far');
    const join=(parent,child,edge,parentDepth,childDepth)=>{
      const halfWidth=Math.min(1.5*t,parentDepth/8,childDepth/8);
      parent.bodyBendEdges={...parent.bodyBendEdges,[edge]:halfWidth};
      child.bodyBendEdges={...child.bodyBendEdges,near:halfWidth};
      child.bodyCrease={halfWidth,edge};
    };
    join(front,left,'xmin',front.lx,left.out);
    join(front,right,'xmax',front.lx,right.out);
    join(right,back,'far',right.out,back.out);
  }
}

// 具有相同四面管身的目录家族：同时核对稳定面板角色、树关系和三条源压痕。
// 不遍历任意相邻灰板，不把第四角的胶缝登记为连续折边。
export function bindVerifiedTubeBodyBends(parts,t,segs){
  const covers=(x,y,h)=>{
    const ranges=[];for(const seg of segs)if(seg.t==='crease')for(let i=1;i<seg.pts.length;i++){
      const a=seg.pts[i-1],b=seg.pts[i];if(Math.abs(a[0]-x)<1e-5&&Math.abs(b[0]-x)<1e-5)ranges.push([Math.min(a[1],b[1]),Math.max(a[1],b[1])]);
    }
    let end=y;for(const [a,b]of ranges.sort((a,b)=>a[0]-b[0]))if(a<=end+1e-5)end=Math.max(end,b);return end>=y+h-1e-5;
  };
  for(const pc of parts){
    if(pc.kind)continue;
    const front=pc.tree,left=front.kids?.find(n=>n.edge==='xmin'&&n.panelId==='side-left'),right=front.kids?.find(n=>n.edge==='xmax'&&n.panelId==='side-right'),back=right?.kids?.find(n=>n.edge==='far'&&n.panelId==='back');
    if(front.panelId!=='front'||!left||!right||!back||front.bodyBendEdges)continue;
    const [x,y,w,h]=front.uv,near=(a,b)=>Math.abs(a-b)<1e-5;
    if(!near(left.uv[0]+left.uv[2],x)||!near(x+w,right.uv[0])||!near(right.uv[0]+right.uv[2],back.uv[0]))continue;
    if(![left,right,back].every(n=>near(n.uv[1],y)&&near(n.uv[3],h)))continue;
    if(![x,x+w,back.uv[0]].every(x=>covers(x,y,h)))continue;
    bindCartonBodyBends([pc],t);
  }
}

// 有孔面保持原凹轮廓与孔壁，只细分真实纵折带并删除该连接的重复纸芯封口。
export function cartonBodyCutoutGeometry(T,geo,len,out,edges){
  const planes=[];for(let k=0;k<=8;k++){if(edges.xmin)planes.push([0,edges.xmin*k/8]);if(edges.xmax)planes.push([0,len-edges.xmax*k/8]);if(edges.near)planes.push([1,edges.near*k/8]);if(edges.far)planes.push([1,out-edges.far*k/8]);}
  return splitCreaseMesh(T,geo,planes,tri=>tri.every(v=>Math.abs(v.normal[2])<.1)&&(edges.xmin&&tri.every(v=>Math.abs(v.position[0])<1e-5)||edges.xmax&&tri.every(v=>Math.abs(v.position[0]-len)<1e-5)||edges.near&&tri.every(v=>Math.abs(v.position[1])<1e-5)||edges.far&&tri.every(v=>Math.abs(v.position[1]-out)<1e-5)));
}

// 非均匀细分只集中在折边带；有压纹时保留原来的面内采样密度。
export function cartonBodyGeometry(T,len,out,t,edges,seg,segY,steps=8) {
  const knots=(length,low,high,n)=>{
    const values=Array.from({length:n+1},(_,i)=>length*i/n);
    for(let i=0;i<=steps;i++){if(low)values.push(low*i/steps);if(high)values.push(length-high*i/steps);}
    return [...new Set(values.map(v=>+v.toFixed(9)))].sort((a,b)=>a-b);
  };
  const xs=knots(len,edges.xmin,edges.xmax,seg),ys=knots(out,edges.near,edges.far,segY);
  const geo=new T.BoxGeometry(len,out,t,xs.length-1,ys.length-1,1);geo.translate(len/2,out/2,t/2);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++)p.setXY(i,xs[Math.round(p.getX(i)/len*(xs.length-1))],ys[Math.round(p.getY(i)/out*(ys.length-1))]);
  removeBoxCaps(geo,edges);
  return geo;
}

export function removeBoxCaps(geo,edges) {
  const index=[],groups=[],skip=[edges.xmax,edges.xmin,edges.far,edges.near];
  for(const [i,g] of geo.groups.entries()){
    // 保留六组的原始次序，boxUV 仍按 px/nx/py/ny/pz/nz 分配纸面材质。
    const start=index.length;if(!skip[i])for(let j=g.start;j<g.start+g.count;j++)index.push(geo.index.getX(j));
    groups.push({start,count:index.length-start,materialIndex:g.materialIndex});
  }
  geo.setIndex(index);geo.clearGroups();for(const g of groups)geo.addGroup(g.start,g.count,g.materialIndex);
}

export function prepareCartonBodyBends(T,nodes,t) {
  const meshes=new Map(),joins=[];
  const remember=mesh=>{
    if(!meshes.has(mesh))meshes.set(mesh,{mesh,base:Float32Array.from(mesh.geometry.attributes.position.array),normals:Float32Array.from(mesh.geometry.attributes.normal.array),bands:[]});
    return meshes.get(mesh);
  };
  for(const n of nodes){
    if(!n.spec.bodyCrease)continue;
    const {halfWidth:h}=n.spec.bodyCrease,f=n.frame;
    const join={node:n,halfWidth:h,parent:n.parentMesh,child:n.mesh};joins.push(join);
    for(const [mesh,parent]of [[n.parentMesh,true],[n.mesh,false]]){
      const record=remember(mesh),samples=[],c=Math.cos(f.rz),s=Math.sin(f.rz);
      for(let i=0;i<record.base.length/3;i++){
        const x=record.base[3*i],y=record.base[3*i+1],z=record.base[3*i+2];
        const u=parent?-s*(x-f.px)+c*(y-f.py):y;
        if(parent?(u < -h-1e-5 || u > 1e-5):(u < -1e-5 || u > h+1e-5))continue;
        const axis=parent?c*(x-f.px)+s*(y-f.py):x;
        samples.push({i,axis,q:Math.max(0,Math.min(1,(u+h)/(2*h))),z,face:record.normals[3*i+2]});
      }
      record.bands.push({join,parent,samples,c,s,f});
    }
  }
  return {meshes:[...meshes.values()],joins,t};
}

export function applyCartonBodyBends(bends) {
  if(!bends)return;
  for(const record of bends.meshes){
    const geo=record.mesh.geometry,p=geo.attributes.position,n=geo.attributes.normal;
    p.array.set(record.base);n.array.set(record.normals);
    for(const band of record.bands){
      const {join,parent,samples,c,s,f}=band,h=join.halfWidth,theta=join.node.fg.rotation.x;
      const ct=Math.cos(theta),st=Math.sin(theta),flat=Math.abs(theta)<1e-5;
      const cz=flat?0:h/Math.tan(theta/2);
      for(const {i,axis,q,z,face}of samples){
        // 外侧压痕为浅凹，不把折线染成一条黑色印刷线；内层不作同量凹陷。
        const d=z>bends.t/2?bends.t*.06:0,relief=d*Math.sin(Math.PI*q)**2;
        const dz=-d*Math.PI*Math.sin(2*Math.PI*q),a=theta*q,sa=Math.sin(a),ca=Math.cos(a),v=z-relief-cz;
        const y=flat?-h+2*h*q:-h-v*sa,zz=flat?z-relief:z-relief-v*2*Math.sin(a/2)**2;
        if(parent)p.setXYZ(i,f.px+c*axis-s*y,f.py+s*axis+c*y,zz);
        else p.setXYZ(i,axis,ct*y+st*zz,-st*y+ct*zz);
        if(Math.abs(face)>.9){
          const dy=flat?2*h:-dz*sa-v*theta*ca,dzz=flat?dz:dz*ca-v*theta*sa;
          const length=Math.hypot(dy,dzz),ny=-dzz/length*Math.sign(face),nz=dy/length*Math.sign(face);
          if(parent)n.setXYZ(i,-s*ny,c*ny,nz);
          else n.setXYZ(i,0,ct*ny+st*nz,-st*ny+ct*nz);
        }
      }
    }
    p.needsUpdate=true;n.needsUpdate=true;geo.computeBoundingBox();geo.computeBoundingSphere();
  }
}
