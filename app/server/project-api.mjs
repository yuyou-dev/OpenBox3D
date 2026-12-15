import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { DATA_DIR } from './paths.mjs';
import { assertProject } from '../src/projects/validate.js';
const validId = id => /^[a-zA-Z0-9_-]{1,80}$/.test(id);
const send = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const revisionOf = text => createHash('sha256').update(text).digest('hex');
const storedContent = ({ _storageNonce, meta: { updatedAt, ...meta }, ...doc }) => ({ ...doc, meta });
async function readBody(req) {
  const chunks = []; let size = 0;
  for await (const chunk of req) { size += chunk.length; if (size > 32 * 1024 * 1024) throw fail('工程文件过大。', 413); chunks.push(chunk); }
  try { return JSON.parse(Buffer.concat(chunks).toString()); } catch { throw fail('工程 JSON 无法解析。'); }
}
export function registerProjectApi(server, { directory = path.join(DATA_DIR, 'projects'), beforeWrite = async () => {} } = {}) {
  const queues = new Map(), backup = path.join(directory, '.bak'), trash = path.join(directory, '.trash');
  const fileOf = id => path.join(directory, `${id}.json`);
  function enqueue(id, work) {
    const task = (queues.get(id) || Promise.resolve()).catch(() => {}).then(work);
    queues.set(id, task);
    task.finally(() => { if (queues.get(id) === task) queues.delete(id); }).catch(() => {});
    return task;
  }
  async function atomic(file, value) {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const temp = `${file}.${randomUUID()}.tmp`;
    try { await beforeWrite(file); await fs.writeFile(temp, value); await fs.rename(temp, file); }
    finally { await fs.rm(temp, { force: true }); }
  }
  async function existing(id) {
    try { return await fs.readFile(fileOf(id), 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; return null; }
  }
  function match(req, previous) {
    if (!req.headers['if-match']) throw fail('更新或删除必须提供当前修订。', 428);
    if (!previous || revisionOf(previous) !== req.headers['if-match']) throw fail('工程已更新或删除。当前修改已保留，请下载、保存副本或重新打开。', 409);
  }
  server.middlewares.use(async (req, res, next) => {
    const url = new URL(req.url, 'http://box3d.local');
    if (url.pathname !== '/api/projects' && !url.pathname.startsWith('/api/projects/')) return next();
    try {
      await fs.mkdir(directory, { recursive: true });
      if (req.method === 'GET' && ['/api/projects','/api/projects/trash'].includes(url.pathname)) {
        const deleted = url.pathname.endsWith('/trash'), dir = deleted ? trash : directory;
        await fs.mkdir(dir, { recursive: true });
        const projects = [], unreadable = [];
        for (const file of (await fs.readdir(dir)).filter(x => x.endsWith('.json'))) {
          try { const text = await fs.readFile(path.join(dir, file), 'utf8'), doc = JSON.parse(text); assertProject(doc, deleted ? doc.meta.id : file.slice(0, -5)); projects.push({ meta: doc.meta, box: doc.box, revision: revisionOf(text), ...(deleted ? { trashId: file.slice(0,-5) } : {}) }); }
          catch { unreadable.push(file); }
        }
        projects.sort((a, b) => String(b.meta.updatedAt).localeCompare(String(a.meta.updatedAt)));
        return send(res, 200, { ok: true, projects, unreadable });
      }
      const restore = url.pathname.match(/^\/api\/projects\/trash\/([\w-]+)\/restore$/);
      if (restore && req.method === 'POST') {
        const source = path.join(trash, `${restore[1]}.json`), doc = JSON.parse(await fs.readFile(source, 'utf8'));
        assertProject(doc);
        const result = await enqueue(doc.meta.id, async () => {
          if (await existing(doc.meta.id)) throw fail('同 ID 工程已存在，恢复不会覆盖它。', 409);
          doc._storageNonce = randomUUID();
          const text = JSON.stringify(doc, null, 2);
          await atomic(fileOf(doc.meta.id), text);
          // 保留回收副本，恢复过程中任何后续失败都不会丢失内容。
          return { project: doc, revision: revisionOf(text) };
        });
        return send(res, 200, { ok: true, ...result });
      }
      const trashAction = req.method === 'POST' && url.pathname.match(/^\/api\/projects\/([\w-]+)\/trash$/);
      const id = trashAction ? trashAction[1] : decodeURIComponent(url.pathname.slice('/api/projects/'.length));
      if (!validId(id) || (id === 'trash' && req.method === 'PUT')) throw fail('工程 ID 无效。');
      if (req.method === 'GET') {
        const text = await fs.readFile(fileOf(id), 'utf8'), doc = JSON.parse(text); assertProject(doc, id);
        return send(res, 200, { ok: true, project: doc, revision: revisionOf(text) });
      }
      if (req.method === 'PUT') {
        const doc = await readBody(req); assertProject(doc, id);
        const result = await enqueue(id, async () => {
          const previous = await existing(id);
          if (previous || req.headers['if-match']) match(req, previous);
          if (previous) {
            const saved = JSON.parse(previous);
            if (isDeepStrictEqual(storedContent(saved), storedContent(doc))) {
              return { meta: saved.meta, revision: req.headers['if-match'], unchanged: true };
            }
            await atomic(path.join(backup, `${id}.json`), previous);
          }
          doc._storageNonce = randomUUID();
          const text = JSON.stringify(doc, null, 2);
          await atomic(fileOf(id), text);
          return { meta: doc.meta, revision: revisionOf(text) };
        });
        return send(res, 200, { ok: true, ...result });
      }
      if (req.method === 'DELETE' || trashAction) {
        const trashId = await enqueue(id, async () => {
          const previous = await existing(id); match(req, previous);
          const key = `${id}-${randomUUID()}`;
          await atomic(path.join(trash, `${key}.json`), previous);
          await fs.unlink(fileOf(id));
          return key;
        });
        return send(res, 200, { ok: true, trashId });
      }
      throw fail('不支持的请求。', 405);
    } catch (e) { send(res, e.status || (e.code === 'ENOENT' ? 404 : 500), { ok: false, error: e.status ? e.message : e.code === 'ENOENT' ? '工程不存在。' : '工程文件读写失败。' }); }
  });
}
