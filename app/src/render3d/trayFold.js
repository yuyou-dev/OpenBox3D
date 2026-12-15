import {removeBoxCaps} from './cartonBodyBend.js';

// 卡纸托盘从内角起折。只让侧壁外皮沿圆弧接到母面，四个折带互不相交。
// 角耳距根边 0.6 mm，过渡止于 0.5 mm 以内。切口端面仍显示纸芯。
export function prepareTrayFolds(walls,t) {
  const caps=new Map(),width=Math.min(.5,t);
  const bends=walls.map(({parentMesh,mesh,fg,spec})=>{
    if(!caps.has(parentMesh))caps.set(parentMesh,{});
    caps.get(parentMesh)[spec.edge]=true;
    const geometry=mesh._bendRect({near:width});
    mesh.geometry.dispose();mesh.geometry=geometry;
    // 右端面沿外侧远点至内侧近点剖分，避免直角时三点共线。
    const ids=geometry.index.array,{start,count}=geometry.groups[0];
    for(let i=start;i<start+count;i+=6){
      ids[i+2]=ids[i+4];ids[i+3]=ids[i];
    }
    const {position:p,normal:n}=geometry.attributes,samples=[];
    for(let i=0;i<p.count;i++){
      if(p.getZ(i)>t/2 && p.getY(i)<width-1e-6)samples.push({i,q:p.getY(i)/width,face:n.getZ(i)>.5});
    }
    return {fg,geometry,samples,width};
  });
  for(const [mesh,edges] of caps)removeBoxCaps(mesh.geometry,edges);
  return bends;
}

export function applyTrayFolds(bends,t) {
  for(const {fg,geometry,samples,width} of bends){
    const angle=-fg.rotation.x,arc=t*angle;
    const {position:p,normal:n}=geometry.attributes;
    for(const {i,q,face} of samples){
      // 用外弧和直段的总弧长分配同一组 UV。接点两端切线分别平行母面与侧墙。
      const d=q*(arc+width)-arc,a=Math.max(0,-d/t),s=Math.sin(a),c=Math.cos(a);
      p.setY(i,Math.max(0,d)-t*s);p.setZ(i,t*c);
      if(face)n.setXYZ(i,0,-s,c);
    }
    p.needsUpdate=n.needsUpdate=true;
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
  }
}
