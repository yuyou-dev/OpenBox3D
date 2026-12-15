import { layoutImageDiagnostics, layoutImageWarnings } from './imageDiagnostics.js';
// Card owns the source/snapshot language. Pro owns placement and project identity.
import {validateLayout, renderSnapshot} from '../../vendor/card-layout/v1/src/layout/index.mjs';
export {validateLayout} from '../../vendor/card-layout/v1/src/layout/index.mjs';
export const LAYOUT_RELEASE = '1.0.1';
export function layoutSVG(layout, id = 'export', width = layout.source.page.width, height = layout.source.page.height) {
  validateLayout(layout);
  const prefix = layoutNamespace(id);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">${renderSnapshot(layout,prefix,width,height)}</svg>`;
}
export function assertLayoutLayer(layer) {
  validateLayout(layer.layout);
  if(layer.crop!==undefined)throw Error('排版容器不支持图片裁片 crop，请编辑内容区域或容器尺寸');
  if (!(layer.w > 0 && layer.h > 0)) throw Error('排版容器需要正数宽高');
  return layer;
}
export function layoutDiagnostics(layer) {
  const diagnostics=layer.layout.snapshot.diagnostics;
  return {layerId:layer.id,sourceKey:layer.layout.snapshot.sourceKey,overflow:diagnostics.overflow,
    images:layoutImageDiagnostics(layer),output:'outlined-svg',colorSpace:'RGB',certifiedForPrint:false,
    warnings:[...layoutImageWarnings(layer),...(diagnostics.overflow.length?['排版内容溢出；显示与输出裁切，完整源稿保留']:[]),'转曲矢量保留字形；嵌入图片仍为位图，尚未进行 ICC/PDF-X/专色生产核验']};
}

// Local edit/draft revision, not a publication digest or security signature.
export function layoutHostRevision(state){
  const content=JSON.stringify([state.projectId,state.tpl,state.L,state.W,state.H,state.glue,state.bleed,state.matId,state.parameterValues,state.ovr,state.typeOvr,state.manufacturing,state.layers.map(({img,...layer})=>layer)]);
  let a=2166136261,b=5381;
  for(let i=0;i<content.length;i++){a=Math.imul(a^content.charCodeAt(i),16777619);b=Math.imul(b,33)^content.charCodeAt(i);}
  return `layout-edit-${(a>>>0).toString(16)}-${(b>>>0).toString(16)}`;
}

export function placedLayoutSize(previous,layout){
 const page=layout.source.page;
 return previous?{w:previous.w*(page.width/previous.layout.source.page.width),h:previous.h*(page.height/previous.layout.source.page.height)}:{w:page.width,h:page.height};
}

export function layoutNamespace(id){return `${typeof id}-${Array.from(String(id),c=>c.codePointAt(0).toString(16)).join('-')}`;}
