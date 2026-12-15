// 纸袋纵向折边的预览曲面：从源面板两侧各借一条窄带，不新增裁件或改刀版/UV。
// 当前是有限宽圆弧近似，不是材料中性层/压溃补偿；袋底仍沿用已有装配近似。
const cache=new WeakMap();
export function bagCreaseProfile(b,t){
 const hit=cache.get(b);if(hit?.t===t)return hit;
 const d=b.W*.08,z=Math.sqrt((b.W/2)**2-d*d),points=[[-b.L/2,z],[b.L/2,z],[b.L/2-d,0],[b.L/2,-z],[-b.L/2,-z],[-b.L/2+d,0],[-b.L/2,z]];
 const lengths=points.slice(0,6).map((p,i)=>Math.hypot(points[i+1][0]-p[0],points[i+1][1]-p[1]));
 const directions=points.slice(0,6).map((p,i)=>[(points[i+1][0]-p[0])/lengths[i],(points[i+1][1]-p[1])/lengths[i]]),joints=new Map();
 // 仅 0→1→…→5 的五条共折边；末端→正面为真实纵向胶接缝，不焊成圆角。
 for(let i=1;i<6&&t>0;i++){
  const a=directions[i-1],c=directions[i],angle=Math.atan2(a[0]*c[1]-a[1]*c[0],a[0]*c[0]+a[1]*c[1]);
  const half=Math.min(Math.max(1,4*t),Math.min(lengths[i-1],lengths[i])*.2),radius=half/Math.tan(Math.abs(angle)/2),sign=Math.sign(angle),q=points[i];
  const start=[q[0]-a[0]*half,q[1]-a[1]*half],center=[start[0]-a[1]*radius*sign,start[1]+a[0]*radius*sign];
  joints.set(i,{half,radius,angle,start,center,a});
 }
 const result={t,points,lengths,directions,joints};cache.set(b,result);return result;
}
export function bagPerimeterPoint(b,column,x,t){
 const p=bagCreaseProfile(b,t),length=p.lengths[column],start=p.joints.get(column),end=p.joints.get(column+1);
 let joint,u;
 if(start&&x<start.half){joint=start;u=.5+x/(2*start.half);}
 else if(end&&x>length-end.half){joint=end;u=(x-length+end.half)/(2*end.half);}
 if(joint){
  const a=joint.angle*u,c=Math.cos(a),s=Math.sin(a),dx=joint.start[0]-joint.center[0],dz=joint.start[1]-joint.center[1],tx=joint.a[0]*c-joint.a[1]*s,tz=joint.a[0]*s+joint.a[1]*c;
  return {X:joint.center[0]+dx*c-dz*s,Z:joint.center[1]+dx*s+dz*c,nx:-tz,nz:tx};
 }
 const q=p.points[column],v=p.directions[column];return {X:q[0]+v[0]*x,Z:q[1]+v[1]*x,nx:-v[1],nz:v[0]};
}

// 用纵折角而非两端坐标插值展开截面；每片直段长度保持不变。
// 圆弧沿用成品窄带补偿，仍是显示近似，不声称纸张等弧长/压溃模型。
export function bagFoldingProfile(b,t,k){
 const closed=bagCreaseProfile(b,t),angles=[0];
 for(let i=1;i<6;i++){const a=closed.directions[i-1],c=closed.directions[i];angles.push(angles[i-1]+Math.atan2(a[0]*c[1]-a[1]*c[0],a[0]*c[0]+a[1]*c[1]));}
 const points=[[(b.G-b.width/2)*(1-k)-b.L/2*k,closed.points[0][1]*k]],directions=angles.map(a=>[Math.cos(a*k),Math.sin(a*k)]),joints=new Map();
 for(let i=0;i<6;i++)points.push([points[i][0]+directions[i][0]*closed.lengths[i],points[i][1]+directions[i][1]*closed.lengths[i]]);
 if(k>1e-8)for(const [i,j]of closed.joints){const angle=j.angle*k,half=j.half,radius=half/Math.tan(Math.abs(angle)/2),a=directions[i-1],q=points[i],sign=Math.sign(angle),start=[q[0]-a[0]*half,q[1]-a[1]*half];joints.set(i,{half,radius,angle,start,center:[start[0]-a[1]*radius*sign,start[1]+a[0]*radius*sign],a});}
 return {points,directions,joints,lengths:closed.lengths};
}
export function bagFoldingPoint(profile,column,x){
 const p=profile,length=p.lengths[column],start=p.joints.get(column),end=p.joints.get(column+1);let joint,u;
 if(start&&x<start.half){joint=start;u=.5+x/(2*start.half);}else if(end&&x>length-end.half){joint=end;u=(x-length+end.half)/(2*end.half);}
 if(joint){const a=joint.angle*u,c=Math.cos(a),s=Math.sin(a),dx=joint.start[0]-joint.center[0],dz=joint.start[1]-joint.center[1],tx=joint.a[0]*c-joint.a[1]*s,tz=joint.a[0]*s+joint.a[1]*c;return {X:joint.center[0]+dx*c-dz*s,Z:joint.center[1]+dx*s+dz*c,nx:-tz,nz:tx};}
 const q=p.points[column],v=p.directions[column];return {X:q[0]+v[0]*x,Z:q[1]+v[1]*x,nx:-v[1],nz:v[0]};
}

// 在窄带内切分现有三角形，保留真孔、UV、内外纸面、压纹细分和材质组。
// 无孔板和带孔板走同一路径，不重造一份纸袋轮廓。
export function refineBagCreaseGeometry(T,geometry,b,n,t){
 if(!['body','turn','bottom','closure'].includes(n.bagZone)||t<=0)return geometry;
 const profile=bagCreaseProfile(b,t),left=profile.joints.get(n.bagColumn),right=profile.joints.get(n.bagColumn+1),cuts=[];
 if(left)for(let i=1;i<=6;i++)cuts.push(left.half*i/6);
 if(right)for(let i=0;i<6;i++)cuts.push(n.lx-right.half+right.half*i/6);
 if(!cuts.length)return geometry;
 const pos=geometry.attributes.position,uv=geometry.attributes.uv,normal=geometry.attributes.normal,index=geometry.index,positions=[],uvs=[],signs=[],groups=[];
 const vertex=i=>[pos.getX(i),pos.getY(i),pos.getZ(i),uv.getX(i),uv.getY(i)];
 const mix=(a,c,f)=>a.map((v,i)=>v+(c[i]-v)*f);
 const clip=(poly,x,lower)=>{const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],c=poly[(i+1)%poly.length],inside=lower?a[0]<=x:a[0]>=x,next=lower?c[0]<=x:c[0]>=x;if(inside)out.push(a);if(inside!==next)out.push(mix(a,c,(x-a[0])/(c[0]-a[0])));}return out;};
 for(const group of geometry.groups.length?geometry.groups:[{start:0,count:index?index.count:pos.count,materialIndex:0}]){
  const first=positions.length/3;
  for(let i=group.start;i<group.start+group.count;i+=3){
   const ids=[0,1,2].map(j=>index?index.getX(i+j):i+j),triangle=ids.map(vertex),xs=triangle.map(v=>v[0]);
   // 底部各纸层已有错位近似，保留其真实边封边；只去掉袋身/翻口的内部纵折封边。
   if(['body','turn'].includes(n.bagZone)&&((left&&xs.every(x=>Math.abs(x)<1e-5))||(right&&xs.every(x=>Math.abs(x-n.lx)<1e-5))))continue;
   let polygons=[triangle];
   for(const x of cuts)if(Math.min(...xs)<x-1e-6&&Math.max(...xs)>x+1e-6)polygons=polygons.flatMap(poly=>{
    const px=poly.map(v=>v[0]);return Math.min(...px)<x-1e-6&&Math.max(...px)>x+1e-6?[clip(poly,x,true),clip(poly,x,false)]:[poly];
   });
   const faceSign=ids.every(id=>normal.getZ(id)>.99)?1:ids.every(id=>normal.getZ(id)<-.99)?-1:0;
   for(const poly of polygons)for(let j=1;j<poly.length-1;j++){
    const tri=[poly[0],poly[j],poly[j+1]],a=new T.Vector3(...tri[1].slice(0,3)).sub(new T.Vector3(...tri[0].slice(0,3))),c=new T.Vector3(...tri[2].slice(0,3)).sub(new T.Vector3(...tri[0].slice(0,3)));
    if(a.cross(c).lengthSq()<1e-18)continue;
    for(const v of tri){positions.push(...v.slice(0,3));uvs.push(...v.slice(3));signs.push(faceSign);}
   }
  }
  const count=positions.length/3-first;if(count)groups.push({start:first,count,materialIndex:group.materialIndex});
 }
 const result=new T.BufferGeometry();result.setAttribute('position',new T.Float32BufferAttribute(positions,3));result.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));for(const g of groups)result.addGroup(g.start,g.count,g.materialIndex);result.computeVertexNormals();result.userData.bagSurfaceSigns=signs;geometry.dispose();return result;
}
