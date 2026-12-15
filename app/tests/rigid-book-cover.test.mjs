import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { Folder, makePieces } from '../src/render3d/fold.js';
import { geomOf } from '../src/dieline/geom.js';

test('书型成品包覆跨过盖沿和竖条，保留原板件与折叠动作', () => {
  const s = { tpl:'rigid-book-magnetic', L:220, W:150, H:25, glue:20 }, t=2;
  const material = new T.MeshPhysicalMaterial(), core = new T.MeshStandardMaterial();
  const build = enabled => {
    const pieces=makePieces(s.tpl,s.L,s.W,s.H,t,s.glue);
    if(!enabled) pieces[0].bookCover=false;
    const folder=new Folder(T,geomOf(s,t).sbb);folder._dims={...s,t};
    const root=folder.build(pieces,t,material,core),panels=[];
    root.traverse(n=>{if(n.userData.panel)panels.push(n);});
    return {pieces,folder,root,panels};
  };
  const a=build(true),b=build(false),cover=a.folder.rigidBookCovers[0];
  try {
    assert.equal(a.panels.length,7);
    for(let i=0;i<7;i++) {
      assert.deepEqual(a.panels[i].geometry.attributes.position.array,b.panels[i].geometry.attributes.position.array);
      assert.deepEqual(a.panels[i].geometry.attributes.uv.array,b.panels[i].geometry.attributes.uv.array);
    }
    for(const fold of [0,50,68,90,99,100]) {
      for(const result of [a,b]) {result.folder.applyFold(result.pieces,fold);result.root.updateMatrixWorld(true);}
      assert.equal(cover.visible,fold===100);
      a.panels.forEach((n,i)=>assert.deepEqual(n.matrixWorld.elements,b.panels[i].matrixWorld.elements));
    }
    // 在部件局部坐标中沿盖面和竖条交界射线，包覆须先于旧灰板被击中。
    const inverse=a.pieces[0].pg.matrixWorld.clone().invert();
    const skin=cover.clone();skin.matrix.copy(new T.Matrix4());skin.updateMatrixWorld(true);
    const old=new T.Group();
    for(const mesh of a.panels){const copy=mesh.clone();copy.matrixAutoUpdate=false;copy.matrix.multiplyMatrices(inverse,mesh.matrixWorld);old.add(copy);}
    old.updateMatrixWorld(true);
    const bb=new T.Box3().setFromObject(skin),c=bb.getCenter(new T.Vector3());
    const hit=(object,point,direction)=>new T.Raycaster(new T.Vector3(...point),new T.Vector3(...direction)).intersectObject(object,true)[0];
    for(const [p,d] of [[[c.x,c.y,bb.min.z-10],[0,0,1]],[[bb.min.x-10,c.y,bb.min.z+1],[1,0,0]],[[bb.min.x-10,bb.min.y+1,c.z],[1,0,0]]]) {
      const outer=hit(skin,p,d),inner=hit(old,p,d);
      assert.ok(outer,'包覆无开缝');
      if(inner)assert.ok(outer.distance<inner.distance,'遮盖原台阶及竖条');
    }
    const uv=cover.geometry.attributes.uv;
    assert.ok(uv.array.every(Number.isFinite));
    // 顶盖中心的真实 UV 仍命中翻盖原图集，而非其它面或纸芯区。
    const top=hit(skin,[c.x,c.y,bb.min.z-10],[0,0,1]);
    const panel=geomOf(s,t).panels.find(p=>p.panelId==='book-lid');
    const [sx,sy,ex,ey]=a.folder.sbb;
    const x=top.uv.x*(ex-sx)+sx,y=(1-top.uv.y)*(ey-sy)+sy;
    assert.ok(x>=0 && x<=s.L && y>=199 && y<=349);
    assert.equal(cover.userData.productionCut,false);
    assert.ok(makePieces('rigid-book-window',220,150,25,2,20).every(p=>!p.bookCover));
  } finally {
    for(const result of [a,b])result.root.traverse(n=>n.geometry?.dispose());
    material.dispose();core.dispose();
  }
});
