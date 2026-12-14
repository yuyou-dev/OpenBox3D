import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import path from 'node:path';
import { unzipSync } from 'fflate';
import { validateProject } from '../src/projects/validate.js';
import { plateKeys } from '../src/export/separations.js';
import { check, LocalError, readJSON, sha, writeJSON } from './config.mjs';

const idRE = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const requireId = id => check(typeof id === 'string' && idRE.test(id), 'BAD_ID', 'Invalid project or file ID');
const time = () => new Date().toISOString();
const pdfKeys = ['structure', 'rgb', 'cmyk', 'professional', ...plateKeys];

export function validate(doc) {
  try { validateProject(doc); }
  catch (error) { throw new LocalError('INVALID_PROJECT', error.message, 422); }
}

// Only design data participates in change detection. Timestamps come from the service.
export function sameDesign(a, b) {
  return (a.meta.name?.trim() || 'Untitled') === (b.meta.name?.trim() || 'Untitled') &&
    ['box', 'appearance', 'design', 'scene'].every(key => isDeepStrictEqual(a[key], b[key]));
}

// The workbench writes stored ZIP entries. Read them in memory and verify every
// declared PDF against its delivery manifest without extracting user paths.
function verifyBatch(bytes, id, revision) {
  try {
    let total = 0;
    const names = new Set();
    const files = unzipSync(bytes, {filter:file => {
      total += file.size;
      if (file.compression !== 0 || file.size !== file.originalSize || total > bytes.length ||
          names.has(file.name) || !/^OpenBox3D-[a-zA-Z0-9-]+\.(pdf|json)$/.test(file.name)) throw Error();
      names.add(file.name);
      return true;
    }});
    const report = JSON.parse(new TextDecoder().decode(files['OpenBox3D-diagnostics.json']));
    if (report.schema !== 'openbox3d-delivery' || report.version !== 1 || report.projectId !== id ||
        report.revision !== revision || report.signedOff !== false || report.production !== 'unverified' ||
        !Array.isArray(report.items) || new Set(report.items.map(item => item.key)).size !== report.items.length ||
        report.items.some(item => !pdfKeys.includes(item.key) || !['ok','failed'].includes(item.status))) throw Error();
    const success = report.items.filter(item => item.status === 'ok');
    const status = !success.length ? 'failed' : success.length === report.items.length ? 'complete' : 'partial';
    if (names.size !== success.length + 1 || report.status !== status) throw Error();
    for (const item of success) {
      const pdf = files[item.name];
      if (item.name !== 'OpenBox3D-' + report.template + '-' + item.key + '-DRAFT.pdf' ||
          !names.delete(item.name) || pdf.length !== item.bytes || sha(pdf) !== item.sha256 ||
          Buffer.from(pdf.subarray(0, 5)).toString() !== '%PDF-') throw Error();
    }
    return report;
  } catch {
    throw new LocalError('INVALID_ZIP', 'Re-export this revision with its diagnostics / 请重新导出带诊断的当前批次', 422);
  }
}

export function openLibrary(directory) {
  const projects = path.join(directory, 'projects');
  const exports = path.join(directory, 'exports');
  mkdirSync(projects, {recursive:true, mode:0o700});
  mkdirSync(exports, {recursive:true, mode:0o700});
  const filename = (id, previous) => path.join(projects, id + (previous ? '.previous' : '') + '.json');

  function get(id, previous = false) {
    requireId(id);
    const file = filename(id, previous);
    check(existsSync(file), 'NOT_FOUND', 'Revision unavailable / 未找到工程或上一版', 404);
    const entry = readJSON(file);
    check(entry.project?.meta?.id === id && typeof entry.revision === 'string',
      'DAMAGED', 'Cannot read project / 请检查备份', 422);
    return entry;
  }

  function list() {
    return readdirSync(projects).filter(f => f.endsWith('.json') && idRE.test(f.slice(0, -5))).map(f => {
      const id = f.slice(0, -5);
      try {
        const {project, revision} = get(id);
        const {name, updatedAt, createdAt, thumbnail} = project.meta;
        const {tpl,L,W,H,glue,bleed,matId}=project.box;
        return {id, name, updatedAt, createdAt, revision, thumbnail, box:{tpl,L,W,H,glue,bleed,matId}, layers:project.design.layers.length};
      } catch {
        return {id, name:'Damaged project / 请检查备份', damaged:true};
      }
    }).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }

  // Compare, save previous and atomically replace the current revision in one
  // synchronous turn. The service owns an exclusive lock on this directory.
  function save({project, revision}, id) {
    validate(project);
    const previous = id ? get(id) : null;
    if (previous) {
      check(project.meta.id === id, 'WRONG_PROJECT', 'Wrong project / 工程不匹配', 409);
      check(revision === previous.revision, 'STALE', 'Revision changed. Save a copy or reopen. / 版本冲突，请另存副本或重开', 409);
      if (sameDesign(project, previous.project)) return previous;
    }
    id ||= randomUUID();
    const stamp = time();
    const stored = { ...project, meta:{
      ...project.meta, id, name:project.meta.name?.trim() || 'Untitled',
      createdAt:previous?.project.meta.createdAt || stamp, updatedAt:stamp
    }};
    const next = {project:stored, revision:randomUUID()};
    if (previous) copyFileSync(filename(id), filename(id, true));
    writeJSON(filename(id), next);
    return next;
  }

  function saveExport(id, revision, name, bytes, requestId) {
    check(get(id).revision === revision, 'STALE', 'Project changed. Start a new export. / 请重新导出当前修订', 409);
    const report = verifyBatch(bytes, id, revision);
    const key = randomUUID();
    const safeName = Array.from((name || 'OpenBox3D.zip').replace(/[\\/<>:"|?*\x00-\x1f]/g, '-')).slice(0,160).join('');
    const entry = {
      name:safeName.endsWith('.zip') ? safeName : safeName + '.zip', revision,
      requestId, status:report.status, createdAt:time(), url:'/api/exports/' + id + '/' + key, sha256:sha(bytes), size:bytes.length
    };
    const folder = path.join(exports, id);
    mkdirSync(folder, {recursive:true, mode:0o700});
    writeFileSync(path.join(folder, key + '.zip'), bytes, {flag:'wx', mode:0o600});
    writeJSON(path.join(folder, key + '.json'), entry);
    return entry;
  }

  function listExports(id) {
    requireId(id);
    const dir = path.join(exports, id);
    if (!existsSync(dir)) return [];
    return readdirSync(dir).filter(f => f.endsWith('.json') && idRE.test(f.slice(0, -5)))
      .map(f => readJSON(path.join(dir, f))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  function readExport(id, key) {
    requireId(id);
    requireId(key);
    const file = path.join(exports, id, key);
    check(existsSync(file + '.json'), 'NOT_FOUND', 'Archive unavailable', 404);
    const entry = readJSON(file + '.json');
    const bytes = readFileSync(file + '.zip');
    check(sha(bytes) === entry.sha256, 'DAMAGED', 'Archive checksum changed', 422);
    return {entry, bytes, report:verifyBatch(bytes, id, entry.revision)};
  }
  return {get, list, save, saveExport, listExports, readExport};
}
