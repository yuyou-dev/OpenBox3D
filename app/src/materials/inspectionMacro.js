import * as T from 'three';
import {bboxOfPts} from '../design/panelSpace.js';
import {shotRelief} from '../render3d/shotRelief.js';
import {bakeAtlas} from '../render3d/bake.js';
import {makeAtlasTextures,disposeTextures} from '../render3d/materials.js';
import {partBakeInput,remapPartUV} from '../render3d/partTextures.js';
import {finishCoverageWarning, inkUnderlayWarning} from './inspectionContract.js';
import {alphaInAtlas} from './reliefBake.js';

// 高度层已有逐层证据。其余工艺只报告本区域能看到的源裁片，不用合并通道推断单层峰值。
export function inspectAtlas(atlas, input) {
  const relief = atlas.relief?.diagnostics || [], warnings = [];
  const underlay = inkUnderlayWarning(input.paperId, input.materialSources, input.layers);
  if (underlay) warnings.push(underlay);
  const measured = new Set(relief.map(d => d.layerId));
  for (const layer of input.layers) {
    if (measured.has(layer.id)) continue;
    const channel = { silver: 'foil', uv: 'suv', emboss: 'emb' }[layer.finish] || layer.finish;
    if (input.materialFx?.[channel] === false) continue;
    const warning = finishCoverageWarning(layer, input.materialParameters);
    if (!warning) continue;
    const [ox, oy] = atlas.atlasSbb;
    const [sx, sy] = atlas.directionalSampling?.designPixelsPerMm || [atlas.S, atlas.S];
    if (alphaInAtlas(layer, input.panels, atlas.W, atlas.H, sx, ox, oy, sy)) warnings.push(warning);
  }
  return { relief, warnings };
}

// The far edge of an oblique shot sees more paper. Intersect the four camera
// rays with the printed plane, then use the actual fold's sheet transform.
export function macroBounds({normal,target,mesh},camera) {
  const plane=new T.Plane().setFromNormalAndCoplanarPoint(normal,target);
  const ray=new T.Raycaster();
  return bboxOfPts([[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>{
    ray.setFromCamera({x,y},camera);
    const p=mesh.worldToLocal(ray.ray.intersectPlane(plane,new T.Vector3()));
    return mesh._previewMap(p.x,p.y);
  }));
}

function peakVertexMoveMm(original,displaced){
  const a=original.attributes.position.array,b=displaced.attributes.position.array;
  let max=0;
  for(let i=0;i<a.length;i+=3)max=Math.max(max,(a[i]-b[i])**2+(a[i+1]-b[i+1])**2+(a[i+2]-b[i+2])**2);
  return Math.sqrt(max);
}

// Hold the temporary atlas through capture, including an asynchronous GLB export. Neighbours,
// the global masks and the live orbit's per-part budget stay untouched.
export async function withDetailAtlas(engine,detail,camera,size,capture) {
  const {mesh,panelId}=detail;
  const part=engine.partTextures?.byMesh.get(mesh);
  const base=part?.baked||engine.baked,input=engine._lastBakeInput;
  const panel=input.panels.find(p=>p.panelId===panelId);
  const shoot=(atlas,source,peakVertexMoveMm)=>capture({panelId,source,peakVertexMoveMm,pixelsPerMm:atlas.S,width:atlas.W,height:atlas.H,
    fiberSampling:atlas.fiberSampling,directionalSampling:atlas.directionalSampling,
    ...inspectAtlas(atlas,source==='sheet'||!panel?input:partBakeInput(input,panel,atlas.W))});
  const fallback=()=>shoot(base,part?.baked?'part':'sheet');
  if(!panel||!mesh._previewMap||!base.fiberSampling||base.directionalSampling)return fallback();
  const sbb=macroBounds(detail,camera),edge=2048;
  const span=Math.max(sbb[2]-sbb[0],sbb[3]-sbb[1])+2*Math.max(2,input.bleed);
  const pixelsPerMm=Math.min(48,1.35*size/detail.spanMm,edge/span);
  if(pixelsPerMm<=base.S*1.15)return fallback();

  const baked=bakeAtlas({...partBakeInput(input,panel,edge),sbb,pixelsPerMm});
  const original=mesh.geometry,uv=original.attributes.uv,old=mesh.material,face=part?.material||engine.faceMat;
  const coords=remapPartUV(uv.array,base.atlasSbb,baked.atlasSbb,base.innerUV,baked.innerUV);
  // Sample actual vertex displacement before remapping the UVs. Otherwise
  // clamped texels at the crop edge extrude lines across the entire panel.
  const displaced=shotRelief(mesh,new Map());
  const material=new T.MeshPhysicalMaterial(),tex=makeAtlasTextures(baked);
  try{
    if(displaced)mesh.geometry=displaced;
    mesh.geometry.setAttribute('uv',new T.BufferAttribute(coords,2));
    mesh.material=Array.isArray(old)?old.map(m=>m===face?material:m):material;
    engine.applyFlags([{material,tex,baked}]);
    material.displacementMap=null;
    return await shoot(baked,'macro',displaced?peakVertexMoveMm(original,displaced):0);
  }finally{
    mesh.geometry=original;
    original.setAttribute('uv',uv);
    displaced?.dispose();
    mesh.material=old;
    disposeTextures(tex);material.dispose();
  }
}
