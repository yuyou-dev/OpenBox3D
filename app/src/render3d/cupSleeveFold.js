// 同一环形扇区到圆台的参数映射；三角细分不产生虚假的压痕。
const STEPS=192;
export function buildCupSleeve(folder,root,pc){
 const T=folder.T,d=pc.cone;pc.coneMeshes=[];pc.coneGroup=new T.Group();root.add(pc.coneGroup);
 for(const p of d.parts){
  const coords=[],indices=[],uv=[],groups=[];
  const face=(kind,mat)=>{
   const base=coords.length,start=indices.length;
   const count=kind==='end0'||kind==='end1'?1:STEPS;
   for(let j=0;j<2;j++)for(let i=0;i<=count;i++){
    let a=p.a0+(p.a1-p.a0)*i/count,v=j,z=kind==='inner'?-d.t/2:d.t/2;
    if(kind==='top'||kind==='bottom'){v=kind==='top'?0:1;z=(j-.5)*d.t;}
    if(kind==='end0'||kind==='end1'){a=kind==='end0'?p.a0:p.a1;v=i;z=(j-.5)*d.t;}
    coords.push([a,v,z]);const q=d.point(d.outer+(d.inner-d.outer)*v,a);
    uv.push(...(mat===0?[(q[0]-folder.sbb[0])/(folder.sbb[2]-folder.sbb[0]),1-(q[1]-folder.sbb[1])/(folder.sbb[3]-folder.sbb[1])]:folder.innerUV||[.0002,.9998]));
   }
   for(let i=0;i<count;i++){const a=base+i,b=a+1,c=a+count+1,e=c+1;const flip=['inner','top','end1'].includes(kind);indices.push(...(flip?[a,c,b,b,c,e]:[a,b,c,b,e,c]));}
   groups.push({start,count:indices.length-start,materialIndex:mat});
  };
  face('outer',0);face('inner',1);face('top',1);face('bottom',1);face('end0',1);face('end1',1);
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(coords.length*3),3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);for(const g of groups)geo.addGroup(g.start,g.count,g.materialIndex);
  const mesh=new T.Mesh(geo,[folder.faceMat,folder.coreMat]);mesh.castShadow=true;mesh.receiveShadow=false;mesh.userData.panel=p;pc.coneGroup.add(mesh);pc.coneMeshes.push({mesh,p,coords});
 }
 applyCupSleeve(folder,pc,1);
}
export function applyCupSleeve(folder,pc,k){
 const d=pc.cone,e=Math.max(0,Math.min(1,k)),cx=(folder.sbb[0]+folder.sbb[2])/2,cy=(folder.sbb[1]+folder.sbb[3])/2;
 for(const {mesh,p,coords} of pc.coneMeshes){const pos=mesh.geometry.attributes.position;
  for(let i=0;i<coords.length;i++){
   const [a,v,z]=coords[i],q=d.point(d.outer+(d.inner-d.outer)*v,a),phi=(a-d.start)/d.theta*Math.PI*2+Math.PI/2;
   // 搭接片位于外层，主面闭合端向外抬起一纸厚；此为胶接叠层参考。
   const lap=p.role==='structural'?d.t*1.05:0,r=d.rt+(d.rb-d.rt)*v+(z+lap)*d.H/d.slant;
   const target=[r*Math.cos(phi),d.H*(1-v)-(z+lap)*d.dr/d.slant+d.t+1,r*Math.sin(phi)];
   const flat=[q[0]-cx,z+d.t+1,q[1]-cy];pos.setXYZ(i,...flat.map((n,j)=>n+(target[j]-n)*e));
  }
  pos.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();
 }
}
