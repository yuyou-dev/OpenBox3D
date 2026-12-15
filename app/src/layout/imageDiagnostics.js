// Read the frozen SVG actually delivered, including Cairo image <use> transforms.
// Translation and clipping do not affect DPI; unsupported lengths remain explicitly unknown.
const identity = [1, 0, 0, 1];
const multiply = (a, b) => [a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3]];
function transform(value = '') {
  let matrix = identity;
  for (const [, name, args] of value.matchAll(/(\w+)\(([^)]+)\)/g)) {
    const v = args.trim().split(/[\s,]+/).map(Number), angle = v[0] * Math.PI / 180;
    let next;
    if (name === 'matrix' && v.length === 6) next = v.slice(0, 4);
    else if (name === 'scale' && [1,2].includes(v.length)) next = [v[0],0,0,v[1] ?? v[0]];
    else if (name === 'rotate' && [1,3].includes(v.length)) next = [Math.cos(angle),Math.sin(angle),-Math.sin(angle),Math.cos(angle)];
    else if (name === 'translate' && [1,2].includes(v.length)) next = identity;
    else if (name === 'skewX' && v.length === 1) next = [1,0,Math.tan(angle),1];
    else if (name === 'skewY' && v.length === 1) next = [1,Math.tan(angle),0,1];
    else return null;
    if (!v.every(Number.isFinite)) return null;
    matrix = multiply(matrix, next);
  }
  return matrix;
}
function pixels(href) {
  // Headers provide encoded pixel dimensions, not proof that the full image decodes.
  const bytes = Uint8Array.from(atob(href.split(',')[1]), c => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  if (bytes.length >= 24 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a && view.getUint32(12) === 0x49484452) return [view.getUint32(16), view.getUint32(20)];
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) throw Error('图片头无法识别');
  let i = 2;
  while (i + 4 <= bytes.length && bytes[i] === 255) {
    while (bytes[i] === 255) i++;
    const marker = bytes[i++];
    if (marker === 0xda || marker === 0xd9) break;
    if (marker === 0x01 || marker >= 0xd0 && marker <= 0xd7) continue;
    const length = view.getUint16(i);
    if (length < 2 || i + length > bytes.length) break;
    if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker) && length >= 7) return [view.getUint16(i+5),view.getUint16(i+3)];
    i += length;
  }
  throw Error('图片像素尺寸未知');
}
export function measureLayoutImages(layer, imageSize = pixels) {
  const snapshot = layer.layout.snapshot, definitions = new Map(), images = [];
  function collect(node) { if (node.attrs.id) definitions.set(node.attrs.id, node); node.children.forEach(collect); }
  snapshot.elements.forEach(collect);
  function walk(node, parent, referenced = false) {
    if (!referenced && ['defs', 'symbol', 'mask', 'clipPath', 'filter'].includes(node.tag)) return;
    const local = transform(node.attrs.transform);
    const matrix = parent && local && !node.attrs.viewBox ? multiply(parent, local) : null;
    if (node.tag === 'use') { const target = definitions.get(node.attrs.href?.slice(1)); if (target) walk(target, matrix, true); return; }
    if (node.tag === 'image') {
      const result = { id: layer.id, imageIndex: images.length + 1, kind: 'layout-image', minimumDpi: null, source: 'snapshot-image-header' };
      try {
        const [pixelWidth, pixelHeight] = imageSize(node.attrs.href);
        let width = Number(node.attrs.width), height = Number(node.attrs.height);
        if (!matrix || ![pixelWidth,pixelHeight,width,height,layer.w,layer.h].every(v => Number.isFinite(v) && v > 0)) throw Error('图片尺寸或变换无法确定');
        if (node.attrs.preserveAspectRatio !== 'none') { const scale = Math.min(width/pixelWidth,height/pixelHeight); width = pixelWidth*scale; height = pixelHeight*scale; }
        const m = multiply(matrix,[width/pixelWidth,0,0,height/pixelHeight]);
        const xx=m[0]**2+m[1]**2, yy=m[2]**2+m[3]**2, xy=m[0]*m[2]+m[1]*m[3];
        const maxScale=Math.sqrt((xx+yy+Math.sqrt((xx-yy)**2+4*xy**2))/2);
        if (!(maxScale > 0)) throw Error('图片变换尺寸为零');
        Object.assign(result,{status:'measured',pixelWidth,pixelHeight,dpiX:25.4/Math.sqrt(xx),dpiY:25.4/Math.sqrt(yy),minimumDpi:25.4/maxScale});
      } catch (error) { Object.assign(result,{status:'unverified',reason:error.message}); }
      images.push(result);
    }
    node.children.forEach(child => walk(child,matrix));
  }
  const scale = [layer.w/snapshot.viewBox[2],0,0,layer.h/snapshot.viewBox[3]];
  snapshot.elements.forEach(node => walk(node,scale));
  return images;
}
export function layoutImageWarnings(layer) {
  return layoutImageDiagnostics(layer).flatMap(image => image.minimumDpi == null ? [`内嵌图片 ${image.imageIndex}：DPI 未知（${image.reason}）`] : image.minimumDpi < 300 ? [`内嵌图片 ${image.imageIndex} 分辨率不足：${image.minimumDpi.toFixed(1)} dpi < 300 dpi`] : []);
}

const diagnosticCache = new WeakMap();
export function layoutImageDiagnostics(layer) {
  const snapshot = layer.layout.snapshot, cached = diagnosticCache.get(snapshot);
  if (cached && cached.id === layer.id && cached.w === layer.w && cached.h === layer.h) return cached.images;
  const images = measureLayoutImages(layer);
  diagnosticCache.set(snapshot, { id: layer.id, w: layer.w, h: layer.h, images });
  return images;
}

// Only images reached by the rendered tree, including <use>, need decoding.
export function layoutImageSources(layer) {
  const sources=new Set();
  measureLayoutImages(layer,href=>{sources.add(href);return [1,1];});
  return [...sources];
}
