import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {geomOf} from '../src/dieline/geom.js';
import {Folder,makePieces} from '../src/render3d/fold.js';
import {buildAnimatedBox} from '../src/render3d/foldAnimation.js';
import {defaultParameterValuesOf} from '../src/dieline/parameterSpecs.js';

test('折叠动画共享完全相同的形变态，保留 6 秒与全部 181 个采样时刻',()=>{
 const props={tpl:'rte',...defaultParameterValuesOf('rte')},dims={L:props.L,W:props.W,H:props.H,t:.45};
 const g=geomOf(props,dims.t),folder=new Folder(T,g.sbb);folder._dims=dims;
 const faceMat=new T.MeshPhysicalMaterial(),coreMat=new T.MeshStandardMaterial();
 const pieces=makePieces(props.tpl,dims.L,dims.W,dims.H,dims.t,props.glue,props.parameterValues);
 const boxRoot=folder.build(pieces,dims.t,faceMat,coreMat);const result=buildAnimatedBox({_dims:dims,folder,boxRoot,props,faceMat,coreMat});
 try{
  assert.equal(result.clip.duration,6);let morphMeshes=0;
  for(const track of result.clip.tracks){assert.equal(track.times.length,181);for(let i=0;i<=180;i++)assert.equal(track.times[i],Math.fround(i/30));}
  result.root.traverse(n=>{const morph=n.geometry?.morphAttributes;if(!morph?.position?.length)return;morphMeshes++;assert.ok(morph.position.length<180);
   const fingerprints=morph.position.map((a,i)=>createHash('sha256').update(Buffer.from(a.array.buffer)).update(Buffer.from(morph.normal[i].array.buffer)).digest('hex'));
   assert.equal(new Set(fingerprints).size,fingerprints.length,'停住的形变态不重复存储');
   const weights=result.clip.tracks.find(t=>t.name===n.uuid+'.morphTargetInfluences');assert.equal(weights.values.length,181*morph.position.length);
  });assert.ok(morphMeshes>0);
 }finally{result.dispose();boxRoot.traverse(n=>n.geometry?.dispose());faceMat.dispose();coreMat.dispose();}
});

import {generateBoxGLB} from '../src/render3d/gltfExport.js';
globalThis.FileReader=class {readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onloadend()})}};
test('真实静态及动画 GLB 不把空材质组重新变成三角面，源几何保持不变',async()=>{
 const props={tpl:'rte',...defaultParameterValuesOf('rte')},dims={L:props.L,W:props.W,H:props.H,t:.45};
 const folder=new Folder(T,geomOf(props,dims.t).sbb);folder._dims=dims;
 const faceMat=new T.MeshPhysicalMaterial(),coreMat=new T.MeshStandardMaterial();
 const pieces=makePieces(props.tpl,dims.L,dims.W,dims.H,dims.t,props.glue,props.parameterValues);
 const boxRoot=folder.build(pieces,dims.t,faceMat,coreMat),source=[];let indices=0;
 boxRoot.traverse(n=>{if(n.isMesh){source.push([n,n.geometry,structuredClone(n.geometry.groups)]);indices+=n.geometry.groups.reduce((sum,g)=>sum+g.count,0)}});
 assert.ok(source.some(([n])=>n.geometry.groups.some(g=>g.count===0)));
 try{for(const animation of [false,true]){
  const {buffer}=await generateBoxGLB({ready:true,_dims:dims,folder,boxRoot,props,faceMat,coreMat},{animation,meters:true});
  const bytes=Buffer.from(buffer),json=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));let exported=0;
  for(const mesh of json.meshes)for(const p of mesh.primitives){assert.notEqual(p.indices,undefined,'空组不能变为无索引绘制');const count=json.accessors[p.indices].count;assert.ok(count>0&&count%3===0);exported+=count}
  assert.equal(exported,indices);assert.equal(!!json.animations?.length,animation);
  for(const [n,geometry,groups]of source){assert.equal(n.geometry,geometry);assert.deepEqual(n.geometry.groups,groups)}
 }}finally{boxRoot.traverse(n=>n.geometry?.dispose());faceMat.dispose();coreMat.dispose()}
});
