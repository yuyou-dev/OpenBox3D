import {libraryRequest} from '../../config/storage.js';
import { materialIdentity, materialSupportReport } from '../release.js';
import React, { useEffect, useRef, useState } from 'react';
import { definitionOf, validateDefinition, materialEditPatch, editMaterialDefinition, captureMaterialDefinition } from '../library.js';
import { MATERIAL_CATEGORIES, pickParameters } from '../parameters.js';
import { importMaterialJson } from '../presets.js';
import { ParameterEditor } from './ParameterEditor.jsx';
import { store } from '../../state/store.js';
import { downloadFile } from '../../export/download.js';

const names = { rope: '提绳配件', paper: '纸张', film: '覆膜', foil: '烫金', silver: '烫银', uv: '局部 UV', gloss: '局部亮面', emboss: '击凸 / 击凹', holo: '镭射', texture: '纹理压印', sanding: '磨砂', flock: '植绒', luminous: '夜光油墨', thermal: '温变油墨', composite: '复合预设' };
async function api(route = '', method = 'GET', body, revision) {
  const response = await libraryRequest('/api/materials' + route, { method, headers: { 'Content-Type': 'application/json', ...(revision ? { 'If-Match': String(revision) } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const result = await response.json(); if (!response.ok || !result.ok) throw Error(result.error || '材质库请求失败'); return result;
}
export function LibraryDialog({ onClose }) {
  const [items, setItems] = useState([]), [selected, setSelected] = useState(null), [draft, setDraft] = useState(null);
  const [sourceFilter, setSourceFilter] = useState('lab'), [referenceWarnings, setReferenceWarnings] = useState([]);
  const [filter, setFilter] = useState('all'), [search, setSearch] = useState(''), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  const [references, setReferences] = useState([]), [direction, setDirection] = useState('up'), [mode, setMode] = useState('replace');
  const input = useRef(null), directoryInput = useRef(null), dialog = useRef(null), selection = useRef(0);
  const refresh = async () => { const result = await api(); setItems(result.materials); return result.materials; };
  useEffect(() => { refresh().catch(e => setMessage(e.message)); dialog.current?.showModal(); }, []);
  async function choose(item) {
    const generation = ++selection.current; setSelected(item); setDraft(structuredClone(item)); setDirection(item.processRequirements?.embDir || 'up'); setMessage(''); setReferences([]); setReferenceWarnings([]);
    try { const result = await api('/' + encodeURIComponent(item.id) + (item.provider ? '?' + new URLSearchParams({ provider: item.provider, revision: item.revision, digest: item.digest }) : '')); if (selection.current === generation) { setReferences(result.references); setReferenceWarnings(result.referenceWarnings || []); } } catch (e) { if (selection.current === generation) setMessage(e.message); }
  }
  async function run(work) { setBusy(true); try { await work(); } catch (e) { setMessage(e.message); } finally { setBusy(false); } }
  function capture() {
    const state = store.get(), category = filter === 'all' ? 'composite' : filter;
    setSelected(null); setReferences([]); setReferenceWarnings([]); selection.current++;
    setDraft(captureMaterialDefinition(state, { id: crypto.randomUUID(), name: '自定义' + names[category], category }));
    setMessage('已采集当前参数，保存后可在其他工程复用。');
  }
  async function save(copy) {
    const id = copy || !selected ? crypto.randomUUID() : selected.id;
    const { provider, providerVersion, release, digest, ...editable } = draft;
    if (provider) editable.derivedFrom = { provider, id: draft.id, revision: draft.revision, digest, release };
    const result = await api('/' + id, 'PUT', { ...editable, id }, copy || !selected ? undefined : selected.revision);
    await refresh(); setSourceFilter('custom'); setSearch(''); await choose(result.material); setMessage('已保存材质修订；已有工程快照保持不变。');
  }
  function apply() {
    const state = store.get(), local = !['paper', 'film', 'composite', 'rope'].includes(draft.category);
    validateDefinition(draft);
    const definition = draft;
    const patch = materialEditPatch(state, { category: draft.category, definition, parameters: draft.parameters, mode: local ? mode : 'replace', target: draft.category === 'rope' ? { scope: 'accessory' } : local ? { scope: 'layers', layerIds: state.sel == null ? [] : [state.sel] } : { scope: 'surface' }, ...(draft.category === 'emboss' ? { direction } : {}) });
    store.historyBoundary(); store.set(patch, { historyMaterial: true, historyFx: local }); store.historyBoundary();
    setMessage(draft.category === 'rope' ? '已应用到管状提绳配件；不改变纸面和制造规格。' : local ? '已应用到所选图层；可关闭材质库观察 3D。' : '已应用到当前工程表面；可关闭材质库观察 3D。');
  }
  async function importFile(file) {
    if (!file) return;
    const text = await file.text(); let value = JSON.parse(text);
    if (value.schema === 'box3d-material') {
      const legacy = importMaterialJson(text); if (!legacy.ok) throw Error(legacy.error);
      value = definitionOf({ id: crypto.randomUUID(), name: legacy.material.name || '导入旧材质', category: 'composite', parameters: pickParameters(legacy.material, 'composite') });
    } else validateDefinition(value);
    // 导入先形成未保存副本；不按外部 ID 隐式覆盖本机库。
    const { provider, providerVersion, digest, release, ...copy } = value;
    if (provider) copy.derivedFrom = { provider, id: value.id, revision: value.revision, digest, release };
    setSelected(null); selection.current++; setReferences([]); setReferenceWarnings([]); setDraft({ ...copy, id: crypto.randomUUID(), revision: 1, builtin: false });
    setMessage('已读取材质包，检查后保存为自定义材质。');
  }
  async function importDirectory(files) {
    const all = Array.from(files), manifestFile = all.find(f => f.name === 'manifest.json');
    if (!manifestFile) throw Error('请选择含 manifest.json 的发布目录');
    const prefix = manifestFile.webkitRelativePath.slice(0, -'manifest.json'.length), manifest = JSON.parse(await manifestFile.text());
    const contents = {};
    for (const asset of manifest.assets || []) {
      const file = all.find(f => f.webkitRelativePath === prefix + asset.path);
      if (!file) throw Error('缺少发布资产：' + asset.path);
      const bytes = new Uint8Array(await file.arrayBuffer()); let binary = '';
      for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
      contents[asset.path] = { encoding: 'base64', data: btoa(binary) };
    }
    for (const entry of manifest.entries || []) {
      const file = all.find(f => f.webkitRelativePath === prefix + entry.path);
      if (!file) throw Error('缺少发布文件：' + entry.path);
      contents[entry.path] = await file.text();
    }
    const result = await api('/catalogs/import', 'POST', { manifest, files: contents });
    await refresh(); if (result.materials.length) await choose(result.materials[0]);
    setMessage(`${result.imported ? '已导入' : '已存在'} ${result.materials.length} 条材质；来源和生产验证状态完整保留。`);
  }
  const shown = items.filter(item => (sourceFilter === 'all' || (item.provider ? 'lab' : item.builtin ? 'builtin' : 'custom') === sourceFilter) && (filter === 'all' || item.category === filter) && `${item.name} ${item.description || ''}`.toLowerCase().includes(search.toLowerCase()));
  return <dialog className="material-library-backdrop" aria-label="材质库管理" ref={dialog} onCancel={e => { e.preventDefault(); onClose(); }}>
    <section className="material-library-dialog" aria-label="材质库管理">
      <header><div><h2>材质库</h2><p>预设 · 自定义 · 版本快照</p></div><button className="button" onClick={onClose}>关闭</button></header>
      <div className="material-library-body">
        <aside><input aria-label="搜索材质" placeholder="搜索材质名称" value={search} onChange={e => setSearch(e.target.value)} />
          <select aria-label="筛选材质类别" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">全部类别</option>{MATERIAL_CATEGORIES.map(c => <option key={c} value={c}>{names[c]}</option>)}</select>
          <select aria-label="筛选材质来源" value={sourceFilter} onChange={e => setSourceFilter(e.target.value)}><option value="all">全部来源</option><option value="lab">材质实验室</option><option value="builtin">Pro 兼容预设</option><option value="custom">自定义</option></select>
          <div className="material-library-list">{shown.map(item => <button key={materialIdentity(item)} className={selected && materialIdentity(selected) === materialIdentity(item) ? 'active' : ''} onClick={() => choose(item)}><strong>{item.name}</strong><small>{names[item.category]} · {item.provider ? '材质实验室' : item.builtin ? 'Pro 内置' : '自定义'} · v{item.revision}</small></button>)}</div>
          <button className="button" onClick={capture}>从当前参数新建</button><button className="button" onClick={() => input.current.click()}>导入材质文件</button>
          <button className="button" onClick={() => directoryInput.current.click()}>导入版本目录</button>
          <input ref={directoryInput} hidden type="file" webkitdirectory="" multiple onChange={e => { run(() => importDirectory(e.target.files)); e.target.value = ''; }} />
          <input ref={input} hidden type="file" accept=".json" onChange={e => { run(() => importFile(e.target.files?.[0])); e.target.value = ''; }} />
        </aside>
        <main>{draft ? <><div className="material-library-draft"><label className="field">材质名称<input aria-label="材质名称" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label><span>{names[draft.category]} · {selected ? `基于 v${selected.revision}` : '未保存'}</span></div>
          <label className="field">用途说明<textarea aria-label="材质用途说明" rows={2} value={draft.description || ''} onChange={e => setDraft({ ...draft, description: e.target.value })} /></label>
          {draft.provider && <p className="muted">来源：{draft.provider} · {draft.release?.version} · {draft.id}@{draft.revision}<br />摘要：{draft.digest}</p>}
          {draft.physicalReference?.thicknessMm != null && <p className="notice">纸张参考厚度 {draft.physicalReference.thicknessMm} mm · {draft.physicalReference.basisWeightGsm} g/m² · {draft.physicalReference.basis}；盒体结构厚度单独管理。</p>}
          <details><summary>支持与生产状态：{materialSupportReport(draft).production === 'verified' ? '已核验' : '待生产核验'} · 可预览和导出</summary>{materialSupportReport(draft).warnings.map((w, i) => <p className="muted" key={i}>{w.message}</p>)}</details>
          {draft.derivedFrom && <p className="muted">自定义衍生材质；来源记录随材质文件保留。</p>}
          <ParameterEditor paperColor={draft.renderProfile?.paper?.color} category={draft.category} values={draft.parameters} onChange={patch => setDraft(editMaterialDefinition(draft, patch))} />
          {!['paper','film','composite','rope'].includes(draft.category) && <label className="field">应用方式<select aria-label="工艺应用方式" value={mode} onChange={e => setMode(e.target.value)}><option value="replace">修改所选图层工艺</option><option value="overlay">添加随图稿移动的独立工艺</option></select></label>}
          {draft.category === 'emboss' && <label className="field">应用方向<select aria-label="应用方向" value={direction} onChange={e => setDirection(e.target.value)}><option value="up">击凸</option><option value="down">击凹</option></select></label>}
          <p className="muted">引用此材质的已保存工程：{references.length ? references.map(p => `${p.name}（v${p.revisions.join('/')}）`).join('、') : referenceWarnings.length ? '暂未发现（统计不完整）' : '无'}</p>
          {referenceWarnings.length > 0 && <p className="notice">部分工程无法读取，引用统计不完整：{referenceWarnings.map(w => w.file).join('、')}</p>}
          <div className="material-library-actions"><button className="button primary" disabled={busy} onClick={() => run(apply)}>应用到{draft.category === 'rope' ? '提绳配件' : ['paper','film','composite'].includes(draft.category) ? '工程表面' : '所选图层'}</button>
            <button className="button" disabled={busy} onClick={() => run(() => save(true))}>保存为自定义</button>
            <button className="button" disabled={busy || !selected || selected.builtin} onClick={() => run(() => save(false))}>更新库中版本</button>
            <button className="button" onClick={() => run(() => downloadFile(new Blob([JSON.stringify(validateDefinition(draft), null, 2)], { type: 'application/json' }), `${draft.name}.material.json`))}>导出材质</button>
            <button className="button" disabled={busy || !selected || selected.builtin} onClick={() => run(async () => { await api('/' + selected.id, 'DELETE', null, selected.revision); setSelected(null); setDraft(null); await refresh(); setMessage('已从库移除，工程快照与历史版本仍保留。'); })}>从库移除</button>
          </div></> : <div className="material-library-empty"><h3>选择材质或采集当前参数</h3><p>已有工程保存独立快照，材质库更新不会改变旧设计。局部工艺应用到工作台当前选中的图层。</p></div>}</main>
      </div><footer role="status">{message || '参数修改暂存在此窗口，应用后在工作台查看实际效果。'}</footer>
    </section>
  </dialog>;
}
