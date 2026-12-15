import React from 'react';
import { store as defaultStore } from '../state/store.js';
import { Block, ToggleRow, selectSt } from './widgets.jsx';
import { DIELINE_MODES } from './workspaceConfig.js';
import { cartonDetailEditsActive } from '../dieline/featureParameters.js';

export function SheetDisplayPanel({ s, g, view, layout, children, editorStore = defaultStore }) {
  const store = editorStore;
  const design = view === 'design';
  const editOn = s.editMode && !design && !g.displayOnly && s.tpl !== 'rigid-rope-handle' && !cartonDetailEditsActive(s);
  const display = design ? [] : g.geometryKind === 'assembly-overview' ? [['labels', '部件名称与尺寸']] : g.geometryKind === 'projection' ? [['dims', '尺寸标注'], ['labels', '形面名称']] : g.displayOnly ? [['safe', '板位安全区'], ['dims', '尺寸标注'], ['labels', '板件名称']] : [['bleed', '出血带'], ['safe', '安全区'], ['dims', '尺寸标注'], ['labels', '面板名称']];
  return <Block><details className="inspector-disclosure"><summary>画布显示</summary>
    {(!g.displayOnly || layout) && <label className="control-field">刀线显示<select aria-label="刀线显示" style={selectSt} value={editOn ? 'all' : s.dielineDisplay || 'all'} disabled={editOn} onChange={e => store.set({ dielineDisplay: e.target.value })}>{DIELINE_MODES.map(([id, label]) => <option key={id} value={id}>{layout ? label.replace('裁切', '部件轮廓') : label}</option>)}</select></label>}
    {design ? <><ToggleRow label="面板名称" on={s.designShowLabels !== false} onClick={() => store.set({ designShowLabels: s.designShowLabels === false })} /><ToggleRow label="制造辅助区" on={s.showManufacturing !== false} onClick={() => store.set({ showManufacturing: s.showManufacturing === false })} /></> : display.map(([key, label]) => <ToggleRow key={key} label={label} on={s.show[key]} onClick={() => store.set({ show: { ...s.show, [key]: !s.show[key] } })} />)}
    {children}<p className="control-help">屏幕辅助不参与印刷。{editOn ? '编辑刀线时强制显示全部线，修改线型会改变刀模。' : '红实线表示裁切，绿虚线表示折叠。'}</p>
  </details></Block>;
}
