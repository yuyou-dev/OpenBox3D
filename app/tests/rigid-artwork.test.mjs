import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BOX_CATALOG } from '../src/catalog/boxCatalog.js';
import { buildDesign, editDesign, geometryOf, thicknessOf } from '../src/agent/design.js';
import { sheetHit } from '../src/render3d/pickArtwork.js';
import { BoxEngine } from '../src/render3d/engine.js';
import { frameOf, localPoint, panelName } from '../src/design/panelSpace.js';
import { placeLayer } from '../src/design/panelPlacement.js';
import { paperCopyDefaults, paperTargets, alignOnPaper } from '../src/design/rigidPaper.js';
import { batchWarning } from '../src/export/batch.js';
import { deliveryReportOf } from '../src/export/deliveryReport.js';
import { dxfDocument } from '../src/export/dxf.js';
import { makeProject, projectStateOf } from '../src/projects/projects.js';
import { designOverviewOf, designPanelName, mapPoint, visualBoundsOf } from '../src/design/overview.js';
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
  const legacy=['rigid-lid-base','rigid-drawer','rigid-book-magnetic'].includes(tpl)&&!box.parameterValues?.rigidProduction;
  const doc=buildDesign({name:tpl,tpl,box:legacy?{...box,parameterValues:{}}:box});
  if(legacy)doc.box.parameterValues={}; // 已存分件稿，无整纸字段
  const saved=JSON.stringify(doc),copy=JSON.parse(saved);
  const s=copy.box,g=geometryOf(copy),t=thicknessOf(copy);
  const pieces=makePieces(tpl,s.L,s.W,s.H,t,s.glue,s.parameterValues,g);
  const folder=new Folder(T,g.sbb), faceMat=new T.MeshPhysicalMaterial(),coreMat=new T.MeshStandardMaterial();
  folder._dims={...s,t};
  const root=folder.build(pieces,t,faceMat,coreMat);
  function pose(k){folder.applyFold(pieces,k);root.updateMatrixWorld(true);}
  pose(100);
  return {root,s,t,g,pose,pieces,folder,faceMat,coreMat,dispose(){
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
for (const {tplId:tpl} of held) test(tpl+' · 分件旧稿外侧正读、毫米比例与折叠回放',()=>{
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

test('整纸十个面按成盒方向对齐，重复对齐不漂移，底盒四侧避开盖裙',()=>{
  const tpl='rigid-lid-base';
  const g=geometryOf(buildDesign({name:'整纸',tpl,box:{parameterValues:paperCopyDefaults}}));
  const targets=paperTargets(g).filter(a=>a.placement.faceId);
  assert.equal(targets.length,10);
  for(const {placement,frame,key} of targets){
    let l=placeLayer({kind:'shape',w:10,h:4,placement:{...placement,angle:0}},g);
    for(const [action,axis,expected] of [['l',0,8],['r',0,frame.width-8],['cx',0,frame.width/2],['t',1,5],['b',1,frame.height-5],['cy',1,frame.height/2]]){
      const [dx,dy]=alignOnPaper(frame,visualBoundsOf(l),action);
      l={...l,x:l.x+dx,y:l.y+dy};
      const p=localPoint(frame,l.x+5,l.y+2);
      assert.ok(Math.abs(p[axis]-expected)<1e-6,key+' '+action);
      assert.ok(alignOnPaper(frame,visualBoundsOf(l),action).every(d=>Math.abs(d)<1e-6));
    }
  }
});

test('整纸上的手调、字号、再对齐、保存重开、改尺寸与关联工艺均保留同一面位',async()=>{
  globalThis.location={search:''};
  const {store}=await import('../src/state/store.js');
  const placement={panelId:'lid-wrap',faceId:'lid-front',area:'full'};
  const project=buildDesign({name:'正面↑',tpl:'rigid-lid-base',box:{L:160,parameterValues:paperCopyDefaults},
    layers:[{kind:'text',size:5,content:'正面↑',font:'Noto Sans SC',placement}],
    materials:[{category:'emboss',mode:'overlay',direction:'up',target:{scope:'layers',layerIds:[1]}}]});
  const g=geometryOf(project),frame=paperTargets(g).find(a=>a.key==='lid-front').frame;
  store.reset({...await projectStateOf(project),sel:1});
  const patch=changes=>store.set(s=>({layers:s.layers.map(l=>l.id===1?{...l,...changes}:l)}));
  for(const size of [5,10]){
    patch({size});
    const l=store.get().layers[0];
    const [dx,dy]=alignOnPaper(frame,visualBoundsOf(l),'l');
    patch({x:l.x+dx,y:l.y+dy});
  }
  patch({x:store.get().layers[0].x+2});
  const copy=JSON.parse(JSON.stringify(makeProject(store.get(),project.meta)));
  const [art,fx]=(await projectStateOf(copy)).layers;
  assert.equal(art.placement.faceId,'lid-front');
  assert.equal(art.placement.area,'full');
  assert.equal(art.rot,0);
  assert.deepEqual(fx.placement,art.placement);
  assert.ok(Math.abs(visualBoundsOf(art)[0]-frame.origin[0]-5)<1e-6);
  const agent=editDesign(copy,{updates:[{id:1,patch:{x:art.x+1,rot:17}}]});
  const resized=editDesign(agent,{box:{L:200}});
  for(const [doc,x] of [[agent,art.x+1],[resized,art.x+21]]){
    for(const l of doc.design.layers){
      assert.equal(l.placement.faceId,'lid-front');assert.equal(l.rot,17);
      assert.ok(Math.abs(l.x-x)<1e-6);
      const placed=placeLayer(l,geometryOf(doc));
      assert.ok(Math.abs(l.x-placed.x)+Math.abs(l.y-placed.y)<1e-6);
    }
  }
  const reassigned=editDesign(copy,{updates:[{id:1,patch:{panelId:'base-wrap'}}]});
  assert.ok(reassigned.design.layers.every(l=>!l.placement && l.panelId==='base-wrap'));
});

test('全部精装盒的草案诊断、通知和灰板参考件均与生产放行区分',()=>{
  for(const {tplId:tpl} of BOX_CATALOG.filter(e=>e.productClass==='rigid-set-up-box')){
    const doc=buildDesign({name:tpl,tpl}),s={...doc.box,...doc.design},t=thicknessOf(doc);
    const report=deliveryReportOf(s,t);
    assert.equal(report.outputPolicy.productionAllowed,false,tpl);
    assert.equal(report.outputPolicy.proofOnly,true,tpl);
    assert.equal(report.print.dieLines,null,tpl);
    assert.match(batchWarning(report),/禁止投产/,tpl);
    assert.match(batchWarning({...report,missingImageLayerIds:[1]}),/缺图.*禁止投产/,tpl);
    if(report.outputPolicy.dxf)assert.match(dxfDocument(s,{t}).dxf,/999\nDRAFT_UNVERIFIED .*NOT FOR PRODUCTION\n/,tpl);
  }
});

test('审稿展开按纸件取景，包覆区和内贴正读可点选，退出后仍显示原灰板装配',()=>{
  for(const withLiners of [0,1]){
    const {root,s,t,g,folder,pieces,faceMat,dispose}=fixture('rigid-lid-base',{parameterValues:{
      rigidProduction:1, lidLiner:withLiners, baseLiner:withLiners, rigidInsert:1
    }});
    const props={tpl:s.tpl,sourceGeometry:g,fold:0,layers:[],check:'art'};
    const engine=Object.assign(Object.create(BoxEngine.prototype),{
      T,ready:true,props,boxRoot:root,folder,pieces,faceMat,_dims:{...s,t},motionRoot:new T.Group(),
      el:{clientWidth:980,clientHeight:510},camera:new T.PerspectiveCamera(35),
      controls:{target:new T.Vector3(),update(){}},renderer:{setSize(){},capabilities:{maxTextureSize:4096}},
      _partTextureMode:{},_lastBakeInput:{panels:g.panels,bleed:3,layers:[]},
      schedulePartTextures(){},requestRender(){}
    });
    engine.motionRoot.add(root);
    engine.camera.position.set(100,500,100);
    const flat={...props,reviewShot:{view:'展开'}};
    try{
      engine.update(flat);
      const paper=engine.reviewPaper.root,parts=g.rigidProduction.parts.filter(p=>p.kind!=='insert');
      assert.equal(root.visible,false);
      assert.equal(paper.children.length,2+withLiners*2);
      assert.deepEqual([...engine.partTextures.entries.keys()],parts.map(p=>p.id));
      let disposed=0;
      for(const mesh of paper.children){
        mesh.geometry.addEventListener('dispose',()=>disposed++);
        const part=parts.find(p=>p.id===mesh.userData.sourcePanelId);
        assert.equal(mesh.material,faceMat);
        for(const [u,v] of [[.03,.07],[.66,.41],[.95,.95]]){
          const p=mesh.localToWorld(new T.Vector3((u-.5)*part.w,(.5-v)*part.h,0));
          const ndc=p.project(engine.camera);
          assert.ok(Math.max(Math.abs(ndc.x),Math.abs(ndc.y))<1);
          const hit=sheetHit(engine,ndc,g);
          if(part.outline&&u!==.66){assert.equal(hit,null,'修角后空白须穿透');continue;}
          assert.equal(hit.panelId,part.id);
          assert.ok(Math.hypot(hit.sheetMm[0]-part.x-part.w*u,hit.sheetMm[1]-part.y-part.h*v)<.002);
        }
      }
      engine.update({...flat,check:'foil'});
      assert.equal(engine.reviewPaper.root,paper);
      engine.update({...props,reviewShot:{view:'成盒'},fold:100});
      assert.equal(root.visible,true);
      assert.equal(engine.reviewPaper,null);
      assert.equal(disposed,parts.length);
      assert.equal(engine.motionRoot.children.length,1);
      engine.update(flat);
      engine.update(props); // 从展开切回同为 0% 的装配进度
      assert.equal(root.visible,true);
      assert.equal(engine.partTextures.root,root);
      assert.equal(engine.motionRoot.children.length,1);
    }finally{
      engine.partTextures?.dispose();
      engine.clearReviewPaper();
      dispose();
    }
  }
});
