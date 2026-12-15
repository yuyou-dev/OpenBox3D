import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createDesign, editDesign } from '../src/agent/design.js';
import { projectStateOf, makeProject } from '../src/projects/projects.js';
import { previewPropsOf } from '../src/render3d/previewProps.js';
import { parameterSpecs } from '../src/materials/parameters.js';
import { definitionOf, captureMaterialDefinition } from '../src/materials/library.js';
import { applyRopeAppearance, disposeRopeAppearance, isRopeMesh, braidNormalData, braidHeight } from '../src/render3d/ropeAppearance.js';

const settings = { ropeWeave3d: 'braided', ropeColor3d: '#6f7051', ropeRoughness3d: .82, ropeWeavePitch3d: 2.5, ropeWeaveStrength3d: .8 };
test('应用普通复合纸面预设保留自定义提绳，复合预设不能夹带配件参数', async () => {
  const original = createDesign({name:'accessory isolation',tpl:'paper-bag-rope'});
  const braided = editDesign(original,{materials:[{category:'rope',target:{scope:'accessory'},parameters:settings}]});
  const preset = definitionOf({id:'surface-only',name:'普通复合表面',category:'composite'});
  assert.ok(!Object.keys(preset.parameters).some(k=>k.startsWith('rope')));
  const edited = editDesign(braided,{materials:[{category:'composite',target:{scope:'surface'},definition:preset}]});
  const state = await projectStateOf(edited);
  for(const [key,value] of Object.entries(settings)) assert.equal(state[key],value);
  assert.throws(()=>editDesign(braided,{materials:[{category:'composite',target:{scope:'surface'},parameters:{ropeColor3d:'#ff0000'}}]}),/不属于 composite/);
  assert.ok(parameterSpecs().some(s=>s.key==='ropeColor3d'));
  const captured=captureMaterialDefinition(state,{id:'rope-only',name:'提绳快照',category:'rope'});
  assert.deepEqual(captured.parameters,settings);assert.equal(captured.renderProfile,undefined);
});
function rope() {
  const path = new T.CatmullRomCurve3([new T.Vector3(-55,0,0),new T.Vector3(-40,80,0),new T.Vector3(40,80,0),new T.Vector3(55,0,0)]);
  const mesh = new T.Mesh(new T.TubeGeometry(path,48,1.5,8,false),new T.MeshStandardMaterial({color:'#8a6744',roughness:.95}));
  mesh.userData.accessory = 'rope-preview';
  return mesh;
}

test('提绳参数经正式编辑与工程保存回读进入实际预览输入，和纸面/工艺隔离', async () => {
  const original = createDesign({name:'rope roundtrip',tpl:'paper-bag-rope',box:{L:220,W:80,H:240}});
  const edited = editDesign(original,{materials:[{category:'rope',target:{scope:'accessory'},parameters:settings}]});
  assert.deepEqual(edited.design,original.design);
  assert.deepEqual(edited.box,original.box);
  assert.equal(edited.appearance.material.paper3d,original.appearance.material.paper3d);
  const state = await projectStateOf(JSON.parse(JSON.stringify(edited)));
  const reloaded = await projectStateOf(JSON.parse(JSON.stringify(makeProject(state))));
  const props = previewPropsOf(reloaded,{t:.35},{g:{panels:[],sbb:[0,0,620,340]}});
  for(const [k,v] of Object.entries(settings)) assert.equal(props[k],v);
  for(const spec of parameterSpecs('rope')) { assert.equal(spec.scope,'accessory');assert.equal(spec.consumer,'render3d/ropeAppearance'); }
  for(const scope of ['surface','finish-default','layers']) assert.throws(()=>editDesign(original,{materials:[{category:'rope',target:{scope,layerIds:[1]},parameters:settings}]}),/accessory/);
});

test('旧工程默认材质原样保留；只处理管状提绳，不处理撕条、孔圈和普通管', () => {
  const root = new T.Group(), handle = rope(), original = handle.material;
  const band = new T.Mesh(new T.PlaneGeometry(10,2),original);band.userData.accessory='rope-preview';band.userData.bandKind='tear-strip';
  const hardware = rope();hardware.userData.purchasedHardware=true;
  const ordinary = rope();delete ordinary.userData.accessory;
  root.add(handle,band,hardware,ordinary);
  applyRopeAppearance(root,{});assert.equal(handle.material,original);assert.equal(original.normalMap,null);
  applyRopeAppearance(root,settings);
  assert.notEqual(handle.material,original);assert.equal(handle.material.color.getHexString(),'6f7051');assert.equal(handle.material.roughness,.82);
  assert.equal(band.material,original);assert.equal(isRopeMesh(hardware),false);assert.equal(isRopeMesh(ordinary),false);
  assert.equal(handle.material.normalMap.repeat.y,4);assert.ok(handle.material.normalMap.repeat.x>80);
  disposeRopeAppearance(root);assert.equal(handle.material,original);assert.equal(original.color.getHexString(),'8a6744');
});

test('编织产生双方向法线；参数更新、回旧模式和销毁释放独占纹理与材质', () => {
  const data=braidNormalData();let minX=255,maxX=0,minY=255,maxY=0;
  for(let i=0;i<data.length;i+=4){minX=Math.min(minX,data[i]);maxX=Math.max(maxX,data[i]);minY=Math.min(minY,data[i+1]);maxY=Math.max(maxY,data[i+1]);assert.ok(data[i+2]>=128);}
  assert.ok(minX<70&&maxX>185&&minY<70&&maxY>185);
  const root=new T.Group(),handle=rope();root.add(handle);applyRopeAppearance(root,settings);
  const mat=handle.material,tex=mat.normalMap;let materials=0,textures=0;
  mat.addEventListener('dispose',()=>materials++);tex.addEventListener('dispose',()=>textures++);
  applyRopeAppearance(root,settings);assert.equal(handle.material,mat);assert.equal(textures,0);
  applyRopeAppearance(root,{...settings,ropeWeavePitch3d:4});assert.equal(textures,1);assert.equal(materials,1);
  const next=handle.material;next.normalMap.addEventListener('dispose',()=>textures++);next.addEventListener('dispose',()=>materials++);
  applyRopeAppearance(root,{ropeWeave3d:'legacy'});assert.equal(textures,2);assert.equal(materials,2);assert.equal(handle.material.normalMap,null);
  disposeRopeAppearance(root);assert.equal(textures,2);
});


test('交替上股方向、周期闭合及真实Tube弧长UV保持；光学变化不改制造几何', () => {
  const e=.025;
  const acrossA = braidHeight(0,0)-braidHeight(e,e);
  const alongA = braidHeight(0,0)-braidHeight(e,-e);
  const acrossB = braidHeight(.5,-.5)-braidHeight(.5+e,-.5-e);
  const alongB = braidHeight(.5,-.5)-braidHeight(.5+e,-.5+e);
  assert.ok(acrossA>alongA*2,'第一个交点上股沿b方向延伸');
  assert.ok(acrossB>alongB*2,'相邻交点必须换成另一方向上股');
  for(const [u,v] of [[.17,.28],[.39,.91],[.99,.001]]) {
    assert.ok(Math.abs(braidHeight(u,v)-braidHeight(u+1,v))<1e-10);
    assert.ok(Math.abs(braidHeight(u,v)-braidHeight(u,v+1))<1e-10);
  }
  const handle=rope(),g=handle.geometry,positions=g.attributes.position.array.slice(),uv=g.attributes.uv.array.slice(),normals=g.attributes.normal.array.slice();
  const {path,tubularSegments,radialSegments,radius}=g.parameters;
  for(const ring of [0,12,24,36,48]) {
    const i=ring*(radialSegments+1),center=new T.Vector3();
    for(let j=0;j<radialSegments;j++) center.add(new T.Vector3().fromBufferAttribute(g.attributes.position,i+j));
    center.divideScalar(radialSegments);
    assert.ok(center.distanceTo(path.getPointAt(ring/tubularSegments))<1e-5);
    assert.equal(g.attributes.uv.getX(i),ring/tubularSegments);
    assert.equal(g.attributes.uv.getY(i+radialSegments),1);
    const n=new T.Vector3().fromBufferAttribute(g.attributes.normal,i);
    assert.ok(Math.abs(n.dot(path.getTangentAt(ring/tubularSegments)))<1e-5,'法线必须垂直弧长切向');
  }
  applyRopeAppearance(handle,settings);
  assert.equal(handle.geometry,g);assert.deepEqual(g.attributes.position.array,positions);assert.deepEqual(g.attributes.normal.array,normals);assert.deepEqual(g.attributes.uv.array,uv);
  assert.equal(g.parameters.radius,radius);assert.equal(handle.material.map,null,'不烘入颜色/光照');
  disposeRopeAppearance(handle);assert.deepEqual(g.attributes.position.array,positions);
});
