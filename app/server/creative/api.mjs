import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import sharp from 'sharp';
import { DATA_DIR } from '../paths.mjs';
import { localAssetOf } from '../asset-api.mjs';
import { inspectProject } from '../../src/agent/design.js';
import { assertLayerFields } from '../../src/design/layerParameters.js';
import { conceptPrompt, assetPrompt } from '../../src/creative/workflow.js';

export function registerCreativeApi(server, { registry, directory = path.join(DATA_DIR, 'agent', 'designs') }) {
  const queues = new Map();
  const dirOf = id => { if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('无效设计任务 ID'); return path.join(directory, id); };
  const read = async id => JSON.parse(await fs.readFile(path.join(dirOf(id), 'design.json'), 'utf8'));
  const save = async run => {
    const dir = dirOf(run.runId); await fs.mkdir(dir, { recursive: true });
    const temporary = path.join(dir, `${randomUUID()}.tmp`);
    await fs.writeFile(temporary, JSON.stringify(run, null, 2)); await fs.rename(temporary, path.join(dir, 'design.json'));
  };
  const present = run => ({ ok: true, run, next: !run.references ? '等待绑定工作台渲染白模' : !run.concepts.length ? conceptPrompt(run) : !run.approvedConceptId ? '等待用户在对话中确认概念' : assetPrompt(run), command: registry.command(run.commandId) });
  server.middlewares.use(async (req, res, next) => {
    const url = new URL(req.url, 'http://box3d.local');
    const send = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
    if (!url.pathname.startsWith('/api/creative/')) return next();
    try {
      const parts = url.pathname.split('/').filter(Boolean), id = parts[3];
      if (req.method === 'GET' && !id) {
        await fs.mkdir(directory, { recursive: true }); const runs = [];
        for (const key of await fs.readdir(directory)) {
          const run = await read(key);
          if (!url.searchParams.get('projectId') || run.projectId === url.searchParams.get('projectId')) runs.push(run);
        }
        return send(res, 200, { ok: true, runs: runs.sort((a,b) => b.createdAt.localeCompare(a.createdAt)) });
      }
      if (req.method === 'GET' && parts[4] === 'files') {
        if (!/^(white-front|white-back|dieline)\.png$/.test(parts[5])) throw Error('未知参考图');
        const bytes = await fs.readFile(path.join(dirOf(id), parts[5]));
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' }); return res.end(bytes);
      }
      if (req.method === 'GET') return send(res, 200, present(await read(id)));
      if (req.method !== 'POST') return next();
      let bytes = 0; const chunks = [];
      for await (const chunk of req) { bytes += chunk.length; if (bytes > 32 * 1024 * 1024) throw Error('设计请求过大'); chunks.push(chunk); }
      const input = JSON.parse(Buffer.concat(chunks));
      const task = (queues.get(id || 'create') || Promise.resolve()).catch(() => {}).then(async () => {
        if (!id) {
          registry.check(input.bindingId, { id: input.projectId, revision: input.revision });
          if (!input.brief?.trim()) throw Error('请提供整体设计简报');
          if (typeof input.projectId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(input.projectId)) throw Error('无效工程 ID');
          if (input.mode !== undefined && !['automatic','review-concept'].includes(input.mode)) throw Error('未知概念处理模式');
          const run = { schema: 'box3d-creative', version: 1, runId: randomUUID(), projectId: input.projectId, revision: input.revision,
            bindingId: input.bindingId, brief: input.brief, mode: input.mode ?? 'automatic',
            createdAt: new Date().toISOString(), concepts: [], assets: [], approvedConceptId: null };
          const command = registry.enqueue({ kind: 'references', bindingId: input.bindingId, projectId: input.projectId, revision: input.revision, runId: run.runId });
          run.commandId = command.commandId; await save(run); return present(run);
        }
        const run = await read(id), operation = parts[4];
        const sourceText = await fs.readFile(path.join(directory, '..', '..', 'projects', `${run.projectId}.json`), 'utf8');
        if (createHash('sha256').update(sourceText).digest('hex') !== run.revision) throw Error('源工程已变化，请以新修订重新创建设计任务');
        if (operation === 'resume') {
          registry.check(input.bindingId, { id: run.projectId, revision: run.revision });
          run.bindingId = input.bindingId;
          if (!run.references) run.commandId = registry.enqueue({kind:'references',bindingId:run.bindingId,projectId:run.projectId,revision:run.revision,runId:run.runId}).commandId;
          await save(run); return present(run);
        }
        registry.check(run.bindingId, { id: run.projectId, revision: run.revision });
        if (operation === 'references') {
          const { binding } = registry.check(run.bindingId);
          if (input.sessionId !== binding.sessionId) throw Error('参考图必须来自绑定工作台');
          // The source revision is pinned; stored geometry comes from the actual saved project.
          const doc = JSON.parse(sourceText);
          const references = { layout: inspectProject(doc).geometry, images: [] };
          for (const name of ['white-front', 'white-back', 'dieline']) {
            const data = input.images?.[name]; if (!data?.startsWith('data:image/png;base64,')) throw Error('缺少标准参考图');
            const file = path.join(dirOf(id), `${name}.png`), png = Buffer.from(data.split(',')[1], 'base64');
            await sharp(png, { limitInputPixels: 16_000_000 }).stats();
            await fs.writeFile(file, png);
            references.images.push({ name, path: file, url: `/api/creative/runs/${id}/files/${name}.png` });
          }
          run.references = references;
        } else if (operation === 'concept') {
          if (!run.references) throw Error('先取得真实盒型白模，再生成整体概念');
          if (!input.image?.imgSrc?.startsWith('/api/project/assets/')) throw Error('先通过 import_image 导入 Codex 原生生成的概念图');
          if (!await localAssetOf(input.image.imgSrc)) throw Error('概念图未入库');
          const concept = { conceptId: randomUUID(), image: input.image, rationale: input.rationale || '', provider: 'codex-native', createdAt: new Date().toISOString() };
          run.concepts.push(concept); run.approvedConceptId = run.mode === 'automatic' ? concept.conceptId : null;
        } else if (operation === 'approve') {
          if (!run.concepts.some(c => c.conceptId === input.conceptId)) throw Error('概念不存在');
          run.approvedConceptId = input.conceptId;
        } else if (operation === 'asset') {
          if (!run.approvedConceptId) throw Error('先确认概念，再登记素材');
          const roles = ['artwork', 'artistic-type', 'foil-mask', 'uv-mask'];
          if (!roles.includes(input.role) || !input.layerImage?.imgSrc?.startsWith('/api/project/assets/')) throw Error('无效素材类型或未入库图片');
          if (!input.placements?.length) throw Error('素材需要明确的面板映射');
          const stored = await localAssetOf(input.layerImage.imgSrc);
          if (!stored) throw Error('素材未入库');
          const decoder = sharp(stored.bytes), metadata = await decoder.metadata();
          const { imgSrc, maskMode } = input.layerImage;
          input.layerImage = { imgSrc, imgW:metadata.width, imgH:metadata.height, pxw:metadata.width, ...(maskMode !== undefined ? { maskMode } : {}) };
          assertLayerFields(input.layerImage);
          if (input.role.endsWith('-mask')) {
            const stats = await decoder.stats();
            if (!metadata.hasAlpha || stats.isOpaque) throw Error('工艺遮罩必须有真实透明背景，不能使用整张不透明效果图');
          }
          const panels = run.references.layout.panels;
          for (const p of input.placements) {
            if (!panels.some(panel => panel.panelId === p.panelId)) throw Error('素材映射的面板不存在');
            if (![p.x,p.y,p.w,p.h].every(Number.isFinite) || p.w <= 0 || p.h <= 0) throw Error('映射需提供毫米 x/y/w/h');
            if (p.crop && (p.crop.length !== 4 || !p.crop.every(Number.isFinite) || p.crop[0] < 0 || p.crop[1] < 0 || p.crop[2] <= 0 || p.crop[3] <= 0 || p.crop[0]+p.crop[2] > 1.00001 || p.crop[1]+p.crop[3] > 1.00001)) throw Error('crop 需为图片内归一化矩形');
          }
          run.assets.push({ assetId: randomUUID(), name: input.name, role: input.role, layerImage: input.layerImage,
            placements: input.placements.map(({panelId,x,y,w,h,crop,rot}) => ({panelId,x,y,w,h,...(crop ? {crop} : {}),...(rot ? {rot} : {})})), conceptId: run.approvedConceptId });
        } else throw Error('未知设计操作');
        await save(run); return present(run);
      });
      queues.set(id || 'create', task);
      try { send(res, 200, await task); } finally { if (queues.get(id || 'create') === task) queues.delete(id || 'create'); }
    } catch (error) { send(res, error.status || 400, { ok: false, error: error.message }); }
  });
}
