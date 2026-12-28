import {Raycaster,Vector2} from 'three';
import {containerAt,pointInPolygon} from '../design/containers.js';
import {layersAt} from '../design/artworkHit.js';
export {layersAt};
import {frameOf,localPoint} from '../design/panelSpace.js';

// A close-up may be displaying a reprojected part texture. Interpolate the
// original sheet UVs with exactly the same triangle and barycentric weights.
export function sheetHit(engine,ndc,g) {
  const {camera,partTextures,folder}=engine;
  const boxRoot=engine.reviewPaper?.root||engine.boxRoot;
  if(!boxRoot || !folder) return null;
  const meshes=[];
  boxRoot.traverseVisible(o=>{if(o.isMesh)meshes.push(o);});
  const ray=new Raycaster();
  ray.setFromCamera(ndc,camera);
  const hit=ray.intersectObjects(meshes,false)[0];
  if(!hit?.uv) return null;
  const entry=partTextures?.byMesh.get(hit.object);
  const original=entry?.bindings.find(b=>b.mesh===hit.object)?.uv;
  const {a,b,c}=hit.face,{x,y,z}=hit.barycoord;
  const at=k=>original[2*a+k]*x+original[2*b+k]*y+original[2*c+k]*z;
  const [u,v]=original?[at(0),at(1)]:hit.uv.toArray();
  if (Math.hypot(u-folder.innerUV[0],v-folder.innerUV[1])<1e-6) return null;
  const [l,t,r,d]=folder.sbb;
  const sheetMm=[l+u*(r-l),t+(1-v)*(d-t)];
  const panel=entry?g.panels.find(p=>p.panelId===entry.id):containerAt(g,sheetMm);
  if(!panel || !pointInPolygon(sheetMm,panel.pts) || g.holes?.some(h=>pointInPolygon(sheetMm,h.pts))) return null;
  const face=g.rigidProduction?.faces.find(f=>f.panelId===panel.panelId&&pointInPolygon(sheetMm,f.pts));
  const rounded=v=>+v.toFixed(3);
  return {panelId:panel.panelId,sheetMm:sheetMm.map(rounded),
    ...(face&&{faceId:face.id}),
    ...((face||panel.up)&&{localMm:localPoint(frameOf(face||panel),...sheetMm).map(rounded)})};
}

export function pickArtwork(engine,e,g,layers) {
  const rc=engine.renderer.domElement.getBoundingClientRect();
  const ndc=new Vector2((e.clientX-rc.left)/rc.width*2-1,1-(e.clientY-rc.top)/rc.height*2);
  const hit=sheetHit(engine,ndc,g);
  return hit && {...hit,layerIds:layersAt(hit,layers)};
}
