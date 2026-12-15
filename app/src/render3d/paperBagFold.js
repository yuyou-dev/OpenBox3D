// 袋身按连续纵折角成型；翻口/附件随后装配，袋底仍为明确的成型近似。
import {bagPerimeterPoint,refineBagCreaseGeometry,bagFoldingProfile,bagFoldingPoint} from './paperBagCreases.js';
import {throughHoleRopePath} from './ropePath.js';
export function assembledBagPoint(b,n,x,y,z,t=0){
 if(n.bagZone==='overlay')return assembledBagPoint(b,{...n,bagZone:'body',lx:b.L},n.attachX+x,n.attachY+y,z+t+n.clearance,t);
 if(n.bagZone==='closure'){const body={...n,bagZone:'body'},p=assembledBagPoint(b,body,x,0,0,t),d=n.ly-y;return[p[0],b.H-Math.max(0,d-b.W)+(d<=b.W?z:0),p[2]+Math.min(d,b.W)*Math.sqrt(1-.16**2)+(d>b.W?z:0)];}
 if(n.bagZone==='patch'){
  const gap=b.handleConnection==='pasted-twisted'?b.p.ropeDiameter:t;
  return assembledBagPoint(b,{...n,bagZone:'body',lx:b.L},n.attachX+x,n.attachY+y,z-gap-3*t-.35,t);
 }
 const i=n.bagColumn,seam=n.bagZone==='seam',localX=seam?b.W/2-n.lx+x:x;
 const point=bagPerimeterPoint(b,i,localX,seam?0:t),{nx,nz}=point;
 let X=point.X,Z=point.Z,Y=b.H-y;
 if(n.bagZone==='turn'){Y=b.H-b.F+y;X-=nx*(t+.08);Z-=nz*(t+.08);z=-z;}
 if(n.bagZone==='bottom'){
  if(b.bottomStrategy&&b.bottomStrategy!=='square'){const f=y/n.ly;return[X,(b.bottomStrategy==='point'?(1-f)*b.p.pointRise:f*b.F1)+z,Z*(1-f)];}
  Y=(i===0?0:i===3?t:2*t)+z;
  // 斜折底区的装配近似：周边向内收拢至底面，长面叠糊；不生成独立假底板。
  const f=Math.min(1,y/b.F1);X=X*(1-f*.15);Z=Z*(1-f*1.35);return [X,Y,Z];
 }
 // 糊口的折口/底糊余量收进装配体，不把上、下余量误显示成向外悬垂的长耳。
 // 该胶接辅助面的轴向收拢是装配示意，不代表加固折口或底糊的真实运动轨迹。
 if(n.bagZone==='seam'){Y=Math.max(0,Math.min(b.H,b.H+b.F-y));X-=nx*(t+.12);Z-=nz*(t+.12);}
 return [X+nx*z,Y+(b.bottomStrategy==='point'?b.p.pointRise:0),Z+nz*z];
}
const phase=(k,a,z)=>Math.max(0,Math.min(1,(k-a)/(z-a)));
export function paperBagPointAt(b,n,x,y,z,t,k,profile){
 if(n.bagZone==='overlay')return overlayPointAt(b,n,x,y,z,t,k);
 const e=phase(k,0,.72),a=phase(k,.72,1),p=profile||bagFoldingProfile(b,t,e),theta=e*Math.PI/2,si=Math.sin(theta),co=Math.cos(theta);
 let q=y,rad=z,point;
 if(n.bagZone==='patch'){
  const columnStart=b.G+b.cols.slice(0,n.bagColumn).reduce((v,w)=>v+w,0),localX=x+(n.uv[0]-columnStart)*(1-a)+n.attachX*a;
  point=bagFoldingPoint(p,n.bagColumn,localX);q=y+(n.uv[1]-b.F)*(1-a)+n.attachY*a;
  rad-=a*((b.handleConnection==='pasted-twisted'?b.p.ropeDiameter:t)+3*t+.35);
 }else if(n.bagZone==='seam'){
  // 纵糊缝是实际游离边，不把最后一侧焊回正面；辅助纸面随首边转入内侧。
  const end=bagPerimeterPoint(b,5,b.W/2,0),dir=Math.atan2(end.nx*-1,end.nz)*e,dx=Math.cos(dir),dz=Math.sin(dir);
  point={X:p.points[0][0]+(x-n.lx)*dx,Z:p.points[0][1]+(x-n.lx)*dz,nx:-dz,nz:dx};
  q=(y-b.F)*(1-a)+Math.max(0,Math.min(b.H,y-b.F))*a;rad-=a*(t+.12);
 }else{
  point=bagFoldingPoint(p,n.bagColumn,x);
  if(n.bagZone==='turn'){
   const d=b.F-y,angle=a*Math.PI;q=-d*Math.cos(angle)-z*Math.sin(angle);rad=-d*Math.sin(angle)+z*Math.cos(angle)-a*(t+.08);
  }else if(n.bagZone==='closure'){
   const d=n.ly-y,first=Math.min(d,b.W),tail=Math.max(0,d-b.W),angle=a*Math.PI/2,tailAngle=a*Math.PI,slope=1-a*(1-Math.sqrt(1-.16**2)),normalAngle=d<=b.W?angle:tailAngle;
   q=-first*Math.cos(angle)-tail*Math.cos(tailAngle)-z*Math.sin(normalAngle);
   rad=-first*Math.sin(angle)*slope-tail*Math.sin(tailAngle)+z*Math.cos(normalAngle);
   // 旧长翻盖以袋背中央法向跨口，保留其端态；不将两角圆弧法向误当新增盖侧褶。
   point={...point,nx:point.nx*(1-a),nz:point.nz*(1-a)-a};
  }else if(n.bagZone==='bottom')q=b.H+y;
 }
 const X=point.X+point.nx*rad,R=point.Z+point.nz*rad;
 let result=[X,e*b.H-q*si+R*co+.5+(b.bottomStrategy==='point'?e*b.p.pointRise:0),(1-e)*(b.F-b.height/2)+q*co+R*si];
 // 仅底糊区域保留旧非刚性近似；袋身已完成成型后才压合，不缩小袋身面片。
 if(n.bagZone==='bottom'&&a>0){const target=assembledBagPoint(b,n,x,y,z,t);result=result.map((v,i)=>v+(target[i]+(i===1?.5:0)-v)*a);}
 return result;
}
// 饰片在袋身成型后刚性移入；保持实际裁件尺寸，不让它继承侧褶弯曲。
export function overlayPointAt(b,n,x,y,z,t,k){
 const a=phase(k,.72,1),angle=a*Math.PI/2,yaw=n.bagColumn===3?a*Math.PI:0;
 const target=assembledBagPoint(b,n,n.lx/2,n.ly/2,0,t),flat=[n.uv[0]+n.lx/2-b.width/2,.5,n.uv[1]+n.ly/2-b.height/2];
 const center=flat.map((v,i)=>v+(target[i]+(i===1?.5:0)-v)*a),dx=x-n.lx/2,dy=y-n.ly/2;
 const Y=-Math.sin(angle)*dy+Math.cos(angle)*z,Z=Math.cos(angle)*dy+Math.sin(angle)*z;
 return [center[0]+dx*Math.cos(yaw)+Z*Math.sin(yaw),center[1]+Y,center[2]-dx*Math.sin(yaw)+Z*Math.cos(yaw)];
}
export function buildPaperBag(folder,root,pc){
 const T=folder.T,b=pc.bag,g=new T.Group();pc.pivot=g;pc.pg=g;pc._bagMeshes=[];root.add(g);
 for(const n of b.panels){
  // panelMesh 的 local y 朝上；刀版相对 y 朝下，转换仅一次，UV 与真孔共用同一矩形。
  let mesh;if(n.bagZone==='closure'){
   const split=n.ly-b.W,levels=[0,...(split>0&&split<n.ly?[split]:[]),n.ly],positions=[],uvs=[],indices=[];for(const z of[0,folder._t])for(const y of levels)for(const x of[0,n.lx]){positions.push(x,y,z);uvs.push((n.uv[0]+x-folder.sbb[0])/(folder.sbb[2]-folder.sbb[0]),1-(n.uv[1]+n.ly-y-folder.sbb[1])/(folder.sbb[3]-folder.sbb[1]));}const N=levels.length*2;for(let i=0;i<levels.length-1;i++){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2,N+a,N+a+2,N+a+1,N+a+1,N+a+2,N+a+3);}const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geo.setIndex(indices);geo.computeVertexNormals();mesh=new T.Mesh(geo,[folder.faceMat,folder.coreMat]);
   mesh.geometry.addGroup(0,mesh.geometry.index.count,0);
  }else if(n.holes?.some(h=>h.slotWidth)){
   const shape=new T.Shape([new T.Vector2(0,0),new T.Vector2(n.lx,0),new T.Vector2(n.lx,n.ly),new T.Vector2(0,n.ly)]);
   for(const h of n.holes){const r=h.slotHeight/2,dx=(h.slotWidth-h.slotHeight)/2,cy=n.ly-h.cy,path=new T.Path();path.absarc(h.cx+dx,cy,r,-Math.PI/2,Math.PI/2,false);path.absarc(h.cx-dx,cy,r,Math.PI/2,3*Math.PI/2,false);path.closePath();shape.holes.push(path);}
   const geo=new T.ExtrudeGeometry(shape,{depth:folder._t,bevelEnabled:false,curveSegments:32}),uv=geo.attributes.uv,pos=geo.attributes.position;for(let i=0;i<pos.count;i++)uv.setXY(i,(n.uv[0]+pos.getX(i)-folder.sbb[0])/(folder.sbb[2]-folder.sbb[0]),1-(n.uv[1]+n.ly-pos.getY(i)-folder.sbb[1])/(folder.sbb[3]-folder.sbb[1]));mesh=new T.Mesh(geo,[folder.faceMat,folder.coreMat]);
  }else mesh=folder.panelMesh('rect',n.lx,n.ly,0,'',n.uv,{...n,outline:n.outline?.map(q=>[q[0],n.ly-q[1]])});
  if(n.bagZone==='overlay')mesh.geometry.scale(1,1,n.thickness/folder._t);
  mesh.geometry=refineBagCreaseGeometry(T,mesh.geometry,b,n,folder._t);
  mesh.userData.panel={panelId:n.panelId,role:n.role,surface:n.surface,up:n.up};
  // 开窗内袋由影棚的局部高精度阴影支持；其他袋与翻口仍保持原接收策略。
  g.add(mesh);
  pc._bagMeshes.push({mesh,n,base:Float32Array.from(mesh.geometry.attributes.position.array)});
 }
 pc._bagRopes=[];pc._bagBands=[];
 for(const band of b.bands||[]){const closure=b.panels.find(n=>n.bagZone==='closure'),n={...closure,lx:band.w,ly:band.h,uv:[band.x,band.y,band.w,band.h],bandOffsetX:band.x-closure.uv[0],bandOffsetY:band.y-closure.uv[1],closure},geometry=new T.PlaneGeometry(band.w,band.h,1,8);geometry.translate(band.w/2,band.h/2,-.15);const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color:band.kind==='tear-strip'?'#b68d53':'#efe3aa',side:T.DoubleSide,roughness:.8}));mesh.userData.accessory='rope-preview';mesh.userData.bandKind=band.kind;g.add(mesh);pc._bagBands.push({mesh,n,base:Float32Array.from(geometry.attributes.position.array)});}
 for(const n of b.panels.filter(n=>n.bagZone==='body'&&n.holes.length&&b.handleConnection==='through-hole')){
  const [a,c]=n.holes.map(h=>assembledBagPoint(b,n,h.cx,h.cy,folder._t)),out=n.bagColumn===0?1:-1;
  const outerOffset=Math.max(0,...b.panels.filter(p=>p.bagZone==='overlay'&&p.bagColumn===n.bagColumn).map(p=>p.thickness+p.clearance));
  // 穿孔端与袋片统一离地 +.5；只移动局部入孔段，裁接保留原上部曲线。
  const {curve,tubularSegments}=throughHoleRopePath(T,{a,c,lift:b.H+b.p.ropeRise,diameter:b.p.ropeDiameter,out,outerOffset,entryOffsetY:.5});
  const rope=new T.Mesh(new T.TubeGeometry(curve,tubularSegments,b.p.ropeDiameter/2,24,false),new T.MeshStandardMaterial({color:'#8a6744',roughness:.95}));rope.userData.accessory='rope-preview';rope.castShadow=true;g.add(rope);pc._bagRopes.push(rope);
 }
 if(['pasted-flat','pasted-twisted'].includes(b.handleConnection))buildPastedHandles(folder,pc,g);
}
// 提手连接策略只负责附件：袋身、侧褶、底糊与补强片均由共同布局驱动。
// 未建立扭绳/多折纸带的下料及机加工模型，因此附件不伪造为生产刀线。
function buildPastedHandles(folder,pc,g){
 const T=folder.T,b=pc.bag,p=b.p;
 for(const n of b.panels.filter(n=>n.bagZone==='body'&&[0,3].includes(n.bagColumn))){
  const out=n.bagColumn===0?1:-1,pitch=p.handlePitch,diameter=b.handleConnection==='pasted-twisted'?p.ropeDiameter:folder._t;
  // 提手需位于内折袋口的两层纸内侧；补强片随后覆盖提手腿，不能只躲开袋身外层。
  const a=assembledBagPoint(b,n,(b.L-pitch)/2,p.handleAttachInset+p.patchHeight*.8,0,folder._t),c=assembledBagPoint(b,n,(b.L+pitch)/2,p.handleAttachInset+p.patchHeight*.8,0,folder._t),z=a[2]-out*(diameter/2+2*folder._t+.2);
  a[1]+=.5;c[1]+=.5; // 与 applyPaperBag 的统一离地偏移保持一致。
  const mat=new T.MeshStandardMaterial({color:b.handleConnection==='pasted-twisted'?'#967449':'#b59a6a',roughness:.96,side:T.DoubleSide});
  const add=geometry=>{const mesh=new T.Mesh(geometry,mat);mesh.castShadow=true;mesh.userData.accessory='rope-preview';mesh.userData.handleConnection=b.handleConnection;mesh.userData.assemblyOnly=true;mesh.userData.attachPanelId=n.panelId;g.add(mesh);pc._bagRopes.push(mesh);};
  if(b.handleConnection==='pasted-twisted'){
   const apex=b.H+.5+p.handleRise-p.ropeDiameter/2,curve=new T.CurvePath(),A=new T.Vector3(a[0],a[1],z),C=new T.Vector3(c[0],c[1],z),M=new T.Vector3(0,apex,z);
   curve.add(new T.CubicBezierCurve3(A,new T.Vector3(a[0],apex,z),new T.Vector3(a[0],apex,z),M));curve.add(new T.CubicBezierCurve3(M,new T.Vector3(c[0],apex,z),new T.Vector3(c[0],apex,z),C));
   const turns=Math.max(8,Math.round(curve.getLength()/(p.ropeDiameter*3))),rad=p.ropeDiameter/4;
   for(const phase of [0,Math.PI]){const strand=new T.Curve();strand.getPoint=(u,target=new T.Vector3())=>{const q=curve.getPoint(u),tangent=curve.getTangent(u),angle=u*turns*Math.PI*2+phase;return target.set(q.x-tangent.y*rad*Math.cos(angle),q.y+tangent.x*rad*Math.cos(angle),q.z+rad*Math.sin(angle));};add(new T.TubeGeometry(strand,Math.max(160,turns*10),rad,6,false));}
  }else{
   // 平面折带轮廓：内外轮廓共同定义恒宽腿和横梁，避免圆管冒充扁纸带。
   // 后袋面的制造局部 x 与世界 x 反向；必须归一化左右顺序，防止凹 U 轮廓自交跨洞。
   const w=p.handleBandWidth/2,top=b.H+.5+p.handleRise,left=Math.min(a[0],c[0]),right=Math.max(a[0],c[0]),bottom=a[1],shape=new T.Shape();
   const pts=[[left-w,bottom],[left-w,top-w],[left,top],[right,top],[right+w,top-w],[right+w,bottom],[right-w,bottom],[right-w,top-2*w],[left+w,top-2*w],[left+w,bottom]];
   shape.moveTo(...pts[0]);for(const q of pts.slice(1))shape.lineTo(...q);shape.closePath();
   const geometry=new T.ExtrudeGeometry(shape,{depth:folder._t,bevelEnabled:false,steps:1});geometry.translate(0,0,z-folder._t/2);add(geometry);
  }
 }
}
// Face vertices in a column share a derivative. The grouping depends only
// on the unfolded mesh, so resolve it once, independent of the fold angle.
function normalSources(base,signs){
 const columns=new Map(),sources=new Uint32Array(signs.length);
 for(let i=0;i<signs.length;i++)if(signs[i]){
  const key=base[i*3]+':'+base[i*3+2]+':'+signs[i];
  if(!columns.has(key))columns.set(key,i);
  sources[i]=columns.get(key);
 }
 return sources;
}
export function applyPaperBag(folder,pc,k){
 const b=pc.bag,e=Math.max(0,Math.min(1,k)),profile=bagFoldingProfile(b,folder._t,phase(e,0,.72));
 for(const part of [...pc._bagMeshes,...(pc._bagBands||[])]){const {mesh,n,base}=part,pos=mesh.geometry.attributes.position;for(let i=0;i<pos.count;i++){
  const x=base[i*3],y=n.ly-base[i*3+1],z=base[i*3+2],p=n.closure?paperBagPointAt(b,n.closure,x+n.bandOffsetX,y+n.bandOffsetY,z,folder._t,e,profile):paperBagPointAt(b,n,x,y,z,folder._t,e,profile);
  pos.setXYZ(i,p[0],p[1],p[2]);
 }pos.needsUpdate=true;mesh.geometry.computeVertexNormals();
  // 两个面板在共折边仍可有独立 UV 顶点，但必须共位置、共曲面法线；不平滑真实纸芯切边。
  const signs=mesh.geometry.userData.bagSurfaceSigns;
  if(signs&&['body','turn'].includes(n.bagZone)){
   const normals=mesh.geometry.attributes.normal,step=.001,y=n.ly/2;
   const sources=part.normalSources??=normalSources(base,signs);
   const dx=new folder.T.Vector3(),dy=new folder.T.Vector3();
   for(let i=0;i<pos.count;i++)if(signs[i]){
    if(sources[i]!==i){normals.copyAt(i,normals,sources[i]);continue;}
    const x=base[i*3],z=base[i*3+2];
    const a=paperBagPointAt(b,n,x-step,y,z,folder._t,e,profile),c=paperBagPointAt(b,n,x+step,y,z,folder._t,e,profile);
    const v=paperBagPointAt(b,n,x,y-step,z,folder._t,e,profile),w=paperBagPointAt(b,n,x,y+step,z,folder._t,e,profile);
    dx.set(c[0]-a[0],c[1]-a[1],c[2]-a[2]);
    dy.set(w[0]-v[0],w[1]-v[1],w[2]-v[2]).cross(dx).normalize().multiplyScalar(signs[i]);
    normals.setXYZ(i,dy.x,dy.y,dy.z);
   }normals.needsUpdate=true;
  }
  mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();}
 for(const rope of pc._bagRopes)rope.visible=e>.97;
}
