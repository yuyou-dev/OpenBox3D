// 预览期分件贴图。图稿仍在原毫米坐标中绘制，只重映射显示网格的 UV；不写工程或生产几何。
import * as T from 'three';
import {bboxOfPts} from '../design/containers.js';
import {hydrateLayoutLayer} from '../layout/hydrate.js';
import {bakeAtlas, repaintInk, paintFilmChannels} from './bake.js';
import {makeAtlasTextures, disposeTextures} from './materials.js';
import {physicalTriangleMapping,samePhysicalMapping,physicalTextureSize,bakePhysicalAtlas} from './physicalAtlas.js';

export const PART_TEXTURE_BUDGET = 18 * 1024 * 1024;
const TIERS = [512, 1024, 2048, 4096];
export function partBakeInput(input, panel, edge) {
  const boundIds=new Set(input.panels.map(p=>p.panelId));
  return {...input, sbb:bboxOfPts(panel.pts),samplingPanel:panel,
    layers:input.layers.filter(l=>l.scope==='sheet'||!boundIds.has(l.panelId)||l.panelId===panel.panelId),
    maxTextureEdge:edge,pixelsPerMm:16};
}
export function partTextureSize(sbb, bleed, edge) {
  const pad=Math.max(2,bleed||0),w=sbb[2]-sbb[0]+2*pad,h=sbb[3]-sbb[1]+2*pad;
  const scale=Math.min(16,edge/Math.max(w,h));
  return {w:Math.round(w*scale),h:Math.round(h*scale),scale};
}
// 可见部件按屏幕像素需求升级；同一时刻的采样预算有上限，离开画面即释放 GPU 纹理。
export function partTexturePlan(parts, demands, maxEdge=4096, budget=PART_TEXTURE_BUDGET, minimumPixelsPerMm=0) {
  const tiers=TIERS.filter(n=>n<=maxEdge),plan=new Map();
  const size=(p,e)=>typeof e==='number'?partTextureSize(p.sbb,p.bleed,e):e;
  const cost=(p,e)=>{const s=size(p,e);return s.w*s.h;};
  const visible=parts.filter(p=>demands.has(p.id)&&!demands.get(p.id).issue).sort((a,b)=>demands.get(b.id).hits-demands.get(a.id).hits);
  const options=new Map(visible.map(p=>{const metric=demands.get(p.id).physicalPerDesign;return[p.id,tiers.map(edge=>metric?physicalTextureSize(p.sbb,p.bleed,edge,metric,minimumPixelsPerMm):edge).filter(e=>e&&size(p,e).scale>=minimumPixelsPerMm)];}));
  // 方向性图集的物理工作网格按顺序烘焙；预算同时预留最大的那一份，不能只计最终纹理。
  const fits=(p,next)=>{
    let pixels=0,work=0;
    for(const part of visible){const e=part.id===p.id?next:plan.get(part.id);if(!e)continue;pixels+=cost(part,e);work=Math.max(work,e.workPixels||0);}
    return pixels+work<=budget;
  };
  for(const p of visible){
    const first=options.get(p.id)[0];if(first&&fits(p,first))plan.set(p.id,first);
  }
  for(const p of visible){
    if(!plan.has(p.id))continue;
    const demand=demands.get(p.id),choices=options.get(p.id),pad=Math.max(2,p.bleed||0),span=Math.max(p.sbb[2]-p.sbb[0],p.sbb[3]-p.sbb[1])+2*pad;
    const wanted=demand.physicalPerDesign?choices.find(e=>Math.min(...e.physicalPixelsPerMm)>=Math.min(16,demand.pixelsPerMm*1.15))||choices.at(-1)
      :choices.find(e=>e>=span*Math.max(demand.pixelsPerMm,minimumPixelsPerMm)*1.15)||choices.at(-1);
    if(wanted===plan.get(p.id))continue;
    for(const next of choices.slice(choices.indexOf(plan.get(p.id))+1)){
      if(fits(p,next))plan.set(p.id,next);else break;
      if(next===wanted)break;
    }
  }
  return plan;
}
const planKey=plan=>typeof plan==='number'?String(plan):plan?.key;
export function remapPartUV(source, globalBounds, partBounds, globalInner, partInner) {
  const out=new Float32Array(source.length),gw=globalBounds[2]-globalBounds[0],gh=globalBounds[3]-globalBounds[1],pw=partBounds[2]-partBounds[0],ph=partBounds[3]-partBounds[1];
  for(let i=0;i<source.length;i+=2){
    const u=source[i],v=source[i+1];
    if(Math.abs(u-globalInner[0])<1e-7&&Math.abs(v-globalInner[1])<1e-7){out[i]=partInner[0];out[i+1]=partInner[1];}
    else{out[i]=(globalBounds[0]+u*gw-partBounds[0])/pw;out[i+1]=1-(globalBounds[1]+(1-v)*gh-partBounds[1])/ph;}
  }
  return out;
}
function panelIdFor(mesh, root) {
  for(let node=mesh;node&&node!==root;node=node.parent){
    const d=node.userData;
    if(d.sourcePanelId)return d.sourcePanelId;
    if(d.sourcePanelIds?.length===1)return d.sourcePanelIds[0];
    if(d.panel?.panelId)return d.panel.panelId;
  }
  return null;
}

// Detached panels retain CPU pixels only. Count shared relief/normal buffers once.
function atlasBytes(baked) {
  const buffers=new Set();
  for(const value of [...Object.values(baked),...Object.values(baked.relief||{})]){
    if(ArrayBuffer.isView(value))buffers.add(value.buffer);
    else if(value?.getContext)buffers.add(value);
  }
  let bytes=0;
  for(const b of buffers)bytes+=b.byteLength??b.width*b.height*4;
  return bytes;
}

export class PartTextures {
  constructor({root,input,samplingPanels=input.panels,globalBounds,globalInner,faceMaterial,maxEdge=4096,minimumPixelsPerMm=0,onChange,onError,bake=bakeAtlas,previewBake,cacheBytes=384*1024*1024,hydrate=hydrateLayoutLayer,yieldFrame=()=>new Promise(requestAnimationFrame)}) {
    Object.assign(this,{root,input,globalBounds,globalInner,faceMaterial,minimumPixelsPerMm,onChange,onError,bake,previewBake,cacheBytes,hydrate,yieldFrame});
    this.cache=new Map();this.cachedBytes=0;this.cacheHits=0;
    this.maxEdge=Math.min(4096,maxEdge);this.entries=new Map();this.byMesh=new Map();this.desired=new Map();this.revision=0;
    const panels=new Map(samplingPanels.map(p=>[p.panelId,p]));this.missingPanelIds=new Set();
    root.traverse(mesh=>{
      if(!mesh.isMesh||!mesh.geometry.attributes.uv)return;
      const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];if(!materials.includes(faceMaterial))return;
      const id=panelIdFor(mesh,root),panel=panels.get(id);if(!panel){if(id)this.missingPanelIds.add(id);return;}
      if(!this.entries.has(id))this.entries.set(id,{id,panel,sbb:bboxOfPts(panel.pts),bleed:input.bleed,bindings:[],edge:0});
      const entry=this.entries.get(id);entry.bindings.push({mesh,uv:mesh.geometry.attributes.uv.array.slice(),material:mesh.material});this.byMesh.set(mesh,entry);
    });
  }
  updateView(camera, renderer) {
    if(this.disposed)return;
    this.root.updateWorldMatrix(true,true);camera.updateMatrixWorld();
    const meshes=[];this.root.traverseVisible(o=>{if(o.isMesh)meshes.push(o);});
    const size=renderer.getDrawingBufferSize(new T.Vector2()),ray=new T.Raycaster(),demands=new Map();
    // 射线只取第一处表面，避免合盖时把被遮住的内贴/内托升级到高清。
    for(const x of [-.8,-.4,0,.4,.8])for(const y of [-.8,-.4,0,.4,.8]){
      ray.setFromCamera(new T.Vector2(x,y),camera);const hit=ray.intersectObjects(meshes,false)[0];if(!hit)continue;
      const entry=this.byMesh.get(hit.object);if(!entry)continue;
      const depth=-hit.point.clone().applyMatrix4(camera.matrixWorldInverse).z;
      const ppm=camera.isOrthographicCamera?size.y*camera.zoom/(camera.top-camera.bottom):size.y*camera.projectionMatrix.elements[5]/(2*Math.max(camera.near,depth));
      const old=demands.get(entry.id),demand={...old,hits:(old?.hits||0)+1,pixelsPerMm:Math.max(old?.pixelsPerMm||0,ppm)};
      const legacyWrap=hit.object.userData.accessory==='rigid-tray-cover'&&hit.object.userData.sourcePanelIds?.length===5;
      if(this.input.materialParameters?.paperOptics3d==='fiber'&&legacyWrap){
        const binding=entry.bindings.find(b=>b.mesh===hit.object),mapping=physicalTriangleMapping(hit.object,hit.face,binding.uv,this.globalBounds);
        if(mapping.issue&&mapping.issue!=='clamped-or-degenerate-uv')demand.issue=mapping.issue;
        if(mapping.physicalPerDesign){
          const metric=mapping.physicalPerDesign;
          if(demand.measuredMetric&&!samePhysicalMapping(demand.measuredMetric,metric))demand.issue='incompatible-visible-mappings';
          demand.measuredMetric=metric;
          if(!samePhysicalMapping(metric,[1,1])){
            if(!entry.physicalPerDesign||!samePhysicalMapping(entry.physicalPerDesign,metric))entry.physicalPerDesign=metric;
            demand.physicalPerDesign=entry.physicalPerDesign;
          }
        }
      }
      entry.samplingIssue=demand.issue||null;demands.set(entry.id,demand);
    }
    return this.request(partTexturePlan([...this.entries.values()],demands,this.maxEdge,PART_TEXTURE_BUDGET,this.minimumPixelsPerMm));
  }
  request(plan) {
    this.desired=plan;
    for(const entry of this.entries.values())if(!plan.has(entry.id))this.release(entry);
    if(!this.running)this.pending=this.drain();
    return this.pending;
  }
  async drain() {
    this.running=true;
    try{
      while(!this.disposed){
        const entry=[...this.entries.values()].find(e=>this.desired.has(e.id)&&e.planKey!==planKey(this.desired.get(e.id)));if(!entry)break;
        const revision=this.revision,plan=this.desired.get(entry.id),directional=typeof plan!=='number',edge=directional?Math.max(plan.w,plan.h):plan,input=partBakeInput(this.input,entry.panel,edge),size=directional?plan:partTextureSize(entry.sbb,input.bleed,edge);
        const key=planKey(plan);
        const current=()=>!this.disposed&&revision===this.revision&&planKey(this.desired.get(entry.id))===key;
        let baked=this.takeCached(entry.id,key);
        if(!baked){
          const layers=[];
          for(const layer of input.layers){
            const scale=Math.min(directional?Math.max(...plan.designPixelsPerMm):size.scale,4096/Math.max(layer.w||1,layer.h||1));
            layers.push(layer.kind==='layout'&&layer.visible!==false&&(!layer.img||layer.img.width<layer.w*scale-1)?await this.hydrate(layer,scale):layer);
          }
          await this.yieldFrame();
          if(!current())continue;
          const bake=this.previewBake||this.bake;
          baked=directional?bakePhysicalAtlas({...input,layers},plan,this.bake):await bake({...input,layers});
          if(!current()){
            if(!this.disposed&&revision===this.revision)this.remember(entry.id,key,baked);
            continue;
          }
        }
        const tex=makeAtlasTextures(baked),material=entry.material||new T.MeshPhysicalMaterial();
        const previous=entry.tex;Object.assign(entry,{baked,tex,material,edge,planKey:planKey(plan)});
        for(const b of entry.bindings){
          const uv=b.mesh.geometry.attributes.uv;uv.array.set(remapPartUV(b.uv,this.globalBounds,baked.atlasSbb,this.globalInner,baked.innerUV));uv.needsUpdate=true;
          b.mesh.material=Array.isArray(b.material)?b.material.map(m=>m===this.faceMaterial?material:m):material;
        }
        this.onChange?.();disposeTextures(previous);
      }
    }catch(error){if(!this.disposed)this.onError?.(error);}
    finally{this.running=false;}
  }
  remember(id,key,baked) {
    const bytes=atlasBytes(baked);
    if(bytes>this.cacheBytes)return;
    while(this.cachedBytes+bytes>this.cacheBytes){
      // A returning panel may still be in the cache while we release outgoing ones.
      const oldest=[...this.cache.keys()].find(k=>{
        const {id,key}=this.cache.get(k);
        return planKey(this.desired.get(id))!==key;
      });
      if(!oldest)return;
      this.cachedBytes-=this.cache.get(oldest).bytes;
      this.cache.delete(oldest);
    }
    this.cache.set(JSON.stringify([id,key]),{id,key,baked,bytes});
    this.cachedBytes+=bytes;
  }
  takeCached(id,key) {
    const k=JSON.stringify([id,key]),item=this.cache.get(k);
    if(!item)return;
    this.cache.delete(k);this.cachedBytes-=item.bytes;this.cacheHits++;
    return item.baked;
  }
  release(entry) {
    if(!entry.tex)return;
    for(const b of entry.bindings){b.mesh.material=b.material;b.mesh.geometry.attributes.uv.array.set(b.uv);b.mesh.geometry.attributes.uv.needsUpdate=true;}
    if(!this.disposed)this.remember(entry.id,entry.planKey,entry.baked);
    disposeTextures(entry.tex);entry.material.dispose();entry.tex=null;entry.baked=null;entry.material=null;entry.edge=0;entry.planKey=null;this.onChange?.();
  }
  updateInk(input) {
    this.input=input;
    this.cache.clear();this.cachedBytes=0;
    for(const e of this.resources()){
      e.baked=repaintInk(e.baked,partBakeInput(input,e.panel,e.edge));
      e.tex.map.needsUpdate=true;
    }
  }
  updateFilm(filmId, controls) {
    this.revision++;this.cache.clear();this.cachedBytes=0;
    this.input={...this.input,filmId,...controls};
    for(const e of this.entries.values())if(e.baked&&!e.baked.localMaterials){paintFilmChannels(e.baked,filmId,controls);e.tex.cc.needsUpdate=true;e.tex.ccR.needsUpdate=true;}
  }
  resources() {return [...this.entries.values()].filter(e=>e.tex);}
  stats() {return {mode:'per-part',cachedBytes:this.cachedBytes,cacheHits:this.cacheHits,budgetPixels:PART_TEXTURE_BUDGET,missingPanelIds:[...this.missingPanelIds],parts:[...this.entries.values()].map(e=>({id:e.id,edge:e.edge,width:e.baked?.W||0,height:e.baked?.H||0,pixelsPerMm:e.baked?.S||0,directionalSampling:e.baked?.directionalSampling,samplingIssue:e.samplingIssue||null}))};}
  dispose() {this.disposed=true;this.cache.clear();this.cachedBytes=0;for(const entry of this.entries.values())this.release(entry);}
}
