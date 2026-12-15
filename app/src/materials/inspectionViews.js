import * as THREE from 'three';
import {RectAreaLightUniformsLib} from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import {bboxOf} from '../design/layers.js';
import {frameOf,sheetPoint} from '../design/panelSpace.js';

// Invert the actual folded mesh → sheet transform, including rotated side
// panels. Atlas UVs may already have been replaced by per-part textures.
function sheetToMesh(mesh) {
  const map=mesh._previewMap;
  const [x,y]=map(0,0),[a,b]=map(1,0),[c,d]=map(0,1);
  const det=(a-x)*(d-y)-(b-y)*(c-x);
  return (X,Y)=>[((X-x)*(d-y)-(Y-y)*(c-x))/det,((Y-y)*(a-x)-(X-x)*(b-y))/det];
}

export function materialDetailView(root,layers,focus={},panels=[]) {
  const visible=layers.filter(l=>l.visible!==false);
  const requested=visible.find(l=>l.id===focus.layerId && focus.layerId!=null);
  if(focus.layerId!=null && !requested) throw Error('请指定可见的图层 ID');
  if(focus.panelId && requested?.panelId && requested.panelId!==focus.panelId) throw Error('所选面与图层不符，请重新读取选区');
  const panelId=focus.panelId||requested?.panelId;
  if(requested && !panelId)throw Error('跨面图层请指定 panelId 和面内观察点 u/v');
  const areas=new Map();
  for(const l of visible)if(l.finish && l.finish!=='none' && l.panelId) {
    areas.set(l.panelId,Math.max(areas.get(l.panelId)||0,(l.w||l.size||1)*(l.h||l.size||1)));
  }
  let mesh;
  root.updateMatrixWorld(true);
  root.traverse(o=>{
    const id=o.userData.panel?.panelId;
    if(o._previewSize && (panelId?id===panelId:areas.has(id) && (!mesh || areas.get(id)>areas.get(mesh.userData.panel.panelId))))mesh=o;
  });
  if (!mesh && panelId) throw Error(`无法在真实折叠网格定位 ${panelId}，请选择可印平面`);
  if (!mesh) return null;
  const [width,height]=mesh._previewSize;
  const panel=panels.find(p=>p.panelId===mesh.userData.panel.panelId);
  let x=width/2,y=height/2,up=new THREE.Vector3(0,1,0),sheetMm;
  if(mesh._previewMap && panel?.up){
    const frame=frameOf(panel),inverse=sheetToMesh(mesh);
    if(requested && requested.panelId && focus.u==null && focus.v==null){
      const [l,t,w,h]=bboxOf(requested);
      sheetMm=[l+w/2,t+h/2];
    }else sheetMm=sheetPoint(frame,(focus.u??.5)*frame.width,(focus.v??.5)*frame.height);
    [x,y]=inverse(...sheetMm);
    if(!(x>=-.01 && x<=width+.01 && y>=-.01 && y<=height+.01))throw Error('观察点超出面板，请重新指定 u/v');
    const [a,b]=inverse(sheetMm[0]-frame.down[0],sheetMm[1]-frame.down[1]);
    up.set(a-x,b-y,0).normalize();
  }else if(requested||focus.u!=null||focus.v!=null){
    throw Error('当前预览缺少面向或刀版映射，无法定位观察点。请刷新模型或选择可印平面');
  }
  mesh.geometry.computeBoundingBox();
  const target=new THREE.Vector3(x,y,mesh.geometry.boundingBox.max.z).applyMatrix4(mesh.matrixWorld);
  const normal=new THREE.Vector3(0,0,1).transformDirection(mesh.matrixWorld);
  up.transformDirection(mesh.matrixWorld);
  const tangent=new THREE.Vector3().crossVectors(up,normal);
  const spanMm=focus.spanMm??Math.min(width,height)*.55;
  const distance=spanMm/(2*Math.tan(THREE.MathUtils.degToRad(17.5)));
  const position=target.clone().addScaledVector(normal,distance*Math.cos(Math.PI/6)).addScaledVector(tangent,distance*.5);
  return {mesh,panelId:mesh.userData.panel.panelId,layerId:requested?.id,sheetMm,target,position,up,normal,spanMm,
    vertices:mesh.geometry.attributes.position.count,note:'近景按刀版定位，开孔、邻件和遮挡按真实姿态保留。法线高光不证明几何精度。'};
}

// 补充验纹灯仅用于同材质对照，不写入工程影棚，不作为最终展示灯光。
export function withReliefLighting(engine, detail, capture) {
  const lights = []; engine.scene.traverse(object => { if (object.isLight) { lights.push([object, object.visible]); object.visible = false; } });
  const previousIntensity = engine.scene.environmentIntensity, previousExposure = engine.renderer.toneMappingExposure;
  const key = new THREE.DirectionalLight('#ffffff', 4.6), fill = new THREE.HemisphereLight('#ffffff', '#666666', .08);
  const direction = detail.normal;
  const tangent = new THREE.Vector3().crossVectors(detail.up, direction).normalize();
  key.position.copy(detail.target).addScaledVector(tangent, 200).addScaledVector(direction, 35); key.target.position.copy(detail.target);
  // The grazing key reveals relief. A narrow softbox mirrored across the
  // surface normal gives varnish and foil a real highlight to reflect.
  if(!THREE.UniformsLib.LTC_FLOAT_1)RectAreaLightUniformsLib.init();
  const span=detail.spanMm||30;
  const strip=new THREE.RectAreaLight(0xfff9f1,6,span*.58,span*2.6);
  const mirror=detail.target.clone().sub(detail.position).normalize().reflect(direction);
  strip.position.copy(detail.target).addScaledVector(mirror,span*3);
  strip.up.copy(detail.up);
  strip.lookAt(detail.target);
  strip.rotateZ(-.28);
  engine.scene.add(key,key.target,fill,strip); engine.scene.environmentIntensity=.18; engine.renderer.toneMappingExposure=.94;
  try { return capture({ name: 'detailRaking', keyPosition: key.position.toArray(), target: detail.target.toArray(), keyIntensity:key.intensity, hemisphereIntensity:fill.intensity, environmentIntensity:engine.scene.environmentIntensity, exposure:engine.renderer.toneMappingExposure,
    strip:{position:strip.position.toArray(),width:strip.width,height:strip.height,intensity:strip.intensity},
    note: '中性侧向验纹灯；材质和工程未改变，额外灯不投影，不证明细节几何自遮挡。' }); }
  finally { for (const [light, visible] of lights) light.visible = visible; engine.scene.remove(key,key.target,fill,strip); strip.dispose();key.dispose(); fill.dispose(); engine.scene.environmentIntensity = previousIntensity; engine.renderer.toneMappingExposure = previousExposure; }
}
