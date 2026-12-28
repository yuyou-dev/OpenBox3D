import {t, useLanguage} from './language.js';
import React from 'react';
import { store as defaultStore } from '../state/store.js';
import { Block, ToggleRow, selectSt } from './widgets.jsx';
import { DIELINE_MODES } from './workspaceConfig.js';
import { canEditLineTypes } from './lineEditing.js';

export function SheetDisplayPanel({ s, g, view, layout, children, editorStore = defaultStore }) {
  useLanguage();
  const modes = {all:layout ? 'Outlines and creases' : 'Cuts and creases', cut:layout ? 'Outlines only' : 'Cuts only', crease:'Creases only', none:'Hide dieline'};
  const store = editorStore;
  const design = view === 'design';
  const editOn = s.editMode && view === 'structure' && canEditLineTypes(s, g);
  const display = design ? [] : g.geometryKind === 'assembly-overview' ? [['labels', t('部件名称与尺寸','Part names and sizes')]] : g.geometryKind === 'projection' ? [['dims', t('尺寸标注','Dimensions')], ['labels', t('形面名称','Surface names')]] : g.displayOnly ? [['safe', t('板位安全区','Safe areas')], ['dims', t('尺寸标注','Dimensions')], ['labels', t('板件名称','Part names')]] : [['bleed', t('出血带','Bleed')], ['safe', t('安全区','Safe area')], ['dims', t('尺寸标注','Dimensions')], ['labels', t('面板名称','Panel names')]];
  return <Block><details className="inspector-disclosure"><summary>{t('画布显示','Canvas guides')}</summary>
    {(!g.displayOnly || layout) && <label className="control-field">{t('刀线显示','Dieline')}<select aria-label={t('刀线显示','Dieline')} style={selectSt} value={editOn ? 'all' : s.dielineDisplay || 'all'} disabled={editOn} onChange={e => store.set({ dielineDisplay: e.target.value })}>{DIELINE_MODES.map(([id, label]) => <option key={id} value={id}>{t(layout ? label.replace('裁切', '部件轮廓') : label, modes[id])}</option>)}</select></label>}
    {design ? <><ToggleRow label={t('面板名称','Panel names')} on={s.designShowLabels !== false} onClick={() => store.set({ designShowLabels: s.designShowLabels === false })} /><ToggleRow label={t('制造辅助区','Production guides')} on={s.showManufacturing !== false} onClick={() => store.set({ showManufacturing: s.showManufacturing === false })} /></> : display.map(([key, label]) => <ToggleRow key={key} label={label} on={s.show[key]} onClick={() => store.set({ show: { ...s.show, [key]: !s.show[key] } })} />)}
    {children}<p className="control-help">{t('屏幕辅助不参与印刷。','Guides do not print. ')}{g.productionView==='paper'?'红框为毛坯，蓝线仅供定位，斜线为合盖遮挡。':editOn ? t('编辑刀线时强制显示全部线，修改线型会改变刀模。','All lines are visible during editing. Changing a line type alters the die.') : t('红实线表示裁切，绿虚线表示折叠。','Solid red marks cuts. Dashed green marks folds.')}</p>
  </details></Block>;
}
