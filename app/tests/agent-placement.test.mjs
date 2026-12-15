import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import * as T from 'three';
import {featuredIds} from '../src/catalog/assortment.js';
import {createDesign,editDesign,geometryOf,inspectProject} from '../src/agent/design.js';
import {localPoint,sheetPoint} from '../src/design/panelSpace.js';
import {panelBridges,placeLayer} from '../src/design/panelPlacement.js';
import {clipPtsOf} from '../src/design/containers.js';
import {bboxOf} from '../src/design/layers.js';
import {layersAt,sheetHit} from '../src/render3d/pickArtwork.js';
import {makeProject,projectStateOf} from '../src/projects/projects.js';
const make=(options={})=>createDesign({tpl:'ste',name:'测试排版',...options});
const eq=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} 与 ${b}`);
const front={panelId:'front'};
const title={kind:'text',content:'FIORE',font:'Noto Sans SC',size:5,placement:front};
const bar={kind:'shape',placement:{...front,across:['side-right'],widthRatio:1},h:2};
const approx=(a,b)=>a.forEach((v,k)=>eq(v,b[k]));

test('各款所有可印面局部点可逆，文字基线、相对角度和缩放遵循阅读方向',()=>{
  for(const tpl of featuredIds) {
    const project=make({tpl}),g=geometryOf(project),{geometry}=inspectProject(project);
    assert.ok(geometry.bridges.length);
    for(const {panelId,local} of geometry.panels) {
      const {width,height,angle}=local;
      const coords=[width*.29+2,height*.71-3];
      const layer=placeLayer({...title,placement:{panelId,u:.29,v:.71,dxMm:2,dyMm:-3,angle:6,sizeRatio:.1}},g);
      const [x,y,w,h]=bboxOf(layer);
      approx([x+w/2,y+h/2],sheetPoint(local,...coords));
      approx(localPoint(local,x+w/2,y+h/2),coords);
      eq(layer.size,.1*Math.min(width,height));
      assert.equal(layer.rot,angle+6);
      const top=placeLayer({kind:'shape',w:4,h:6,placement:{panelId,anchor:'top-left'}},g);
      approx(localPoint(local,top.x+2,top.y+3),[2,3]);
    }
  }
});

test('正面至右侧和四面环绕按真实尺寸重排，切缝和非连续件拒绝',()=>{
  const first=make({layers:[bar]}),layer=first.design.layers[0];
  eq(layer.w,120.9);eq(layer.x,40.45);
  const wrap=make({layers:[{...bar,placement:{panelId:'side-left',across:['front','side-right','back'],widthRatio:1}}]});
  const next=editDesign(wrap,{box:{L:88,H:135}});
  const ribbon=next.design.layers[0];
  assert.equal(ribbon.scope,'sheet');assert.equal(ribbon.panelId,undefined);
  eq(ribbon.x,0);eq(ribbon.w,258.25);eq(ribbon.y,135.45/2-1);
  const broken=structuredClone(geometryOf(first));
  const link=panelBridges(broken).find(b=>b.from==='front'&&b.to==='side-right');
  broken.segs.push({t:'cut',pts:link.pts});
  assert.throws(()=>placeLayer(bar,broken),/切口/);
  for(const [tpl,panelId,to] of [['ste','back','side-left'],['drawer','drawer-right','sleeve-side-left'],['lidbase','base-right','lid-left']])
    assert.throws(()=>make({tpl,layers:[{...bar,placement:{panelId,across:[to],widthRatio:1}}]}),/连续压线/);
  assert.throws(()=>make({layers:[{...bar,x:10}]}),/绝对/);
});

test('跨面切回单面后图稿与工艺同步恢复裁切，范围冲突和不存在的面均拒绝',()=>{
  const original=make({layers:[bar],materials:[{category:'foil',mode:'overlay',target:{scope:'layers',layerIds:[1]}}]});
  const change=(p,patch)=>editDesign(p,{updates:[{id:1,patch}]});
  const single=change(original,{panelId:'front',x:35,y:80,w:16,h:4});
  const {panels}=geometryOf(single);
  const pts=panels.find(p=>p.panelId==='front').pts;
  assert.equal(single.design.layers.length,2);
  for(const layer of single.design.layers) {
    assert.equal(layer.scope,undefined);
    assert.equal(layer.placement,undefined);
    assert.deepEqual(clipPtsOf(panels,layer),pts);
  }
  for(const layer of change(single,{scope:'sheet'}).design.layers) {
    assert.equal(layer.panelId,undefined);
    assert.equal(clipPtsOf(panels,layer),null);
  }
  assert.throws(()=>change(original,{panelId:'missing'}),/不存在/);
  assert.throws(()=>change(original,{panelId:'front',scope:'sheet'}),/不能同时/);
  assert.equal(original.design.layers[0].scope,'sheet');
  const legacy=structuredClone(original);
  legacy.design.layers[0].panelId='front';
  assert.equal(change(legacy,{panelId:'front'}).design.layers[0].scope,undefined);
  assert.equal(change(legacy,{color:'#aba083'}).design.layers[0].scope,'sheet');
});

test('锁定工艺的间接改写和受保护的文字、字体、Logo、指定层均拒绝',()=>{
  const source=make({layers:[title],materials:[{category:'foil',mode:'overlay',target:{scope:'layers',layerIds:[1]},parameters:{foilRoughness3d:.2}}]});
  const p=editDesign(source,{updates:[{id:2,patch:{locked:true}}]});
  for(const op of [{remove:[1]},{box:{H:140}},{updates:[{id:1,patch:{content:'Rose'}}]}])assert.throws(()=>editDesign(p,op),/锁定/);
  for(const [preserve,patch] of [[{text:true},{content:'Rose'}],[{fonts:true},{weight:500}],[{layerIds:[1]},{x:77}],[{logoLayerIds:[1]},{color:'#af3671'}]])
    assert.throws(()=>editDesign(source,{preserve,updates:[{id:1,patch}]}),/保留|保护/);
  assert.throws(()=>editDesign(source,{preserve:{layerIds:['1']}}),/不存在/);
  const detached=editDesign(source,{updates:[{id:1,patch:{x:71}}]});
  assert.equal(detached.design.layers[0].placement,undefined);
  assert.equal(detached.design.layers[1].x,71);
});

test('单次远端改稿撤销和重做包含版面、结构、工艺和影棚，保留最新存储身份',async()=>{
  globalThis.location={search:''};
  const {store}=await import('../src/state/store.js');
  const p=make({layers:[title,bar]});
  const next=editDesign(p,{box:{H:150},scenePresetId:'paper-sidelight',previewEffects:{foil:false},updates:[{id:1,patch:{content:'山茶'}}]});
  store.reset(await projectStateOf(p));
  const prior=makeProject(store.get(),p.meta);
  store.acceptAgent(await projectStateOf(next));
  const changed=makeProject(store.get(),next.meta);
  for(const [op,expected] of [['undo',prior],['redo',changed]]) {
    store[op]();
    const actual=makeProject(store.get(),next.meta);
    for(const key of ['box','design','appearance','scene']) assert.deepEqual(actual[key],expected[key]);
    assert.equal(store.get().projectOriginal.meta.updatedAt,next.meta.updatedAt);
  }
  store.set({layers:store.get().layers.map(l=>l.id===1?{...l,x:14}:l)});
  assert.equal(store.get().layers[0].placement,undefined);
  assert.deepEqual(store.get().layers[1].placement,bar.placement);
});

test('物体真实射线取原始 UV，不能误用局部高清贴图坐标。透明区域可选到底层',()=>{
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,100);
  camera.position.z=4;camera.updateMatrixWorld();
  const boxRoot=new T.Group(),mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial());
  boxRoot.add(mesh);boxRoot.updateMatrixWorld(true);
  const uv=mesh.geometry.attributes.uv.array.slice();
  mesh.geometry.attributes.uv.array.fill(.85);
  const byMesh=new Map([[mesh,{id:'front',bindings:[{mesh,uv}]}]]);
  const engine={camera,boxRoot,folder:{sbb:[0,0,50,40],innerUV:[0,1]},partTextures:{byMesh}};
  const g={panels:[{...front,up:'top',pts:[[0,0],[50,0],[50,40],[0,40]]}]};
  const hit=sheetHit(engine,new T.Vector2(.2,.5),g);
  assert.deepEqual(hit.sheetMm,[30,10]);
  const layers=[{...front,kind:'shape',w:45,h:30,x:2,y:2,visible:true,id:1},{...title,x:40,y:19,id:2,visible:true},{kind:'shape',...front,x:28,y:9,w:4,h:2,visible:true,id:3,opacity:0}];
  assert.deepEqual(layersAt(hit,layers,createCanvas(5,5)),[1]);
  layers[2].opacity=1;
  assert.deepEqual(layersAt(hit,layers,createCanvas(5,5)),[3,1]);
  mesh.geometry.dispose();mesh.material.dispose();
});
