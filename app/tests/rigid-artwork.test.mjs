import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BOX_CATALOG } from '../src/catalog/boxCatalog.js';
import { buildDesign, geometryOf, thicknessOf } from '../src/agent/design.js';
import { sheetHit } from '../src/render3d/pickArtwork.js';
import { frameOf, localPoint, panelName } from '../src/design/panelSpace.js';
import { designOverviewOf, designPanelName, mapPoint } from '../src/design/overview.js';
import { Folder, makePieces } from '../src/render3d/fold.js';
import { generateBoxGLB } from '../src/render3d/gltfExport.js';

const X=new T.Vector3(1,0,0),Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1);
const neg=v=>v.clone().negate();
const near=(a,b,label)=>assert.ok(a.distanceTo(b)<.002,label+'  '+a.toArray()+' ≠ '+b.toArray());
const sheet=(g,uv)=>{
  const [x,y,X,Y]=g.sbb;
  return [x+uv.x*(X-x),y+(1-uv.y)*(Y-y)];
};
function fixture(tpl,box={}) {
  const doc=buildDesign({name:tpl,tpl,box});
  const saved=JSON.stringify(doc),copy=JSON.parse(saved);
  const s=copy.box,g=geometryOf(copy),t=thicknessOf(copy);
  const pieces=makePieces(tpl,s.L,s.W,s.H,t,s.glue,s.parameterValues,g);
  const folder=new Folder(T,g.sbb), faceMat=new T.MeshPhysicalMaterial(),coreMat=new T.MeshStandardMaterial();
  folder._dims={...s,t};
  const root=folder.build(pieces,t,faceMat,coreMat);
  function pose(k){folder.applyFold(pieces,k);root.updateMatrixWorld(true);}
  pose(100);
  return {root,s,t,g,pose,folder,faceMat,coreMat,dispose(){
    root.traverse(o=>o.geometry?.dispose());faceMat.dispose();coreMat.dispose();
    assert.equal(JSON.stringify(copy),saved,'预览不得改写工程');
  }};
}

// 从实际网格的外侧大三角形恢复图稿的两个阅读轴。不能用同一个预览映射函数自证方向。
function axes(m,g,panel) {
  const geo=m.geometry,{position,uv,normal}=geo.attributes;
  const frame=frameOf(panel);
  let area=0,basis;
  for(let i=0;i<(geo.index?.count??position.count);i+=3){
    const ids=[i,i+1,i+2].map(k=>geo.index?geo.index.getX(k):k);
    if(ids.some(j=>normal.getZ(j)<.99))continue;
    const [o,a,b]=ids.map(j=>new T.Vector3().fromBufferAttribute(position,j).applyMatrix4(m.matrixWorld));
    const [q,u,v]=ids.map(j=>new T.Vector2(...localPoint(frame,...sheet(g,new T.Vector2().fromBufferAttribute(uv,j)))));
    a.sub(o); b.sub(o); u.sub(q); v.sub(q);
    const det=u.cross(v);
    if(Math.abs(det)<=area)continue;
    area=Math.abs(det);
    const right=a.clone().multiplyScalar(v.y).addScaledVector(b,-u.y).divideScalar(det);
    const up=a.clone().multiplyScalar(v.x).addScaledVector(b,-u.x).divideScalar(det);
    basis={right,up,normal:Z.clone().transformDirection(m.matrixWorld)};
  }
  assert.ok(area>1e-3,panel.panelId+' 缺少有效外表面');
  return basis;
}
const held=BOX_CATALOG.filter(e=>e.productClass==='rigid-set-up-box');
for (const {tplId:tpl} of held) test(tpl+' · 外侧正读、毫米比例与折叠回放',()=>{
  const {root,s,t,g,pose,dispose}=fixture(tpl);
  try {
    const meshes=new Map();
    root.traverse(o=>{if(o.userData.panel?.panelId)meshes.set(o.userData.panel.panelId,o);});
    assert.equal(meshes.size,g.panels.length);
    const matrices=[...meshes.values()].map(o=>o.matrixWorld.toArray());
    for(const k of [0,50,100,70,85,100]){
      pose(k);
      for(const m of meshes.values())assert.ok(m.matrixWorld.elements.every(Number.isFinite));
      if(k===100)assert.deepEqual([...meshes.values()].map(o=>o.matrixWorld.toArray()),matrices);
    }
    const layout=designOverviewOf(s,t,g);
    assert.ok(layout);
    for(const p of g.panels) {
      const id=p.panelId,m=meshes.get(id);
      assert.ok(m,id);
      const {right,up,normal}=axes(m,g,p);
      near(right.clone().cross(up),normal,id+' 镜像');
      assert.ok(Math.abs(right.length()-1)<.002 && Math.abs(up.length()-1)<.002,id+' 非等比');
      if(Math.abs(normal.y)<.001) {
        const inverted=id.startsWith('upper-caddy-');
        near(up,inverted?neg(Y):Y,id+' 上方');
        if(id.endsWith('-front')||id.endsWith('-flap'))near(normal,Z,id);
        if(id.endsWith('-back'))near(normal,neg(Z),id);
        if(id==='rigid-sleeve-right'||id==='rigid-sleeve-left'){
          const front=id.endsWith('-right');
          near(normal,front?Z:neg(Z),id);
          assert.equal(panelName(id),front?'外套正面':'外套背面');
          assert.equal(designPanelName(g,p),panelName(id));
          assert.equal(layout.maps.get(id).target[1]>layout.maps.get('rigid-sleeve-top').target[1],front);
        }
      }else if(!id.includes('caddy')){
        near(right,X,id+' 水平');
        near(up,normal.y>0?neg(Z):Z,id+' 垂直');
        if(p.role==='hero'||id.endsWith('-lid'))near(normal,Y,id+' 盖面');
        if(/-bottom$|^base-plate$|^sleeve-floor$|^lower-base$/.test(id))near(normal,neg(Y),id+' 外底');
      }
      if(['lid-top','book-lid','collapsible-lid','door-left-lid','door-right-lid','friction-lid','lid-plate','case-lid-top','lid-front'].includes(id)){
        const mapping=layout.maps.get(id);
        assert.ok(Math.abs((mapping.angle+frameOf(p).angle)%360)<1e-6,id+' 展开图读向');
      }
    }
    for(const [top,front] of [['lid-top','lid-front'],['case-lid-top','case-lid-front'],['lid-plate','lid-wall-0']]){
      if(!layout.maps.has(top)||tpl==='custom-heart-lid-base')continue;
      assert.ok(layout.maps.get(front).target[1]>layout.maps.get(top).target[1],front+' 盖正面必须在顶面下方');
    }
    for (const h of g.holes.filter(h=>Number.isFinite(h.cx))) {
      const m=layout.maps.get(h.panelId);
      near(new T.Vector2(...mapPoint(m,mapPoint(m,[h.cx,h.cy]),true)),new T.Vector2(h.cx,h.cy),h.id);
    }
  } finally {dispose();}
});

globalThis.FileReader=class {readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onloadend()})}};
function ray(root,origin,dir) {
  const surfaces=[];
  root.traverseVisible(m=>{if(m.isMesh)surfaces.push(m);});
  const hit=new T.Raycaster(origin,dir).intersectObjects(surfaces,false)[0];
  assert.ok(hit?.uv,'射线漏面');
  return hit;
}
for(const production of [0,1]) test('天地盖真实包覆与静态 GLB 回读 · '+(production?'整纸':'旧分面'),async()=>{
  for(const [L,W,matId] of [[160,110,'grey20'],[230,80,'grey25'],[100,180,'grey20']]){
    const {root,s,t,g,folder,faceMat,coreMat,dispose}=fixture('rigid-lid-base',{L,W,matId,parameterValues:{rigidProduction:production}});
    try {
      const check=scene=>{
        scene.updateMatrixWorld(true);
        for(const [prefix,y] of [['lid',s.H-12],['base',10]])for(const [side,n] of [['front',Z],['right',X],['back',neg(Z)],['left',neg(X)]]){
          const center=new T.Vector3(L/2,y,-W/2).addScaledVector(n,500);
          const sample=(x,y)=>{
            const hit=ray(scene,center.clone().addScaledVector(Y.clone().cross(n),x).addScaledVector(Y,y),neg(n));
            assert.equal(hit.object.userData.sourcePanelId,prefix+'-'+(production?'wrap':side));
            return new T.Vector2(...sheet(g,hit.uv));
          };
          const p=sample(0,0),r=sample(10,0).sub(p),u=sample(0,8).sub(p);
          assert.ok(Math.abs(r.length()-10)<.01&&Math.abs(u.length()-8)<.01,side+' 10 × 8 mm');
          assert.ok(r.cross(u)<-79.9,side+' 镜像');
          if(!production||side==='front')near(u,new T.Vector2(0,-8),side+' 方向');
          if(production){
            const frame=frameOf(g.rigidProduction.faces.find(f=>f.id===prefix+'-'+side));
            near(r,new T.Vector2(...frame.right).multiplyScalar(10),side+' 水平读向');
            near(u,new T.Vector2(...frame.down).multiplyScalar(-8),side+' 垂直读向');
            const camera=new T.OrthographicCamera(-80,80,60,-60,.1,1200);
            camera.position.copy(center);camera.lookAt(center.clone().sub(n));camera.updateMatrixWorld();
            const hit=sheetHit({boxRoot:scene,camera,folder},new T.Vector2(0,0),g);
            assert.equal(hit.panelId,prefix+'-wrap');assert.equal(hit.faceId,prefix+'-'+side);
            near(new T.Vector2(...hit.localMm),new T.Vector2(...localPoint(frame,...p.toArray())),side+' 点选反算');
          }
        }
      };
      check(root);
      const {buffer}=await generateBoxGLB({ready:true,boxRoot:root,props:s,faceMat,coreMat,folder},{animation:false,meters:false});
      const {scene}=await new GLTFLoader().parseAsync(buffer,'');
      check(scene);scene.traverse(m=>{m.geometry?.dispose();m.material?.dispose();});
      for(const cover of folder.rigidTrayCovers) for(const m of cover.children) {
        const source=g.panels.find(p=>p.panelId===m.userData.sourcePanelId);
        assert.ok(source,m.name);
        const frame=frameOf({...source,up:'top'}),uv=m.geometry.attributes.uv;
        for(let j=0;j<uv.count;j++){
          const [x,y]=localPoint(frame,...sheet(g,new T.Vector2().fromBufferAttribute(uv,j)));
          assert.ok(x>=-.001&&x<=frame.width+.001&&y>=-.001&&y<=frame.height+.001,m.name+' 采样越界');
        }
      }
    } finally {dispose();}
  }
});
