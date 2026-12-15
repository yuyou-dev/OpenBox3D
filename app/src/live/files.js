import { BATCH_LABELS, batchWarning } from '../export/batch.js';
import { atomic, digest, failure, json, MiB, read, validId } from './storage.js';

const images = {'image/png':'png','image/jpeg':'jpg','image/webp':'webp'};
const types = {pdf:'application/pdf', dxf:'application/dxf', boxproj:'application/json', svg:'image/svg+xml', json:'application/json'};
const uuid = value => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value);
const binary = (blob,headers = {}) => new Response(blob, {
  headers:{'Content-Type':blob.type,'Content-Length':String(blob.size),'X-Content-Type-Options':'nosniff',...headers}
});

export async function assets(db,req,{pathname,searchParams}) {
  if (req.method === 'POST' && pathname === '/api/project/assets') {
    const mimeType = (req.headers.get('Content-Type') || '').split(';')[0].toLowerCase();
    if (!Object.hasOwn(images,mimeType)) throw failure('仅支持 PNG、JPEG、WebP 图片');
    const raw = await req.blob();
    if (!raw.size || raw.size > 12 * MiB) throw failure('图片为空或超过 12MB');
    const hash = await digest(await raw.arrayBuffer()), key = hash + '.' + images[mimeType];
    await atomic(db,['assets'],[],table => { table('assets').put(raw.slice(0,raw.size,mimeType),key); });
    return json({ok:true,asset:{url:'/api/project/assets/content?key='+key,key,digest:'sha256:'+hash,mimeType,bytes:raw.size}});
  }
  if (req.method === 'GET' && pathname === '/api/project/assets/content') {
    const key = searchParams.get('key');
    if (!/^[a-f0-9]{64}\.(?:png|jpg|webp)$/.test(key)) throw failure('素材 key 无效');
    const blob = await read(db,'assets',key);
    if (!blob) throw failure('找不到浏览器素材，请在原工作台下载便携工程。',404);
    return binary(blob);
  }
  throw failure('素材请求无效。',404);
}

async function metadata(params,name,blob) {
  if (!params.has('batchId')) return {};
  const id = params.get('batchId'), kind = params.get('batchKind');
  const projectId = params.get('projectId'), revision = params.get('revision');
  if (!uuid(id) || !Object.hasOwn(BATCH_LABELS,kind) || !validId(projectId)) throw failure('批次、操作或工程标识无效');
  const batch = {id,kind};
  if (params.get('batchFinal') === '1') {
    const report = JSON.parse(await blob.text());
    if (!name.endsWith('.json') || report?.schema !== 'box3d-delivery-report' ||
        report.batch?.id !== id || report.batch.kind !== kind || report.projectId !== projectId || report.revision !== revision ||
        !Array.isArray(report.batch.files) || !report.batch.files.every(f=>uuid(f?.id)) ||
        !Array.isArray(report.batch.failures) || !report.batch.failures.every(n=>typeof n==='string' && n.length<=160))
      throw failure('交付诊断与批次不符');
    Object.assign(batch,{final:true,members:report.batch.files.map(f=>f.id),failures:report.batch.failures,warning:batchWarning(report)});
  }
  return {batch,revision};
}

export async function exportsApi(db,req,{pathname,searchParams:params}) {
  const projectId = params.get('projectId');
  if (pathname === '/api/exports' && req.method === 'POST') {
    const name = (params.get('name') || '').split('/').at(-1).replace(/[\\:*?"<>|\x00-\x1f]/g,'-');
    const ext = name.match(/^.+\.(\w+)$/)?.[1];
    if (!Object.hasOwn(types,ext) || name.length > 160 || name.toLowerCase() === 'manifest.json') {
      throw failure('仅支持 PDF、SVG、DXF、JSON 报告或工程文件');
    }
    const blob = await req.blob();
    if (!blob.size || blob.size > 64 * MiB) throw failure('交付文件为空或超过 64MB');
    const id = crypto.randomUUID(), mime = types[ext];
    const artifact = {...await metadata(params,name,blob),id,name,mime,bytes:blob.size,projectId,
      createdAt:new Date().toISOString(),url:'/api/exports/'+id};
    const guards = artifact.revision ? [['projects',projectId]] : [];
    return atomic(db,['exports','files'],guards,(table,previous) => {
      if (artifact.revision && !previous) throw failure('工程不存在，未写入该文件。',404);
      if (artifact.revision && previous?.revision !== artifact.revision) throw failure('工程修订已变化，未写入该文件，请核对最新版本',409);
      table('files').add(blob.slice(0,blob.size,mime),id);
      table('exports').add(artifact,id);
      return json({ok:true,artifact},201);
    });
  }
  if (pathname === '/api/exports' && req.method === 'GET') {
    const artifacts = (await read(db,'exports')).filter(a=>projectId===null || a.projectId===projectId);
    artifacts.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
    return json({ok:true,artifacts});
  }
  const match = /^\/api\/exports\/([a-f0-9-]{36})$/.exec(pathname);
  if (req.method === 'GET' && match) {
    const [artifact,blob] = await atomic(db,[],[['exports',match[1]],['files',match[1]]],(_,a,b)=>[a,b]);
    if (artifact && blob?.size === artifact.bytes) return binary(blob,{
      'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(artifact.name)
    });
  }
  throw failure('交付文件不存在',404);
}
