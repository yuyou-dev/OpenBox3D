import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createDesign,geometryOf,thicknessOf} from '../src/agent/design.js';
import {featuredIds} from '../src/catalog/assortment.js';
import {makePieces,Folder} from '../src/render3d/fold.js';

// An asymmetric point on each hinge must name the SAME millimetres on both sides.
// UV bounding boxes alone miss flipped artwork and hinges across a cut or glue seam.
for(const tpl of featuredIds){
  test(`${tpl} 实际折叠树逐边检查图稿接续、方向和面板身份`,()=>{
    const p=createDesign({name:tpl,tpl}),s=p.box,t=thicknessOf(p),g=geometryOf(p);
    const pieces=makePieces(tpl,s.L,s.W,s.H,t,s.glue,s.parameterValues,g);
    const folder=new Folder(THREE,g.sbb),mat=new THREE.MeshBasicMaterial();
    const root=folder.build(pieces,t,mat,mat),ids=[];
    try {
      folder.applyFold(pieces,0);root.updateMatrixWorld(true);
      for(const {mesh,parentMesh,spec} of folder.nodes) {
        const [w]=mesh._previewSize;
        for(const d of [.17,.83]) {
          const xy=parentMesh.worldToLocal(mesh.localToWorld(new THREE.Vector3(d*w,0,0)));
          const a=parentMesh._previewMap(xy.x,xy.y),b=mesh._previewMap(d*w,0);
          assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<.001,`${tpl}/${spec.panelId || spec.shape} 连接点 ${a} 对 ${b}`);
        }
      }
      root.traverse(o=>{
        const id=o.userData.panel?.panelId;
        if(!id) return;
        const panel=g.panels.find(x=>x.panelId===id);
        assert.equal(o.userData.panel.up,panel.up,id);
        ids.push(id);
      });
      assert.deepEqual(ids.sort(),g.panels.map(x=>x.panelId).sort());
    } finally {
      root.traverse(o=>o.geometry?.dispose());mat.dispose();
    }
  });
}

for(const tpl of featuredIds) test(`${tpl} 从正面翻看顶底和各侧的读向，检查盖底与托套配合`,()=>{
  const p=createDesign({name:tpl,tpl}),s=p.box,t=thicknessOf(p),g=geometryOf(p);
  const pieces=makePieces(tpl,s.L,s.W,s.H,t,s.glue,s.parameterValues,g);
  const folder=new Folder(THREE,g.sbb),mat=new THREE.MeshBasicMaterial();
  folder._dims={...s,t};
  const root=folder.build(pieces,t,mat,mat),bounds={},wrong=[];
  folder.applyFold(pieces,100);root.updateMatrixWorld(true);
  root.traverse(mesh=>{
    const {panelId:id,up}=mesh.userData.panel || {};
    if (!id) return;
    bounds[id]=new THREE.Box3().setFromObject(mesh,true);
    // Start in front (+Z), pitch over the lid or under the base without rolling.
    const normal=new THREE.Vector3(0,0,1).transformDirection(mesh.matrixWorld);
    const above=Math.abs(normal.y)>.99 ? new THREE.Vector3(0,0,-Math.sign(normal.y)) : new THREE.Vector3(0,1,0);
    const local=above.transformDirection(mesh.matrixWorld.clone().invert());
    const [x,y]=mesh._previewMap(0,0),[u,v]=mesh._previewMap(local.x,local.y);
    const expected=Math.abs(u-x)>Math.abs(v-y)?(u>x?'right':'left'):(v>y?'bottom':'top');
    if(up!==expected)wrong.push([id,up,expected]);
  });
  root.traverse(o=>o.geometry?.dispose());mat.dispose();
  assert.deepEqual(wrong,[]);
  if(tpl==='drawer'){
    const tray=new THREE.Box3();
    for (const [id,b] of Object.entries(bounds)) if(id.startsWith('drawer-'))tray.union(b);
    assert.ok(tray.max.y<bounds['sleeve-top'].min.y && tray.min.y>bounds['sleeve-bottom'].max.y);
    assert.ok(tray.min.z>bounds['sleeve-side-left'].max.z && tray.max.z<bounds['sleeve-side-right'].min.z);
  }
  if(tpl==='lidbase') {
    for (const [axis,side,lid,base] of [['x',1,'right','right'],['x',-1,'left','left'],['z',1,'front','back'],['z',-1,'back','front']]) {
      const outer=bounds['lid-'+lid],inner=bounds['base-'+base];
      assert.ok(side>0?outer.min[axis]>inner.max[axis]:outer.max[axis]<inner.min[axis]);
    }
  }
});
