// glTF 2.0 stores a morph target per changing pose. The crease strips
// move while most of a fine relief mesh stays still. Write only non-zero
// rows, with no quantization, sampling changes or third-party decoder.
import { BufferAttribute, BufferGeometry } from 'three';

const words = array => new Uint32Array(array.buffer,array.byteOffset,array.length);
function sameRow({array,width},a,b) {
  for (let c=0;c<width;c++) if (array[a*width+c]!==array[b*width+c]) return false;
  return true;
}

// The hash only looks up candidates. Never weld a UV seam, a hard normal,
// or two vertices whose positions diverge at any point in the animation.
function indexVertices(base,frames) {
  const view = attr => ({array:words(attr.array),width:attr.itemSize});
  const primary = Object.values(base).map(view), movement = frames.map(view);
  const buckets = new Map(), order = [], remap = new Uint32Array(base.position.count);
  for (let i=0;i<remap.length;i++) {
    let hash=2166136261;
    for (const {array,width} of primary) {
      for(let c=0;c<width;c++) hash=Math.imul(hash^array[i*width+c],16777619);
    }
    const bucket=buckets.get(hash);
    const same=bucket?.find(j=>primary.every(a=>sameRow(a,i,j)) && movement.every(a=>sameRow(a,i,j)));
    if (same!==undefined) {
      remap[i]=remap[same];
    } else {
      remap[i]=order.length;
      order.push(i);
      if (bucket) bucket.push(i);
      else buckets.set(hash,[i]);
    }
  }
  return {order,remap};
}

function remapAttribute(attr,order) {
  if (attr.count===order.length) return attr;
  const size=attr.itemSize, src=words(attr.array), out=new Uint32Array(order.length*size);
  for(let i=0;i<order.length;i++) {
    for(let j=0;j<size;j++) out[i*size+j]=src[order[i]*size+j];
  }
  return new BufferAttribute(new Float32Array(out.buffer),size,attr.normalized);
}

// GLTFExporter still handles the materials, groups, node tracks and weights.
// Only its throwaway export mesh gets the compact base and custom targets.
function prepare(writer,mesh) {
  const source=mesh.geometry, morph=source.morphAttributes;
  const frames=Object.values(morph).flat();
  const base={...source.attributes};
  if (!source.morphTargetsRelative || !morph.position?.length ||
      Object.keys(morph).some(k=>k!=='position' && k!=='normal') ||
      [...Object.values(base),...frames].some(a=>a.isInterleavedBufferAttribute ||
        !(a.array instanceof Float32Array) || a.count!==base.position.count)) return;
  if (base.normal && !writer.isNormalizedNormalAttribute(base.normal)) {
    base.normal=writer.createNormalizedNormalAttribute(base.normal);
  }
  const {order,remap}=indexVertices(base,frames);
  const geometry=new BufferGeometry();
  geometry.userData=source.userData;
  for (const [key,attr] of Object.entries(base)) geometry.setAttribute(key,remapAttribute(attr,order));
  const C=order.length<65536?Uint16Array:Uint32Array;
  const indices=source.index ? C.from(source.index.array,i=>remap[i]) : C.from(remap);
  geometry.setIndex(new BufferAttribute(indices,1));
  for(const group of source.groups) geometry.addGroup(group.start,group.count,group.materialIndex);
  mesh.geometry=geometry;
  return {source,order};
}

// Sparse indices and values can repeat separately across materials and poses.
// Share only byte-identical views and keep all buffer offsets four-byte aligned.
function viewPool(writer) {
  const pool=new Map();
  return (role,array)=>{
    const bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
    let hash=2166136261;
    for (let i=0;i<bytes.length;i++) hash=Math.imul(hash^bytes[i],16777619);
    const key=role+':'+bytes.length+':'+hash;
    const bucket=pool.get(key)||[];
    for (const item of bucket) {
      let i=0;
      while(i<bytes.length && item.data[i]===bytes[i]) i++;
      if (i===bytes.length) return item.id;
    }
    const data=new Uint8Array(Math.ceil(bytes.length/4)*4);
    data.set(bytes);
    const id=writer.json.bufferViews.push({
      buffer:writer.processBuffer(data.buffer),byteOffset:writer.byteOffset,byteLength:bytes.length
    })-1;
    writer.byteOffset+=data.length;
    bucket.push({id,data});
    pool.set(key,bucket);
    return id;
  };
}

function writeTarget(writer,view,attr,order,geometry) {
  const n=order.length, src=words(attr.array);
  const Id=n<=256?Uint8Array:n<=65536?Uint16Array:Uint32Array;
  const indices=new Id(n), values=new Uint32Array(n*3);
  let count=0;
  for(let i=0;i<n;i++) {
    const j=order[i]*3;
    // Test the bits to preserve negative zero as well.
    if(!(src[j]|src[j+1]|src[j+2])) continue;
    indices[count]=i;
    values[count*3]=src[j]; values[count*3+1]=src[j+1]; values[count*3+2]=src[j+2];
    count++;
  }
  const floats=new Float32Array(values.buffer,0,count*3);
  if (count===n) return writer.processAccessor(new BufferAttribute(floats,3),geometry);
  // An accessor without a base bufferView is initialized to zero.
  const min=[0,0,0],max=[0,0,0];
  const accessor={componentType:5126,type:'VEC3',count:n,min,max};
  if (count) {
    for(let i=0;i<floats.length;i++){
      const k=i%3;
      min[k]=Math.min(min[k],floats[i]);
      max[k]=Math.max(max[k],floats[i]);
    }
    accessor.sparse={
      count,
      indices:{bufferView:view('indices',indices.subarray(0,count)),componentType:Id===Uint8Array?5121:Id===Uint16Array?5123:5125},
      values:{bufferView:view('values',floats)}
    };
  }
  return writer.json.accessors.push(accessor)-1;
}

export function foldMorphPlugin(writer) {
  const records=new Map(),view=viewPool(writer);
  return {
    beforeParse(roots) {
      for (const root of roots) root.traverse(mesh=>{
        if (!mesh.isMesh || !mesh.morphTargetInfluences?.length) return;
        const record=prepare(writer,mesh);
        if (record) records.set(mesh,record);
      });
    },
    writeMesh(mesh,definition) {
      const record=records.get(mesh);
      if (!record) return;
      const {source,order}=record;
      const targets=source.morphAttributes.position.map((position,i)=>{
        const target={POSITION:writeTarget(writer,view,position,order,mesh.geometry)};
        const normal=source.morphAttributes.normal?.[i];
        if (normal) target.NORMAL=writeTarget(writer,view,normal,order,mesh.geometry);
        return target;
      });
      for (const primitive of definition.primitives) primitive.targets=targets;
    },
    afterParse() {
      for(const [mesh,record] of records) {
        mesh.geometry.dispose();
        mesh.geometry=record.source;
      }
      records.clear();
    }
  };
}
