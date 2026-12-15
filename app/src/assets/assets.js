import {libraryRequest} from '../config/storage.js';
// Coalesce concurrent writes only. A previous save cannot prove the file is still available.
const uploadsInFlight = new Map();

export function isDataImage(value) {
  return /^data:image\/(?:png|jpeg|webp);base64,/i.test(String(value || ''));
}

// 仅当内容类型和 SHA-256 均吻合，才能把内嵌图片视为已存素材。
export async function matchesStoredImage(dataUrl, reference) {
  if (!isDataImage(dataUrl)) return false;
  const local = reference?.match(/^\/api\/project\/assets\/content\?key=([a-f0-9]{64})\.(png|jpg|webp)$/);
  if (!local) return false;
  const [type,data] = dataUrl.split(',');
  if (type.toLowerCase() !== 'data:image/'+(local[2]==='jpg'?'jpeg':local[2])+';base64') return false;
  const bytes = Uint8Array.from(atob(data), c=>c.charCodeAt(0));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, n=>n.toString(16).padStart(2,'0')).join('') === local[1];
}

export function isLocalProjectAssetUrl(value) {
  // Headless document readers can recognize a content key without a browser origin.
  if (!globalThis.location?.origin) return /^\/api\/project\/assets\/content\?key=[a-f0-9]{64}\.(?:png|jpg|webp)$/.test(value);
  try {
    const url = new URL(String(value || ''), location.origin);
    return url.origin === location.origin
      && url.pathname === '/api/project/assets/content'
      && /^[a-f0-9]{64}\.(?:png|jpg|webp)$/.test(url.searchParams.get('key') || '');
  } catch {
    return false;
  }
}

export function runtimeAssetUrl(value) {
  if (isDataImage(value) || (import.meta.env?.MODE !== 'pages' && isLocalProjectAssetUrl(value))) return value;
  throw Error('素材必须随工程携带或已入本机库。请在原工作台重新下载便携工程，原文件已保留。');
}

export async function uploadDataImage(dataUrl) {
  if (!isDataImage(dataUrl)) return dataUrl;
  if (uploadsInFlight.has(dataUrl)) return uploadsInFlight.get(dataUrl);
  const task = (async () => {
    const blob = await fetch(dataUrl).then(response => response.blob());
    const response = await libraryRequest('/api/project/assets', {
      method: 'POST',
      headers: { 'Content-Type': blob.type },
      body: blob
    });
    const body = await response.json().catch(() => ({ ok: false, error: '素材 API 返回非 JSON' }));
    if (!response.ok || !body.ok || !body.asset || !body.asset.url) {
      const error = new Error(body.error || '图片上传失败');
      error.code = body.code || 'asset';
      throw error;
    }
    return body.asset.url;
  })();
  uploadsInFlight.set(dataUrl, task);
  try {
    return await task;
  } finally {
    uploadsInFlight.delete(dataUrl);
  }
}

export async function prepareProjectAssets(state) {
  const layers = await Promise.all(state.layers.map(async layer => {
    if (!isDataImage(layer.imgSrc)) return layer;
    return { ...layer, imgSrc: await uploadDataImage(layer.imgSrc) };
  }));
  const projectThumbnail = isDataImage(state.projectThumbnail)
    ? await uploadDataImage(state.projectThumbnail)
    : state.projectThumbnail;
  return { ...state, layers, projectThumbnail };
}

export const blobDataUrl = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result || ''));
  reader.onerror = () => reject(new Error('工程素材读取失败'));
  reader.readAsDataURL(blob);
});

async function portableAssetUrl(value) {
  if (isDataImage(value)) return value;
  if (!isLocalProjectAssetUrl(value)) throw Error('素材不可用，请重新嵌入后导出。');
  const response = await libraryRequest(runtimeAssetUrl(value));
  if (!response.ok) throw new Error(`工程素材读取失败（HTTP ${response.status}）`);
  return blobDataUrl(await response.blob());
}

// 运行时工程 JSON 保持轻量；下载的 .boxproj 嵌入图片，保证跨机器导入不丢素材。
export async function preparePortableProjectAssets(state) {
  const layers = await Promise.all(state.layers.map(async layer => (
    layer.imgSrc ? { ...layer, imgSrc: await portableAssetUrl(layer.imgSrc) } : layer
  )));
  const projectThumbnail = state.projectThumbnail
    ? await portableAssetUrl(state.projectThumbnail)
    : state.projectThumbnail;
  return { ...state, layers, projectThumbnail };
}
