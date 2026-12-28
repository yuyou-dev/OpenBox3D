import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {layout,validate} from '../src/dieline/heartRigidTemplates.js';
import {geomOf} from '../src/dieline/geom.js';
import {Folder} from '../src/render3d/fold.js';
const state=(L=210,W=190,H=60)=>({tpl:'custom-heart-lid-base',L,W,H,parameterValues:{},bleed:3,ovr:{},typeOvr:{},layers:[]});
test('心形真实轮廓、开料与多段装配保持一致；揭盖不改变刀版',()=>{
 for(const s of[state(),state(180,190,45),state(280,220,90)]){
  const d=layout(s,1.5),g=geomOf(s,1.5);assert.equal(g.panels.length,98);assert.equal(new Set(g.panels.map(p=>p.panelId)).size,98);
  const contour=d.baseContour,xs=contour.map(p=>p[0]),ys=contour.map(p=>p[1]);assert.equal(Math.max(...xs)-Math.min(...xs),s.L);assert.equal(Math.max(...ys)-Math.min(...ys),s.W);
  // 凹口真实存在：轮廓包含凹转角，不能退化为矩形或凸包。
  const turns=contour.map((p,i)=>{const a=contour[(i+47)%48],b=contour[(i+1)%48];return(p[0]-a[0])*(b[1]-p[1])-(p[1]-a[1])*(b[0]-p[0]);});assert.ok(turns.some(v=>v<0)&&turns.some(v=>v>0));
  for(const n of d.parts){const p=g.panels.find(p=>p.panelId===n.panelId);assert.deepEqual(p.pts,n.flatPts);}
  const opened=layout({...s,parameterValues:{lidOpen:100}},1.5);assert.deepEqual(opened.parts.map(p=>p.flatPts),d.parts.map(p=>p.flatPts));assert.equal(opened.pcs.find(p=>p.tree.panelId==='lid-plate').pose.y-d.pcs.find(p=>p.tree.panelId==='lid-plate').pose.y,90);
  const m=new THREE.MeshBasicMaterial(),folder=new Folder(THREE,g.sbb),root=folder.build(d.pcs,1.5,m,m);
  for(const progress of[0,35,70,100]){folder.applyFold(d.pcs,progress);root.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(root);assert.ok([...box.min.toArray(),...box.max.toArray()].every(Number.isFinite));}
  const meshes={};root.traverse(n=>{if(n.isMesh&&n.userData.panel)meshes[n.userData.panel.panelId]=new THREE.Box3().setFromObject(n);});
  for(const [id,contour]of[['base-plate',d.baseContour],['lid-plate',d.lidContour]]){
   let mesh;root.traverse(n=>{if(n.isMesh&&n.userData.panel?.panelId===id)mesh=n;});
   const a=mesh.geometry.attributes.position,points=Array.from({length:a.count},(_,i)=>mesh.localToWorld(new THREE.Vector3(a.getX(i),a.getY(i),a.getZ(i))));
   // 底盖一起绕 Y 轴转 180°，保留完整轮廓与编号，心尖在前（+Z），凹口朝后。
   for(const [x,y]of contour)assert.ok(points.some(p=>Math.hypot(p.x-(s.L-x),p.z-(y-s.W))<1e-4),'底盖轮廓与成盒读向不一致');
   assert.ok(meshes[id].max.z>=-1e-5 && meshes[id].min.z<=-s.W+1e-5);
  }
  assert.ok(Math.abs(meshes['base-plate'].max.y-meshes['base-wall-12'].min.y)<1e-5,'底板与墙底不能悬空');assert.ok(Math.abs(meshes['lid-plate'].min.y-meshes['lid-wall-12'].max.y)<1e-5,'盖板与盖裙接合');
  root.traverse(n=>n.geometry?.dispose());m.dispose();
 }
});
test('心形非法比例与不合适盖裙被拒绝',()=>{assert.ok(validate(state(320,150)));assert.ok(validate({...state(210,190,35),parameterValues:{lidDepth:40}}));});
