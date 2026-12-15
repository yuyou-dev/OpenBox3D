import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {assortmentOf} from '../src/catalog/assortment.js';
import {geomOf} from '../src/dieline/geom.js';
import {manufacturingConnectionsOf} from '../src/manufacturing/connections.js';
import {makePieces,Folder} from '../src/render3d/fold.js';

const point=(mesh,x,y,z)=>mesh.localToWorld(new THREE.Vector3(x,y,z));
for(const tpl of ['open-sleeve','drawer'])for(const t of [.35,.45,.5,.78]){
  test(`${tpl} 纸厚 ${t} mm · 纵缝贴合、实际开料长度与糊口切角`,()=>{
    const s={tpl,L:160,W:100,H:38,glue:14,bleed:3};
    const g=geomOf(s,t),pieces=makePieces(tpl,s.L,s.W,s.H,t,s.glue,{},g);
    const {pts}=manufacturingConnectionsOf(s,t,g).parts.find(p=>p.role==='glue');
    const folder=new Folder(THREE,g.sbb),mat=new THREE.MeshBasicMaterial();
    folder._dims={...s,t};
    const root=folder.build(pieces,t,mat,mat);
    try{
      const glue=folder.nodes.find(n=>n.spec.shape==='glue').mesh;
      const base=folder.nodes.find(n=>['sleeve-back','sleeve-bottom'].includes(n.spec.panelId)).mesh;
      const [band,depth]=glue._previewSize;
      folder.applyFold(pieces,100);
      root.updateMatrixWorld(true);
      // Both hinge lengths already account for the extra sheet inside the seam.
      for(const u of [.2,.5,.8])for(const y of [depth*.25,depth*.75]){
        const outside=point(glue,u*band,y,t);
        const inside=base.worldToLocal(outside);
        assert.ok(Math.abs(inside.z)<1e-6,`糊舌外层与接受面相差 ${inside.z} mm`);
        assert.ok(inside.x>0 && inside.x<band && inside.y>0 && inside.y<base._previewSize[1]);
      }
      if(tpl==='drawer'){
        const tray=new THREE.Box3(),walls={};
        root.traverse(m=>{
          const id=m.userData.panel?.panelId;
          if(id?.startsWith('drawer-'))tray.union(new THREE.Box3().setFromObject(m,true));
          if(id?.startsWith('sleeve-'))walls[id]=new THREE.Box3().setFromObject(m,true);
        });
        const top=walls['sleeve-top'].min.y-tray.max.y,bottom=tray.min.y-new THREE.Box3().setFromObject(glue,true).max.y;
        const left=tray.min.z-walls['sleeve-side-left'].max.z,right=walls['sleeve-side-right'].min.z-tray.max.z;
        assert.ok(top>0 && left>0 && Math.abs(top-bottom)<1e-5 && Math.abs(left-right)<1e-5);
      }
      for(const q of pts)assert.ok(glue._previewSpec.outline.some(([x,y])=>{
        const [u,v]=glue._previewMap(x,y);
        return Math.hypot(u-q[0],v-q[1])<.001;
      }),`切角缺失 ${q}`);
      root.traverse(mesh=>{
        if(!mesh.userData.panel?.panelId?.startsWith('sleeve-'))return;
        const [w,h]=mesh._previewSize;
        const [x,y]=mesh._previewMap(0,0),[a,b]=mesh._previewMap(w,h);
        assert.ok(Math.abs(w-Math.abs(y-b))<.001 && Math.abs(h-Math.abs(x-a))<.001);
      });
    }finally{root.traverse(o=>o.geometry?.dispose());mat.dispose();}
  });
}

for(const t of [.35,.5,.78])test(`抽屉外套 ${t} mm · 四条实折连续，角耳回退，滑入及抽出不挤占内托`,()=>{
  for(const [L,W,H] of assortmentOf('drawer').sizes){
    const s={tpl:'drawer',L,W,H,glue:14,bleed:3},g=geomOf(s,t);
    const pieces=makePieces(s.tpl,L,W,H,t,s.glue,{},g);
    const folder=new Folder(THREE,g.sbb),mat=new THREE.MeshBasicMaterial();
    folder._dims={...s,t};
    const root=folder.build(pieces,t,mat,mat);
    try{
      const {joins,skipped}=folder.sharedCreases;
      assert.equal(joins.length,4);
      assert.ok(joins.every(j=>j.node.piece.tree.panelId==='sleeve-top'));
      assert.ok(skipped.some(j=>j.panelId==='drawer-left'&&j.reason==='assembly-envelope-unverified'));
      const wall=id=>folder.nodes.find(n=>n.spec.panelId===id).mesh;
      const glue=folder.nodes.find(n=>n.spec.shape==='glue').mesh;
      const bounds=m=>new THREE.Box3().setFromObject(m,true);
      const roof=joins.find(j=>j.node.spec.panelId==='sleeve-side-left').parent;
      for(const fold of [75,80,83,86,90,95,100])for(const open of fold===100?[0,15,50,92,95,98,100]:[undefined]){
        folder.applyFold(pieces,fold,open);
        root.updateMatrixWorld(true);
        const tray=bounds(wall('drawer-back')).union(bounds(wall('drawer-front')));
        const top=bounds(roof);
        if(tray.max.x+t<=top.min.x||tray.min.x-t>=top.max.x)continue;
        assert.ok(tray.max.y<top.min.y-1e-4,`${L} / ${fold} / ${open} 顶部 ${top.min.y-tray.max.y}`);
        assert.ok(tray.min.y>bounds(glue).max.y+1e-4);
        assert.ok(tray.min.z>bounds(wall('sleeve-side-left')).max.z+1e-4);
        assert.ok(tray.max.z<bounds(wall('sleeve-side-right')).min.z-1e-4);
      }
    }finally{root.traverse(o=>o.geometry?.dispose());mat.dispose();}
  }
});

test('内外件 · 按真实浮雕区域分配网格，负高度、跨折线和移除工艺均可重算',async()=>{
  const {reliefPanelIds}=await import('../src/render3d/reliefSampling.js');
  const s={tpl:'drawer',L:180,W:100,H:40,glue:14,bleed:3},t=.5,g=geomOf(s,t);
  const W=1160,H=380,atlasSbb=[-3,-3,577,187],field=new Float32Array(W*H);
  const affected=()=>reliefPanelIds(g.panels,{relief:{displacementHeights:field},W,H,atlasSbb},t);
  const mark=(x,y,d)=>{field[(y+3)*2*W+(x+3)*2]=d;};
  assert.deepEqual(affected(),[]);
  mark(380,64,-.22);
  assert.deepEqual(affected(),['sleeve-top']);
  mark(329,82,.07);
  assert.deepEqual(affected(),['sleeve-side-left','sleeve-top']);
  field.fill(0);
  mark(84,80,.1);
  assert.deepEqual(affected(),['drawer-bottom']);
  field.fill(0);
  assert.deepEqual(affected(),[]);
});

test('压纹区域保持全密度与折带索引，移动内抽不重复改写已成型曲面',()=>{
  const s={tpl:'drawer',L:180,W:100,H:40,glue:14,bleed:3},t=.5,g=geomOf(s,t);
  const pieces=makePieces(s.tpl,s.L,s.W,s.H,t,s.glue,{},g);
  const folder=new Folder(THREE,g.sbb),mat=new THREE.MeshBasicMaterial();
  folder._dims={...s,t};folder.hasEmb=true;folder.reliefPanels=['sleeve-top'];
  const root=folder.build(pieces,t,mat,mat);
  try{
    const {records,joins}=folder.sharedCreases;
    assert.equal(joins.length,4);
    const top=records.find(r=>r.mesh.userData.panel?.panelId==='sleeve-top');
    const mesh=top.mesh.geometry;
    assert.ok(mesh.index);
    const count=mesh.attributes.position.count;
    assert.ok(count>=240*223*2&&count<140000);
    const band=new Set(top.samples.map(v=>+v.u.toFixed(4)));
    for(let k=0;k<=12;k++)assert.ok(band.has(+(-k/12).toFixed(4)));
    root.traverse(m=>{
      if(m.isMesh&&m.geometry!==mesh)assert.ok(m.geometry.attributes.position.count<2000);
    });
    const uv=mesh.attributes.uv.array.slice();
    folder.applyFold(pieces,100,0);
    const pos=mesh.attributes.position,v=pos.version;
    folder.applyFold(pieces,100,93);
    assert.equal(pos.version,v);
    folder.applyFold(pieces,52);
    assert.ok(pos.version>v);
    assert.deepEqual(mesh.attributes.uv.array,uv);
  }finally{root.traverse(o=>o.geometry?.dispose());mat.dispose();}
});
