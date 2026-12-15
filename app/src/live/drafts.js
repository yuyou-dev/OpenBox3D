import { assertProject } from '../projects/validate.js';
import { atomic, libraryDirectory, openLibrary } from './storage.js';

// One writer per tab. Keep distinct interrupted edits from the same project,
// but skip superseded drag frames before serializing their inline images.
let writer, tail = Promise.resolve();
const latest = new Map();

function enqueue(run, current = () => true) {
  const directory = libraryDirectory();
  const task = tail.then(async () => {
    if (!current()) return;
    const db = await openLibrary(directory);
    try { if (current()) return await run(db); }
    finally { db.close(); }
  });
  tail = task.catch(()=>{});
  return task;
}

export function persistLiveDraft(meta,snapshot,onError) {
  writer ||= crypto.randomUUID();
  const token = writer + ':' + crypto.randomUUID();
  const {id,updatedAt} = meta, key = libraryDirectory() + id;
  const savedAt = new Date().toISOString();
  latest.set(key,token);
  enqueue(db => {
    const draft = {projectId:id,token,savedAt,baseUpdatedAt:updatedAt,project:snapshot()};
    return atomic(db,['drafts'],[],table => { table('drafts').put(draft,[id,writer]); });
  }, () => latest.get(key) === token).catch(error => {
    if (latest.get(key) === token) onError?.(token,error);
  });
  return token;
}

export function readLiveDraft(id) {
  return enqueue(db => atomic(db,[],[['drafts',id,'projectId']],(_,items) => {
    const draft = items.sort((a,b)=>b.savedAt.localeCompare(a.savedAt))[0];
    if (!draft) return null;
    assertProject(draft.project,id);
    return draft;
  }));
}

export function clearLiveDraft(id,token) {
  const owner = token.split(':')[0], key = libraryDirectory() + id;
  const saved = latest.get(key) === token;
  if (saved) latest.delete(key);
  return enqueue(db => atomic(db,['drafts'],[['drafts',[id,owner]]],(table,draft) => {
    // The final draft write might have failed after an earlier one succeeded.
    // A successful project save can also clear that earlier draft of this tab.
    if (draft && (draft.token === token || saved)) table('drafts').delete([id,owner]);
  }));
}

export async function recoverUnfiledDraft({id,token}, onRecover) {
  const owner = token.split(':')[0];
  const project = await enqueue(db=>atomic(db,[],[['drafts',[id,owner]],['projects',id]],(_,draft,saved)=>{
    if (saved || draft?.token !== token) throw Error('草稿或项目已更新，请刷新列表后重试。');
    const doc = assertProject(draft.project,id);
    doc.meta = {...doc.meta, id:crypto.randomUUID(), name:doc.meta.name.slice(0,54)+'（恢复草稿）'};
    return doc;
  }));
  // The normal import path validates and saves a new ID. A failed save,
  // stale selection or cancelled open leaves the recovery record intact.
  if (!await onRecover(()=>project)) return false;
  try { await clearLiveDraft(id,token); }
  catch (error) { window.alert('已恢复为副本，旧草稿未能清理：'+error.message); }
  return true;
}
