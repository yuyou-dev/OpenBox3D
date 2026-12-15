// 平面图与工艺蒙版只处理工作台中已解码的图片和用户选择的本机文件。
import { blobDataUrl, isDataImage } from '../assets/assets.js';
import { cleanTarget, evaluateSemanticMask, rankSemanticCandidates } from './semanticMask.js';

export * from './artwork.js';
export {
  craftGray, CUTOUT_PROMPTS, cleanTarget, cutoutPrompt,
  semanticIsolatePrompt, semanticAlphaMaskPrompt, semanticDirectMaskPrompt,
  normalizeSemanticMask, grayMaskStats, semanticMaskQuality, semanticMaskAgreement,
  semanticReviewCandidates, semanticReviewCandidate, grayCoverage
} from './semanticMask.js';

export const artworkTypes = 'image/png,image/jpeg,image/webp';
const maxBytes = 12 * 1024 * 1024;

export function checkArtworkSize(width,height) {
  if (!(width > 0 && height > 0 && width * height <= 16_000_000))
    throw Error('图片尺寸无效或超过 1600 万像素，请缩小原图和对应蒙版。');
}

// 文件选择器的 accept 只是筛选提示。先检查文件本身，拒绝改后缀的非图片和动画。
export function checkArtworkFile(type,bytes) {
  if (!bytes.length || bytes.length > maxBytes) throw Error('图片为空或超过 12 MB。');
  const tag = offset => String.fromCharCode(...bytes.subarray(offset,offset+4));
  if (type === 'image/png' && bytes.length >= 24 && tag(0) === '\x89PNG' && tag(4) === '\r\n\x1a\n' && tag(12) === 'IHDR') {
    const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    checkArtworkSize(view.getUint32(16),view.getUint32(20));
    for (let i=8; i+8<=bytes.length; i+=12+view.getUint32(i)) {
      if (tag(i+4) === 'IDAT') return;
      if (tag(i+4) === 'acTL') throw Error('请使用静态 PNG。');
    }
  }
  if (type === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return;
  if (type === 'image/webp' && tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    if (tag(12) === 'VP8X' && (bytes[20] & 2)) throw Error('请使用静态 WebP。');
    return;
  }
  throw Error('文件内容与格式不符，请选择 PNG、JPG 或 WebP 图片。');
}

export function dataUrlToImage(dataUrl) {
  return new Promise((resolve, reject) => {
    if (typeof dataUrl !== 'string' || !isDataImage(dataUrl)) throw Error('请直接选择本机图片。');
    if (dataUrl.length - dataUrl.indexOf(',') - 1 > Math.ceil(maxBytes/3)*4) throw Error('处理后图片超过 12 MB，请缩小后再试。');
    const img = new Image();
    img.onload = () => {
      try { checkArtworkSize(img.naturalWidth,img.naturalHeight); resolve(img); }
      catch (error) { reject(error); }
    };
    img.onerror = () => reject(new Error('图片解码失败'));
    img.src = dataUrl;
  });
}

export async function readArtworkFile(file) {
  if (!file?.size || file.size > maxBytes) throw Error('图片为空或超过 12 MB。');
  checkArtworkFile(file.type,new Uint8Array(await file.arrayBuffer()));
  const dataUrl = await blobDataUrl(file);
  const img = await dataUrlToImage(dataUrl);
  return {dataUrl,img};
}

export function sameArtworkContext(context,state,key) {
  return !!context && context.projectId === state.projectId && context.key === key &&
    (!context.source || state.layers.includes(context.source));
}

async function semanticCandidate(file,index,sourceImage,mode,finish,target) {
  const source = 'local-' + index, label = file.name || '蒙版 ' + (index+1);
  let rawUrl;
  try {
    const {dataUrl,img:rawImg} = await readArtworkFile(file);
    rawUrl = dataUrl;
    const mask = await evaluateSemanticMask(rawImg, sourceImage, dataUrlToImage, { mode, finish, target });
    return { source, label, rawUrl, ...mask };
  } catch (error) { return {source,label,rawUrl,valid:false,reasons:[error.message]}; }
}

// 只分析手选文件，不自动创建图层。保留未通过候选及原因供人工检查。
export async function extractSemanticMaskCandidates({sourceImage,files,target,finish,mode='mask'}) {
  const semanticTarget = cleanTarget(target);
  if (!sourceImage) throw Error('缺少可提取的源图片。');
  if (!files?.length || files.length > 2) throw Error('每次请选择一至两张候选图。');
  if (!['mask','gray','alpha','isolated'].includes(mode)) throw Error('请选择蒙版类型。');
  const candidates = [];
  for (const [index,file] of Array.from(files).entries()) {
    candidates.push(await semanticCandidate(file,index,sourceImage,mode,finish,semanticTarget));
  }
  return rankSemanticCandidates(semanticTarget, candidates, mode);
}
