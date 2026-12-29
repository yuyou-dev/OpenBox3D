import { movedPaperPlacement } from '../design/panelPlacement.js';
import { layersAt } from '../design/artworkHit.js';
import { synchronizeFinishLinks, FINISH_PLACEMENT_FIELDS } from '../materials/links.js';
import { seqAfterRemoval } from '../design/identity.js';
import { materialToStorePatch, DEFAULT_MATERIAL } from '../materials/presets.js';
// 全局状态：单一 store（setState 式更新 + 订阅），字段与原型一致
import { useSyncExternalStore } from 'react';
import { boxCatalogEntryOf, selectionHeld } from '../catalog/boxCatalog.js';
import { MATS, TPLS } from '../dieline/templates.js';
import { geomOf } from '../dieline/geom.js';
import { defaultParameterValuesOf } from '../dieline/parameterSpecs.js';
import { heroPanelOf, placeHeroPresets } from '../dieline/hero.js';
import { legacyAppearance, paperPreset, filmPreset } from '../render3d/presets.js';
import { scenePreset, rigToStorePatch, storeToRig } from '../render3d/rig.js';
import { manufacturingMaterialOf } from '../manufacturing/materialProfile.js';

const qp = new URLSearchParams(location.search);
const requestedTpl = qp.get('tpl') || 'rte';
export const withheldLink = !qp.has('project') && !qp.has('example') && selectionHeld(boxCatalogEntryOf(requestedTpl));
const initialTplMeta = TPLS.find(item => item.id === requestedTpl && !selectionHeld(item)) || TPLS[0];
const initialTpl = initialTplMeta.id;
const initialBoxParams = defaultParameterValuesOf(initialTpl);
const initialMat = MATS.find(item => item.id === initialTplMeta.defaultMatId) || MATS[0];
const legacy3d = legacyAppearance(qp.get('mat3d') || 'sbs');
const initialPaper = qp.get('paper') || legacy3d[0], initialFilm = qp.get('film') || legacy3d[1];
const paper0 = paperPreset(initialPaper), film0 = filmPreset(initialFilm);
const rig0 = scenePreset(qp.get('studio') || 'lab-default'); // 默认场景即内置 lab-default（原「候选21」红棚参数固化）；旧 id neutral/high-key/dark-craft 仍兼容
const initial = {
  ...DEFAULT_MATERIAL, materialSources: {},
  holoStrength3d: 0.9,
  view: qp.get('view') === 'lab' ? 'three' : qp.get('view') || 'structure', tpl: initialTpl, L: 80, W: 40, H: 120, matId: initialMat.id, bleed: initialMat.bleed, glue: 14, ...initialBoxParams,
  show: { bleed: true, safe: true, dims: true, labels: true },
  rigidSheetMode: 'wrap',
  tubeSheetMode: 'overview',
  k: 2.2, tx: 160, ty: 200,
  fold: qp.has('fold') ? +qp.get('fold') : 100, foldFromQuery: qp.has('fold'), mat3d: qp.get('mat3d') || 'sbs', paper3d: initialPaper, film3d: initialFilm,
  surfaceRoughness: paper0.roughness, grainStrength: paper0.grainStrength, grainScale: paper0.grainMm,
  filmClearcoat3d: film0.clearcoat, filmClearcoatRoughness3d: film0.clearcoatRoughness, filmRoughnessFactor3d: film0.roughnessFactor, filmSheen3d: film0.sheen,
  foilMetalness3d: 1, foilRoughness3d: 0.22, foilColor3d: '#ffdb91', silverColor3d: '#faf7f2', holoColor3d: '#edf1f6', iridescence3d: 0, paperTint3d: '', holoSpan3d: qp.has('holoSpan') ? +qp.get('holoSpan') : 0.5, holoRainbow3d: qp.has('holoRainbow') ? +qp.get('holoRainbow') : 0, uvClearcoat3d: 1, uvRoughness3d: 0.05, glossRoughness3d: 0.08,
  embSharpness3d: 0.85, embNormalStrength3d: 1.2, embDisplacementStrength3d: 0.35,
  fx: { foil: qp.get('foil') !== '0', suv: qp.get('suv') !== '0', gloss: qp.get('gloss') !== '0', emb: qp.get('emb') !== '0', holo: qp.get('holo') !== '0' }, spin: qp.get('spin') === '1', naturalMotion: false,
  check: qp.get('check') || 'art',
  ...rigToStorePatch(rig0),
  cameraProjection3d: qp.get('projection') === 'orthographic' ? 'orthographic' : rig0.camera.projection,
  environment3d: qp.get('hdri') || rig0.environment.source, stage3d: qp.get('stage') || rig0.stage,
  expo3d: qp.has('expo') ? +qp.get('expo') : rig0.tone.exposure,
  editMode: false, ovr: {}, typeOvr: {}, selSeg: null,
  pdfMode: 'cmyk',
  projectThumbnail: '',
  fitNonce: 0,
  embDepth: 0.3, embDir: 'up', embBoost: qp.get('embBoost') === '1',
  uiCrop: false,
  sel: null, seq: 1,
  layers: [] // 默认不带预设图层，设计页从空白开始（?heroTest/?embTest/?surfaceTest 调试场景仍注入测试图层）
};

if (qp.get('heroTest') === '1') initial.layers = [
  { id: 1, kind: 'text', x: 0, y: 0, content: '↑', font: 'Noto Sans SC', size: 13, weight: 700, color: '#d8342a', finish: 'none', visible: true, heroPreset: { cx: 0.5, cy: 0.2, size: 13, fitChars: 3 } },
  { id: 2, kind: 'text', x: 0, y: 0, content: 'L', font: 'JetBrains Mono', size: 10, weight: 700, color: '#1c6ee0', finish: 'none', visible: true, heroPreset: { cx: 0.22, cy: 0.52, size: 10, fitChars: 3 } },
  { id: 3, kind: 'text', x: 0, y: 0, content: 'R', font: 'JetBrains Mono', size: 10, weight: 700, color: '#2e8b57', finish: 'none', visible: true, heroPreset: { cx: 0.78, cy: 0.52, size: 10, fitChars: 3 } },
  { id: 4, kind: 'text', x: 0, y: 0, content: '07', font: 'JetBrains Mono', size: 8, weight: 700, color: '#211d18', finish: 'none', visible: true, heroPreset: { cx: 0.5, cy: 0.84, size: 8, fitChars: 4 } }
];
if (qp.get('embTest') === '1') {
  initial.layers = [
    { id: 1, kind: 'shape', x: 0, y: 0, w: 1, h: 1, content: '击凸底层', finish: 'emboss', embDir: 'up', visible: true, heroPreset: { x: 0.18, y: 0.25, w: 0.52, h: 0.44 } },
    { id: 2, kind: 'shape', x: 0, y: 0, w: 1, h: 1, content: '击凹顶层', finish: 'emboss', embDir: 'down', visible: true, heroPreset: { x: 0.46, y: 0.43, w: 0.36, h: 0.36 } }
  ];
  initial.fx = { ...initial.fx, emb: true }; initial.sel = 2; initial.seq = 3;
}
if (qp.get('surfaceTest') === 'uv') {
  initial.layers = [
    { id: 1, kind: 'text', x: 0, y: 0, content: 'LOCAL UV', font: 'JetBrains Mono', size: 7, weight: 700, color: '#403b36', finish: 'none', visible: true, heroPreset: { cx: 0.5, cy: 0.25, size: 7, fitChars: 10 } },
    { id: 2, kind: 'shape', x: 0, y: 0, w: 1, h: 1, content: '普通印刷对照', color: '#8c8378', finish: 'none', visible: true, heroPreset: { x: 0.16, y: 0.43, w: 0.28, h: 0.24 } },
    { id: 3, kind: 'shape', x: 0, y: 0, w: 1, h: 1, content: '局部UV', color: '#8c8378', finish: 'uv', visible: true, heroPreset: { x: 0.56, y: 0.43, w: 0.28, h: 0.24 } }
  ];
  initial.fx = { ...initial.fx, foil: false, suv: true }; initial.sel = 3; initial.seq = 4;
}
// ?holoTest=1：正面大半版镭射 + 局部镭射块，回归幻彩色谱用
if (qp.get('holoTest') === '1') {
  initial.layers = [
    { id: 1, kind: 'shape', x: 0, y: 0, w: 1, h: 1, content: '镭射整版', color: '#c8c2b8', finish: 'holo', visible: true, heroPreset: { x: 0.08, y: 0.08, w: 0.84, h: 0.6 } },
    { id: 2, kind: 'shape', x: 0, y: 0, w: 1, h: 1, content: '镭射局部', color: '#c8c2b8', finish: 'holo', visible: true, heroPreset: { x: 0.3, y: 0.74, w: 0.4, h: 0.18 } }
  ];
  initial.iridescence3d = 0.85; initial.sel = 1; initial.seq = 3;
}
// ?key= 兼容：旧链接用扁平 keyAngle 指定主光方位，v2 改写 lightsSpec3d 中 key 灯的 azimuth
if (qp.has('key')) {
  const kv = +qp.get('key');
  try {
    const ls = JSON.parse(initial.lightsSpec3d);
    const key = ls.find(x => x.id === 'key') || ls.find(x => x.shadow) || ls.find(x => x.type === 'directional');
    if (Number.isFinite(kv) && key) { key.azimuth = kv; initial.lightsSpec3d = JSON.stringify(ls); }
  } catch (_) { /* lightsSpec3d 损坏则忽略兼容参数 */ }
}
if(initial.layers.length){
  const geometry=geomOf(initial,initialMat.t);
  initial.layers=placeHeroPresets(initial.layers,heroPanelOf(geometry));
}

// 修改间接依赖也会重新求值此模块，但 Vite 只对接收更新的边界调用 dispose。
// 新实例启动时读取上一实例的实时快照，与 React 保留的工程身份保持一致。
const restored = import.meta.hot?.data.snapshot?.();
let state = restored?.state ?? initial;
const listeners = new Set();
const cloneInitial = () => structuredClone(initial);

// 引用快照。结构变更与图层重排在同一帧，普通编辑保留原来的撤销范围。
// 连续编辑（拖拽/滑杆）按「距上次入栈 >400ms 才新入一帧」节流，入栈内容 = 变更前快照；
// reset（新建/打开/导入工程）清空历史。
// 分层生成显式 historyFx 时，同一帧还原本次开启的工艺开关，普通图层编辑保持既有边界。
const HIST_MAX = 60, HIST_GAP = 400;
let histPast = restored?.histPast ?? [], histFuture = restored?.histFuture ?? [], histLast = 0;
if (import.meta.hot) import.meta.hot.data.snapshot = () => ({ state, histPast, histFuture });
const structureKeys=['tpl','L','W','H','glue','sleeveFit','bleed','matId','parameterValues','ovr','typeOvr','manufacturing'];
const structuralSignature=s=>JSON.stringify(structureKeys.map(key=>s[key]));
// Reuse the live view only for the same dieline. A different structure needs
// the freshly decoded fit request and cannot reuse a pick in sheet coordinates.
export function remoteEditorState(current,loaded,canvas) {
  const next={...loaded,view:current.view,fold:current.fold,picked:null,sel:null};
  if (current.projectId!==loaded.projectId || structuralSignature(current)!==structuralSignature(loaded)) return next;
  const {k,tx,ty,fitNonce,picked,sel,rigidSheetMode,tubeSheetMode}=current;
  // 仅复核原点选中的图层。移动、重排或改字后，不能把旁边的新对象当作原目标。
  const hits=picked?.layerIds.length
    ? layersAt(picked,loaded.layers.filter(l=>picked.layerIds.includes(l.id)),canvas) : [];
  const selected=picked ? hits.includes(sel) : loaded.layers.some(l=>l.id===sel);
  return {...next,k,tx,ty,fitNonce,rigidSheetMode,tubeSheetMode,sel:selected?sel:null,
    picked:picked?{...picked,layerIds:hits}:null};
}
const sameField = (a, b) => a === b || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b));
// 只比较被编辑的图层。解码缓存 img 不写入工程；显隐和锁定是独立操作。
function sameLayer(a, b, checkLock = false) {
  if (a === b) return true;
  if (!b || a.id !== b.id) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  keys.delete('img');
  if (checkLock) { keys.delete('visible'); keys.delete('locked'); }
  for (const key of keys) if (!sameField(a[key], b[key])) return false;
  return true;
}
function frame({fx,material,structure,scene}) {
  return { layers:state.layers, seq:state.seq, embDir:state.embDir,
    ...(fx && {fx:state.fx}),
    ...(scene && {scene:rigToStorePatch(storeToRig(state))}),
    ...(material && {material:{...materialToStorePatch(state),materialSources:state.materialSources}}),
    ...(structure && {structure:Object.fromEntries([...structureKeys,'rigidSheetMode','tubeSheetMode'].map(k=>[k,state[k]]))}) };
}
function restore(from,to) {
  if (!from.length) return;
  const snapshot=from.pop();
  to.push(frame(snapshot));
  const {material,structure,scene,...design}=snapshot;
  state={...state,...material,...structure,...scene,...design,picked:null,
    ...(structure && {parameterError:'',selSeg:null,fitNonce:state.fitNonce+1}),
    sel:design.layers.some(l=>l.id===state.sel)?state.sel:null};
  histLast=0;
  listeners.forEach(l=>l());
}

export const store = {
  get: () => state,
  // One acknowledged remote edit is a single history step. Keep the new
  // revision as the save base even when its editable contents are undone.
  acceptAgent(next) {
    histPast.push(frame({structure:structuralSignature(state)!==structuralSignature(next),fx:true,material:true,scene:true}));
    if(histPast.length>HIST_MAX)histPast.shift();
    histFuture=[];histLast=0;
    state={...state,...next,parameterError:''};
    listeners.forEach(l=>l());
  },
  set(patch, { historyFx = false, historyMaterial = false } = {}) {
    let p = typeof patch === 'function' ? patch(state) : patch;
    if (!p) return;
    const structure=structureKeys.some(k=>Object.hasOwn(p,k) && !sameField(p[k],state[k]));
    if (p.layers) {
      // 手调普通图层后使用绝对坐标。整纸上的成盒面位还决定阅读方向，保留局部偏移。
      // 结构变化由参数重排处理，不重复改写锚点。
      let layers=p.layers;
      if(!structure && layers.some(l=>l.placement)) {
        const old=new Map(state.layers.map(l=>[l.id,l]));
        layers=layers.map(l=>{
          const prev=old.get(l.id);
          if(!l.placement || prev?.placement!==l.placement || !FINISH_PLACEMENT_FIELDS.some(k=>prev[k]!==l[k])) return l;
          if(l.placement.faceId&&l.panelId===l.placement.panelId&&l.scope!=='sheet'){
            return {...l,placement:movedPaperPlacement(l,geomOf(state,manufacturingMaterialOf(state).t))};
          }
          const {placement,...absolute}=l;
          return absolute;
        });
      }
      layers=synchronizeFinishLinks(layers,{...state,...p});
      const blocked=state.layers.find((l,i)=>l.locked && !sameLayer(l, layers[i]?.id === l.id ? layers[i] : layers.find(n=>n.id===l.id), true));
      if (blocked) {
        state={...state,editError:`${blocked.finishLink ? '关联工艺层' : '图层'} #${blocked.id} 已锁定，请先解锁再修改`};
        listeners.forEach(l=>l());
        return;
      }
      // 同步可能刚好撤销本次输入。保留原引用，避免生成撤销帧和新的保存键。
      p={...p};
      if (layers.length < state.layers.length) p.seq=seqAfterRemoval(state.layers,p.seq ?? state.seq);
      if (layers.length === state.layers.length && layers.every((l,i) => sameLayer(l,state.layers[i]))) delete p.layers;
      else p.layers=layers;
    }
    if (historyMaterial || historyFx) {
      p = Object.fromEntries(Object.entries(p).filter(([key,value]) => key === 'layers' || !sameField(value,state[key])));
    }
    if (!Object.keys(p).length) return;
    const discrete = structure || (historyMaterial || historyFx) && Object.keys(p).some(k =>
      ['layers','fx','materialSources','embDir'].includes(k) || Object.hasOwn(DEFAULT_MATERIAL,k));
    if (discrete || p.layers) {
      const now = Date.now();
      if (discrete || now-histLast>HIST_GAP) {
        histPast.push(frame({structure,fx:historyFx,material:historyMaterial}));
        if (histPast.length>HIST_MAX) histPast.shift();
      }
      histLast = discrete ? 0 : now;
      histFuture = [];
    }
    const outsidePick = state.picked && p.sel != null && !state.picked.layerIds.includes(p.sel);
    // 立体点选包含纸件内的面位。转到图稿时沿用它，满版背景图层本身没有面位。
    const enterPaper = p.view==='design' && state.parameterValues?.rigidProduction===1;
    state = { ...state, ...(structure || p.layers || p.view&&!enterPaper || outsidePick ? {picked:null}:{}), ...p };
    listeners.forEach(l => l());
  },
  undo:()=>restore(histPast,histFuture),
  redo:()=>restore(histFuture,histPast),
  histDepth: () => [histPast.length, histFuture.length],
  historyBoundary() { histLast = 0; }, // 整组导入前后调用，避免与连续编辑共用撤销帧。
  clearHistory() { histPast = []; histFuture = []; histLast = 0; },
  reset(patch = {}) {

    histPast = []; histFuture = []; histLast = 0;
    state = { ...cloneInitial(), ...patch };
    listeners.forEach(l => l());
  },
  subscribe(l) { listeners.add(l); return () => listeners.delete(l); },
  mat() { return manufacturingMaterialOf(state); }
};

export function useStore() {
  return useSyncExternalStore(store.subscribe, store.get);
}
