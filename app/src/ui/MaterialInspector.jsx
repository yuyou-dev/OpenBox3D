import { layerDomId } from '../design/identity.js';
import { FinishGroup, finishId } from './FinishGroup.jsx';
import { IconLibrary } from '@tabler/icons-react';
import { geomOf } from '../dieline/geom.js';
import { layerLocation } from '../design/layerNavigation.js';
import React, { useState, useEffect } from 'react';
import { store, useStore } from '../state/store.js';
import { PAPER_PRESETS, FILM_PRESETS, FINISHES, paperPatch, filmPatch, finishPatch } from '../materials/catalog.js';
import { paperPreset, resolvePaper } from '../materials/substrates.js';
import { layerNameOf } from '../design/layers.js';
import { embDirOf } from '../design/emboss.js';
import { ParameterEditor } from '../materials/ui/ParameterEditor.jsx';
import { LibraryDialog } from '../materials/ui/LibraryDialog.jsx';
import { definitionOf, materialEditPatch, resolveFinishMaterial } from '../materials/library.js';
import { normalizeMaterial } from '../materials/presets.js';

const categories = [['paper', '纸张'], ['film', '覆膜'], ['finish', '局部工艺']];
const filmNotes = { none: '保留纸张本身的表面质感', matte: '柔和反光，适合低调的画面', gloss: '清晰反光，增强画面光泽', soft: '细腻柔和的触感膜外观' };

function MaterialDetails({ s, category, finish, onError }) {
  const selected = s.layers.find(l => l.id === s.sel);
  const family = category === 'finish' ? finish.startsWith('emboss') ? 'emboss' : finish : category;
  const [scope, setScope] = useState('layers');
  if (family === 'none') return null;
  const local = category === 'finish' && scope === 'layers';
  const pending = local && selected && finishId(selected, s) !== finish;
  const values = local && selected ? resolveFinishMaterial(s, selected) : normalizeMaterial(s);
  const update = parameters => {
    try { const patch = materialEditPatch(s, { category: family, parameters,
      target: local ? { scope: 'layers', layerIds: [s.sel] } : { scope: category === 'finish' ? 'finish-default' : 'surface' },
      ...(family === 'emboss' ? { direction: finish.endsWith('down') ? 'down' : 'up' } : {}) });
    store.set(patch, { historyMaterial: true, historyFx: local });
    } catch (error) { onError(error.message); }
  };
  return <details className="material-details"><summary>参数与作用范围</summary>
    {category === 'finish' && <label className="field">调整范围<select aria-label="调整范围" value={scope} onChange={e => setScope(e.target.value)}><option value="layers">仅所选图层</option><option value="finish-default">工程同类默认</option></select></label>}
    <p className="muted">{pending ? '先应用或添加工艺，再调整参数。' : local ? '仅修改所选元素，其他工艺实例保留。' : '修改当前工程默认；已有独立参数的图层保持自身设置。'}</p>
    <ParameterEditor paperColor={resolvePaper(s.paper3d, s.materialSources).color} category={family} values={values} scope={local ? 'layers' : 'surface'} disabled={local && (!selected || selected.locked || pending)} onChange={update} />
  </details>;
}

export function MaterialInspector() {
  const s = useStore();
  const geometry = geomOf(s, store.mat().t);
  const [tab, setTab] = useState('paper'), [paper, setPaper] = useState(s.paper3d), [film, setFilm] = useState(s.film3d);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [finish, setFinish] = useState('foil'), [message, setMessage] = useState('');
  const selected = s.layers.find(x => x.id === s.sel);
  useEffect(() => { setPaper(s.paper3d); }, [s.paper3d]);
  useEffect(() => { setFilm(s.film3d); }, [s.film3d]);
  useEffect(() => { if (selected) setFinish(selected.finish === 'emboss' ? `emboss-${embDirOf(selected, s.embDir)}` : selected.finish || 'none'); }, [selected?.id, selected?.finish, selected?.embDir, s.embDir]);
  useEffect(() => { setMessage(''); }, [s.sel, paper, film, finish]);
  const [past, future] = store.histDepth();
  const switchTab = id => { setTab(id); setMessage(''); };
  function apply() {
    try {
      store.historyBoundary();
      const surface = tab === 'paper' ? paperPatch(paper) : tab === 'film' ? filmPatch(film) : null;
      const patch = surface ? materialEditPatch(s, { category: tab, target: { scope: 'surface' }, definition: definitionOf({ id: `${tab}-${tab === 'paper' ? paper : film}`, name: (tab === 'paper' ? PAPER_PRESETS : FILM_PRESETS).find(p => p.id === (tab === 'paper' ? paper : film)).name, category: tab, parameters: surface }) }) : finishPatch(s, s.sel, finish);
      store.set(patch, { historyMaterial: tab !== 'finish' || finish === 'holo', historyFx: tab === 'finish' });
      store.historyBoundary();
      if (store.get()===s) return setMessage('已是当前设置，未修改');
      if (store.get().editError) return setMessage(store.get().editError);
      setMessage(tab === 'finish' ? `已为「${layerNameOf(selected)}」应用${FINISHES.find(x => x.id === finish).name}` : `已应用${tab === 'paper' ? '纸张' : '覆膜'}`);
    } catch (e) { setMessage(e.message); }
  }
  return <aside className="material-inspector workspace-inspector" aria-label="材质与工艺">
    <div className="material-scroll">
    <header className="material-heading"><div className="inspector-titlebar"><h2>材质与工艺</h2><button className="button quiet" onClick={() => setLibraryOpen(true)}><IconLibrary size={16} />材质库</button></div><div className="segmented material-tabs" aria-label="材质分类">{categories.map(([id, name]) => <button key={id} aria-pressed={tab === id} onClick={() => switchTab(id)}>{name}</button>)}</div></header>
    <div className="material-summary"><button onClick={() => switchTab('paper')}><span>纸张</span><strong>{PAPER_PRESETS.find(x => x.id === s.paper3d)?.name}</strong></button><button onClick={() => switchTab('film')}><span>覆膜</span><strong>{FILM_PRESETS.find(x => x.id === s.film3d)?.name}</strong></button></div>
    <section className="material-category" aria-label={categories.find(x => x[0] === tab)[1] + '设置'}>
      <h3>{tab === 'paper' ? '选择表面纸张' : tab === 'film' ? '选择覆膜' : '选择局部工艺'}</h3>
      {tab === 'paper' && <><label className="field">表面纸张<select aria-label="表面纸张" value={paper} onChange={e => setPaper(e.target.value)}>{PAPER_PRESETS.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label><div className="paper-swatches">{PAPER_PRESETS.map(x => <button key={x.id} title={x.name} aria-label={x.name} aria-pressed={paper === x.id} onClick={() => setPaper(x.id)} style={{ background: x.color }} />)}</div><p className="muted">用于整个外表面。换纸会恢复该纸种的默认纸色与纸纹。</p></>}
      {tab === 'film' && <div className="material-choice-list">{FILM_PRESETS.map(x => <button key={x.id} aria-pressed={film === x.id} onClick={() => setFilm(x.id)}><strong>{x.name}</strong><span>{filmNotes[x.id]}</span></button>)}</div>}
      {tab === 'finish' && <><label className="field">目标图层<select aria-label="目标图层" value={selected ? layerDomId(selected.id) : ''} onChange={e => store.set({ sel: s.layers.find(x => layerDomId(x.id) === e.target.value)?.id ?? null })}>
        <option value="">请选择图层</option>{s.layers.map(x => <option key={layerDomId(x.id)} value={layerDomId(x.id)}>{layerLocation(geometry, x).label} · {layerNameOf(x)}{x.locked ? '（已锁定）' : ''}</option>)}</select></label>
        {selected && <FinishGroup s={s} layer={selected} choice={finish} />}
        {!s.layers.length && <div className="notice">先在图稿页添加文字、图形或图片。<button className="material-text-button" onClick={() => store.set({ view: 'design' })}>前往图稿</button></div>}
        <div className="finish-grid">{FINISHES.map(x => <button key={x.id} aria-pressed={finish === x.id} onClick={() => setFinish(x.id)}>{x.name}</button>)}</div><p className="muted">{FINISHES.find(x => x.id === finish)?.note}</p>
      </>}
      <MaterialDetails key={tab} onError={setMessage} s={s} category={tab} finish={finish} />
    </section>
    <div className="material-history"><div className="undo-row"><button className="button" disabled={!past} onClick={() => { store.undo(); setMessage('已撤销'); }}>撤销</button><button className="button" disabled={!future} onClick={() => { store.redo(); setMessage('已重做'); }}>重做</button></div></div>
    </div>
    <div className="material-apply">
      <button className="button primary full-width" onClick={apply} disabled={tab === 'finish' && (!selected || selected.locked || (selected.finishLink && finish==='none'))}>{tab==='finish'?'替换':'应用'}{tab === 'paper' ? '纸张' : tab === 'film' ? '覆膜' : '当前层工艺 · 其他层不变'}</button>
      <p role="status">{message}</p>
    </div>
    {libraryOpen && <LibraryDialog onClose={() => setLibraryOpen(false)} />}
  </aside>;
}
