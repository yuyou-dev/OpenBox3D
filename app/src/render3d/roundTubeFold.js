// 连续圆筒成型示意：192 段仅为曲面三角化；外贴面矩形卷曲不是螺旋绕管工艺仿真。
const SEGMENTS=192;
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
const atlas=(folder,p,u,v)=>[(p.uv[0]+u*p.uv[2]-folder.sbb[0])/(folder.sbb[2]-folder.sbb[0]),1-(p.uv[1]+v*p.uv[3]-folder.sbb[1])/(folder.sbb[3]-folder.sbb[1])];
function shellGeometry(folder,p){
  const T=folder.T,pos=[],norm=[],uv=[],indices=[],groups=[];
  const surface=(r0,r1,y0,y1,kind,materialIndex)=>{
    const base=pos.length/3,start=indices.length;
    for(let j=0;j<2;j++)for(let i=0;i<=SEGMENTS;i++){
      const u=i/SEGMENTS,a=(p.angularStart||0)+u*Math.PI*2*(p.arcFraction||1),r=j?r1:r0,y=j?y1:y0,co=Math.cos(a),si=Math.sin(a);
      pos.push(r*co,y,r*si);
      norm.push(...(kind==='top'?[0,1,0]:kind==='bottom'?[0,-1,0]:[co*(kind==='inner'?-1:1),0,si*(kind==='inner'?-1:1)]));
      uv.push(...(kind==='outer'?atlas(folder,p,u,1-j):folder.innerUV||[0.0002,0.9998]));
    }
    for(let i=0;i<SEGMENTS;i++){
      const a=base+i,b=a+1,c=a+SEGMENTS+1,d=c+1;
      // +θ 沿周向，+y 沿高度：外表面法线需要 y × θ；环面依据径向方向单独决定。
      const flip=kind==='inner'||kind==='top';
      if(flip)indices.push(a,b,c,b,d,c);else indices.push(a,c,b,b,c,d);
    }
    groups.push({start,count:indices.length-start,materialIndex});
  };
  surface(p.outerRadius,p.outerRadius,0,p.height,'outer',0);
  surface(p.innerRadius,p.innerRadius,0,p.height,'inner',1);
  surface(p.innerRadius,p.outerRadius,p.height,p.height,'top',1);
  surface(p.innerRadius,p.outerRadius,0,0,'bottom',1);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);for(const group of groups)g.addGroup(group.start,group.count,group.materialIndex);return g;
}
function discGeometry(folder,p){
  if(p.holes?.length){
    const T=folder.T,shape=new T.Shape(),faceSign=p.face==='top'?1:-1;shape.absarc(0,0,p.radius,0,Math.PI*2,false);
    // 顶面二维 +y 对应闭合圆盘 +z；Extrude 绕 X 转正会翻转 y，建孔时须同源反向。
    for(const h of p.holes){const q=new T.Path();
      if(h.pts){q.moveTo(h.pts[0][0]-p.radius,-faceSign*(h.pts[0][1]-p.radius));for(const v of h.pts.slice(1))q.lineTo(v[0]-p.radius,-faceSign*(v[1]-p.radius));q.closePath();}
      else q.absarc(h.cx-p.radius,-faceSign*(h.cy-p.radius),h.r,0,Math.PI*2,true);
      shape.holes.push(q);
    }
    const g=new T.ExtrudeGeometry(shape,{depth:p.height,bevelEnabled:false,curveSegments:48});g.rotateX(-Math.PI/2);
    const uv=g.attributes.uv,pos=g.attributes.position,norm=g.attributes.normal;g.clearGroups();
    // Extrude 默认将上下盖面合并为同一材质组；按真实法线拆开，内面与孔壁都保持纸芯。
    for(let i=0;i<pos.count;i+=3){const visible=norm.getY(i)*faceSign>.5,materialIndex=visible?0:1,last=g.groups.at(-1);
      if(last?.materialIndex===materialIndex)last.count+=3;else g.addGroup(i,3,materialIndex);
      for(let j=i;j<i+3;j++)uv.setXY(j,...(visible?atlas(folder,p,.5+pos.getX(j)/(2*p.radius),.5+faceSign*pos.getZ(j)/(2*p.radius)):folder.innerUV||[.0002,.9998]));
    }
    uv.needsUpdate=true;return g;
  }
  const T=folder.T,g=new T.CylinderGeometry(p.radius,p.radius,p.height,SEGMENTS,1,false),uv=g.attributes.uv,pos=g.attributes.position;
  g.translate(0,p.height/2,0);
  // CylinderGeometry 的 torso / top / bottom 分组；只有朝外圆面使用圆盘图稿。
  for(const group of g.groups){
    const visible=(p.face==='top'?group.materialIndex===1:group.materialIndex===2);group.materialIndex=visible?0:1;
    for(let k=group.start;k<group.start+group.count;k++){
      const i=g.index.getX(k);uv.setXY(i,...(visible?atlas(folder,p,.5+pos.getX(i)/(2*p.radius),.5+(p.face==='top'?1:-1)*pos.getZ(i)/(2*p.radius)):folder.innerUV||[.0002,.9998]));
    }
  }
  uv.needsUpdate=true;return g;
}
function prepareRoll(folder,mesh,p){
  const T=folder.T,g=mesh.geometry,pos=g.attributes.position,norm=g.attributes.normal;
  pos.setUsage(T.DynamicDrawUsage);norm.setUsage(T.DynamicDrawUsage);
  // 闭合端精确恢复原始缓冲，避免累计形变、接缝误差及闭合外观回归。
  mesh._tubeRoll={closedPosition:pos.array.slice(),closedNormal:norm.array.slice(),last:-1};
  const edge=new T.BufferGeometry();edge.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(24),3).setUsage(T.DynamicDrawUsage));edge.setAttribute('normal',new T.Float32BufferAttribute(new Float32Array(24),3).setUsage(T.DynamicDrawUsage));edge.setAttribute('uv',new T.Float32BufferAttribute(Array.from({length:8},()=>folder.innerUV||[.0002,.9998]).flat(),2));edge.setIndex([0,1,2,1,3,2,4,6,5,5,6,7]);
  const seam=new T.Mesh(edge,folder.coreMat);seam.castShadow=true;seam.receiveShadow=true;seam.userData.roundTubeRollEdge=true;mesh.add(seam);mesh._tubeRoll.seam=seam;
}
function rollShell(mesh,p,q){
  const g=mesh.geometry,r=mesh._tubeRoll;if(r.last===q)return;r.last=q;
  const pos=g.attributes.position,norm=g.attributes.normal,R=p.outerRadius;
  r.seam.visible=q<1||Boolean(p.arcFraction);
  if(q===1){pos.array.set(r.closedPosition);norm.array.set(r.closedNormal);}
  else for(let surface=0;surface<4;surface++)for(let j=0;j<2;j++)for(let i=0;i<=SEGMENTS;i++){
    const index=(surface*2+j)*(SEGMENTS+1)+i,angle=q*((p.angularStart||0)+i/SEGMENTS*Math.PI*2*(p.arcFraction||1)-Math.PI),co=Math.cos(angle),si=Math.sin(angle),inset=surface===0?0:surface===1?R-p.innerRadius:j?0:R-p.innerRadius;
    // 稳定的半角式避免 q→0 时 R/q 相减；外层弧长始终为 2πR，壁厚沿法线恒定。
    const x=q?2*R/q*Math.sin(angle/2)**2-R:-R,z=q?-R/q*si:-R*((p.angularStart||0)+i/SEGMENTS*Math.PI*2*(p.arcFraction||1)-Math.PI);
    pos.setXYZ(index,x+inset*co,r.closedPosition[index*3+1],z+inset*si);
    if(surface<2){const sign=surface===0?-1:1;norm.setXYZ(index,sign*co,0,sign*si);}else norm.setXYZ(index,0,surface===2?1:-1,0);
  }
  pos.needsUpdate=true;norm.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();
  {const ep=r.seam.geometry.attributes.position,en=r.seam.geometry.attributes.normal;
    for(let end=0;end<2;end++){const i=end?SEGMENTS:0,a=q*((p.angularStart||0)+i/SEGMENTS*Math.PI*2*(p.arcFraction||1)-Math.PI),sign=end?-1:1;
      for(let v=0;v<4;v++){const source=(v%2?2:0)*(SEGMENTS+1)+(v>=2?SEGMENTS+1:0)+i;ep.setXYZ(end*4+v,pos.getX(source),pos.getY(source),pos.getZ(source));en.setXYZ(end*4+v,-Math.sin(a)*sign,0,Math.cos(a)*sign);}
    }ep.needsUpdate=true;en.needsUpdate=true;r.seam.geometry.computeBoundingBox();r.seam.geometry.computeBoundingSphere();
  }
}
export function buildRoundTube(folder,root,pc){
  const group=new folder.T.Group();pc.roundTubeGroup=group;pc.roundTubeMeshes=[];
  const gap=24,body=pc.parts.find(p=>p.panelId==='body-wall'),cellWidth=Math.max(...pc.parts.map(p=>p.uv[2]))+gap,cellHeight=Math.max(...pc.parts.map(p=>p.uv[3]))+gap;
  for(const [i,p] of pc.parts.entries()){
    const geometry=p.shape==='shell'?shellGeometry(folder,p):discGeometry(folder,p),mesh=new folder.T.Mesh(geometry,[folder.faceMat,folder.coreMat]);
    mesh.userData.panel={panelId:p.panelId,role:p.role,surface:p.surface,up:p.up,uv:p.uv};mesh.userData.roundTubePart=p;
    // 初态零件同处竖直展示面，主体在第一行；其余按两列布置，真实圆盘/环保持圆形。
    const row=i===0?0:Math.ceil(i/2),column=i===0?0:(i%2?-.5:.5);
    mesh._tubeFlatPosition=[(p.shape==='shell'?p.outerRadius:0)-body.outerRadius,row*cellHeight+(p.shape==='shell'?0:p.radius),column*cellWidth];
    if(p.shape==='shell')prepareRoll(folder,mesh,p);
    mesh.position.y=p.y;mesh.rotation.y=p.rotationY||0;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);pc.roundTubeMeshes.push(mesh);
  }
  root.add(group);applyRoundTube(folder,pc,1);
}
export function applyRoundTube(folder,pc,k){
  k=Math.max(0,Math.min(1,k));const roll=smooth(k/.7),assembly=smooth((k-.7)/.3);
  for(const mesh of pc.roundTubeMeshes||[]){const p=mesh.userData.roundTubePart,flat=mesh._tubeFlatPosition;
    if(p.shape==='shell')rollShell(mesh,p,roll);
    mesh.position.set(flat[0]*(1-assembly),flat[1]*(1-assembly)+p.y*assembly,flat[2]*(1-assembly));
    mesh.rotation.set(0,(p.rotationY||0)*assembly,p.shape==='shell'?0:(1-assembly)*Math.PI/2);
  }
}
