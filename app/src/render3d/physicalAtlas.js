// 非等距、正交 UV 的预览采样。物理毫米中复用原高度场烘焙，再输出预算内矩形图集。
// 不改保存图层、生产几何或原 UV；不推断剪切/退化映射的材料度量。
import * as T from 'three';
import {bboxOf} from '../design/layers.js';

export function physicalTriangleMapping(mesh,face,sourceUV,bounds) {
  const ids=[face.a,face.b,face.c],p=ids.map(i=>new T.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,i).applyMatrix4(mesh.matrixWorld));
  const uv=ids.map(i=>[sourceUV[i*2]*(bounds[2]-bounds[0]),-sourceUV[i*2+1]*(bounds[3]-bounds[1])]);
  const a=uv[1][0]-uv[0][0],b=uv[1][1]-uv[0][1],c=uv[2][0]-uv[0][0],d=uv[2][1]-uv[0][1],det=a*d-b*c;
  if(Math.abs(det)<1e-9)return {issue:'clamped-or-degenerate-uv'};
  const e=p[1].sub(p[0]),f=p[2].sub(p[0]),u=e.clone().multiplyScalar(d).addScaledVector(f,-b).divideScalar(det),v=f.multiplyScalar(a).addScaledVector(e,-c).divideScalar(det);
  const lengths=[u.length(),v.length()];
  if(Math.abs(u.dot(v))/(lengths[0]*lengths[1])>1e-3)return {issue:'non-orthogonal-uv'};
  return {physicalPerDesign:lengths};
}
export const samePhysicalMapping=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<=Math.max(v,b[i])*1e-3);

export function physicalTextureSize(sbb,bleed,edge,physicalPerDesign,minimumPixelsPerMm=0) {
  const pad=Math.max(2,bleed||0),span=[sbb[2]-sbb[0]+2*pad,sbb[3]-sbb[1]+2*pad],physical=span.map((v,i)=>v*physicalPerDesign[i]);
  const target=Math.min(16,edge/Math.max(...physical)),density=physicalPerDesign.map(v=>Math.max(minimumPixelsPerMm,target*v));
  const [w,h]=span.map((v,i)=>Math.ceil(v*density[i]));if(Math.max(w,h)>edge)return null;
  const physicalPixelsPerMm=[w/physical[0],h/physical[1]],workScale=Math.max(...physicalPixelsPerMm),workSize=physical.map(v=>Math.round(v*workScale));
  if(Math.max(...workSize)>4096)return null;
  return {w,h,scale:Math.min(w/span[0],h/span[1]),designPixelsPerMm:[w/span[0],h/span[1]],physicalPixelsPerMm,
    physicalPerDesign,workScale,workSize,workPixels:workSize[0]*workSize[1],key:[w,h,...physicalPerDesign.map(v=>v.toFixed(5))].join(':')};
}

function physicalLayer(layer,metric) {
  const [x,y,w,h]=bboxOf(layer),cx=x+w/2,cy=y+h/2,a=(layer.rot||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const pts=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([u,v])=>[(cx+(u-cx)*c-(v-cy)*s)*metric[0],(cy+(u-cx)*s+(v-cy)*c)*metric[1]]);
  const left=Math.min(...pts.map(p=>p[0])),top=Math.min(...pts.map(p=>p[1]));
  return {...layer,x:left,y:top,w:Math.max(...pts.map(p=>p[0]))-left,h:Math.max(...pts.map(p=>p[1]))-top,rot:0,
    _samplingSource:layer,_samplingMetric:metric};
}

function resizeField(data,width,height,w,h,channels=1,half=false) {
  const out=half?new Uint16Array(w*h*channels):new Float32Array(w*h*channels),read=half?T.DataUtils.fromHalfFloat:x=>x;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const sx=Math.max(0,Math.min(width-1,(x+.5)*width/w-.5)),sy=Math.max(0,Math.min(height-1,(y+.5)*height/h-.5)),x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(width-1,x0+1),y1=Math.min(height-1,y0+1),fx=sx-x0,fy=sy-y0;
    for(let k=0;k<channels;k++){
      const a=read(data[(y0*width+x0)*channels+k])*(1-fx)+read(data[(y0*width+x1)*channels+k])*fx;
      const b=read(data[(y1*width+x0)*channels+k])*(1-fx)+read(data[(y1*width+x1)*channels+k])*fx,value=a*(1-fy)+b*fy;
      out[(y*w+x)*channels+k]=half?T.DataUtils.toHalfFloat(value):value;
    }
  }
  return out;
}

export function bakePhysicalAtlas(input,plan,bake) {
  const metric=plan.physicalPerDesign,pad=Math.max(2,input.bleed||0),b=input.sbb;
  const physicalBounds=[(b[0]-pad)*metric[0],(b[1]-pad)*metric[1],(b[2]+pad)*metric[0],(b[3]+pad)*metric[1]];
  // 其它公开面的绑定层已由partBakeInput排除；sheet/unknown依旧不裁切。
  // 高度低通只使用这个实际消费面的物理尺寸，不能拿其它面的变换后bbox当网格间距。
  const panels=input.samplingPanel?input.panels.filter(p=>p.panelId===input.samplingPanel.panelId):input.panels;
  // bakeAtlas 的2mm最低出血仍保留；传入范围缩进2mm，使最终物理范围精确覆盖原设计出血。
  const physical={...input,sbb:[physicalBounds[0]+2,physicalBounds[1]+2,physicalBounds[2]-2,physicalBounds[3]-2],bleed:0,
    layers:input.layers.map(l=>physicalLayer(l,metric)),panels:panels.map(p=>({...p,pts:p.pts.map(([x,y])=>[x*metric[0],y*metric[1]])})),
    maxTextureEdge:4096,pixelsPerMm:plan.workScale,opticalPixelsPerMm:Math.min(plan.w*plan.workScale/plan.workSize[0],plan.h*plan.workScale/plan.workSize[1])};
  const work=bake(physical),width=work.W,height=work.H,{w,h}=plan,canvases=new Map();
  const atlasSbb=work.atlasSbb.map((v,i)=>v/metric[i%2]),designPixelsPerMm=[w/(atlasSbb[2]-atlasSbb[0]),h/(atlasSbb[3]-atlasSbb[1])],physicalPixelsPerMm=designPixelsPerMm.map((v,i)=>v/metric[i]);
  const resize=canvas=>{
    if(canvases.has(canvas))return canvases.get(canvas);
    const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(canvas,0,0,w,h);canvases.set(canvas,c);return c;
  };
  const result={...work};
  for(const[key,value]of Object.entries(work))if(value?.getContext)result[key]=resize(value);
  if(work.normalData)result.normalData=resizeField(work.normalData,width,height,w,h,4,true);
  if(work.coatData)result.coatData=resizeField(work.coatData,width,height,w,h,4,true);
  if(work.relief){
    const minPhysical=Math.min(...physicalPixelsPerMm);
    result.relief={...work.relief};
    for(const key of ['heights','displacementHeights','polish'])if(work.relief[key])result.relief[key]=resizeField(work.relief[key],width,height,w,h);
    for(const key of ['normal','normalPaper','check'])if(work.relief[key])result.relief[key]=resize(work.relief[key]);
    result.relief.diagnostics=work.relief.diagnostics.map(d=>({...d,intermediatePixelsPerMm:d.pixelsPerMm,pixelsPerMm:minPhysical,physicalPixelsPerMm,
      warnings:[...d.warnings,...(d.edgeWidthMm*minPhysical<2&&!d.warnings.some(w=>w.includes('不足 2 像素'))?['边缘过渡不足 2 像素，建议放大试样检查']:[])]}));
  }
  return {...result,W:w,H:h,S:Math.min(...designPixelsPerMm),atlasSbb,innerUV:[.5/w,1-.5/h],
    directionalSampling:{designPixelsPerMm,physicalPixelsPerMm,physicalPerDesign:metric,
      intermediateSize:[width,height],intermediatePixels:width*height,largestMaskScratchPixels:width*height,outputPixels:w*h,
      intermediateReturnedCanvasCount:canvases.size,metric:'pixels per channel; not total byte allocation',scope:'preview-only physical-coordinate bake; original assets and geometry unchanged'}};
}
