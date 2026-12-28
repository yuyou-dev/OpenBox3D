import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Folder,makePieces} from '../src/render3d/fold.js';
import {geomOf} from '../src/dieline/geom.js';
import {rigidWrapGeomOf} from '../src/dieline/rigidWrap.js';

test('天地盖包边沿用面纸通道，十块板件的几何、外面 UV 和装配保持不变',()=>{
  const state={tpl:'rigid-lid-base',L:180,W:180,H:55,glue:32},t=2;
  const face=new T.MeshPhysicalMaterial(),core=new T.MeshStandardMaterial(),inner=[.0002,.9998];
  const build=wrapped=>{
    const pieces=makePieces(state.tpl,state.L,state.W,state.H,t,state.glue);
    if(!wrapped){const visit=n=>{n.wrappedEdges=false;(n.kids||[]).forEach(visit);};pieces.forEach(p=>{delete p.trayCover;visit(p.tree);});}
    const folder=new Folder(T,geomOf(state,t).sbb,inner);
    folder._dims={L:state.L,W:state.W,H:state.H,t};
    const root=folder.build(pieces,t,face,core),meshes=[];
    root.traverse(n=>{if(n.userData.panel)meshes.push(n);});
    return {folder,pieces,root,meshes};
  };
  const wrapped=build(true),bare=build(false);
  try{
    assert.equal(wrapped.meshes.length,10);
    for(let i=0;i<10;i++){
      const a=wrapped.meshes[i].geometry,b=bare.meshes[i].geometry;
      assert.deepEqual(a.attributes.position.array,b.attributes.position.array);
      assert.deepEqual(a.attributes.normal.array,b.attributes.normal.array);
      assert.deepEqual(a.index.array,b.index.array);
      assert.ok(a.groups.every(g=>g.materialIndex===0));
      for(let j=0;j<a.attributes.position.count;j++){
        if(Math.abs(a.attributes.normal.getZ(j))<.5){
          assert.ok(Math.abs(a.attributes.uv.getX(j)-inner[0])<1e-7);
          assert.ok(Math.abs(a.attributes.uv.getY(j)-inner[1])<1e-7);
        }else{
          assert.equal(a.attributes.uv.getX(j),b.attributes.uv.getX(j));
          assert.equal(a.attributes.uv.getY(j),b.attributes.uv.getY(j));
        }
      }
    }
    for(const fold of [0,50,80,100]){
      for(const result of [wrapped,bare]){result.folder.applyFold(result.pieces,fold);result.root.updateMatrixWorld(true);}
      wrapped.meshes.forEach((n,i)=>assert.deepEqual(n.matrixWorld.elements,bare.meshes[i].matrixWorld.elements));
    }
  }finally{for(const result of [wrapped,bare])result.root.traverse(n=>n.geometry?.dispose());face.dispose();core.dispose();}
});

test('普通卡纸厚度边仍使用纸芯材质',()=>{
  const folder=new Folder(T,[0,0,100,100]),face=new T.MeshPhysicalMaterial(),core=new T.MeshStandardMaterial();
  const pieces=makePieces('rte',80,40,120,.45,14),root=folder.build(pieces,.45,face,core);
  try{assert.ok(folder.nodes[0].mesh.geometry.groups.some(g=>g.materialIndex===1));}
  finally{root.traverse(n=>n.geometry?.dispose());face.dispose();core.dispose();}
});

test('连续包覆跨过水平与竖直断层，圆角相切，开口保持贯通且随装配移动',()=>{
  const s={tpl:'rigid-lid-base',L:180,W:140,H:55,glue:32},t=2;
  const folder=new Folder(T,geomOf(s,t).sbb);folder._dims={...s,t};
  const face=new T.MeshPhysicalMaterial(),core=new T.MeshStandardMaterial(),pieces=makePieces(s.tpl,s.L,s.W,s.H,t,s.glue),root=folder.build(pieces,t,face,core);
  try{
    assert.equal(folder.rigidTrayCovers.length,2);
    const cover=folder.rigidTrayCovers[0].clone(true);cover.visible=true;cover.updateMatrixWorld(true);
    const hit=(p,d)=>new T.Raycaster(new T.Vector3(...p),new T.Vector3(...d).normalize()).intersectObject(cover,true)[0];
    // 原顶板在 x<0 没有实体，原竖角在 x<0,y<0 是缺口；新表面须真正遮住。
    assert.ok(Math.abs(hit([-1,70,10],[0,0,-1]).point.z-2.12)<1e-5);
    assert.ok(Math.abs(hit([-10,-1,-20],[1,0,0]).point.x+2.12)<1e-5);
    const r=.6,c=[-2.12+r,-2.12+r,2.12-r],n=new T.Vector3(-.5,-.5,Math.SQRT1_2),p=new T.Vector3(...c).addScaledVector(n,r);
    const corner=hit(p.clone().addScaledVector(n,10).toArray(),n.clone().negate().toArray());
    assert.ok(corner.point.distanceTo(p)<.006,'三面圆角无台阶或裂口');
    // 外底朝上时沿内腔向外射线只在顶面相交，不能封住盒口。
    face.side=T.DoubleSide;
    assert.ok(Math.abs(hit([90,70,-70],[0,0,1]).point.z-2.12)<1e-5);
    for(const fold of [0,50,67,68,85,100]){
      folder.applyFold(pieces,fold);root.updateMatrixWorld(true);
      folder.rigidTrayCovers.forEach((g,i)=>{assert.equal(g.visible,fold>=68);assert.equal(g.parent,pieces[i].pg);assert.deepEqual(g.matrixWorld.elements,pieces[i].pg.matrixWorld.elements);});
    }
    const rounded=cover.children.filter(m=>m.name==='三面圆角');
    assert.equal(rounded.length,4);
    for(const m of rounded){const n=m.geometry.attributes.normal;for(let i=0;i<n.count;i++)assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(n,i).length()-1)<1e-6);}
    assert.ok(cover.children[0].geometry.attributes.uv.array.every(Number.isFinite));
    assert.ok(makePieces('rigid-lid-window',180,140,55,2,32).every(p=>!p.trayCover),'开窗变体不被包覆层封窗');
  }finally{root.traverse(n=>n.geometry?.dispose());face.dispose();core.dispose();}
});

test('天地盖分面旧稿和整纸副本按同一展开包边扣板厚，八条内翻边分别止于盖、底内深',()=>{
  const state={tpl:'rigid-lid-base',L:180,W:140,H:55,glue:32};
  for(const rigidProduction of [0,1]){
    for(const [t,wrapTurnIn,lid,base] of [[2,undefined,18,18],[2,18,16,16],[2,20,18,18],[2.5,20,17.5,17.5],[2,40,32,38]]){
      const values={rigidProduction,lidLiner:0,baseLiner:0,rigidInsert:0};
      if(wrapTurnIn!==undefined)values.wrapTurnIn=wrapTurnIn;
      const s={...state,parameterValues:values},g=geomOf(s,t),allowance=wrapTurnIn??20;
      assert.deepEqual(g.rigidReturn,{allowance,board:t,lid,base,limited:allowance===40});
      assert.equal(rigidWrapGeomOf(s,t).wrapTurnIn,allowance);
      if(rigidProduction)assert.deepEqual(g.rigidProduction.parts.map(p=>p.turn),[allowance,allowance]);
      else assert.deepEqual(g.segs,geomOf(state,t).segs);
      const pieces=makePieces(s.tpl,s.L,s.W,s.H,t,s.glue,values,g);
      const folder=new Folder(T,g.sbb),face=new T.MeshPhysicalMaterial(),core=new T.MeshStandardMaterial();
      folder._dims={...s,t};
      const root=folder.build(pieces,t,face,core);
      try{
        folder.applyFold(pieces,100);
        assert.equal(folder.rigidTrayCovers.length,2);
        for(const [i,cover] of folder.rigidTrayCovers.entries()){
          const expected=pieces[i].asm?lid:base;
          assert.equal(cover.userData.productionCut,false);
          assert.equal(cover.userData.turnInMm,allowance);
          assert.equal(cover.userData.innerReturnMm,expected);
          const returns=cover.children.filter(mesh=>mesh.name==='盒口内翻边');
          assert.equal(returns.length,4);
          for(const {geometry} of returns){
            geometry.computeBoundingBox();
            const {max,min}=geometry.boundingBox;
            assert.ok(Math.abs(max.z-min.z-expected)<1e-5);
          }
        }
      }finally{root.traverse(o=>o.geometry?.dispose());face.dispose();core.dispose();}
    }
  }
  assert.equal(geomOf({...state,tpl:'rigid-lid-window'},2).rigidReturn,undefined);
  assert.equal(geomOf({...state,tpl:'lidbase'},.45).rigidReturn,undefined);
});
