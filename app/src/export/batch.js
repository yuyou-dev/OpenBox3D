import {libraryRequest, browserLibrary} from '../config/storage.js';
// A batch captures its own project, revision and output callback before asynchronous
// rendering begins. Switching the active tab cannot redirect a late file.
export const BATCH_LABELS = {
  layout:'排版容器', review:'客户审阅', die:'刀模', board:'灰板尺寸参考', plates:'工艺分版', complete:'整批草案',
  cmyk:'兼容 CMYK', professional:'专业净稿', rigid:'裱纸与内贴校对', foil:'裱纸工艺校对'
};

// 文件生成结果和稿件是否完整是两件事。只带出诊断计数，不复制素材名或内部错误。
export function batchWarning(report) {
  const issue=reviewIssue(report);
  return [issue,report.outputPolicy?.proofOnly&&'仅供校对，禁止投产'].filter(Boolean).join(' · ');
}
function reviewIssue(report) {
  const missing=report.missingImageLayerIds?.length;
  if (missing) return `缺图 ${missing} 层，请补齐后重新导出`;
  const errors=report.preflight?.errors?.length;
  if (errors) return `稿件有 ${errors} 项阻断，请先查看诊断`;
  if (report.preflight?.artwork?.kind==='review') return '文案待核对，请先查看诊断';
  return '';
}

export function fileDownloadAction(file, library = browserLibrary) {
  return library ? {run:()=>library.download(file)} : {href:file.url, download:file.name};
}

export const LOCAL_FILE_LIMIT = 64 * 1024 * 1024;

export async function saveExportFile(blob, name, params) {
  if (!browserLibrary && blob.size > LOCAL_FILE_LIMIT) throw Error('交付文件超过 64 MiB');
  const response = await libraryRequest('/api/exports?' + new URLSearchParams({name, ...params}), {
    method:'POST', headers:{'Content-Type':blob.type}, body:blob
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw Error(result.error || '交付文件保存失败');
  return result.artifact;
}

// Only a standalone portable project may bypass the archive. Keep batch
// failures visible to the batch report even if a filename has this suffix.
export async function archiveForDownload(blob, name, params, save = saveExportFile) {
  try {
    return await save(blob, name, params);
  } catch (error) {
    if (!name.endsWith('.boxproj')) throw error;
    return null;
  }
}

// Save each available file even when a sibling failed. The last JSON report
// records the successful files and failed names, never private exception text.
export async function runDeliveryBatch({projectId, revision, kind, jobs, report, save=saveExportFile}) {
  const id = crypto.randomUUID(), files = [], failures = [];
  let warning='';
  const params = {projectId, batchId:id, batchKind:kind, ...(revision && {revision})};
  const record = async (blob, name, final=false) => {
    const filename = (revision ? revision.slice(0,8) : 'draft') + '-' + name;
    try {
      files.push(await save(blob, filename, {...params, ...(final && {batchFinal:'1'})}));
    } catch(error) { failures.push({name:filename, reason:error.message}); }
  };
  for (const [name, generate] of jobs) {
    try { await generate({output:record, onFailure:(name,error)=>failures.push({name,reason:error.message})}); }
    catch(error) { failures.push({name, reason:error.message}); }
  }
  try {
    await report({output:async(blob,name)=>{
      const batch = {id, kind, files:files.map(({id,name})=>({id,name})), failures:failures.map(f=>f.name)};
      const diagnostic = {...JSON.parse(await blob.text()), projectId, revision:revision || null, batch};
      warning=batchWarning(diagnostic);
      if (batch.failures.length) diagnostic.exportAllowed = false;
      await record(new Blob([JSON.stringify(diagnostic,null,2)], {type:'application/json'}), name, true);
    }});
  } catch(error) { failures.push({name:'交付诊断', reason:error.message}); }
  return {id, kind, projectId, revision, files, failures, warning, createdAt:new Date().toISOString()};
}

export function deliveryBatches(artifacts) {
  const groups = new Map();
  for (const file of artifacts) {
    if (!file.batch) continue;
    const {id,kind} = file.batch, {projectId,revision,createdAt} = file;
    const key = JSON.stringify([id, projectId, revision, kind]);
    if (!groups.has(key)) groups.set(key, {id, kind, projectId, revision, createdAt, files:[]});
    groups.get(key).files.push(file);
  }
  for (const group of groups.values()) {
    const final = group.files.find(f=>f.batch.final)?.batch;
    group.warning=final?.warning || '';
    group.failures = (final?.failures || []).map(name=>({name}));
    if (!final) group.failures.push({name:'交付诊断缺失或批次尚未结束'});
    else if (final.members.length !== group.files.length - 1 ||
      final.members.some(id=>!group.files.some(f=>f.id===id))) group.failures.push({name:'文件清单与留存文件不符'});
    group.files.sort((a,b)=>Number(!!a.batch.final)-Number(!!b.batch.final)||a.createdAt.localeCompare(b.createdAt));
  }
  return [...groups.values()];
}

export function batchSummary({files, failures, warning}, language = 'zh') {
  const en = language === 'en';
  const count = new Map();
  for (const file of files) {
    const kind = file.batch?.final ? (en ? 'report' : '诊断') : file.name.split('.').at(-1).toUpperCase();
    count.set(kind, (count.get(kind) || 0) + 1);
  }
  const saved = [...count].map(([kind,n])=>en ? `${n} ${kind}` : `${n} 份 ${kind}`).join(en ? ', ' : '、');
  const status = en ? (failures.length ? `${failures.length} failed` : 'Ready')
    : failures.length ? `${saved ? '部分失败' : '导出失败'} · ${failures.length} 项未完成` : '已生成';
  return [status, saved, en && warning ? 'Check the report before use · '+warning : warning].filter(Boolean).join(' · ');
}

// Each member is already compressed or plain text. Stream them into a local
// archive to avoid allocating a second full copy of every large PDF.
export async function batchArchive(files) {
  const {Zip,ZipPassThrough} = await import('three/addons/libs/fflate.module.js');
  const parts = [];
  const zip = new Zip((error, bytes) => { if (error) throw error; parts.push(bytes); });
  for (const file of files) {
    const res = await libraryRequest(file.url);
    if (!res.ok) throw Error('无法下载 '+file.name);
    const member = new ZipPassThrough(file.name);
    zip.add(member);
    const reader = res.body.getReader();
    let size = 0;
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      size += value.length;
      member.push(value);
    }
    if (size !== file.bytes) throw Error(file.name+' 文件大小不符，请重新导出');
    member.push(new Uint8Array(), true);
  }
  zip.end();
  return new Blob(parts, {type:'application/zip'});
}

export async function downloadBatch(batch) {
  const archive = await batchArchive(batch.files), link = document.createElement('a');
  link.href = URL.createObjectURL(archive);
  link.download = `OpenBox3D-${batch.kind}-${batch.revision?.slice(0,8) || 'draft'}-${batch.failures.length?'PARTIAL-':''}DRAFT_UNVERIFIED.zip`;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href), 0);
}
