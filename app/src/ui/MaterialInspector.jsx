import {t, finishLabel, faceLabel} from './language.js';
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

const surfaceNames = {
  '铜版纸（光铜）':'Gloss coated', 哑粉纸:'Matte coated', 白卡纸:'White card', 灰底白板纸:'Gray-back board',
  白底白板纸:'White-back board', '胶版纸 / 道林':'Offset', '象牙卡（米白）':'Ivory', 超感纸:'High-touch',
  艺术棉纸:'Cotton', 自然牛皮卡:'Kraft', 白牛皮纸:'White kraft', 黑卡纸:'Black card', '彩色卡纸（可调色）':'Tinted card',
  银卡纸:'Silver board', 金卡纸:'Gold board', 镭射卡纸:'Holographic board', '珠光纸（星彩）':'Pearlescent',
  触感纸:'Soft touch', 莱妮纹纸:'Linen', '刚古纸（水纹）':'Laid', 皮纹纸:'Leather grain', '硫酸纸（牛油纸）':'Vellum',
  涂布白卡:'Coated card', '铜版 / 粉纸':'Coated paper', 珠光白卡:'Pearl board', 银卡:'Silver card',
  无膜:'No film', 亮膜:'Gloss', 哑膜:'Matte', 触感膜:'Soft touch', 防刮哑膜:'Scuff-resistant matte', 镭射膜:'Holographic'
};
const surfaceLabel = name => t(name, surfaceNames[name] || name);
const categoryNames = {paper:'Paper', film:'Film', finish:'Finish'};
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
  return <details className="material-details"><summary>{t('参数与作用范围','Advanced settings · 中文')}</summary>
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
      if (store.get()===s) return setMessage(t('已是当前设置，未修改','Already applied'));
      if (store.get().editError) return setMessage(store.get().editError);
      setMessage(t(tab === 'finish' ? `已为「${layerNameOf(selected)}」应用${FINISHES.find(x => x.id === finish).name}` : `已应用${tab === 'paper' ? '纸张' : '覆膜'}`, tab === 'finish' ? `Updated finish · ${layerNameOf(selected)}` : tab === 'paper' ? 'Paper applied' : 'Film applied'));
    } catch (e) { setMessage(e.message); }
  }
  return <aside className="material-inspector workspace-inspector" aria-label={t('材质与工艺','Materials and finishes')}>
    <div className="material-scroll">
    <header className="material-heading"><div className="inspector-titlebar"><h2>{t('材质与工艺','Materials')}</h2><button className="button quiet" onClick={() => setLibraryOpen(true)}><IconLibrary size={16} />{t('材质库','Library')}</button></div><div className="segmented material-tabs" aria-label={t('材质分类','Material categories')}>{categories.map(([id, name]) => <button key={id} aria-pressed={tab === id} onClick={() => switchTab(id)}>{t(name,categoryNames[id])}</button>)}</div></header>
    <div className="material-summary"><button onClick={() => switchTab('paper')}><span>{t('纸张','Paper')}</span><strong>{surfaceLabel(PAPER_PRESETS.find(x => x.id === s.paper3d)?.name)}</strong></button><button onClick={() => switchTab('film')}><span>{t('覆膜','Film')}</span><strong>{surfaceLabel(FILM_PRESETS.find(x => x.id === s.film3d)?.name)}</strong></button></div>
    <section className="material-category" aria-label={t(categories.find(x => x[0] === tab)[1] + '设置',categoryNames[tab] + ' settings')}>
      <h3>{tab === 'paper' ? t('选择表面纸张','Choose a paper') : tab === 'film' ? t('选择覆膜','Choose a film') : t('选择局部工艺','Choose a finish')}</h3>
      {tab === 'paper' && <><label className="field">{t('表面纸张','Surface paper')}<select aria-label={t('表面纸张','Surface paper')} value={paper} onChange={e => setPaper(e.target.value)}>{PAPER_PRESETS.map(x => <option key={x.id} value={x.id}>{surfaceLabel(x.name)}</option>)}</select></label><div className="paper-swatches">{PAPER_PRESETS.map(x => <button key={x.id} title={surfaceLabel(x.name)} aria-label={surfaceLabel(x.name)} aria-pressed={paper === x.id} onClick={() => setPaper(x.id)} style={{ background: x.color }} />)}</div><p className="muted">{t('用于整个外表面。换纸会恢复该纸种的默认纸色与纸纹。','Changes the entire outside and resets color and texture to paper defaults.')}</p></>}
      {tab === 'film' && <div className="material-choice-list">{FILM_PRESETS.map(x => <button key={x.id} aria-pressed={film === x.id} onClick={() => setFilm(x.id)}><strong>{surfaceLabel(x.name)}</strong><span>{t(filmNotes[x.id],{none:'Keep the paper texture',matte:'Diffuse reflections',gloss:'Crisp reflections',soft:'Soft-touch appearance'}[x.id])}</span></button>)}</div>}
      {tab === 'finish' && <><label className="field">{t('目标图层','Target layer')}<select aria-label={t('目标图层','Target layer')} value={selected ? layerDomId(selected.id) : ''} onChange={e => store.set({ sel: s.layers.find(x => layerDomId(x.id) === e.target.value)?.id ?? null })}>
        <option value="">{t('请选择图层','Select a layer')}</option>{s.layers.map(x => <option key={layerDomId(x.id)} value={layerDomId(x.id)}>{faceLabel(layerLocation(geometry, x).label)} · {layerNameOf(x)}{x.locked ? t('（已锁定）',' (locked)') : ''}</option>)}</select></label>
        {selected && <FinishGroup s={s} layer={selected} choice={finish} />}
        {!s.layers.length && <div className="notice">{t('先在图稿页添加文字、图形或图片。','Add text, shapes or images in Artwork first.')}<button className="material-text-button" onClick={() => store.set({ view: 'design' })}>{t('前往图稿','Open Artwork')}</button></div>}
        <div className="finish-grid">{FINISHES.map(x => <button key={x.id} aria-pressed={finish === x.id} onClick={() => setFinish(x.id)}>{finishLabel(x.name)}</button>)}</div><p className="muted">{FINISHES.find(x => x.id === finish)?.note}</p>
      </>}
      <MaterialDetails key={tab} onError={setMessage} s={s} category={tab} finish={finish} />
    </section>
    <div className="material-history"><div className="undo-row"><button className="button" disabled={!past} onClick={() => { store.undo(); setMessage(t('已撤销','Undone')); }}>{t('撤销','Undo')}</button><button className="button" disabled={!future} onClick={() => { store.redo(); setMessage(t('已重做','Redone')); }}>{t('重做','Redo')}</button></div></div>
    </div>
    <div className="material-apply">
      <button className="button primary full-width" onClick={apply} disabled={tab === 'finish' && (!selected || selected.locked || (selected.finishLink && finish==='none'))}>{t(tab==='finish'?'替换':'应用','')}{tab === 'paper' ? t('纸张','Apply paper') : tab === 'film' ? t('覆膜','Apply film') : t('当前层工艺 · 其他层不变','Replace finish on this layer')}</button>
      <p role="status">{message}</p>
    </div>
    {libraryOpen && <LibraryDialog onClose={() => setLibraryOpen(false)} />}
  </aside>;
}
