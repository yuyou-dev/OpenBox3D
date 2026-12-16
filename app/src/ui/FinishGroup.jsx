import { layerDomId } from '../design/identity.js';
import React, { useState } from 'react';
import { layerNameOf } from '../design/layers.js';
import { embDirOf } from '../design/emboss.js';
import { FINISHES } from '../materials/catalog.js';
import { materialEditPatch } from '../materials/library.js';
import { store } from '../state/store.js';
import { selectSt } from './widgets.jsx';
import {t, finishLabel} from './language.js';

export function finishId(layer, s) {
  return layer.finish === 'emboss' ? 'emboss-' + embDirOf(layer, s.embDir) : layer.finish || 'none';
}

export function FinishGroup({ s, layer, choice }) {
  const [extra, setExtra] = useState('emboss-up');
  const source = layer.finishLink ? s.layers.find(l => l.id === layer.finishLink.sourceLayerId) : layer;
  if (!source) return null;
  const linked = s.layers.filter(l => l.finishLink?.sourceLayerId === source.id);
  const id = choice || extra, craft = FINISHES.find(f => f.id === id);
  const category = craft?.finish || id;
  const existing = [source, ...linked].some(l => l.finish === category);
  const select = l => store.set({ sel: l.id, uiCrop: false });
  const followsArtwork = layer.finishLink?.mode === 'artwork';
  const grayHeight = layer.finish === 'emboss' && (layer.finishMaterial?.parameters?.embHeightSource3d ?? s.embHeightSource3d) === 'luminance';
  const hasCoverage = (layer.finish ?? 'none') !== 'none' || layer.maskMode || linked.some(l => l.finishLink.mode === 'artwork');
  function changeCoverage(maskMode) {
    const next = { ...layer, maskMode };
    if (!maskMode) delete next.maskMode;
    store.set({ layers: s.layers.map(l => l === layer ? next : l) }, { historyFx: true });
  }
  function add() {
    try {
      const patch = materialEditPatch(s, { category, mode: 'overlay', direction: craft.embDir,
        target: { scope: 'layers', layerIds: [source.id] } });
      const added = patch.layers.at(-1);
      store.set({ ...patch, sel: added.id, uiCrop:false }, { historyFx:true, historyMaterial:true });
    } catch (e) { store.set({editError:e.message}); }
  }
  function detach() {
    const { finishLink, ...independent } = layer;
    store.set({layers: s.layers.map(l => l === layer ? independent : l)}, {historyFx:true});
  }
  function remove() {
    store.set({layers:s.layers.filter(l => l !== layer), sel:source.id, uiCrop:false}, {historyFx:true});
  }
  const channel = {silver:'foil',uv:'suv',emboss:'emb'}[layer.finish] || layer.finish;
  const label = {foil:'金银箔',emb:'击凸与击凹'}[channel] || FINISHES.find(f => f.id === finishId(layer,s))?.name;
  const shown = s.fx[channel] !== false;
  return <section className="finish-group" aria-label={t('原稿与关联工艺','Artwork and linked finishes')}>
    <strong>{layerNameOf(source)} · {t('原稿与工艺','Artwork and finishes')}</strong>
    <div className="control-actions">{[source,...linked].map(l =>
      <button key={layerDomId(l.id)} className="button" aria-pressed={l === layer} onClick={()=>select(l)}>
        {l===source?t('原稿 · ','Source · '):''}{finishLabel(FINISHES.find(f=>f.id===finishId(l,s))?.name || l.finish)}{l.visible===false?t('（已隐藏）',' (hidden)'):''}
      </button>)}</div>
    {layer.kind === 'image' && hasCoverage && <>
      <label>{t('工艺覆盖','Finish coverage')}
        <select aria-label={t('工艺覆盖','Finish coverage')} style={selectSt} value={layer.maskMode ?? ''}
          disabled={layer.locked || followsArtwork || grayHeight} onChange={e => changeCoverage(e.target.value)}>
          <option value="">{t('跟随旧默认','Legacy default')}</option>
          <option value="alpha">{t('透明度','Alpha')}</option>
          <option value="luminance-alpha">{t('亮度 × 透明度','Luminance × alpha')}</option>
          <option value="inverse-luminance-alpha">{t('反亮度 × 透明度','Inverse luminance × alpha')}</option>
        </select>
      </label>
      {grayHeight ? <p>{t('灰度高度的覆盖由压纹材质控制。','The relief material controls coverage for grayscale height.')}</p>
        : followsArtwork && <p>{t('选择“编辑原稿”修改工艺覆盖。','Choose “Edit source” to change finish coverage.')}</p>}
    </>}
    {layer.finishLink ? <>
      <p>{layer.finishLink.mode==='placement'
        ? t('独立遮罩跟随原稿的位置与尺寸。','This mask follows the position and size of the source artwork. ')
        : t('内容、位置与尺寸跟随原稿。','This finish follows the content, position and size of the source artwork. ')}
        {t('解除后保留当前版，可独立编辑，删除原稿也会保留此版。','Unlink it to edit it separately and keep it if you delete the source.')}</p>
      <div className="control-actions" key="linked">
        <button className="button" onClick={()=>store.set({sel:source.id,view:"design",uiCrop:false})}>{t('编辑原稿','Edit source')}</button>
        <button className="button" disabled={layer.locked} onClick={detach}>{t('解除关联','Unlink')}</button>
        <button className="button" disabled={layer.locked} onClick={remove}>{t('移除此版','Remove finish')}</button>
      </div>
    </> : <>
      {linked.length>0 && <p>{t('修改原稿会同步关联版，删除原稿会同时删除关联版。','Edits to the source update all linked finishes. Deleting the source also deletes them.')}</p>}
      <div className="control-actions">
        {!choice && <select aria-label={t('要添加的工艺','Finish to add')} value={extra} onChange={e=>setExtra(e.target.value)}>
          {FINISHES.filter(f=>f.id!=='none').map(f=><option key={f.id} value={f.id}>{finishLabel(f.name)}</option>)}
        </select>}
        {id!=='none' && <button className="button" disabled={layer.locked||existing} onClick={add}>{existing?t('已有同类版','Already added'):t('添加一道 · ','Add · ')+finishLabel(craft?.name)}</button>}
      </div>
    </>}
    {channel && channel!=='none' && <button className="button quiet" onClick={()=>store.set({fx:{...s.fx,[channel]:!shown}},{historyFx:true})}>
      {t(`${shown?'仅隐藏':'恢复'}${label}预览 · 不改分版`,`${shown?'Hide':'Show'} ${finishLabel(label)} preview · Plates unchanged`)}</button>}
  </section>;
}
