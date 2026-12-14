// 图片上传：FileReader → dataURL；记录自然尺寸供 DPI 计算；支持替换与新增
import { inlineImage } from '../projects/validate.js';
import { bboxOfPts } from './containers.js';
import { randomImageName } from './layers.js';

export const imageFilesOf = files => Array.from(files || []).filter(f => /^image\/(png|jpeg|webp)$/i.test(f.type));

export const readImageFile = file => new Promise((resolve, reject) => {
  const rd = new FileReader();
  if (!imageFilesOf([file]).length) return reject(Error('Choose PNG, JPEG or WebP · 只支持 PNG、JPEG 和 WebP'));
  if (file.size > 16 * 1024 * 1024) return reject(Error('Image exceeds 16 MiB · 单图超过 16 MiB'));
  rd.onerror = () => reject(Error('Image read failed · 无法读取图片'));
  rd.onload = () => {
    try {
      if (!inlineImage(rd.result)) return reject(Error('Check the image format · 请检查图片格式'));
    } catch (error) { return reject(error); }
    const img = new Image();
    img.onerror = () => reject(Error('Cannot decode image · 无法解码图片'));
    img.onload = () => resolve({ imgSrc: rd.result, img, imgW: img.naturalWidth, imgH: img.naturalHeight, pxw: img.naturalWidth });
    img.src = rd.result;
  };
  rd.readAsDataURL(file);
});

export function imageLayerAt(id, asset, panel, point) {
  const rawW = Math.round(asset.imgW / 300 * 25.4 * 10) / 10, rawH = Math.round(asset.imgH / 300 * 25.4 * 10) / 10;
  const b = bboxOfPts(panel.pts), margin = Math.min(3, (b[2] - b[0]) / 4, (b[3] - b[1]) / 4);
  const maxW = b[2] - b[0] - margin * 2, maxH = b[3] - b[1] - margin * 2;
  const turn = panel.up==='left';
  const scale = Math.min(1, (turn?maxH:maxW)/rawW, (turn?maxW:maxH)/rawH);
  const w = Math.round(rawW * scale * 10) / 10, h = Math.round(rawH * scale * 10) / 10;
  const dw=turn?h:w,dh=turn?w:h;
  const x = Math.min(b[2]-margin-dw/2,Math.max(b[0]+margin+dw/2,point[0]))-w/2;
  const y = Math.min(b[3]-margin-dh/2,Math.max(b[1]+margin+dh/2,point[1]))-h/2;
  const name = randomImageName();
  return { id, kind: 'image', name, content: name, x, y, w, h, rot:turn?-90:0, panelId: panel.panelId, finish: 'none', visible: true, ...asset };
}
