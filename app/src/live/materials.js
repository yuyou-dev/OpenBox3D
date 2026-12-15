import { BUILTIN_MATERIALS, definitionOf } from '../materials/library.js';
import { assertRenderProfile } from '../materials/renderProfile.js';
import { materialIdentity, materialSupportReport } from '../materials/release.js';
import { catalogs, importCatalog } from './catalogs.js';
import { atomic, bodyOf, failure, json, MiB, read, scan } from './storage.js';

async function references(db,id,provider) {
  const references = [], referenceWarnings = [];
  await scan(db,'projects',(row,key) => {
    try {
      const {meta,appearance,design} = row.project;
      const sources = [...Object.values(appearance?.materialSources || {}),...design.layers.map(l=>l.finishMaterial?.source)];
      const used = sources.filter(s=>s?.id===id && (s.provider || null)===(provider || null));
      if (used.length) references.push({id:meta.id,name:meta.name,revisions:[...new Set(used.map(s=>s.revision))]});
    } catch { referenceWarnings.push({file:key+'.json',message:'工程结构不完整'}); }
  });
  return {references,referenceWarnings,referencesComplete:!referenceWarnings.length};
}

async function published(db) {
  const all = (await catalogs(db)).flatMap(c=>c.materials);
  return [...new Map(all.map(m=>[materialIdentity(m),m])).values()];
}

export async function materials(db,req,{pathname,searchParams:params}) {
  const {method} = req;
  if (pathname === '/api/materials/catalogs') {
    if (method !== 'GET') throw failure('不支持的请求',405);
    return json({ok:true,catalogs:(await catalogs(db)).map(({manifest,reports})=>({manifest,reports}))});
  }
  if (pathname === '/api/materials/catalogs/import') {
    if (method !== 'POST') throw failure('不支持的请求',405);
    return json({ok:true,...await importCatalog(db,await bodyOf(req,8 * MiB,'发布包'))});
  }
  if (method === 'GET' && pathname === '/api/materials') {
    const custom = (await read(db,'materials')).filter(r=>!r.deleted).map(r=>r.versions.at(-1));
    const released = (await published(db)).sort((a,b)=>a.revision-b.revision);
    const latest = new Map(released.map(m=>[m.provider+':'+m.id,m]));
    return json({ok:true,materials:[...BUILTIN_MATERIALS,...latest.values(),...custom]});
  }
  const id = decodeURIComponent(pathname.slice('/api/materials/'.length));
  if (!/^[\w-]{1,100}$/.test(id) || id === 'catalogs') throw failure('材质 id 无效');
  const provider = params.get('provider'), digest = params.get('digest');
  const builtin = BUILTIN_MATERIALS.find(m=>m.id===id);
  if (method === 'GET') {
    const record = !provider && !builtin && await read(db,'materials',id);
    const versions = provider ? (await published(db)).filter(m=>m.provider===provider && m.id===id && (!digest || digest===m.digest))
      .sort((a,b)=>a.revision-b.revision) : builtin ? [builtin] : record?.versions || [];
    const revision = params.get('revision');
    const material = revision ? versions.find(m=>String(m.revision)===revision) : record?.deleted ? null : versions.at(-1);
    if (!material) throw failure('材质或修订不存在',404);
    return json({ok:true,material,report:materialSupportReport(material),...await references(db,id,provider),revisions:versions.map(m=>m.revision)});
  }
  if (provider || builtin) throw failure('内置预设只读，请复制为自定义材质');
  if (!['PUT','DELETE'].includes(method)) throw failure('不支持的请求',405);
  const body = method === 'PUT' && await bodyOf(req,256 * 1024,'材质定义');
  const usage = method === 'DELETE' && await references(db,id);
  const expected = req.headers.get('If-Match');
  return atomic(db,['materials'],[['materials',id]],(table,record) => {
    const current = record?.versions.at(-1);
    if (current && expected !== String(current.revision)) throw failure('材质已更新，请读取当前修订后重试',409);
    if (!current && expected) throw failure('材质不存在，不能按旧修订更新',409);
    if (method === 'DELETE') {
      if (!current) throw failure('材质不存在',404);
      table('materials').put({...record,deleted:true},id);
      return json({ok:true,deleted:true,...usage});
    }
    let material;
    try {
      material = definitionOf({...body,id,revision:(current?.revision || 0)+1});
      assertRenderProfile(material.renderProfile,material.parameters);
    } catch (e) { throw failure(e.message); }
    table('materials').put({versions:[...(record?.versions || []),material],deleted:false},id);
    return json({ok:true,material});
  });
}
