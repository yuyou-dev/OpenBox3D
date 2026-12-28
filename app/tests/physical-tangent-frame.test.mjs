import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createCanvas} from '@napi-rs/canvas';
import {Folder,makePieces} from '../src/render3d/fold.js';
import {geomOf} from '../src/dieline/geom.js';
import {bboxOfPts} from '../src/design/containers.js';
import {physicalTriangleMapping,physicalTextureSize} from '../src/render3d/physicalAtlas.js';
import {remapPartUV} from '../src/render3d/partTextures.js';
import {makeAtlasTextures,applyFaceMaterial,disposeTextures} from '../src/render3d/materials.js';

const expand=source=>source.replace(/#include <(\w+)>/g,(_,name)=>expand(T.ShaderChunk[name]));
const shaderOf=material=>{const shader={fragmentShader:T.ShaderLib.physical.fragmentShader};material.onBeforeCompile(shader);return expand(shader.fragmentShader);};
const near=(a,b,tolerance=1e-10)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`);
function textures(physical) {
 const c=createCanvas(1,1),baked={W:1,H:1,directionalSampling:physical?{}:undefined};
 for(const key of ['colorC','normalFull','normalPaper','roughC','metalC','ccC','ccRC','dispC','checkerC','maskFoil','maskUv','maskGloss'])baked[key]=c;
 return makeAtlasTextures(baked);
}
const apply=(material,tex)=>applyFaceMaterial(material,{paperId:'coated-white',filmId:'none'},{...tex},{check:'art',hasSurfaceRelief:true,heightfield:true,embDepth:.12});

// Evaluate the scalar expressions selected by the actual compiled hook, not a
// parallel proposed fix. GPU compilation/readback remains a separate IAB check.
function frameFromShader(source,t,b,n) {
 const body=source.match(/mat3 getTangentFrame\([\s\S]*?return mat3\([^;]+;/)?.[0];assert.ok(body);
 const values={det:Math.max(t.lengthSq(),b.lengthSq())};
 if(body.includes('float lengthT = dot( T, T ), lengthB = dot( B, B );'))Object.assign(values,{lengthT:t.lengthSq(),lengthB:b.lengthSq()});
 for(const[,name,length]of body.matchAll(/float (scale\w*) = \( (\w+) == 0\.0 \) \? 0\.0 : inversesqrt\( \2 \);/g)){
  assert.ok(Number.isFinite(values[length]));values[name]=values[length]===0?0:1/Math.sqrt(values[length]);
 }
 const result=body.match(/return mat3\( T \* (scale\w*), B \* (scale\w*), N \);/);assert.ok(result);
 return[t.clone().multiplyScalar(values[result[1]]),b.clone().multiplyScalar(values[result[2]]),n];
}
function derivativeFrame(mesh,ids,uv) {
 const positions=ids.map(i=>new T.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,i).applyMatrix4(mesh.matrixWorld)),e=positions[1].clone().sub(positions[0]),f=positions[2].clone().sub(positions[0]),n=e.clone().cross(f).normalize(),q0=e.clone().normalize(),q1=n.clone().cross(q0),a=e.length(),fb=f.dot(q0),fc=f.dot(q1);
 const st0=new T.Vector2((uv[ids[1]*2]-uv[ids[0]*2])/a,(uv[ids[1]*2+1]-uv[ids[0]*2+1])/a),st1=new T.Vector2((uv[ids[2]*2]-uv[ids[0]*2]-st0.x*fb)/fc,(uv[ids[2]*2+1]-uv[ids[0]*2+1]-st0.y*fb)/fc);
 return[q1.clone().cross(n).multiplyScalar(st0.x).addScaledVector(n.clone().cross(q0),st1.x),q1.clone().cross(n).multiplyScalar(st0.y).addScaledVector(n.clone().cross(q0),st1.y),n];
}

test('真实纹理装配只为物理方向图集安装单位TBN；回退与检查模式重装不遗留缓存，主法线/清漆共享修复',()=>{
 const material=new T.MeshPhysicalMaterial(),legacy=textures(false),physical=textures(true);
 try{
  apply(material,legacy);const legacyKey=material.customProgramCacheKey(),legacyShader=shaderOf(material);
  assert.match(legacyShader,/return mat3\( T \* scale, B \* scale, N \);/);
  assert.doesNotMatch(legacyShader,/float lengthT/);
  apply(material,physical);const physicalKey=material.customProgramCacheKey(),source=shaderOf(material);
  assert.notEqual(physicalKey,legacyKey);assert.match(source,/return mat3\( T \* scaleT, B \* scaleB, N \);/);
  assert.match(source,/mat3 tbn = getTangentFrame/);assert.match(source,/mat3 tbn2 = getTangentFrame/);
  assert.match(source,/normal = normalize\( tbn \* mapN \)/);assert.match(source,/clearcoatNormal = normalize\( tbn2 \* clearcoatMapN \)/);
  assert.match(source,/#define clearcoatNormalMap normalMap/,'existing sampler sharing must survive');
  assert.deepEqual(material.normalScale.toArray(),[1,1]);assert.deepEqual(material.clearcoatNormalScale.toArray(),[1,1]);assert.equal(material.displacementScale,1);
  applyFaceMaterial(material,{paperId:'coated-white',filmId:'none'},physical,{check:'foil'});assert.equal(material.normalMap,null);assert.match(material.customProgramCacheKey(),/:physical-tbn-v1$/);
  apply(material,legacy);assert.equal(material.customProgramCacheKey(),legacyKey);assert.equal(shaderOf(material),legacyShader);
 }finally{disposeTextures(legacy);disposeTextures(physical);material.dispose();}
});

test('A真实Folder首命中矩形UV消费两轴物理坡度；旧shader反例、镜像与整体旋转不改几何/源UV',()=>{
 const s={tpl:'rigid-lid-base',L:160,W:110,H:55,glue:30,parameterValues:{rigidProduction:0,lidOpen:0}},t=2,g=geomOf(s,t),pieces=makePieces(s.tpl,s.L,s.W,s.H,t,s.glue,s.parameterValues,g),folder=new Folder(T,g.sbb),face=new T.MeshPhysicalMaterial(),core=new T.MeshStandardMaterial();
 folder._dims={...s,t};folder.hasEmb=true;const root=folder.build(pieces,t,face,core);folder.applyFold(pieces,100);root.updateMatrixWorld(true);
 const legacy=textures(false),physical=textures(true);
 try{
  let sourceMesh;root.traverse(m=>{if(m.userData.panel?.panelId==='lid-right'&&m._previewSize)sourceMesh=m;});
  const[w,h]=sourceMesh._previewSize;sourceMesh.geometry.computeBoundingBox();const center=new T.Vector3(w/2,h/2,sourceMesh.geometry.boundingBox.max.z).applyMatrix4(sourceMesh.matrixWorld),normal=new T.Vector3(0,0,1).transformDirection(sourceMesh.matrixWorld),camera=new T.OrthographicCamera(-w/2,w/2,h/2,-h/2,.1,10000);
  camera.position.copy(center).addScaledVector(normal,300);camera.up.set(0,1,0).transformDirection(sourceMesh.matrixWorld);camera.lookAt(center);camera.updateMatrixWorld();const ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(0,0),camera);const meshes=[];root.traverseVisible(m=>{if(m.isMesh)meshes.push(m);});const hit=ray.intersectObjects(meshes,false)[0],mesh=hit.object;
  assert.equal(mesh.userData.sourcePanelId,'lid-right');assert.equal(mesh.geometry.attributes.tangent,undefined);
  const sourceUV=mesh.geometry.attributes.uv.array.slice(),positions=mesh.geometry.attributes.position.array.slice(),metric=physicalTriangleMapping(mesh,hit.face,sourceUV,g.sbb).physicalPerDesign,panel=g.panels.find(p=>p.panelId==='lid-right'),bounds=bboxOfPts(panel.pts),plan=physicalTextureSize(bounds,3,4096,metric,4096/646.4),origin=[bounds[0]-3,bounds[1]-3],atlas=[...origin,origin[0]+plan.workSize[0]/plan.workScale/metric[0],origin[1]+plan.workSize[1]/plan.workScale/metric[1]],uv=remapPartUV(sourceUV,g.sbb,atlas,folder.innerUV,[.5/plan.w,1-.5/plan.h]);
  // 右墙正读的两条设计轴与实际墙宽、高一一对应。原先的颠倒和拉伸会误把长边排成纵向。
  metric.forEach(mm=>near(mm,1,3e-5));
  assert.deepEqual([plan.w,plan.h],[1933,577]);apply(face,legacy);const oldSource=shaderOf(face);apply(face,physical);const newSource=shaderOf(face);
  for(const mirrored of [false,true])for(const rotation of [0,.41]){
   root.rotation.set(rotation,rotation*.7,-rotation*.4);root.updateMatrixWorld(true);
   const mapped=uv.slice();if(mirrored)for(let i=0;i<mapped.length;i+=2)mapped[i]=1-mapped[i];
   const raw=derivativeFrame(mesh,[hit.face.a,hit.face.b,hit.face.c],mapped),old=frameFromShader(oldSource,...raw),fixed=frameFromShader(newSource,...raw);
   near(fixed[0].length(),1);near(fixed[1].length(),1);near(old[0].length(),plan.h/plan.w,6e-4);near(old[1].length(),1);
   for(const axis of [0,1]){
    const slope=.1/metric[axis],mapN=new T.Vector3(axis===0?-slope:0,axis===1?slope:0,1).normalize();
    const effective=frame=>{const n=frame[0].clone().multiplyScalar(mapN.x).addScaledVector(frame[1],mapN.y).addScaledVector(frame[2],mapN.z).normalize();return Math.abs(n.dot(frame[axis].clone().normalize())/n.dot(frame[2]));};
    near(effective(fixed),slope);if(axis===0)assert.ok(effective(old)<slope*.3,'old common-scale shader must expose the lost X slope');
   }
  }
  assert.deepEqual(mesh.geometry.attributes.uv.array,sourceUV);assert.deepEqual(mesh.geometry.attributes.position.array,positions);
 }finally{root.traverse(m=>m.geometry?.dispose());disposeTextures(legacy);disposeTextures(physical);face.dispose();core.dispose();}
});

test('物理TBN保持零轴有限、等轴旧结果一致；不引入高度补偿',()=>{
 const material=new T.MeshPhysicalMaterial(),legacy=textures(false),physical=textures(true),n=new T.Vector3(0,0,1);
 try{
  apply(material,legacy);const old=shaderOf(material);apply(material,physical);const fixed=shaderOf(material);
  for(const [t,b]of [[new T.Vector3(),new T.Vector3()],[new T.Vector3(2,0,0),new T.Vector3()],[new T.Vector3(),new T.Vector3(0,-3,0)]]){
   const frame=frameFromShader(fixed,t,b,n);assert.ok(frame.flatMap(v=>v.toArray()).every(Number.isFinite));near(frame[0].length(),t.length()?1:0);near(frame[1].length(),b.length()?1:0);
  }
  const equal=[new T.Vector3(-2,0,0),new T.Vector3(0,2,0),n];assert.deepEqual(frameFromShader(fixed,...equal),frameFromShader(old,...equal));
 }finally{disposeTextures(legacy);disposeTextures(physical);material.dispose();}
});
