import { layerDomId } from '../design/identity.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { IconChevronDown, IconChevronRight, IconEye, IconEyeOff, IconLock, IconLockOpen, IconSearch, IconArrowBackUp, IconArrowForwardUp, IconTypography, IconPhoto, IconSquare, IconFocus2, IconAlertCircle } from '@tabler/icons-react';
import { layerNavigation } from '../design/layerNavigation.js';
import { layerNameOf, FIN, warnsOf } from '../design/layers.js';
import { embDirOf } from '../design/emboss.js';
import { runtimeAssetUrl } from '../assets/assets.js';
import { store } from '../state/store.js';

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
    return <div className="control-actions layer-group-actions"><button className="icon-button" disabled={!rows.length} aria-label={`${visible ? '隐藏' : '显示'} ${label}的全部图层`} title={`${visible ? '隐藏' : '显示'} ${label}的全部图层`} onClick={() => apply({ visible: !visible })}>{visible ? <IconEye size={15} /> : <IconEyeOff size={15} />}</button><button className="icon-button" disabled={!rows.length} aria-label={`${locked ? '解锁' : '锁定'} ${label}的全部图层`} title={`${locked ? '解锁' : '锁定'} ${label}的全部图层`} onClick={() => apply({ locked: !locked })}>{locked ? <IconLock size={15} /> : <IconLockOpen size={15} />}</button></div>;
  }
  function row({ layer: l, location }) {
    const visible = l.visible !== false;
    const name = layerNameOf(l), warn = warnsOf(l, creaseSegs, g.sbb).length > 0;
    const showText = l.kind === 'text' && l.content && name !== l.content && name !== `${l.content} · 关联版`;
    const Kind = l.kind === 'text' ? IconTypography : l.kind === 'image' ? IconPhoto : IconSquare;
    return <div key={layerDomId(l.id)} data-layer-id={layerDomId(l.id)} className={`layer-row${s.sel === l.id ? ' is-selected' : ''}${!visible ? ' is-hidden' : ''}`}>
      <button className="layer-select" aria-pressed={s.sel === l.id} title={`${name} · ${location.label}${location.inferred ? '（按位置推定）' : ''}`} onClick={() => store.set({ sel: l.id })} onDoubleClick={() => onLocate({ layerId: l.id })}>
        <span className="layer-thumbnail">{l.kind === 'image' && l.imgSrc ? <img src={runtimeAssetUrl(l.imgSrc)} alt="" loading="lazy" /> : l.kind === 'shape' ? <IconSquare size={19} fill={l.color} color={l.color} /> : <Kind size={19} />}</span>
        <span className="layer-copy"><span data-layer-name={name}>{name}</span>{showText && <small title={l.content}>文字 · {l.content}</small>}{mode === 'order' && <small>{location.label}</small>}</span>
        {location.inferred && <span className="layer-hint" title="旧图层：按位置推定盒面">推定</span>}
        {l.finish !== 'none' && l.finish && <span className="layer-finish">{l.finish === 'emboss' ? `击${embDirOf(l, s.embDir) === 'up' ? '凸' : '凹'}` : FIN[l.finish]}</span>}
        {warn && <IconAlertCircle size={13} className="error" aria-label="图稿警示" />}
      </button>
      <button className="icon-button" aria-label={`${visible ? '隐藏' : '显示'} ${name}`} title={visible ? '隐藏图层' : '显示图层'} onClick={() => change(l.id, { visible: !visible })}>{visible ? <IconEye size={16} /> : <IconEyeOff size={16} />}</button>
      <button className="icon-button" aria-label={`${l.locked ? '解锁' : '锁定'} ${name}`} title={l.locked ? '解锁图层' : '锁定图层'} onClick={() => change(l.id, { locked: !l.locked })}>{l.locked ? <IconLock size={16} /> : <IconLockOpen size={16} />}</button>
    </div>;
  }
  function section(key, name, rows) {
    if (!rows.length) return null;
    const open = !closed.has(key) || !!query;
    return <section className="layer-part" key={key}><div className="layer-part-heading"><button className="layer-group-toggle" aria-expanded={open} onClick={() => toggle(setClosed, key)}>{open ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}<strong>{name}</strong><span>{rows.length}</span></button>{groupActions(allRows.filter(r => r.location.key === key), name)}</div>{open && rows.map(row)}</section>;
  }
  return <div className="layer-navigator">
    <div className="layer-tools">
      <div className="inspector-titlebar"><h2>图层 <span className="muted">{s.layers.length}</span></h2><div className="control-actions"><button className="icon-button" aria-label="撤销" title="撤销（⌘Z）" disabled={!past} onClick={() => store.undo()}><IconArrowBackUp size={18} /></button><button className="icon-button" aria-label="重做" title="重做（⌘⇧Z）" disabled={!future} onClick={() => store.redo()}><IconArrowForwardUp size={18} /></button></div></div>
      <label className="layer-search"><IconSearch size={16} /><input aria-label="搜索图层或盒面" placeholder="搜索图层或盒面" value={query} onChange={e => setQuery(e.target.value)} type="search" /></label>
      <div className="layer-add"><button className="button" onClick={onAddText}><IconTypography size={15} />文字</button><button className="button" onClick={onAddImage}><IconPhoto size={15} />图片</button><button className="button" onClick={onAddShape}><IconSquare size={15} />色块</button></div>
      <div className="segmented" aria-label="图层浏览方式"><button aria-pressed={mode === 'faces'} onClick={() => setMode('faces')}>按盒面</button><button aria-pressed={mode === 'order'} onClick={() => setMode('order')}>全部顺序</button></div>
    </div>
    <div ref={listRef} className="layer-list" aria-label="图层列表">
      {!s.layers.length && <p className="layer-empty">还没有图层。添加文字、图片或色块开始设计。</p>}
      {query && !data.rows.length && <p className="layer-empty" role="status">没有匹配的图层。<button className="material-text-button" onClick={() => setQuery('')}>清除搜索</button></p>}
      {mode === 'order' ? data.rows.map(row) : <>
        {section('sheet', '整张展开图', data.sheet)}
        {data.groups.map(part => {
          const open = !closed.has(part.name) || !!query;
          return <section key={part.name} className="layer-part"><div className="layer-part-heading"><button className="layer-group-toggle" aria-expanded={open} onClick={() => toggle(setClosed, part.name)}>{open ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}<strong>{part.name}</strong><span>{part.count}</span></button>{groupActions(allRows.filter(r => r.location.part === part.name), part.name)}</div>
            {open && part.faces.map(face => {
              const expanded = openFaces.has(face.id) || !!query;
              return <div className="layer-face" key={face.id}><div className="layer-face-heading"><button className="layer-group-toggle" aria-expanded={expanded} onClick={() => toggle(setOpenFaces, face.id)}>{expanded ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}<span>{face.name}</span><small>{face.count}</small></button>{groupActions(allRows.filter(r => r.location.key === face.id), face.label)}<button className="icon-button" title={`定位 ${face.label}`} aria-label={`定位 ${face.label}`} onClick={() => onLocate({ panelId: face.id })}><IconFocus2 size={15} /></button></div>{expanded && (face.rows.length ? face.rows.map(row) : <p className="layer-empty">此盒面暂无图层</p>)}</div>;
            })}
          </section>;
        })}
        {section('unbound', '未绑定 · 请检查', data.unbound)}
      </>}
    </div>
    <div className="layer-list-footer">{mode === 'faces' ? '按面浏览，不改变图层叠放顺序' : '从上到下显示前景至背景图层'}<br />双击图层定位 · 显隐与锁定独立操作</div>
  </div>;
}
