import {addRigidProof} from '../design/rigidProof.js';
import {PaperCopyButton,PaperTools} from './RigidPaper.jsx';
import {paperTargets,paperTargetBox,addToPaper,alignOnPaper} from '../design/rigidPaper.js';
import {rigidManufacturingView} from '../dieline/rigidProduction.js';
import {loadLayerFonts} from '../design/layerFonts.js';
import {Dialog} from './Dialog.jsx';
import {imageResolution,dpiLabel} from '../export/imageResolution.js';
import { FinishGroup } from './FinishGroup.jsx';
import {useArtworkWarnings} from './useArtworkWarnings.js';
import {useDeliveryBatch} from './useDeliveryBatch.js';
import {exportLayoutSVG} from '../layout/workspace.js';
import { LayerNavigator, layerFaceLabel, displayLayerName } from './LayerNavigator.jsx';
import {t, finishLabel} from './language.js';
import { layerLocation } from '../design/layerNavigation.js';
import { IconFocus2, IconAlignLeft, IconAlignCenter, IconAlignRight, IconAlignBoxTopCenter, IconAlignBoxCenterMiddle, IconAlignBoxBottomCenter } from '@tabler/icons-react';
import { allocateLayerIds } from '../design/identity.js';
import { SheetDisplayPanel } from './SheetDisplayPanel.jsx';
import { finishPatch, finishEffects } from '../materials/catalog.js';
import { supportsAiArtwork } from '../design/scope.js';
// 设计视图：图层列表 + 分层画布 + 属性面板（内容/变换/对齐/排版/尺寸/工艺/排列/警示）
import React, { useEffect, useMemo, useState } from 'react';
import { store, useStore } from '../state/store.js';
import { geomOf, creaseSegsOf } from '../dieline/geom.js';
import { heroPanelOf } from '../dieline/hero.js';
import { warnsOf, dpiDetailsOf, duplicateLayerPatch } from '../design/layers.js';
import { bboxOfPts, containerOfLayer } from '../design/containers.js';
import { embDirOf } from '../design/emboss.js';
import { uploadImage, dropImages } from '../design/images.js';
import { SheetCanvas } from './SheetCanvas.jsx';
import { AiPanel } from './AiPanel.jsx';
import { SemanticCraftPanel } from './SemanticCraftPanel.jsx';
import { ST, Block, NumberInput, inputSt, selectSt, btnSt } from './widgets.jsx';
import { DEMO_MODE } from '../config/runtime.js';
import { designOverviewOf, rotateVector, visualBoundsOf } from '../design/overview.js';
import { viewContractOf, viewContractLimitationsOf } from '../catalog/viewContracts.js';
import {manufacturingConnectionsOf} from '../manufacturing/connections.js';
import {manufacturingZonesOf} from '../manufacturing/overlays.js';

function AddText({add,close}) {
  const [content,setContent] = useState('');
  const submit = e => {
    e.preventDefault();
    if (!content.trim()) return;
    add((id,hp)=>({id,kind:'text',x:hp.cx,y:hp.cy,content,font:'Noto Sans SC',size:6,weight:400,color:'#211d18',finish:'none',visible:true}));
    close();
  };
  return <Dialog title={t('添加文字','Add text')} onClose={close}>
    <form onSubmit={submit}>
      <label className="field">{t('文字内容','Text content')}<input data-focus placeholder={t('输入实际印在盒面上的文字','Type the text to print on the box')} value={content} onChange={e=>setContent(e.target.value)}/></label>
      <div className="control-actions" style={{justifyContent:'flex-end',gap:8,marginTop:16}}>
        <button type="button" className="button" onClick={close}>{t('取消','Cancel')}</button>
        <button className="button primary" disabled={!content.trim()}>{t('添加到图稿','Add to artwork')}</button>
      </div>
    </form>
  </Dialog>;
}

export function DesignView({present,dirty,onPaperCopy}) {
  const [addingText,setAddingText] = useState(false);
  const s = useStore();
  useEffect(()=>{
    if (!present) return;
    let current=true;
    Promise.resolve(loadLayerFonts(s.layers)).then(()=>{
      if (!current) return;
      const missing=s.layers.some(l=>l.visible!==false && l.kind==='image' && !l.img);
      present(s.layers,'design',missing?'incomplete':'ready');
    },()=>{ if(current)present(s.layers,'design','incomplete'); });
    return ()=>{ current=false; };
  },[s.layers,present]);
  const [leftTab, setLeftTab] = useState('layers');
  const [focusRequest, setFocusRequest] = useState(null);
  const locate = target => setFocusRequest({ ...target });
  useEffect(() => setFocusRequest(null), [s.sel]);
  const m = store.mat();
  const {run,busy,exportError}=useDeliveryBatch(s,m.t,dirty);
  const source = geomOf(s, m.t);
  const focus=s.picked||s.layers.find(l=>l.id===s.sel)?.placement;
  const focusKey=focus?.faceId||focus?.panelId;
  const [paperKey,setPaperKey]=useState(focusKey);
  useEffect(()=>{if(focusKey)setPaperKey(focusKey);},[focusKey]);
  const paper=!!source.rigidProduction&&s.designSheetMode!=='parts';
  const g=useMemo(()=>paper?rigidManufacturingView(source,'paper'):source,[source,paper]);
  const targets=useMemo(()=>source.rigidProduction?paperTargets(source):[],[source]);
  const defaultKey=({sleeve:'sleeve-top',book:'case-top'})[source.rigidProduction?.fit?.kind]||'lid-top';
  const target=paper?(targets.find(a=>a.key===paperKey&&!a.hidden)||targets.find(a=>a.key===defaultKey)||targets.find(a=>!a.hidden)):null;
  const assigned=useMemo(()=>source.rigidProduction?s.layers.filter(l=>l.scope!=='sheet'&&targets.some(a=>a.placement.panelId===l.panelId)):s.layers,[s.layers,targets,source]);
  const shownLayers=paper?assigned:s.layers;
  const overview = useMemo(() => source.rigidProduction?null:designOverviewOf(s, m.t, g), [g]);
  const layout = s.designSheetMode === 'parts' ? null : overview;
  const manufacturingGraph=useMemo(()=>manufacturingConnectionsOf(s,m.t,source),[source,s.tpl]);
  const manufacturingZones=useMemo(()=>manufacturingZonesOf(manufacturingGraph,layout,manufacturingGraph.joints.some(j=>j.id===s.manufacturingJointId)?s.manufacturingJointId:''),[manufacturingGraph,layout,s.manufacturingJointId]);
  const manufacturingWarnings=useArtworkWarnings(s,manufacturingGraph,g);
  const layoutPending = viewContractOf(s.tpl)?.design.status === 'pending-adaptation';
  const hero = heroPanelOf(g);
  const creaseSegs = creaseSegsOf(g);
  const upd = patch => store.set(st => st.sel !== s.sel ? null : ({
    layers: st.layers.map(l => l.id === s.sel ? { ...l, ...patch, ...('locked' in patch ? {} : {heroPreset:undefined}) } : l)
  }));
  const sel = shownLayers.find(l => l.id === s.sel);
  const region=paper&&targets.find(a=>a.key===sel?.placement?.faceId&&!a.hidden);
  const location = sel && layerLocation(g, sel, overview);
  const resolution = sel?.kind==='image' ? dpiDetailsOf(sel) : null;
  const selWarns = sel ? warnsOf(sel, creaseSegs, g.sbb) : [];

  const deleteSelected = () => store.set(st => {
    const layer = st.layers.find(l => l.id === st.sel);
    if (!layer || layer.locked) return null;
    return { layers: st.layers.filter(l => l !== layer), sel: null };
  });

  // 键盘：⌘Z 撤销 · ⌘⇧Z/⌃Y 重做 · 方向键微移 1mm（Shift=5mm）· Delete 删除 · ⌘D 复制 · Esc 取消选中
  useEffect(() => {
    const kd = e => {
      const st = store.get();
      if (e.isComposing || e.defaultPrevented || st.view !== 'design' || document.querySelector('dialog[open], [aria-modal=true]')) return;
      const tag = (document.activeElement || {}).tagName;
      if (document.querySelector('.layout-workspace') || document.activeElement?.isContentEditable) return;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if ((e.metaKey || e.ctrlKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); if (e.shiftKey) store.redo(); else store.undo(); return; }
      if ((e.metaKey || e.ctrlKey) && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); store.redo(); return; }
      if (st.sel == null) return;
      const l = st.layers.find(x => x.id === st.sel); if (!l) return;
      const step = e.shiftKey ? 5 : 1;
      const mv = (dx, dy) => {
        e.preventDefault();
        const geo = geomOf(st, store.mat().t), ov = st.designSheetMode === 'parts' ? null : designOverviewOf(st, store.mat().t, geo);
        const panel = containerOfLayer(geo, l), delta = rotateVector([dx, dy], -(ov?.maps.get(panel?.panelId)?.angle || 0));
        if (!l.locked && !l.finishLink) store.set(s2 => ({ layers: s2.layers.map(x => x.id === s2.sel ? { ...x, x: x.x + delta[0], y: x.y + delta[1], heroPreset: undefined } : x) }));
      };
      if (e.key === 'ArrowLeft') mv(-step, 0);
      else if (e.key === 'ArrowRight') mv(step, 0);
      else if (e.key === 'ArrowUp') mv(0, -step);
      else if (e.key === 'ArrowDown') mv(0, step);
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
      else if ((e.metaKey || e.ctrlKey) && (e.key === 'd' || e.key === 'D')) { e.preventDefault(); dupLayer(); }
      else if (e.key === 'Escape') store.set({ sel: null });
    };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
  }, []);

  const dupLayer = () => store.set(duplicateLayerPatch);
  const addL = mk => store.set(st => {
    const { ids: [id], seq } = allocateLayerIds(st);
    const nl = mk(id, hero);
    const bound = nl.scope !== 'sheet' && nl.panelId == null && hero ? { ...nl, panelId: hero.panelId } : nl;
    return { ...finishEffects(st, bound.finish || 'none'), layers: st.layers.concat([bound]), seq, sel: bound.id };
  }, { historyFx: true, historyMaterial: true });
  const addHere = target ? mk=>addL(id=>addToPaper(mk(id,paperTargetBox(target)),target,g)) : addL;
  const moveL = d => store.set(st => {
    const i = st.layers.findIndex(l => l.id === st.sel); if (i < 0) return null;
    const j = i + d; if (j < 0 || j >= st.layers.length) return null;
    const ls = st.layers.slice(); const it = ls.splice(i, 1)[0]; ls.splice(j, 0, it);
    return { layers: ls };
  });
  const alignSel = ty => {
    if (!sel || sel.locked || sel.finishLink) return;
    const shown = layout ? layout.toLayer(sel) : sel;
    const b = visualBoundsOf(shown);
    const panel = containerOfLayer(layout?.g || g, shown);
    if(region?.hidden)return;
    if(region?.frame){
      const [dx,dy]=alignOnPaper(region.frame,b,ty);
      upd({x:sel.x+dx,y:sel.y+dy});
      return;
    }
    const pb = panel ? bboxOfPts(panel.pts) : g.sbb;
    const m2 = 3;
    let tx = null, ty2 = null;
    if (ty === 'l') tx = pb[0] + m2; else if (ty === 'cx') tx = (pb[0] + pb[2]) / 2 - b[2] / 2; else if (ty === 'r') tx = pb[2] - m2 - b[2];
    if (ty === 't') ty2 = pb[1] + m2; else if (ty === 'cy') ty2 = (pb[1] + pb[3]) / 2 - b[3] / 2; else if (ty === 'b') ty2 = pb[3] - m2 - b[3];
    const next = { ...shown, x: shown.x + (tx == null ? 0 : tx - b[0]), y: shown.y + (ty2 == null ? 0 : ty2 - b[1]) };
    const local = layout ? layout.fromLayer(next) : next;
    upd({ x: local.x, y: local.y });
  };
  const imageScope = React.useRef();
  React.useLayoutEffect(() => {
    const scope = new AbortController();
    imageScope.current = scope.signal;
    return () => scope.abort();
  }, [s.projectId, g]);

  return (<>
    {addingText && <AddText close={()=>setAddingText(false)} add={addHere}/>}
    <aside className="design-sidebar" aria-label={t('图层与创作','Layers and artwork')}>
      <div className="inspector-tabs segmented"><button aria-pressed={leftTab === 'layers'} onClick={() => setLeftTab('layers')}>{t('图层','Layers')}</button><button aria-pressed={leftTab === 'ai'} onClick={() => setLeftTab('ai')}>{t('生成平面素材','Artwork brief')}</button></div>
      {leftTab === 'ai' ? <div className="inspector-scroll"><p className="notice">{t('在你的 AI 对话中生成平面素材，再导入当前画面。','Create artwork in your AI chat, then import it here.')}</p><AiPanel g={g} addL={addL} /></div> : <LayerNavigator s={paper?{...s,layers:shownLayers}:s} g={g} overview={overview} creaseSegs={creaseSegs} onLocate={locate}
        onAddText={()=>setAddingText(true)}
        onAddImage={() => uploadImage(addHere, null, imageScope.current)}
        onAddShape={() => addHere((id, hp) => { const w = Math.min(30, hp.safeBox[2] - hp.safeBox[0]), h = Math.min(8, hp.safeBox[3] - hp.safeBox[1]); return { id, kind: 'shape', x: hp.cx - w / 2, y: hp.cy - h / 2, w, h, content: '色块', color: '#9a5b1f', finish: 'none', visible: true }; })} />}
    </aside>

    <div className="design-canvas-region" style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
      <SheetCanvas focusRequest={focusRequest} view="design" g={g} layout={layout} visibleLayers={shownLayers} paperFace={target?.key}
        onImageDrop={(files, point, panel) => dropImages(files, point, panel, imageScope.current,paper?g:null)} manufacturingZones={paper?[]:manufacturingZones}/>
    </div>

    <div className="design-properties">
      {(s.tpl==='rigid-lid-base'||source.rigidProduction)&&<Block>
        <ST>{source.rigidProduction?(source.rigidProduction.fit?.kind?'精装 · 整纸校对':'天地盖 · 整纸校对'):'旧稿 · 灰板分件'}</ST>
        {source.rigidProduction?<PaperTools onProof={paper&&source.rigidProduction.fit&&!s.layers.length?()=>store.set(st=>addRigidProof(st,source)):null} targets={targets} target={target} onTarget={setPaperKey} paper={paper} otherCount={s.layers.length-assigned.length}/>
          :<><p className="control-help">当前图案按十块灰板分开裁切。整纸副本可连续排版，盒盖正面位于顶面下方。</p><PaperCopyButton onCopy={onPaperCopy}/></>}
      </Block>}
      <SheetDisplayPanel s={s} g={g} view="design" layout={layout}><div className="control-stack">
        {layoutPending ? <span role="status" data-testid="design-layout-pending" title={viewContractLimitationsOf(s.tpl).join(' ')} style={{ color: "var(--pink)", border: "1px solid var(--hairline)", background: "var(--pink-soft)", borderRadius: 4, padding: '5px 8px' }}>{t('整体排版待适配 · 当前为原始分件','Combined layout unavailable · Showing separate parts')}</span> : null}
        {overview && [['overview', t('整体展开','Combined')], ['parts', t('原始分件','Separate parts')]].map(([mode, name]) => <button key={mode} data-testid={'design-layout-' + mode} onClick={() => store.set(st => ({ designSheetMode: mode, fitNonce: st.fitNonce + 1 }))} style={{ ...btnSt, padding: '5px 10px', color: (layout ? 'overview' : 'parts') === mode ? '#fff' : "var(--muted)", background: (layout ? 'overview' : 'parts') === mode ? "var(--accent-bg)" : "var(--surface)" }}>{name}</button>)}
        {manufacturingWarnings.length>0&&<span style={{color:"var(--pink)"}} title={manufacturingWarnings.map(w=>w.message).join('\n')}>{t('禁印建议区包络提示','Keep-clear warnings')} {manufacturingWarnings.length}</span>}
        <span>{paper?'独立整张裱纸 · 蓝虚线不作压痕':layout ? t('按装配关系排布 · 间隙不可印刷 · 非连续面纸生产稿','Assembly view only. Gaps cannot be printed.') : t('原始刀版坐标','Dieline coordinates')}</span>
      </div></SheetDisplayPanel>
      {!sel && <div style={{ padding: '20px 14px', fontSize: 12, color: "var(--muted)", lineHeight: 1.7 }}>{t('未选中图层。点击画布中的元素或左侧图层列表进行编辑。','Select an item on the canvas or in Layers to edit it.')}</div>}
      {sel && (<>
        <FinishGroup s={s} layer={sel} />
        <Block>
          <ST>{t('图层名称','Layer name')}</ST>
          <input disabled={sel.locked} aria-label={t('图层名称','Layer name')} maxLength={32} value={typeof sel.name === 'string' ? sel.name : displayLayerName(sel)} onChange={e => upd({ name: e.target.value })} style={{ ...inputSt, fontFamily: 'inherit' }} />
        </Block>
        <Block><ST>{t('所属盒面','Panel')}</ST><div className="layer-location">{layerFaceLabel(location.label)}{region&&<small>{region.label}</small>}{location.inferred && <small>{t('按位置推定','Inferred from position')}</small>}</div><button className="button full-width" onClick={() => locate({ layerId: sel.id })}><IconFocus2 size={16} />{t('定位到图层','Locate layer')}</button></Block>
        {sel.kind === 'layout' && <Block><ST>排版容器</ST><p className="muted">保留源稿与转曲快照，可定位、缩放、叠加工艺和导出。修改正文请回到原排版工具。{sel.layout.snapshot.diagnostics.overflow.length ? '内容有溢出，当前预览已裁切。' : ''}</p>
          <div className="control-actions">
            <button className="button" disabled={!!busy} onClick={run('layout',['排版 SVG',opts=>exportLayoutSVG(sel,opts)])}>矢量 SVG</button>
          </div>
          <small>{busy?'正在生成排版文件…':'RGB 转曲稿 · 未完成印厂核验'}</small>
          {exportError&&<p role="alert" className="error">{exportError}</p>}
        </Block>}
        <fieldset key={JSON.stringify(sel.id)} disabled={sel.locked} style={{ display: 'contents' }}>
        {sel.kind === 'text' && <Block><ST>{sel.finishLink ? t('文字内容 · 跟随原稿','Text follows source artwork') : t('文字内容','Text content')}</ST><input disabled={!!sel.finishLink} aria-label={t('文字内容','Text content')} value={sel.content || ''} onChange={e => upd({ content: e.target.value })} style={{ ...inputSt, fontFamily: 'inherit' }} /></Block>}
        <Block>
          <ST>{t('变换 · 原始刀版坐标','Transform · Dieline coordinates')}</ST>
          <fieldset disabled={!!sel.finishLink} style={{display:"contents"}}>
          <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 8 }}>{t('当前面：','Panel · ')}{layerFaceLabel(location.label)}{layout ? t(' · 画布排布不改存储坐标',' · Canvas layout keeps the saved coordinates') : ''}</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 7, marginBottom: 10 }}>
            <div><div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 3 }}>X mm</div><NumberInput aria-label={t('X 毫米','X in millimeters')} step="0.5" value={Math.round(sel.x * 10) / 10} onCommit={v => upd({ x: v })} style={inputSt} /></div>
            <div><div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 3 }}>Y mm</div><NumberInput aria-label={t('Y 毫米','Y in millimeters')} step="0.5" value={Math.round(sel.y * 10) / 10} onCommit={v => upd({ y: v })} style={inputSt} /></div>
            <div><div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 3 }}>{t('旋转 °','Rotation °')}</div><NumberInput aria-label={t('旋转 度','Rotation in degrees')} step="1" value={sel.rot || 0} onCommit={v => upd({ rot: ((v % 360) + 360) % 360 })} style={inputSt} /></div>
          </div>
          </fieldset>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>{t('不透明度','Opacity')}</div>
            <div style={{ fontFamily: "var(--mono)", fontSize: 12, color: "var(--pink)" }}>{Math.round((sel.opacity == null ? 1 : sel.opacity) * 100)}%</div>
          </div>
          <input aria-label={t('不透明度 百分比','Opacity in percent')} type="range" min="0" max="100" value={Math.round((sel.opacity == null ? 1 : sel.opacity) * 100)} onChange={e => upd({ opacity: e.target.valueAsNumber / 100 })} style={{ width: '100%', accentColor: "var(--pink)", margin: 0 }} />
        </Block>
        <Block>
          <ST>{region?'按成盒方向对齐 · '+region.label:t('对齐 · 所在面板','Align to panel')}</ST>
          <div className="alignment-controls">
            {[['l', IconAlignLeft, t('左对齐','Align left')], ['cx', IconAlignCenter, t('水平居中','Center horizontally')], ['r', IconAlignRight, t('右对齐','Align right')], ['t', IconAlignBoxTopCenter, t('顶对齐','Align top')], ['cy', IconAlignBoxCenterMiddle, t('垂直居中','Center vertically')], ['b', IconAlignBoxBottomCenter, t('底对齐','Align bottom')]].map(x => (
              <button key={x[0]} onClick={() => alignSel(x[0])} title={x[2]} aria-label={x[2]} disabled={sel.locked || !!sel.finishLink || region?.hidden} className="button">{React.createElement(x[1], { size: 16 })}</button>
            ))}
          </div>
        </Block>
        {sel.kind === 'text' && !sel.finishLink && (
          <Block>
            <ST>{t('排版','Typography')}</ST>
            <select aria-label={t('字体','Font')} value={sel.font} onChange={e => upd({ font: e.target.value })} style={{ ...selectSt, marginBottom: 8 }}>
              <option value="Noto Sans SC">{t('思源黑体 Noto Sans SC','Noto Sans SC')}</option>
              <option value="Noto Serif SC">{t('思源宋体 Noto Serif SC','Noto Serif SC')}</option>
              <option value="JetBrains Mono">JetBrains Mono</option>
            </select>
            <div style={{ display: 'flex', gap: 7, marginBottom: 10 }}>
              <div style={{ flex: 1 }}><div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 3 }}>{t('字号 mm','Size mm')}</div><NumberInput aria-label={t('字号 毫米','Font size in millimeters')} step="0.5" value={sel.size} onCommit={v => upd({ size: Math.min(60, Math.max(1.5, v)) })} style={inputSt} /></div>
              <div style={{ flex: 'none', display: 'flex', alignItems: 'flex-end' }}><button onClick={() => upd({ weight: sel.weight === 700 ? 400 : 700 })} style={{ padding: '7px 12px', borderRadius: 5, border: "1px solid var(--hairline)", cursor: 'pointer', fontSize: 12, fontWeight: 700, background: sel.weight === 700 ? "var(--ink)" : "var(--surface)", color: sel.weight === 700 ? "var(--surface)" : "var(--ink)", whiteSpace: 'nowrap' }}>{t('B 加粗','B Bold')}</button></div>
            </div>
            <div style={{ display: 'flex', gap: 7 }}>
              {['#211d18', '#9a5b1f', '#C9A227', '#4a5d4e', '#fdfcf7'].map(c => (
                <button key={c} aria-label={t('文字颜色 ','Text color ') + c} onClick={() => upd({ color: c })} style={{ width: 24, height: 24, borderRadius: 5, background: c, cursor: 'pointer', border: '2px solid ' + (sel.color === c ? "var(--pink)" : "var(--hairline)"), boxSizing: 'border-box' }} />
              ))}
            </div>
          </Block>
        )}
        {sel.kind !== 'text' && (
          <Block>
            <ST>{t('尺寸 · mm','Size · mm')}</ST>
            <div style={{ display: 'flex', gap: 7 }}>
              <div style={{ flex: 1 }}><div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 3 }}>{t('宽','Width')}</div><NumberInput aria-label={t('宽度 毫米','Width in millimeters')} disabled={!!sel.finishLink} value={sel.w} onCommit={v => upd({ w: Math.max(2, v) })} style={inputSt} /></div>
              <div style={{ flex: 1 }}><div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 3 }}>{t('高','Height')}</div><NumberInput aria-label={t('高度 毫米','Height in millimeters')} disabled={!!sel.finishLink} value={sel.h} onCommit={v => upd({ h: Math.max(1, v) })} style={inputSt} /></div>
              {sel.kind === 'image' && !sel.imgSrc && (
                <div style={{ flex: 1.2 }}><div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 3 }}>{t('素材宽 px','Image width px')}</div><NumberInput aria-label={t('素材宽度 像素','Image width in pixels')} disabled={!!sel.finishLink} step="100" value={sel.pxw} onCommit={v => upd({ pxw: Math.max(50, v) })} style={inputSt} /></div>
              )}
            </div>
            {sel.pattern && <details className="preview-help">
              <summary>数学图案 · v{sel.pattern.version}</summary>
              {sel.pattern.version===1 && Array.isArray(sel.pattern.paths)
                ? <p>种子 {sel.pattern.seed} · 相位 {sel.pattern.phase}° · {sel.pattern.paths.length} 条路径。可在对话中单独调整本层线距、配色与相位。</p>
                : <p>使用已保存的 PNG 回退图。</p>}
            </details>}
            {sel.kind === 'image' && sel.imgSrc && (
              <div style={{ marginTop: 8, fontSize: 12, color: imageResolution(resolution.minimumDpi,sel.finish).status==='ok' ? "var(--muted)" : "var(--danger)", fontFamily: "var(--mono)", display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
                <span>{resolution.pixelWidth && resolution.pixelHeight ? `${resolution.pixelWidth}×${resolution.pixelHeight} px` : t('像素未知','Pixel size unknown')} · {dpiLabel(resolution.minimumDpi)} · {resolution.source==='decoded-image'?t('已解码','Decoded'):t('待核实','Unverified')}</span>
                <button className="button quiet" disabled={sel.locked || sel.finishLink?.mode==="artwork"} onClick={() => uploadImage(addL, sel.id, imageScope.current)}>{t('替换','Replace')}</button>
                <button className="button quiet" disabled={sel.locked || !!sel.finishLink} aria-pressed={!!s.uiCrop} onClick={() => store.set(st => ({ uiCrop: !st.uiCrop }))}>{s.uiCrop ? t('结束裁剪','Done cropping') : t('裁剪','Crop')}</button>
              </div>
            )}
          </Block>
        )}
        {!DEMO_MODE && supportsAiArtwork(s.tpl) && sel.kind === 'image' && <details className="semantic-details"><summary>{t('从图中提取工艺区域','Extract finish mask from image')}</summary><SemanticCraftPanel selected={sel} addL={addL} embDir={s.embDir} /></details>}
        <Block>
          <ST>{t('替换当前层工艺 · 其他层不变','Change finish on this layer only')}</ST>
          <select aria-label={t('图层工艺','Layer finish')} value={sel.finish} onChange={e => { const finish = e.target.value === 'emboss' ? `emboss-${embDirOf(sel, s.embDir)}` : e.target.value; store.historyBoundary(); store.set(st => finishPatch(st, sel.id, finish), { historyFx: true, historyMaterial: true }); store.historyBoundary(); }} disabled={sel.locked} style={selectSt}>
            <option disabled={!!sel.finishLink} value="none">{t('无（四色印刷）','None (CMYK)')}</option>
            <option value="foil">{finishLabel('烫金')}</option>
            <option value="silver">{finishLabel('烫银')}</option>
            <option value="uv">{finishLabel('局部 UV')}</option>
            <option value="gloss">{finishLabel('亮面')}</option>
            <option value="emboss">{t('击凸 / 击凹','Emboss / deboss')}</option>
            <option value="holo">{finishLabel('镭射')}</option>
            {[["texture","纹理压印"],["sanding","磨砂"],["flock","植绒"],["luminous","蓄光"],["thermal","温变"]].map(([id,name])=><option key={id} value={id}>{finishLabel(name)}</option>)}
          </select>
          {sel.kind==='layout' && sel.finish!=='none' && <label>工艺覆盖<select disabled={!!sel.finishLink} aria-label="排版工艺覆盖" value={sel.maskMode||'alpha'} onChange={e=>upd({maskMode:e.target.value})} style={selectSt}><option value="alpha">所有可见内容（含白色）</option><option value="inverse-luminance-alpha">按油墨深浅（黑强白弱）</option><option value="luminance-alpha">灰度遮罩（白强黑弱）</option></select></label>}
          {sel.finish === 'emboss' && (
            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
              <button onClick={() => upd({ embDir: 'up' })} style={{ ...btnSt, flex: 1, background: embDirOf(sel, s.embDir) === 'up' ? "var(--accent-bg)" : "var(--surface)", color: embDirOf(sel, s.embDir) === 'up' ? '#fff' : "var(--muted)" }}>{t('击凸 ↑','Emboss ↑')}</button>
              <button onClick={() => upd({ embDir: 'down' })} style={{ ...btnSt, flex: 1, background: embDirOf(sel, s.embDir) === 'down' ? "var(--accent-bg)" : "var(--surface)", color: embDirOf(sel, s.embDir) === 'down' ? '#fff' : "var(--muted)" }}>{t('击凹 ↓','Deboss ↓')}</button>
            </div>
          )}
        </Block>
        </fieldset>
        <Block>
          <ST>{t('排列','Arrange')}</ST>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 6, marginBottom: 8 }}>
            <button disabled={sel.locked} onClick={() => store.set(st => { const i = st.layers.findIndex(l => l.id === st.sel); if (i < 0) return null; const ls = st.layers.slice(); ls.push(ls.splice(i, 1)[0]); return { layers: ls }; })} style={{ ...btnSt, fontSize: 12 }}>{t('置顶','Front')}</button>
            <button disabled={sel.locked} onClick={() => moveL(1)} style={{ ...btnSt, fontSize: 12 }}>{t('上移','Up')}</button>
            <button disabled={sel.locked} onClick={() => moveL(-1)} style={{ ...btnSt, fontSize: 12 }}>{t('下移','Down')}</button>
            <button disabled={sel.locked} onClick={() => store.set(st => { const i = st.layers.findIndex(l => l.id === st.sel); if (i < 0) return null; const ls = st.layers.slice(); ls.unshift(ls.splice(i, 1)[0]); return { layers: ls }; })} style={{ ...btnSt, fontSize: 12 }}>{t('置底','Back')}</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
            <button onClick={dupLayer} title={sel.finishLink ? t('⌘D · 副本可单独编辑，原版继续跟随原稿','⌘D · Edit the copy independently. The original finish stays linked.') : undefined} style={{ ...btnSt, padding: '7px 0' }}>{sel.finishLink ? t('复制为独立版','Copy unlinked') : t('复制 ⌘D','Copy ⌘D')}</button>
            <button onClick={() => upd({ locked: !sel.locked })} style={{ ...btnSt, padding: '7px 0', background: sel.locked ? "var(--ink)" : "var(--surface)", color: sel.locked ? "var(--surface)" : "var(--ink)" }}>{sel.locked ? t('已锁定','Unlock') : t('锁定','Lock')}</button>
            <button disabled={sel.locked} onClick={deleteSelected} style={{ ...btnSt, padding: '7px 0', border: "1px solid var(--hairline)", color: "var(--danger)" }}>{t('删除 ⌫','Delete ⌫')}</button>
          </div>
          <div style={{ marginTop: 10, fontSize: 12, lineHeight: 1.6, color: "var(--muted)" }}>{t('方向键微移 1mm（Shift=5mm）· 拖动时自动吸附容器边/中线 · 缩放默认等比（Shift 自由）· 旋转 Shift 吸附 15° · ⌘Z 撤销 / ⌘⇧Z 重做','Arrow keys move 1 mm or 5 mm with Shift. Drag to snap to edges or centers. Hold Shift to resize freely or rotate in 15° steps. Undo ⌘Z · Redo ⌘⇧Z')}</div>
        </Block>
        {selWarns.length > 0 && (
          <div style={{ padding: 14 }}>
            <ST style={{ color: "var(--danger)" }}>{t('警示','Warnings')}</ST>
            {selWarns.map(wn => (
              <div key={wn} style={{ display: 'flex', gap: 8, alignItems: 'baseline', padding: '4px 0', fontSize: 12, color: "var(--ink)", lineHeight: 1.5 }}>
                <span style={{ width: 7, height: 7, borderRadius: 99, background: "var(--danger)", flex: 'none', transform: 'translateY(-1px)' }} />{wn === '跨压痕线：折角处图案会断裂/变形' ? t(wn,'Artwork crosses a crease and may crack or distort when folded.')
                  : wn === '超出版面：已进入出血/废料区' ? t(wn,'Artwork extends into the bleed or waste area.') : wn}
              </div>
            ))}
          </div>
        )}
      </>)}
    </div>
  </>);
}
