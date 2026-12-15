import { assertRenderProfile } from '../../src/materials/renderProfile.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createMaterialReleaseStore } from './releases.mjs';
import { materialSupportReport } from '../../src/materials/release.js';
import { DATA_DIR } from '../paths.mjs';
import { BUILTIN_MATERIALS, definitionOf } from '../../src/materials/library.js';

const fail = (message, status = 400) => Object.assign(Error(message), { status });
export function registerMaterialsApi(server, { directory = path.join(DATA_DIR, 'materials'), projectDirectory = path.join(DATA_DIR, 'projects') } = {}) {
  const releases = createMaterialReleaseStore(path.join(directory, 'catalogs'));
  const queues = new Map();
  const fileOf = id => path.join(directory, `${id}.json`);
  async function existing(id) {
    try { return JSON.parse(await fs.readFile(fileOf(id), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; return null; }
  }
  async function write(id, work) {
    const task = (queues.get(id) || Promise.resolve()).catch(() => {}).then(work); queues.set(id, task);
    try { return await task; } finally { if (queues.get(id) === task) queues.delete(id); }
  }
  async function atomic(id, record) {
    await fs.mkdir(directory, { recursive: true });
    const temp = `${fileOf(id)}.${randomUUID()}.tmp`;
    try { await fs.writeFile(temp, JSON.stringify(record, null, 2)); await fs.rename(temp, fileOf(id)); }
    finally { await fs.rm(temp, { force: true }); }
  }
  async function references(id, provider) {
    const out = [], referenceWarnings = [];
    for (const file of await fs.readdir(projectDirectory).catch(e => { if (e.code === 'ENOENT') return []; throw e; })) {
      if (!file.endsWith('.json')) continue;
      try {
        const p = JSON.parse(await fs.readFile(path.join(projectDirectory, file), 'utf8'));
        if (!p.meta?.id || !Array.isArray(p.design?.layers)) throw Error('工程结构不完整');
        const sources = [...Object.values(p.appearance?.materialSources || {}), ...(p.design?.layers || []).map(l => l.finishMaterial?.source).filter(Boolean)];
        if (sources.some(s => s.id === id && ((s.provider || null) === (provider || null)))) out.push({ id: p.meta.id, name: p.meta.name, revisions: [...new Set(sources.filter(s => s.id === id && ((s.provider || null) === (provider || null))).map(s => s.revision))] });
      } catch (error) { referenceWarnings.push({ file, message: error.message }); }
    }
    return { references: out, referenceWarnings, referencesComplete: referenceWarnings.length === 0 };
  }
  server.middlewares.use(async (req, res, next) => {
    const url = new URL(req.url, 'http://box3d.local');
    if (url.pathname !== '/api/materials' && !url.pathname.startsWith('/api/materials/')) return next();
    const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
    try {
      if (url.pathname === '/api/materials/catalogs') {
        if (req.method !== 'GET') throw fail('不支持的请求', 405);
        const catalogs = await releases.catalogs();
        return send(200, { ok: true, catalogs: catalogs.map(c => ({ manifest: c.manifest, reports: c.reports })) });
      }
      if (url.pathname === '/api/materials/catalogs/import') {
        if (req.method !== 'POST') throw fail('不支持的请求', 405);
        const chunks = []; let size = 0;
        for await (const chunk of req) { size += chunk.length; if (size > 8 * 1024 * 1024) throw fail('发布包超过 8 MB', 413); chunks.push(chunk); }
        let result;
        try { result = await releases.importRelease(JSON.parse(Buffer.concat(chunks).toString())); } catch (e) { throw fail(e.message, e.status || 400); }
        return send(200, { ok: true, ...result });
      }
      if (req.method === 'GET' && url.pathname === '/api/materials') {
        const custom = [];
        for (const file of await fs.readdir(directory).catch(e => { if (e.code === 'ENOENT') return []; throw e; })) {
          if (!file.endsWith('.json')) continue;
          const record = await existing(file.slice(0, -5)); if (!record.deleted) custom.push(record.versions.at(-1));
        }
        const published = (await releases.materials()).sort((a, b) => a.revision - b.revision);
        const latest = [...new Map(published.map(m => [m.provider + ':' + m.id, m])).values()];
        return send(200, { ok: true, materials: [...BUILTIN_MATERIALS, ...latest, ...custom] });
      }
      const id = decodeURIComponent(url.pathname.slice('/api/materials/'.length));
      if (!/^[\w-]{1,100}$/.test(id)) throw fail('材质 id 无效');
      const provider = url.searchParams.get('provider'), digest = url.searchParams.get('digest');
      const published = provider ? (await releases.materials()).filter(m => m.id === id && m.provider === provider && (!digest || m.digest === digest)).sort((a, b) => b.revision - a.revision) : [];
      const builtin = provider ? published.find(m => !url.searchParams.has('revision') || String(m.revision) === url.searchParams.get('revision')) : BUILTIN_MATERIALS.find(m => m.id === id);
      if (req.method === 'GET') {
        const record = provider ? null : await existing(id), revision = url.searchParams.get('revision');
        const material = builtin ? (!revision || revision === String(builtin.revision) ? builtin : null) : (revision ? record?.versions.find(m => String(m.revision) === revision) : record?.deleted ? null : record?.versions.at(-1));
        if (!material) throw fail('材质或修订不存在', 404);
        return send(200, { ok: true, material, report: materialSupportReport(material), ...await references(id, provider), revisions: provider ? [...new Set(published.map(m => m.revision))].sort((a,b) => a-b) : builtin ? [builtin.revision] : record.versions.map(m => m.revision) });
      }
      if (provider || builtin) throw fail('内置预设只读，请复制为自定义材质');
      if (!['PUT', 'DELETE'].includes(req.method)) throw fail('不支持的请求', 405);
      let body;
      if (req.method === 'PUT') {
        const chunks = []; let size = 0;
        for await (const chunk of req) { size += chunk.length; if (size > 256 * 1024) throw fail('材质定义过大', 413); chunks.push(chunk); }
        try { body = JSON.parse(Buffer.concat(chunks).toString()); } catch { throw fail('材质 JSON 无法解析'); }
      }
      const result = await write(id, async () => {
        const record = await existing(id), current = record?.versions.at(-1);
        if (current && req.headers['if-match'] !== String(current.revision)) throw fail('材质已更新，请读取当前修订后重试', 409);
        if (!current && req.headers['if-match']) throw fail('材质不存在，不能按旧修订更新', 409);
        if (req.method === 'DELETE') {
          if (!current) throw fail('材质不存在', 404);
          const usage = await references(id);
          await atomic(id, { ...record, deleted: true }); return { deleted: true, ...usage };
        }
        let material;
        try { material = definitionOf({ ...body, id, revision: (current?.revision || 0) + 1 }); assertRenderProfile(material.renderProfile, material.parameters); } catch (e) { throw fail(e.message); }
        await atomic(id, { versions: [...(record?.versions || []), material], deleted: false }); return { material };
      });
      send(200, { ok: true, ...result });
    } catch (e) { send(e.status || 500, { ok: false, error: e.status ? e.message : '材质库读写失败', ...(e.status ? {} : { detail: e.message }) }); }
  });
}
