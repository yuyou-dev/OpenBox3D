// 只在折边窄带细分已有三角形：保留凹轮廓、孔壁、材质组及原 UV，不另造矩形覆盖孔。
export function splitCreaseMesh(T,source,planes,omit=()=>false){
  const input=source.index?source.toNonIndexed():source,attrs=Object.entries(input.attributes),values=Object.fromEntries(attrs.map(([key])=>[key,[]])),groups=[];
  // BoxGeometry 的平移结果已量化；例如 40.9 实存 40.9000015。
  // 分割面贴近已有 Float32 顶点时用该实存坐标，避免切出随后变形成零面积的精度碎片。
  const axisValues=[0,1].map(axis=>[...new Set(Array.from({length:input.attributes.position.count},(_,i)=>input.attributes.position.array[i*3+axis]))]);
  planes=planes.map(([axis,value])=>{let closest=value,distance=Math.max(1,Math.abs(value))*2**-22;for(const existing of axisValues[axis])if(Math.abs(existing-value)<distance){closest=existing;distance=Math.abs(existing-value);}return[axis,closest];});
  const read=i=>Object.fromEntries(attrs.map(([key,a])=>[key,Array.from({length:a.itemSize},(_,j)=>a.array[i*a.itemSize+j])]));
  const mix=(a,b,q)=>Object.fromEntries(attrs.map(([key])=>[key,a[key].map((v,j)=>v+(b[key][j]-v)*q)]));
  const clip=(poly,axis,value,sign)=>{
    const result=[];
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],da=sign*(a.position[axis]-value),db=sign*(b.position[axis]-value);
      if(da>=-1e-9)result.push(a);
      if((da>1e-9&&db< -1e-9)||(da< -1e-9&&db>1e-9))result.push(mix(a,b,da/(da-db)));
    }
    return result;
  };
  for(const group of input.groups.length?input.groups:[{start:0,count:input.attributes.position.count,materialIndex:0}]){
    const start=values.position.length/3;
    for(let i=group.start;i<group.start+group.count;i+=3){
      let polys=[[read(i),read(i+1),read(i+2)]];
      for(const [axis,value]of planes){
        const next=[];for(const poly of polys){const ds=poly.map(v=>v.position[axis]-value);if(Math.min(...ds)<-1e-9&&Math.max(...ds)>1e-9)next.push(clip(poly,axis,value,1),clip(poly,axis,value,-1));else next.push(poly);}polys=next;
      }
      for(const poly of polys)for(let j=1;j<poly.length-1;j++){
        // 最终 GPU 缓冲为 Float32；须按实际存储精度判断退化，不能保留落盘后两点重合的薄片。
        const tri=[poly[0],poly[j],poly[j+1]],a=new T.Vector3(...tri[0].position.map(Math.fround)),b=new T.Vector3(...tri[1].position.map(Math.fround)),c=new T.Vector3(...tri[2].position.map(Math.fround));
        if(b.sub(a).cross(c.sub(a)).lengthSq()<1e-18||omit(tri))continue;
        for(const v of tri)for(const [key]of attrs)values[key].push(...v[key]);
      }
    }
    groups.push({start,count:values.position.length/3-start,materialIndex:group.materialIndex});
  }
  const geo=new T.BufferGeometry();for(const [key,a]of attrs)geo.setAttribute(key,new T.Float32BufferAttribute(values[key],a.itemSize));
  for(const g of groups)geo.addGroup(g.start,g.count,g.materialIndex);
  if(input!==source)input.dispose();return geo;
}
