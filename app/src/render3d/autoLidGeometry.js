// 管式彩盒上下盖的局部细分与零宽短切。只生成预览网格，不改权威刀模轮廓。
// 纸面按格裁剪，压痕共享位置；短切两侧保留独立顶点和纸芯断面，绝不挖出虚构槽宽。
export function buildAutoLidGeometry(T,spec,len,out,t) {
  const detail=spec.autoLidDetail,{kind,a,b,returnDepth,halfWidth,backHalfWidth}=detail,eps=1e-8;
  let outline=kind==='lid'?[[0,0],[len,0],[len,out],[0,out]]:spec.outline.map(p=>p.slice());
  outline=outline.filter((p,i)=>!i||Math.hypot(p[0]-outline[i-1][0],p[1]-outline[i-1][1])>eps);
  if(Math.hypot(outline[0][0]-outline.at(-1)[0],outline[0][1]-outline.at(-1)[1])<eps)outline.pop();
  const signedArea=points=>points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-p[1]*q[0];},0)/2;
  if(signedArea(outline)<0)outline.reverse();
  const knots=(values,max)=>[...new Set(values.filter(v=>v>=-eps&&v<=max+eps).map(v=>+Math.min(max,Math.max(0,v)).toFixed(9)))].sort((x,y)=>x-y);
  const steps=width=>Array.from({length:9},(_,i)=>width*i/8);
  const xs=knots([0,len,a,b,...steps(backHalfWidth),...steps(halfWidth).map(x=>a+x),...steps(halfWidth).map(x=>b-x),...outline.map(p=>p[0])],len);
  const ys=knots([0,out,out-returnDepth,...steps(detail.rearWidth||halfWidth),...steps(halfWidth),...steps(halfWidth).map(y=>out-y),...outline.map(p=>p[1])],out);
  const position=[],normal=[],uv=[],zones=[];
  const vertex=(p,z,n,zone)=>{position.push(p[0],p[1],z);normal.push(...n);uv.push(0,0);zones.push(zone);};
  const zoneOf=x=>x>a+eps&&x<b-eps?1:0;
  const clip=(poly,axis,value,greater)=>{
    const result=[];
    for(let i=0;i<poly.length;i++){
      const p=poly[i],q=poly[(i+1)%poly.length],pi=greater?p[axis]>=value-eps:p[axis]<=value+eps,qi=greater?q[axis]>=value-eps:q[axis]<=value+eps;
      if(pi)result.push(p);
      if(pi!==qi){const k=(value-p[axis])/(q[axis]-p[axis]),r=[p[0]+(q[0]-p[0])*k,p[1]+(q[1]-p[1])*k];r[axis]=value;result.push(r);}
    }
    return result.filter((p,i)=>!i||Math.hypot(p[0]-result[i-1][0],p[1]-result[i-1][1])>eps);
  };
  for(let xi=0;xi<xs.length-1;xi++)for(let yi=0;yi<ys.length-1;yi++){
    const x0=xs[xi],x1=xs[xi+1],y0=ys[yi],y1=ys[yi+1];
    let poly=clip(clip(clip(clip(outline,0,x0,true),0,x1,false),1,y0,true),1,y1,false);
    if(poly.length<3||Math.abs(signedArea(poly))<eps)continue;
    if(Math.hypot(poly[0][0]-poly.at(-1)[0],poly[0][1]-poly.at(-1)[1])<eps)poly.pop();
    const zone=zoneOf((x0+x1)/2),triangles=T.ShapeUtils.triangulateShape(poly.map(p=>new T.Vector2(...p)),[]);
    for(const tri of triangles){
      const points=tri.map(i=>poly[i]);
      if(signedArea(points)<0)points.reverse();
      for(const p of points)vertex(p,t,[0,0,1],zone);
      for(const p of points.slice().reverse())vertex(p,0,[0,0,-1],zone);
    }
  }
  const faceCount=position.length/3;
  const cap=(p,q,zone)=>{
    const dx=q[0]-p[0],dy=q[1]-p[1],distance=Math.hypot(dx,dy);
    if(distance<eps)return;
    const n=[dy/distance,-dx/distance,0];
    for(const [v,z]of [[p,0],[q,0],[q,t],[p,0],[q,t],[p,t]])vertex(v,z,n,zone);
  };
  const split=(p,q)=>{
    const values=[0,1],dx=q[0]-p[0],dy=q[1]-p[1];
    if(Math.abs(dx)>eps)for(const x of xs){const u=(x-p[0])/dx;if(u>eps&&u<1-eps)values.push(u);}
    if(Math.abs(dy)>eps)for(const y of ys){const u=(y-p[1])/dy;if(u>eps&&u<1-eps)values.push(u);}
    return [...new Set(values.map(u=>+u.toFixed(12)))].sort((x,y)=>x-y).map(u=>[p[0]+dx*u,p[1]+dy*u]);
  };
  for(let i=0;i<outline.length;i++){
    const points=split(outline[i],outline[(i+1)%outline.length]);
    for(let j=0;j<points.length-1;j++){
      const p=points[j],q=points[j+1],x=(p[0]+q[0])/2,near=Math.abs(p[1])<eps&&Math.abs(q[1])<eps,far=Math.abs(p[1]-out)<eps&&Math.abs(q[1]-out)<eps;
      if(kind==='lid'&&near)continue;
      if((kind==='lid'?far:near)&&x>=a-eps&&x<=b+eps)continue;
      // 外轮廓法向右侧朝外，以内侧微偏点决定区域，避免恰落分区线时混入另一片。
      const distance=Math.hypot(q[0]-p[0],q[1]-p[1]),insideX=x-(q[1]-p[1])/distance*1e-6;
      cap(p,q,zoneOf(insideX));
    }
  }
  if(kind==='lid'&&returnDepth>0&&a>0){
    for(const [x,leftZone,rightZone]of [[a,0,1],[b,1,0]]){
      const points=split([x,out-returnDepth],[x,out]);
      for(let i=0;i<points.length-1;i++){cap(points[i],points[i+1],leftZone);cap(points[i+1],points[i],rightZone);}
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('lidZone',new T.Float32BufferAttribute(zones,1));
  geometry.addGroup(0,faceCount,0);geometry.addGroup(faceCount,position.length/3-faceCount,1);
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  return geometry;
}
