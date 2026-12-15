import { failure, json, openLibrary, libraryDirectory } from './storage.js';
import { projects } from './projects.js';
import { materials } from './materials.js';
import { assets, exportsApi } from './files.js';

const routes = [
  ['/api/projects',projects],
  ['/api/project/assets',assets],
  ['/api/materials',materials],
  ['/api/exports',exportsApi]
];

// A narrow adapter for library calls only. Never patch fetch or fall through
// to a network request if the browser cannot open its private library.
export async function liveRequest(input,init) {
  const page = new URL(globalThis.location?.href || 'https://localhost/');
  let db, handler;
  try {
    const req = new Request(input instanceof Request ? input : new URL(input,page),init);
    const url = new URL(req.url);
    req.signal.throwIfAborted();
    if (url.origin !== page.origin) throw failure('Live 仅使用本页的浏览器存储。',400);
    handler = routes.find(([path])=>url.pathname===path || url.pathname.startsWith(path+'/'))?.[1];
    if (!handler) throw failure('此操作需要本机工作台。',404);
    db = await openLibrary(libraryDirectory(page));
    req.signal.throwIfAborted();
    const response = await handler(db,req,url);
    if (req.method === 'GET') req.signal.throwIfAborted();
    return response;
  } catch (e) {
    if (e?.name === 'AbortError') throw e;
    const quota = e?.name === 'QuotaExceededError';
    const status = e?.status || (quota ? 507 : e instanceof URIError || e instanceof SyntaxError ? 400 : 500);
    const error = e?.status ? e.message : quota ? '浏览器空间不足，未保存。请下载便携工程。'
      : status === 400 ? '请求格式无效。' : '浏览器存储读写失败，请先下载便携工程。';
    return json({ok:false,error,...(handler===assets && {code:'asset'})},status);
  } finally { db?.close(); }
}

// Keep metadata URLs stable across reloads. Only the explicit download gets
// a short-lived object URL, so a long history does not pin blobs in memory.
export async function downloadLiveExport(file) {
  if (!file?.id || file.url !== '/api/exports/' + file.id) throw Error('交付记录无效');
  const response = await liveRequest(file.url);
  if (!response.ok) throw Error((await response.json()).error);
  const blob = await response.blob();
  if (blob.size !== file.bytes) throw Error('文件大小不符，请重新导出。');
  const link = document.createElement('a'), url = URL.createObjectURL(blob);
  try {
    link.href = url;
    link.download = file.name;
    link.click();
  } finally { setTimeout(()=>URL.revokeObjectURL(url),1000); }
}
