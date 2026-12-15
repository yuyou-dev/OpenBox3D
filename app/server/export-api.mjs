import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { BATCH_LABELS, batchWarning, LOCAL_FILE_LIMIT } from '../src/export/batch.js';
import { DATA_DIR } from './paths.mjs';

const uuid = value => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value);

async function batchMetadata(params, directory, name, data) {
  if (!params.has('batchId')) return {};
  const id = params.get('batchId'), kind = params.get('batchKind');
  const projectId = params.get('projectId'), revision = params.get('revision');
  if (!uuid(id) || !Object.hasOwn(BATCH_LABELS, kind) || !/^[a-zA-Z0-9_-]{1,80}$/.test(projectId || ''))
    throw Error('批次、操作或工程标识无效');
  if (revision) {
    const saved = await fs.readFile(path.join(directory,'..','projects',projectId+'.json'));
    if (createHash('sha256').update(saved).digest('hex') !== revision)
      throw Object.assign(Error('工程修订已变化，未写入该文件，请核对最新版本'),{status:409});
  }
  const batch = {id,kind};
  if (params.get('batchFinal') === '1') {
    const report = JSON.parse(data);
    if (!name.endsWith('.json') || report.schema !== 'box3d-delivery-report' ||
        report.batch?.id !== id || report.batch.kind !== kind || report.projectId !== projectId || report.revision !== revision ||
        !report.batch.files.every(f=>uuid(f.id)) || !report.batch.failures.every(n=>typeof n==='string' && n.length<=160))
      throw Error('交付诊断与批次不符');
    Object.assign(batch,{final:true,members:report.batch.files.map(f=>f.id),failures:report.batch.failures,warning:batchWarning(report)});
  }
  return {batch,revision};
}

export function registerExportApi(server, { directory = path.join(DATA_DIR, 'exports') } = {}) {
  server.middlewares.use(async (req, res, next) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const send = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control':'private, no-store' }); res.end(JSON.stringify(body)); };
    if (!url.pathname.startsWith('/api/exports')) return next();
    try {
      await fs.mkdir(directory, { recursive: true });
      if (url.pathname === '/api/exports' && req.method === 'POST') {
        const name = path.basename(url.searchParams.get('name') || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '-');
        const mime = { '.pdf': 'application/pdf', '.dxf': 'application/dxf', '.boxproj': 'application/json', '.svg':'image/svg+xml', '.json':'application/json' }[path.extname(name)];
        if (!mime || name.length > 160 || name.toLowerCase() === 'manifest.json') throw Error('仅支持 PDF、SVG、DXF、JSON 报告或工程文件');
        const chunks = []; let size = 0;
        for await (const chunk of req) { size += chunk.length; if (size > LOCAL_FILE_LIMIT) throw Error('交付文件超过 64 MiB'); chunks.push(chunk); }
        if (!size) throw Error('交付文件为空');
        const data = Buffer.concat(chunks);
        const metadata = await batchMetadata(url.searchParams, directory, name, data);
        const id = randomUUID(), folder = path.join(directory, id);
        await fs.mkdir(folder);
        const artifact = { ...metadata, id, name, mime, bytes: size, projectId: url.searchParams.get('projectId'), createdAt: new Date().toISOString(),
          path: path.join(folder, name), url: `/api/exports/${id}` };
        await fs.writeFile(artifact.path, data);
        const temporary = path.join(folder,'manifest.tmp');
        await fs.writeFile(temporary, JSON.stringify(artifact));
        await fs.rename(temporary,path.join(folder,'manifest.json'));
        return send(res, 201, { ok: true, artifact });
      }
      if (url.pathname === '/api/exports' && req.method === 'GET') {
        const artifacts = [];
        for (const id of await fs.readdir(directory)) {
          if (!/^[a-f0-9-]{36}$/.test(id)) continue;
          const artifact = JSON.parse(await fs.readFile(path.join(directory, id, 'manifest.json'), 'utf8').catch(error => { if (error.code === 'ENOENT') return 'null'; throw error; }));
          if (!artifact || (url.searchParams.has('projectId') && artifact.projectId !== url.searchParams.get('projectId'))) continue;
          // Older manifests only persisted failed jobs. Read their diagnostic without rewriting the saved batch.
          if (artifact.batch?.final && artifact.batch.warning == null && path.basename(artifact.name)===artifact.name) {
            artifact.batch.warning=await fs.readFile(path.join(directory,id,artifact.name),'utf8')
              .then(raw=>batchWarning(JSON.parse(raw))).catch(()=>'原诊断不可读，请重新导出');
          }
          artifacts.push(artifact);
        }
        artifacts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return send(res, 200, { ok: true, artifacts });
      }
      const match = /^\/api\/exports\/([a-f0-9-]{36})$/.exec(url.pathname);
      if (match && req.method === 'GET') {
        const artifact = JSON.parse(await fs.readFile(path.join(directory, match[1], 'manifest.json'), 'utf8'));
        const bytes = await fs.readFile(path.join(directory, match[1], artifact.name));
        res.writeHead(200, { 'Content-Type': artifact.mime, 'Content-Length': bytes.length,
          'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(artifact.name)}`, 'X-Content-Type-Options': 'nosniff' });
        return res.end(bytes);
      }
      return send(res, 404, { ok: false, error: '交付文件不存在' });
    } catch (error) { send(res, error.status || (error.code === 'ENOENT' ? 404 : 400), { ok: false, error: error.message }); }
  });
}
