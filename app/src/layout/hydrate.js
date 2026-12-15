import {loadSvgImage} from '../../vendor/card-creative/1.0.0/svg-image.mjs';
import {layoutSVG} from './model.js';
// Canvas/Three use a disposable raster view; the project stores only source + paths.
export async function hydrateLayoutLayer(layer, scale = Math.min(16,4096/Math.max(layer.w,layer.h))) {
  const svg=layoutSVG(layer.layout,layer.id,layer.w,layer.h).replace(`width="${layer.w}mm" height="${layer.h}mm"`,`width="${Math.ceil(layer.w*scale)}" height="${Math.ceil(layer.h*scale)}"`);
  const img=await loadSvgImage(svg);
  return {...layer,img};
}

export async function layoutExportState(state,scale){
 const layers=[];
 for(const layer of state.layers){
   if(layer.kind!=='layout'||layer.visible === false){layers.push(layer);continue;}
   if(Math.ceil(layer.w*scale)*Math.ceil(layer.h*scale)>50_000_000)throw Error('排版容器在目标导出分辨率下超过50MP，请缩小容器或单独导出矢量文件');
   layers.push(await hydrateLayoutLayer(layer,scale));
 }
 return {...state,layers};
}
