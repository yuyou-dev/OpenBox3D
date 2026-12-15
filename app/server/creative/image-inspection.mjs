import sharp from 'sharp';
import { createHash } from 'node:crypto';
export async function inspectImageAsset(bytes,{requireAlpha=false}={}) {
  if(bytes.length>12*1024*1024)throw Error('图片超过 12MB');
  const decoder=sharp(bytes,{limitInputPixels:16_000_000});
  const meta=await decoder.metadata();
  const mime={png:'image/png',jpeg:'image/jpeg',webp:'image/webp'}[meta.format];
  if(!mime||(meta.pages||1)!==1)throw Error('仅支持静态 PNG/JPEG/WebP');
  if(meta.orientation&&meta.orientation!==1)throw Error('图片含非默认 EXIF 方向，请先规范方向后导入');
  const stats=await decoder.stats(),alpha=meta.hasAlpha?stats.channels.at(-1):{min:255,max:255};
  if(alpha.max===0)throw Error('图片完全透明，没有可见内容');
  if(requireAlpha&&alpha.min===255)throw Error('需要真实透明素材，当前图片完全不透明');
  return {mime,width:meta.width,height:meta.height,sha256:createHash('sha256').update(bytes).digest('hex'),alpha:{min:alpha.min,max:alpha.max,hasTransparency:alpha.min<255},orientation:meta.orientation||1,visualAcceptance:'not-assessed'};
}
