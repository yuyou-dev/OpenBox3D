// glTF has no standard displacement slot. For the local still only, apply
// the same vertex offsets as the viewport, in mm, before the metre conversion.
function displacementSampler(texture) {
  const {image}=texture,{width:w,height:h}=image;
  const pixels=image.data||image.getContext('2d').getImageData(0,0,w,h).data;
  const stride=image.data?1:4,scale=image.data?1:1/255;
  const at=(x,y)=>pixels[(y*w+x)*stride]*scale;
  return (u,v)=>{
    const x=Math.max(0,Math.min(w-1,u*w-.5));
    const y=Math.max(0,Math.min(h-1,(texture.flipY?1-v:v)*h-.5));
    const i=Math.floor(x),j=Math.floor(y),k=Math.min(i+1,w-1),l=Math.min(j+1,h-1);
    const dx=x-i,dy=y-j;
    return (at(i,j)*(1-dx)+at(k,j)*dx)*(1-dy)+(at(i,l)*(1-dx)+at(k,l)*dx)*dy;
  };
}

export function shotRelief(mesh,samplers) {
  const source=mesh.geometry,{normal,uv}=source.attributes;
  const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  if(!uv||!normal||!materials.some(m=>m?.displacementMap && m.displacementScale))return null;
  const geometry=source.clone(),position=geometry.attributes.position;
  const seen=new Uint8Array(position.count);
  const groups=Array.isArray(mesh.material)?geometry.groups:
    [{start:0,count:geometry.index?.count||position.count,materialIndex:0}];
  for(const group of groups) {
    const mat=materials[group.materialIndex],map=mat?.displacementMap;
    if(!map||!mat.displacementScale)continue;
    if(!samplers.has(map))samplers.set(map,displacementSampler(map));
    const sample=samplers.get(map);
    for(let i=group.start;i<group.start+group.count;i++){
      const v=geometry.index?geometry.index.getX(i):i;
      if(seen[v])continue;
      seen[v]=1;
      const d=sample(uv.getX(v),uv.getY(v))*mat.displacementScale+mat.displacementBias;
      position.setXYZ(v,position.getX(v)+normal.getX(v)*d,position.getY(v)+normal.getY(v)*d,position.getZ(v)+normal.getZ(v)*d);
    }
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
