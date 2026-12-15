import {sceneFields} from '../agent/lighting.mjs';
import {sceneForShot} from '../../src/render3d/rig.js';
import {checkOpening} from '../../src/catalog/assortment.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import {z} from 'zod';
import { MATERIAL_INSPECTION_SIZES, REQUIRED_INSPECTION_IMAGES as names, OPTIONAL_INSPECTION_IMAGES as optionalNames } from '../../src/materials/inspectionContract.js';
import { DATA_DIR } from '../paths.mjs';

const ratio=z.number().min(0).max(1);
export const inspectionOptions=z.object({
  ...sceneFields,
  render:z.enum(['webgl','cycles']).optional(),
  opening:z.number().min(0).max(100).optional(),
  fold:z.number().min(0).max(100).optional(),
  focus:z.strictObject({
    panelId:z.string().min(1).optional(),layerId:z.union([z.string(),z.number()]).optional(),
    u:ratio.optional(),v:ratio.optional(),spanMm:z.number().min(5).max(240).optional()
  }).optional()
});

export function registerMaterialRenderApi(server, { registry, directory = path.join(DATA_DIR, 'agent', 'material-inspections'), projectDirectory = path.join(DATA_DIR, 'projects') }) {
  const root = '/api/material-inspections';
  async function sourceOf({projectId,revision}){
    const source=await fs.readFile(path.join(projectDirectory, projectId + '.json'));
    if(createHash('sha256').update(source).digest('hex')!==revision) throw Error('工程已变化，检查结果已过期');
    return source;
  }
  server.middlewares.use(async (req, res, next) => {
    const url = new URL(req.url, 'http://box3d.local');
    if (url.pathname !== root && !url.pathname.startsWith(root + '/')) return next();
    const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
    try {
      const parts = url.pathname.slice(root.length).split('/').filter(Boolean), id = parts[0];
      if (id && !/^[a-f0-9-]{36}$/.test(id)) throw Error('无效检查 ID');
      const command = id && registry.command(id);
      if (req.method === 'GET') {
        if (!id) throw Error('需要检查 ID');
        if (parts[1]) {
          if (![...names, ...optionalNames].some(name => parts[1] === name + '.png')) throw Error('未知检查图片');
          const image = await fs.readFile(path.join(directory, id, parts[1]));
          res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(image);
        }
        let result;
        try { result = JSON.parse(await fs.readFile(path.join(directory, id, 'result.json'), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
        if (!result && !command) throw Error('检查不存在或服务重启后尚未完成');
        return send(200, { ok: true, command, result: result || null });
      }
      if (req.method !== 'POST') throw Error('不支持的请求');
      const chunks = []; let bytes = 0;
      for await (const chunk of req) { bytes += chunk.length; if (bytes > 48 * 1024 * 1024) throw Error('检查结果过大'); chunks.push(chunk); }
      const input = JSON.parse(Buffer.concat(chunks));
      if (!id) {
        if (!/^[\w-]{1,80}$/.test(input.projectId || '')) throw Error('工程 ID 无效');
        if (!/^[a-f0-9]{64}$/.test(input.revision || '')) throw Error('材质检查需要当前工程 revision');
        registry.check(input.bindingId, { id: input.projectId, revision: input.revision });
        if (!MATERIAL_INSPECTION_SIZES.includes(input.size || 1024)) throw Error('检查尺寸需要 768 / 1024 / 1536');
        const options=inspectionOptions.parse(input);
        if(options.render==='cycles'){
          if(!options.focus?.panelId && options.focus?.layerId==null) throw Error('Cycles 微距需要 focus.panelId 或 focus.layerId');
        }
        if(options.opening!==undefined || options.lighting){
          const project=JSON.parse(await sourceOf(input));
          checkOpening(project.box.tpl,options.opening,options.fold);
          sceneForShot(project.scene,options);
        }
        return send(200, { ok: true, command: registry.enqueue({ kind: 'material-inspection', bindingId: input.bindingId, projectId: input.projectId, revision: input.revision, size: input.size || 1024, ...options }) });
      }
      if (!command || command.kind !== 'material-inspection') throw Error('检查指令不存在');
      const { binding } = registry.check(command.bindingId, { id: command.projectId, revision: command.revision });
      if (input.sessionId !== binding.sessionId) throw Error('检查必须来自绑定工作台');
      await sourceOf(command);
      if(command.render==='cycles' && !input.images?.detailCycles)throw Error('缺少本机微距成片 detailCycles');
      const dir = path.join(directory, id); await fs.mkdir(dir, { recursive: true });
      const files = [];
      for (const name of [...names, ...optionalNames.filter(name => input.images?.[name])]) {
        const data = input.images?.[name]; if (!data?.startsWith('data:image/png;base64,')) throw Error('缺少检查视图：' + name);
        const image = Buffer.from(data.split(',')[1], 'base64');
        const decoded=sharp(image,{limitInputPixels:18_000_000});
        if(name==='detailCycles'){
          const {width,height,format}=await decoded.metadata();
          if(command.render!=='cycles'||format!=='png'||width!==1920||height!==1920)throw Error('需要匹配本次微距的 1920 × 1920 PNG');
        }
        await decoded.stats();
        const file = path.join(dir, name + '.png'); await fs.writeFile(file, image); files.push({ name, path: file, url: `${root}/${id}/${name}.png` });
      }
      const result = { commandId: id, projectId: command.projectId, revision: command.revision, files, diagnostics: input.diagnostics, capturedAt: new Date().toISOString() };
      await fs.writeFile(path.join(dir, 'result.json.tmp'), JSON.stringify(result, null, 2));
      await fs.rename(path.join(dir, 'result.json.tmp'),path.join(dir, 'result.json')); send(200, { ok: true, result });
    } catch (e) { send(e.status || 400, { ok: false, error: e.message }); }
  });
}
