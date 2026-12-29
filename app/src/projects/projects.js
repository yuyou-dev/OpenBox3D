import {caseOf} from '../dieline/rigidCase.js';
import {storageScope, browserLibrary, libraryRequest} from '../config/storage.js';
import {hydrateLayoutLayer} from '../layout/hydrate.js';
import { nextLayerId } from '../design/identity.js';
import { getOutputSink } from '../export/download.js';
import { assertProject, projectBoxOf } from './validate.js';
// Box3D 工程格式：盒型/设计/正式材质/正式场景；不包含实验室候选、预设库和撤销栈
import { storeToRig, rigToStorePatch } from '../render3d/rig.js';
import { normalizeMaterial, materialToStorePatch } from '../render3d/materialPresets.js';
import { preparePortableProjectAssets, prepareProjectAssets, runtimeAssetUrl } from '../assets/assets.js';
import { assertFeatureParameters } from '../dieline/featureParameters.js';
import {normalizeManufacturing,manufacturingMaterialOf,manufacturingInputKey} from '../manufacturing/materialProfile.js';
import {geomOf} from '../dieline/geom.js';

export const PROJECT_SCHEMA = 'box3d-project';
export const PROJECT_VERSION = 2;
export const projectPreviewEffects = () => ({ foil: true, suv: true, gloss: true, emb: true, holo: true });

const BOX_FIELDS = ['tpl', 'L', 'W', 'H', 'matId', 'bleed', 'glue', 'sleeveFit', 'parameterValues', 'ovr', 'typeOvr'];
const copyFields = (src, fields) => Object.fromEntries(fields.map(k => [k, structuredClone(src[k])]));
const cleanLayer = layer => {
  const out = { ...layer };
  delete out.img;
  return out;
};
const newId = () => crypto.randomUUID ? crypto.randomUUID() : 'project-' + Date.now().toString(36);
const now = () => new Date().toISOString();

export function makeProject(state, meta = {}) {
  assertFeatureParameters(state,(state.tpl==='rigid-lid-base'||caseOf(state))?manufacturingMaterialOf(state).t:undefined);
  const manufacturing=normalizeManufacturing(state.manufacturing);
  if(manufacturing)geomOf({...state,manufacturing},manufacturingMaterialOf({...state,manufacturing}).t);
  const time = now();
  const original = { ...state.projectOriginal };
  const box={...original.box,...copyFields(state,BOX_FIELDS)};
  if (!box.sleeveFit) delete box.sleeveFit;
  delete original.manufacturing;
  delete original._storageNonce;
  return {
    ...original,
    schema: PROJECT_SCHEMA,
    version: state.layers.some(l=>l.kind==='layout') || state.projectOriginal?.version===2 ? PROJECT_VERSION : 1,
    meta: {
      ...state.projectOriginal?.meta,
      id: meta.id || newId(),
      name: String(meta.name || '未命名包装工程').trim().slice(0, 60) || '未命名包装工程',
      createdAt: meta.createdAt || time,
      updatedAt: time,
      thumbnail: typeof state.projectThumbnail === 'string' && state.projectThumbnail
        ? state.projectThumbnail
        : (typeof meta.thumbnail === 'string' ? meta.thumbnail : '')
    },
    box,
    design: { ...state.projectOriginal?.design, layers: state.layers.map(cleanLayer), seq: state.seq },
    appearance: {
      ...state.projectOriginal?.appearance,
      material: normalizeMaterial(state),
      materialSources: structuredClone(state.materialSources || {}),
      fx: structuredClone(state.fx),
      embDir: state.embDir
    },
    scene: storeToRig(state),
    ...(manufacturing ? {manufacturing} : {})
  };
}

const imageOf = src => new Promise(resolve => {
  if (!src) return resolve(null);
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = runtimeAssetUrl(src);
});

// 读取与印前校验共用文档缺省值；纯字段转换不加载图片，也不接纳远端修订。
export function projectFieldsOf(raw) {
  const doc = assertProject(raw);
  const manufacturing=normalizeManufacturing(doc.manufacturing);
  return {
    ...copyFields(projectBoxOf(doc.box), BOX_FIELDS),
    manufacturing,
    projectOriginal: doc,
    layers: doc.design.layers,
    seq: nextLayerId(doc.design.layers, doc.design.seq),
    ...materialToStorePatch(doc.appearance && doc.appearance.material),
    materialSources: structuredClone(doc.appearance?.materialSources || {}),
    // 缺省通道按开启显示。保留稀疏字段，避免改变老稿的制造复核摘要。
    fx: { ...doc.appearance?.fx },
    embDir: doc.appearance && doc.appearance.embDir || 'up',
    ...rigToStorePatch(doc.scene),
    projectId: doc.meta.id
  };
}

function requireImages(layers) {
  const missing = layers.filter(layer => layer.imgSrc && !layer.img);
  if (missing.length) {
    const ids = missing.map(layer => '#' + layer.id).join('、');
    throw Error('图层 ' + ids + ' 的图片缺失或无法读取。原文件已保留，请在原工作台替换图片后重新下载便携工程。');
  }
}

export async function projectStateOf(raw, view = 'design', {importing = false} = {}) {
  const fields = projectFieldsOf(raw);
  const resolvedBox = {...raw.box,parameterValues:fields.parameterValues,manufacturing:fields.manufacturing};
  if(fields.manufacturing)geomOf(resolvedBox,manufacturingMaterialOf(resolvedBox).t);
  const layers = await Promise.all(fields.layers.map(async layer => {
    const clean = { ...layer };
    if(clean.kind==='layout')return hydrateLayoutLayer(clean);
    const img = await imageOf(clean.imgSrc);
    return img ? { ...clean, img } : clean;
  }));
  // Existing damaged projects remain repairable. A new import must be self-contained.
  if (importing) requireImages(layers);
  return {
    ...fields,
    layers,
    view,
    sel: null,
    selSeg: null,
    editMode: false,
    uiCrop: false,
    foldFromQuery: false,
    projectThumbnail: typeof raw.meta.thumbnail === 'string' ? raw.meta.thumbnail : '',
    fitNonce: Date.now()
  };
}

async function request(url, options) {
  const res = await libraryRequest(url, options);
  const body = await res.json();
  if (!res.ok || !body.ok) throw new Error(body.error || '工程操作失败。');
  return body;
}

export async function listProjects() {
  return request('/api/projects');
}

export async function readProject(id) {
  const result = await request('/api/projects/' + encodeURIComponent(id));
  const doc = result.project;
  savedRevisions.set(id, result.revision);
  return doc;
}

export async function deleteProject(id, revision) {
  return request('/api/projects/' + encodeURIComponent(id) + '/trash', { method: 'POST', headers: { 'If-Match': revision } });
}

// 仅在同一开发页面热更新时接续保存队列和版本，完整重载仍从服务器读取。
const writes = import.meta.hot?.data.writes ?? { tail: Promise.resolve(), revisions: new Map() };
if (import.meta.hot) import.meta.hot.data.writes = writes;
const savedRevisions = writes.revisions;
export const savedRevisionOf = id => savedRevisions.get(id);
export const acceptProjectRevision = (id, revision) => savedRevisions.set(id, revision);

// 只在本机素材存储/便携嵌入的可信转换边界换绑当前有效记录；不复活旧的过期证据。
async function prepareReviewedAssets(state,prepare){
  const key=manufacturingInputKey(state),prepared=await prepare(state);
  if(!state.manufacturing)return prepared;
  const nextKey=manufacturingInputKey(prepared);
  return {...prepared,manufacturing:{...state.manufacturing,reviews:state.manufacturing.reviews.map(r=>r.inputKey===key?{...r,inputKey:nextKey}:r)}};
}

// Async persistence validates the final normalized structure. The synchronous
// serializer also serves local drafts and must never throw a Suspense promise.
export function saveProject(state, meta) {
  const snapshot = { ...state, layers: state.layers.map(layer => ({ ...layer })) };
  const task = writes.tail.catch(() => {}).then(async () => {
    const prepared=await prepareReviewedAssets(snapshot,browserLibrary ? preparePortableProjectAssets : prepareProjectAssets);
    const project = makeProject(prepared, meta);
    assertProject(project);
    const result = await request('/api/projects/' + encodeURIComponent(project.meta.id), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...((savedRevisions.get(meta.id)) ? { 'If-Match': savedRevisions.get(meta.id) } : {}) },
      body: JSON.stringify(project)
    });
    savedRevisions.set(project.meta.id, result.revision);
    return result.unchanged ? { ...project, meta: result.meta } : project;
  });
  writes.tail = task;
  return task;
}

export async function downloadProject(state, meta) {
  requireImages(state.layers);
  const output = getOutputSink(); // 素材异步打包期间切换工程，也使用发起时的输出身份。
  const prepared=await prepareReviewedAssets(state,preparePortableProjectAssets);
  const project = makeProject(prepared, meta);
  return output(new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }), project.meta.name.replace(/[\\/:*?"<>|]+/g, '-') + '.boxproj');
}

export function chooseProjectFile() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.boxproj,application/json';
    input.onchange = async () => {
      const file = input.files && input.files[0];
      if (!file) return resolve(null);
      try {
        const doc = assertProject(JSON.parse(await file.text()));
        doc.meta = { ...doc.meta, id: newId(), name: doc.meta.name || file.name.replace(/\.boxproj$/i, ''), createdAt: now(), updatedAt: now() };
        resolve(doc);
      } catch (e) { reject(e); }
    };
    input.click();
  });
}

const layerKeys = new WeakMap();
let layerSequence = 0;
function layerKey(layer) {
  if (!layerKeys.has(layer)) layerKeys.set(layer, ++layerSequence);
  return layerKeys.get(layer);
}
// 封面随内容改动写入。单独查看、折叠、选中或生成缩略图不改磁盘修订。
function contentKey(state, layerSignature) {
  return JSON.stringify([copyFields(state, BOX_FIELDS), state.manufacturing, state.layers.map(layerSignature), state.seq, materialToStorePatch(state), state.materialSources, state.fx, state.embDir, storeToRig(state)]);
}

export const projectContentKey = state => contentKey(state, layerKey);

// A decoded remote document has fresh layer objects. Ignore runtime images and
// the cover, but never reuse undo frames across a change to editable content.
export function sameEditableContent(a, b) {
  const signature = state => contentKey(state, cleanLayer);
  return a.projectId === b.projectId && signature(a) === signature(b);
}

export const listTrash = () => request('/api/projects/trash');
export const restoreProject = id => request('/api/projects/trash/' + encodeURIComponent(id) + '/restore', { method: 'POST' });

// 本机浏览器草稿按 origin 隔离；服务随机端口变化时不会自动跨端口发现。
const draftKey = id => storageScope + 'box3d.draft.v1.' + id;
export function persistDraft(state, meta, onError) {
  if (browserLibrary) return browserLibrary.persistDraft(meta, () => makeProject(state, meta), onError);
  const token = crypto.randomUUID();
  localStorage.setItem(draftKey(meta.id), JSON.stringify({ token, baseUpdatedAt: meta.updatedAt, savedAt: new Date().toISOString(), project: makeProject(state, meta) }));
  return token;
}
export function clearDraft(id, token) {
  if (browserLibrary) return browserLibrary.clearDraft(id, token);
  const key = draftKey(id);
  const raw = localStorage.getItem(key);
  if (!raw) return;
  const current = JSON.parse(raw);
  if ((current.token ?? current.savedAt) === token) localStorage.removeItem(key);
}
export function readDraft(id) {
  if (browserLibrary) return browserLibrary.readDraft(id);
  const raw = localStorage.getItem(draftKey(id));
  if (!raw) return null;
  const draft = JSON.parse(raw); assertProject(draft.project,id); return draft;
}

export async function openProjectWithDraft(id) {
  const doc = await readProject(id);
  let draft, copy;
  try {
    draft = await readDraft(id);
    if (!draft || !window.confirm('此浏览器有一份未完成的草稿。是否恢复为新工程副本？取消可打开已保存版本。')) return doc;
    const state = await projectStateOf(draft.project, 'design', {importing:true});
    copy = await saveProject(state, { name: doc.meta.name + '（恢复草稿）' });
  } catch (error) {
    window.alert('未能恢复草稿，未清除草稿记录。将打开已保存版本。原因：' + error.message);
    return doc;
  }
  try { await clearDraft(id, draft.token ?? draft.savedAt); }
  catch (error) { window.alert('已恢复为副本，旧草稿未能清理：' + error.message); }
  return copy;
}
