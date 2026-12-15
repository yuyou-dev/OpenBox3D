import { layerDomId } from '../design/identity.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { IconChevronDown, IconChevronRight, IconEye, IconEyeOff, IconLock, IconLockOpen, IconSearch, IconArrowBackUp, IconArrowForwardUp, IconTypography, IconPhoto, IconSquare, IconFocus2, IconAlertCircle } from '@tabler/icons-react';
import { layerNavigation } from '../design/layerNavigation.js';
import { layerNameOf, FIN, warnsOf } from '../design/layers.js';
import { embDirOf } from '../design/emboss.js';
import { runtimeAssetUrl } from '../assets/assets.js';
import { store } from '../state/store.js';
import {t, faceLabel, finishLabel} from './language.js';

export const layerFaceLabel = label => label.split(' · ').map(faceLabel).join(' · ');

// Localize only generated names. Never interpret user text or a saved layer name as a UI label.
export function displayLayerName(layer) {
  const name = layerNameOf(layer);
  if (typeof layer.name === 'string' && layer.name.trim()) return name;
  if (layer.kind === 'text' && layer.finishLink) return t(name, (layer.content || '(empty)') + ' · Linked');
  if (layer.kind === 'shape') return t(name, name.replace('图形·', 'Shape · '));
  if (layer.kind === 'image') return t(name, name.replace('图片·', 'Image · '));
  if (layer.kind === 'layout' && !layer.layout?.source?.title) return t(name, 'Layout');
  return layer.content ? name : t(name, '(empty)');
}

export function LayerNavigator({ s, g, overview, creaseSegs, onAddText, onAddImage, onAddShape, onLocate }) {
  const [query, setQuery] = useState(''), [mode, setMode] = useState('faces');
  const [closed, setClosed] = useState(new Set()), [openFaces, setOpenFaces] = useState(() => new Set(g.panels.filter(p => p.role === 'hero').map(p => p.panelId)));
  const data = useMemo(() => layerNavigation(g, s.layers, overview, query), [g, s.layers, overview, query]);
  const allRows = useMemo(() => layerNavigation(g, s.layers, overview).rows, [g, s.layers, overview]);
  const listRef = useRef(null);
  const [past, future] = store.histDepth();
  useEffect(() => {
    const row = layerNavigation(g, s.layers, overview).rows.find(r => r.layer.id === s.sel);
    if (!row) return;
    if (query && !data.rows.some(r => r.layer.id === s.sel)) setQuery('');
    setClosed(old => { const next = new Set(old); next.delete(row.location.part || row.location.key); return next; });
    setOpenFaces(old => new Set([...old, row.location.key]));
    const raf = requestAnimationFrame(() => {
      const el = listRef.current?.querySelector('.layer-row.is-selected');
      el?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(raf);
  }, [s.sel, s.layers.find(l => l.id === s.sel)?.panelId, mode]);
  const toggle = (setter, id) => setter(old => { const next = new Set(old); next.has(id) ? next.delete(id) : next.add(id); return next; });
  const change = (id, patch) => {
    store.historyBoundary();
    store.set(st => ({ layers: st.layers.map(l => l.id === id ? { ...l, ...patch } : l) }));
    store.historyBoundary();
  };
  function groupActions(rows, label) {
    const visible = rows.length > 0 && rows.every(r => r.layer.visible !== false);
    const locked = rows.length > 0 && rows.every(r => r.layer.locked);
    const apply = patch => {
      const ids = new Set(rows.map(r => r.layer.id));
      store.historyBoundary();
      store.set(st => ({ layers: st.layers.map(l => ids.has(l.id) ? { ...l, ...patch } : l) }));
      store.historyBoundary();
    };
    const visibility = t(`${visible ? '隐藏' : '显示'} ${label}的全部图层`, `${visible ? 'Hide' : 'Show'} all layers in ${layerFaceLabel(label)}`);
    const locking = t(`${locked ? '解锁' : '锁定'} ${label}的全部图层`, `${locked ? 'Unlock' : 'Lock'} all layers in ${layerFaceLabel(label)}`);
    return <div className="control-actions layer-group-actions">
      <button className="icon-button" disabled={!rows.length} aria-label={visibility} title={visibility} onClick={() => apply({ visible: !visible })}>{visible ? <IconEye size={15} /> : <IconEyeOff size={15} />}</button>
      <button className="icon-button" disabled={!rows.length} aria-label={locking} title={locking} onClick={() => apply({ locked: !locked })}>{locked ? <IconLock size={15} /> : <IconLockOpen size={15} />}</button>
    </div>;
  }
  function row({ layer: l, location }) {
    const visible = l.visible !== false;
    const name = layerNameOf(l), warn = warnsOf(l, creaseSegs, g.sbb).length > 0;
    const showText = l.kind === 'text' && l.content && name !== l.content && name !== `${l.content} · 关联版`;
    const displayName = displayLayerName(l);
    const panel = layerFaceLabel(location.label);
    const finish = l.finish === 'emboss' ? `击${embDirOf(l, s.embDir) === 'up' ? '凸' : '凹'}` : FIN[l.finish];
    const Kind = l.kind === 'text' ? IconTypography : l.kind === 'image' ? IconPhoto : IconSquare;
    return <div key={layerDomId(l.id)} data-layer-id={layerDomId(l.id)} className={`layer-row${s.sel === l.id ? ' is-selected' : ''}${!visible ? ' is-hidden' : ''}`}>
      <button className="layer-select" aria-pressed={s.sel === l.id} title={`${displayName} · ${panel}${location.inferred ? t('（按位置推定）',' (inferred)') : ''}`}
        aria-label={t(undefined, [displayName, showText && l.content, l.kind === 'text' && 'Text', panel, finishLabel(finish), warn && 'Artwork warning'].filter(Boolean).join(' · '))} onClick={() => store.set({ sel: l.id })} onDoubleClick={() => onLocate({ layerId: l.id })}>
        <span className="layer-thumbnail">{l.kind === 'image' && l.imgSrc ? <img src={runtimeAssetUrl(l.imgSrc)} alt="" loading="lazy" /> : l.kind === 'shape' ? <IconSquare size={19} fill={l.color} color={l.color} /> : <Kind size={19} />}</span>
        <span className="layer-copy"><span data-layer-name={name}>{displayName}</span>{showText && <small title={l.content}>{t('文字','Text')} · {l.content}</small>}{mode === 'order' && <small>{panel}</small>}</span>
        {location.inferred && <span className="layer-hint" title={t('旧图层：按位置推定盒面','Legacy layer. Panel inferred from position.')}>{t('推定','Inferred')}</span>}
        {l.finish !== 'none' && l.finish && <span className="layer-finish">{finishLabel(finish)}</span>}
        {warn && <IconAlertCircle size={13} className="error" aria-label={t('图稿警示','Artwork warning')} />}
      </button>
      <button className="icon-button" aria-label={`${visible ? t('隐藏','Hide') : t('显示','Show')} ${displayName}`} title={visible ? t('隐藏图层','Hide layer') : t('显示图层','Show layer')} onClick={() => change(l.id, { visible: !visible })}>{visible ? <IconEye size={16} /> : <IconEyeOff size={16} />}</button>
      <button className="icon-button" aria-label={`${l.locked ? t('解锁','Unlock') : t('锁定','Lock')} ${displayName}`} title={l.locked ? t('解锁图层','Unlock layer') : t('锁定图层','Lock layer')} onClick={() => change(l.id, { locked: !l.locked })}>{l.locked ? <IconLock size={16} /> : <IconLockOpen size={16} />}</button>
    </div>;
  }
  function section(key, name, rows) {
    if (!rows.length) return null;
    const open = !closed.has(key) || !!query;
    return <section className="layer-part" key={key}><div className="layer-part-heading"><button className="layer-group-toggle" aria-expanded={open} onClick={() => toggle(setClosed, key)}>{open ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}<strong>{name}</strong><span>{rows.length}</span></button>{groupActions(allRows.filter(r => r.location.key === key), name)}</div>{open && rows.map(row)}</section>;
  }
  return <div className="layer-navigator">
    <div className="layer-tools">
      <div className="inspector-titlebar"><h2>{t('图层','Layers')} <span className="muted">{s.layers.length}</span></h2><div className="control-actions"><button className="icon-button" aria-label={t('撤销','Undo')} title={t('撤销（⌘Z）','Undo (⌘Z)')} disabled={!past} onClick={() => store.undo()}><IconArrowBackUp size={18} /></button><button className="icon-button" aria-label={t('重做','Redo')} title={t('重做（⌘⇧Z）','Redo (⌘⇧Z)')} disabled={!future} onClick={() => store.redo()}><IconArrowForwardUp size={18} /></button></div></div>
      <label className="layer-search"><IconSearch size={16} /><input aria-label={t('搜索图层或盒面','Search layers or panels')} placeholder={t('搜索图层或盒面','Search layers or panels')} value={query} onChange={e => setQuery(e.target.value)} type="search" /></label>
      <div className="layer-add">
        <button className="button" aria-label={t(undefined,'Add text')} onClick={onAddText}><IconTypography size={15} />{t('文字','Text')}</button>
        <button className="button" aria-label={t(undefined,'Add image')} onClick={onAddImage}><IconPhoto size={15} />{t('图片','Image')}</button>
        <button className="button" aria-label={t(undefined,'Add shape')} onClick={onAddShape}><IconSquare size={15} />{t('色块','Shape')}</button>
      </div>
      <div className="segmented" aria-label={t('图层浏览方式','Layer grouping')}><button aria-pressed={mode === 'faces'} onClick={() => setMode('faces')}>{t('按盒面','By panel')}</button><button aria-pressed={mode === 'order'} onClick={() => setMode('order')}>{t('全部顺序','Stack order')}</button></div>
    </div>
    <div ref={listRef} className="layer-list" aria-label={t('图层列表','Layers')}>
      {!s.layers.length && <p className="layer-empty">{t('还没有图层。添加文字、图片或色块开始设计。','Add text, an image or a shape to start designing.')}</p>}
      {query && !data.rows.length && <p className="layer-empty" role="status">{t('没有匹配的图层。','No matching layers. ')}<button className="material-text-button" onClick={() => setQuery('')}>{t('清除搜索','Clear search')}</button></p>}
      {mode === 'order' ? data.rows.map(row) : <>
        {section('sheet', faceLabel('整张展开图'), data.sheet)}
        {data.groups.map(part => {
          const open = !closed.has(part.name) || !!query;
          return <section key={part.name} className="layer-part"><div className="layer-part-heading"><button className="layer-group-toggle" aria-expanded={open} onClick={() => toggle(setClosed, part.name)}>{open ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}<strong>{faceLabel(part.name)}</strong><span>{part.count}</span></button>{groupActions(allRows.filter(r => r.location.part === part.name), part.name)}</div>
            {open && part.faces.map(face => {
              const locateLabel = t('定位 ', 'Locate ') + layerFaceLabel(face.label);
              const expanded = openFaces.has(face.id) || !!query;
              return <div className="layer-face" key={face.id}><div className="layer-face-heading"><button className="layer-group-toggle" aria-expanded={expanded} onClick={() => toggle(setOpenFaces, face.id)}>{expanded ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}<span>{layerFaceLabel(face.name)}</span><small>{face.count}</small></button>{groupActions(allRows.filter(r => r.location.key === face.id), face.label)}<button className="icon-button" title={locateLabel} aria-label={locateLabel} onClick={() => onLocate({ panelId: face.id })}><IconFocus2 size={15} /></button></div>{expanded && (face.rows.length ? face.rows.map(row) : <p className="layer-empty">{t('此盒面暂无图层','No layers on this panel')}</p>)}</div>;
            })}
          </section>;
        })}
        {section('unbound', t('未绑定 · 请检查','Unassigned · Check placement'), data.unbound)}
      </>}
    </div>
    <div className="layer-list-footer">{mode === 'faces' ? t('按面浏览，不改变图层叠放顺序','Grouping by panel keeps the stack order.') : t('从上到下显示前景至背景图层','Layers run from front to back.')}<br />{t('双击图层定位 · 显隐与锁定独立操作','Double-click to locate a layer. Visibility and lock are independent.')}</div>
  </div>;
}
