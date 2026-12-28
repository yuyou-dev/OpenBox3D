// 图片上传：FileReader → dataURL；记录自然尺寸供 DPI 计算；支持替换与新增
import { matchesStoredImage } from '../assets/assets.js';
import { store } from '../state/store.js';
import { containInHero } from '../dieline/hero.js';
import { bboxOfPts } from './containers.js';
import { randomImageName } from './layers.js';
import { frameOf, localPoint } from './panelSpace.js';
import { placeLayer } from './panelPlacement.js';
import { allocateLayerIds } from './identity.js';

export const imageFilesOf = files => Array.from(files || []).filter(f => /^image\/(png|jpeg|webp)$/i.test(f.type));

export const readImageFile = file => new Promise((resolve, reject) => {
  const rd = new FileReader();
  rd.onerror = reject;
  rd.onload = () => {
    const img = new Image();
    img.onerror = reject;
    img.onload = () => resolve({ imgSrc: rd.result, img, imgW: img.naturalWidth, imgH: img.naturalHeight, pxw: img.naturalWidth });
    img.src = rd.result;
  };
  rd.readAsDataURL(file);
});

export function imageLayerAt(id, asset, panel, point) {
  const rawW = Math.round(asset.imgW / 300 * 25.4 * 10) / 10, rawH = Math.round(asset.imgH / 300 * 25.4 * 10) / 10;
  const b = bboxOfPts(panel.pts), margin = Math.min(3, (b[2] - b[0]) / 4, (b[3] - b[1]) / 4);
  const maxW = b[2] - b[0] - margin * 2, maxH = b[3] - b[1] - margin * 2;
  const scale = Math.min(1, maxW / rawW, maxH / rawH);
  const w = Math.round(rawW * scale * 10) / 10, h = Math.round(rawH * scale * 10) / 10;
  const x = Math.min(b[2] - margin - w, Math.max(b[0] + margin, point[0] - w / 2));
  const y = Math.min(b[3] - margin - h, Math.max(b[1] + margin, point[1] - h / 2));
  const name = randomImageName();
  return { id, kind: 'image', name, content: name, x, y, w, h, panelId: panel.panelId, finish: 'none', visible: true, ...asset };
}

// 文件选择和解码期间可能返回首页或切换工程。拖入多张时只提交整批。
async function importImages(files, projectId, signal, apply, target) {
  const current = () => !signal?.aborted && store.get().projectId === projectId;
  if (!current()) return;
  let assets;
  try {
    assets = await Promise.all(files.map(readImageFile));
    if (target?.img && await matchesStoredImage(assets[0].imgSrc, target.imgSrc)) assets[0].imgSrc = target.imgSrc;
  } catch {
    if (current()) store.set({ editError: '图片读取失败，请使用 PNG、JPG 或 WebP 文件。' });
    return;
  }
  if (!current()) return;
  store.historyBoundary();
  apply(assets);
  store.historyBoundary();
}

// 在定位区拖入图片时，按该面的读向和净宽高放置；翻边、角部保留纸上原坐标。
function imageOnPaper(id,asset,panel,point,g) {
  for(const face of g.rigidProduction.faces){
    if(face.panelId!==panel.panelId)continue;
    const frame=frameOf(face),[x,y]=localPoint(frame,...point),{width:w,height:h}=frame;
    if(x<0||x>w||y<0||y>h)continue;
    const layer=imageLayerAt(id,asset,{...panel,pts:[[0,0],[w,h]]},[x,y]);
    return placeLayer({...layer,placement:{panelId:panel.panelId,faceId:face.id,u:(layer.x+layer.w/2)/w,v:(layer.y+layer.h/2)/h}},g);
  }
  return imageLayerAt(id,asset,panel,point);
}
export function dropImages(files, point, panel, signal, paper) {
  const images = imageFilesOf(files);
  if (!images.length || !panel) return;
  return importImages(images, store.get().projectId, signal, assets => {
    store.set(st => {
      const { ids, seq } = allocateLayerIds(st, assets.length);
      const added = assets.map((asset, i) => (paper?imageOnPaper:imageLayerAt)(ids[i], asset, panel, [point[0] + i * 2, point[1] + i * 2],paper));
      return { layers: st.layers.concat(added), seq, sel: added.at(-1).id };
    });
  });
}

export function uploadImage(addL, replaceId, signal) {
  const {projectId, layers} = store.get();
  const target = layers.find(l => l.id === replaceId);
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/webp';
  inp.onchange = () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    return importImages([f], projectId, signal, ([asset]) => {
      if (replaceId != null) {
        if (target?.kind !== 'image' || target.locked || target.finishLink?.mode === 'artwork' || !store.get().layers.includes(target)) {
          store.set({ editError: '目标图层已改变或不可编辑，未替换图片。请重新选择图层。' });
          return;
        }
        store.set(st => ({ layers: st.layers.map(l => l === target ? { ...l, ...asset, pattern:undefined } : l) }));
      } else {
        const w = Math.round(asset.imgW / 300 * 25.4 * 10) / 10, h = Math.round(asset.imgH / 300 * 25.4 * 10) / 10;
        addL((id, hero) => {
          const [x, y, fw, fh] = containInHero(hero, w, h), name = randomImageName();
          return { id, kind: 'image', name, content: name, x, y, w: fw, h: fh, finish: 'none', visible: true, ...asset };
        });
      }
    }, target);
  };
  inp.click();
}
