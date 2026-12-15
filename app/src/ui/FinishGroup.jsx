import { layerDomId } from '../design/identity.js';
import React, { useState } from 'react';
import { layerNameOf } from '../design/layers.js';
import { embDirOf } from '../design/emboss.js';
import { FINISHES } from '../materials/catalog.js';
import { materialEditPatch } from '../materials/library.js';
import { store } from '../state/store.js';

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
  return <section className="finish-group" aria-label="原稿与关联工艺">
    <strong>{layerNameOf(source)} · 原稿与工艺</strong>
    <div className="control-actions">{[source,...linked].map(l =>
      <button key={layerDomId(l.id)} className="button" aria-pressed={l === layer} onClick={()=>select(l)}>
        {l===source?'原稿 · ':''}{FINISHES.find(f=>f.id===finishId(l,s))?.name || l.finish}{l.visible===false?'（已隐藏）':''}
      </button>)}</div>
    {layer.finishLink ? <>
      <p>{layer.finishLink.mode==='placement'?'独立遮罩跟随原稿的位置与尺寸。':'内容、位置与尺寸跟随原稿。'}解除后保留当前版，可独立编辑，删除原稿也会保留此版。</p>
      <div className="control-actions" key="linked">
        <button className="button" onClick={()=>store.set({sel:source.id,view:"design",uiCrop:false})}>编辑原稿</button>
        <button className="button" disabled={layer.locked} onClick={detach}>解除关联</button>
        <button className="button" disabled={layer.locked} onClick={remove}>移除此版</button>
      </div>
    </> : <>
      {linked.length>0 && <p>修改原稿会同步关联版，删除原稿会同时删除关联版。</p>}
      <div className="control-actions">
        {!choice && <select aria-label="要添加的工艺" value={extra} onChange={e=>setExtra(e.target.value)}>
          {FINISHES.filter(f=>f.id!=='none').map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
        </select>}
        {id!=='none' && <button className="button" disabled={layer.locked||existing} onClick={add}>{existing?'已有同类版':'添加一道 · '+craft?.name}</button>}
      </div>
    </>}
    {channel && channel!=='none' && <button className="button quiet" onClick={()=>store.set({fx:{...s.fx,[channel]:!shown}},{historyFx:true})}>
      {shown?'仅隐藏':'恢复'}{label}预览 · 不改分版</button>}
  </section>;
}
