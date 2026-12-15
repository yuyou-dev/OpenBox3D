import { assertProject } from '../projects/validate.js';
import { isDataImage } from '../assets/assets.js';
import { atomic, bodyOf, digest, failure, json, MiB, read, scan, validId } from './storage.js';

function checkRevision(expected, previous) {
  if (!expected) throw failure('更新或删除必须提供当前修订。', 428);
  if (previous?.revision !== expected) throw failure('工程已更新或删除。当前修改已保留，请下载、保存副本或重新打开。', 409);
}

const content = ({ _storageNonce, meta:{updatedAt,...meta}, ...doc }) => ({...doc,meta});
function same(a,b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b,k) && same(a[k],b[k]));
}

async function version(doc) {
  const project = {...doc, _storageNonce:crypto.randomUUID()};
  return {project, revision:await digest(JSON.stringify(project, null, 2))};
}

function checked(row, id) {
  if (!row) throw failure('工程不存在。', 404);
  if (!/^[a-f0-9]{64}$/.test(row.revision)) throw failure('工程修订不可读。');
  assertProject(row.project,id);
  return row;
}

async function cards(db, deleted) {
  const projects = [], unreadable = [];
  await scan(db, deleted ? 'trash' : 'projects', (row,key) => {
    try {
      const {project:{meta,box},revision} = checked(row, deleted ? undefined : key);
      projects.push({meta,box,revision,...(deleted && {trashId:key})});
    } catch { unreadable.push(key + '.json'); }
  });
  projects.sort((a,b) => String(b.meta.updatedAt).localeCompare(String(a.meta.updatedAt)));
  const result = {ok:true,projects,unreadable};
  if (!deleted) {
    const saved = new Set(projects.map(row=>row.meta.id)), unfiled = [];
    await scan(db,'drafts',draft=>{
      if (!draft || saved.has(draft.projectId)) return;
      try {
        const {meta} = assertProject(draft.project,draft.projectId);
        unfiled.push({id:meta.id,name:meta.name,token:draft.token,savedAt:draft.savedAt});
      } catch { unreadable.push('未入库草稿'); }
    });
    if (unfiled.length) result.unfiled = unfiled;
  }
  return json(result);
}

async function restore(db, key) {
  const {project} = checked(await read(db,'trash',key));
  const id = project.meta.id, row = await version(project);
  return atomic(db,['projects'],[['projects',id]], (table,previous) => {
    if (previous) throw failure('同 ID 工程已存在，恢复不会覆盖它。', 409);
    table('projects').add(row,id); // Keep the immutable trash copy.
    return json({ok:true,...row});
  });
}

export async function projects(db, req, {pathname}) {
  const {method} = req;
  if (method === 'GET' && ['/api/projects','/api/projects/trash'].includes(pathname)) {
    return cards(db,pathname.endsWith('/trash'));
  }
  const recovery = pathname.match(/^\/api\/projects\/trash\/([\w-]+)\/restore$/);
  if (recovery && method === 'POST') return restore(db,recovery[1]);
  const trash = method === 'POST' && pathname.match(/^\/api\/projects\/([\w-]+)\/trash$/);
  const id = trash ? trash[1] : decodeURIComponent(pathname.slice('/api/projects/'.length));
  if (!validId(id) || id === 'trash') throw failure('工程 ID 无效。');
  const revision = req.headers.get('If-Match');
  if (method === 'GET') return json({ok:true,...checked(await read(db,'projects',id),id)});
  if (method === 'PUT') {
    // Unlike server projects, a portable Live save carries its own image bytes.
    const doc = assertProject(await bodyOf(req,128 * MiB,'便携工程'),id);
    if ((doc.meta.thumbnail && !isDataImage(doc.meta.thumbnail)) || doc.design.layers.some(l => l.imgSrc && !isDataImage(l.imgSrc))) {
      throw failure('Live 需要随工程携带图片。请在原工作台下载便携工程。');
    }
    const row = await version(doc);
    return atomic(db,['projects','backup'],[['projects',id]], (table,previous) => {
      if (previous || revision) checkRevision(revision,previous);
      if (previous) {
        const {project} = checked(previous,id);
        if (same(content(project),content(doc))) return json({ok:true,meta:project.meta,revision,unchanged:true});
        table('backup').put(previous,id);
      }
      table('projects').put(row,id);
      return json({ok:true,meta:doc.meta,revision:row.revision});
    });
  }
  if (method === 'DELETE' || trash) {
    const trashId = id + '-' + crypto.randomUUID();
    return atomic(db,['projects','trash'],[['projects',id]], (table,previous) => {
      checkRevision(revision,previous);
      table('trash').add(previous,trashId);
      table('projects').delete(id);
      return json({ok:true,trashId});
    });
  }
  throw failure('不支持的请求。',405);
}
