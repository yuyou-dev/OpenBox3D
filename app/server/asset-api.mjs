import { DATA_DIR } from './paths.mjs';
// 本地工程素材 API：图片按内容摘要保存到 data/assets，不依赖账号、relay 或 CDN。
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSET_DIR = path.join(DATA_DIR, 'assets');
const MIME_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const EXT_MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const validKey = key => /^[a-f0-9]{64}\.(?:png|jpg|webp)$/.test(key);

// 上传、从工程重新打开、以及印前读取使用同一个内容地址。
export async function readAssetBytes(directory, key) {
  if (!validKey(key)) throw Error('本地素材 key 无效');
  const bytes = await fs.readFile(path.join(directory, 'assets', key));
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) throw Error('本地图片为空或超过 12MB');
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (digest !== key.slice(0, 64)) throw Error('本地图片与工程中的摘要不符，请重新导入原图');
  return bytes;
}

export async function localAssetOf(value) {
  let url;
  try { url = new URL(String(value || ''), 'http://127.0.0.1'); } catch { return null; }
  if (url.pathname !== '/api/project/assets/content') return null;
  const key = url.searchParams.get('key') || '';
  if (!validKey(key)) return null;
  const bytes = await readAssetBytes(DATA_DIR, key);
  return { key, bytes, mimeType: EXT_MIME[key.slice(key.lastIndexOf('.') + 1)] };
}

function send(res, code, body, headers = {}) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(JSON.stringify(body));
}

async function readBody(req, limit = MAX_IMAGE_BYTES) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('图片超过 12MB');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function errorResponse(res, error) {
  const missing = error && error.code === 'ENOENT';
  send(res, missing ? 404 : 400, {
    ok: false,
    code: 'asset',
    error: String(error && error.message || error).slice(0, 300)
  });
}

async function handleUpload(req, res) {
  const mimeType = String(req.headers['content-type'] || '').split(';')[0].toLowerCase();
  if (!MIME_TYPES.has(mimeType)) throw new Error('仅支持 PNG、JPEG、WebP 图片');
  const bytes = await readBody(req);
  if (!bytes.length) throw new Error('图片为空');
  const digest = createHash('sha256').update(bytes).digest('hex');
  const key = `${digest}.${MIME_EXT[mimeType]}`;
  await fs.mkdir(ASSET_DIR, { recursive: true });
  const target = path.join(ASSET_DIR, key);
  const temp = path.join(ASSET_DIR, `.${key}.${randomUUID()}.tmp`);
  try {
    await fs.writeFile(temp, bytes);
    await fs.rename(temp, target);
  } finally {
    await fs.unlink(temp).catch(() => {});
  }
  send(res, 200, {
    ok: true,
    asset: {
      url: `/api/project/assets/content?key=${encodeURIComponent(key)}`,
      key,
      digest: `sha256:${digest}`,
      mimeType,
      bytes: bytes.length
    }
  });
}

async function handleContent(req, res) {
  const requestUrl = new URL(req.url || '/', 'http://127.0.0.1');
  const key = requestUrl.searchParams.get('key') || '';
  if (key) {
    const asset = await localAssetOf(requestUrl.href);
    if (!asset) throw new Error('本地素材 key 无效');
    res.writeHead(200, {
      'Content-Type': asset.mimeType,
      'Content-Length': String(asset.bytes.length),
      'Cache-Control': 'public, max-age=31536000, immutable'
    });
    res.end(asset.bytes);
    return;
  }

  throw new Error('请将图片嵌入工程或导入本机素材库。');
}

export function registerAssetApi(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname;
        if (pathname === '/api/project/assets' && req.method === 'POST') {
          handleUpload(req, res).catch(error => errorResponse(res, error));
        } else if (pathname === '/api/project/assets/content' && req.method === 'GET') {
          handleContent(req, res).catch(error => errorResponse(res, error));
        } else next();
      });
}
