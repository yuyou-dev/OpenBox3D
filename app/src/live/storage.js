import { storageScope } from '../config/storage.js';

export const MiB = 1024 * 1024;
export const failure = (message, status = 400) => Object.assign(Error(message), {status});
export const validId = id => typeof id === 'string' && /^[\w-]{1,80}$/.test(id);

export async function digest(data) {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, n => n.toString(16).padStart(2,'0')).join('');
}

export function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status, headers: {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store'}
  });
}

export async function bodyOf(req, limit, label) {
  const payload = await req.blob();
  if (payload.size > limit) throw failure(label + '过大。', 413);
  try { return JSON.parse(await payload.text()); }
  catch { throw failure(label + ' JSON 无法解析。'); }
}

// IndexedDB already isolates origins. Resolve the directory too, including when
// the same static build is mounted at two different paths on a single host.
export function libraryDirectory(page = globalThis.location) {
  const path = page?.pathname || '/';
  return path.replace(/\/index\.html?$/,'/').replace(/\/?$/,'/');
}

export function openLibrary(directory = libraryDirectory()) {
  return new Promise((resolve,reject) => {
    if (!globalThis.indexedDB) throw failure('浏览器存储不可用，请下载便携工程。', 503);
    const request = indexedDB.open(storageScope + 'library:' + directory, 2);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(failure('浏览器项目库等待升级。请先保存并关闭其他旧版标签页，再重试。',503));
    };
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const key of ['projects','backup','trash','assets','materials','catalogs','exports','files']) {
        if (!db.objectStoreNames.contains(key)) db.createObjectStore(key);
      }
      db.createObjectStore('drafts').createIndex('projectId','projectId');
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      if (blocked) db.close();
      else resolve(db);
    };
  });
}

// Prepare JSON, blobs and digests before entering IndexedDB. Read all guards
// and queue all mutations in the same transaction, even across tabs. A write
// is acknowledged only after commit, never at the first request's success.
export function atomic(db, writes, reads, apply) {
  return new Promise((resolve,reject) => {
    const keys = new Set([...writes,...reads.map(([key]) => key)]);
    const tx = db.transaction([...keys], writes.length ? 'readwrite' : 'readonly');
    const table = key => tx.objectStore(key);
    let result, error;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(error || tx.error);
    const inputs = reads.map(([name,key,index]) => {
      if (index) return table(name).index(index).getAll(key);
      return key === undefined ? table(name).getAll() : table(name).get(key);
    });
    const commit = () => {
      try { result = apply(table,...inputs.map(request => request.result)); }
      catch (e) { error = e; tx.abort(); }
    };
    let pending = inputs.length;
    if (!pending) commit();
    for (const input of inputs) input.onsuccess = () => { if (!--pending) commit(); };
  });
}

export const read = (db,name,key) => atomic(db,[],[[name,key]],(_,value) => value);

// Full projects may contain large inline images. Only retain the small
// summaries while iterating so the list does not load the library into RAM.
export function scan(db, name, visit) {
  return new Promise((resolve,reject) => {
    const tx = db.transaction(name);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    const cursor = tx.objectStore(name).openCursor();
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (row) { visit(row.value,row.key); row.continue(); }
    };
  });
}
