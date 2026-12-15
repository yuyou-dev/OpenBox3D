import { ImageReferences, ArtworkPicker, PromptCopy, artworkContext, currentArtwork } from './ImageReferences.jsx';
import { supportsAiArtwork } from '../design/scope.js';
// 在用户选择的对话中使用提示词，返回的平面图由用户选取、预览和放入。
import React, { useEffect, useRef, useState } from 'react';
import { store, useStore } from '../state/store.js';
import { TPLS } from '../dieline/templates.js';
import { heroPanelOf } from '../dieline/hero.js';
import { parameterSpecOf } from '../dieline/parameterSpecs.js';
import { structureParameterPatch } from '../dieline/parameterChanges.js';
import { dpiDetailsOf } from '../design/layers.js';
import { imageResolution, dpiLabel } from '../export/imageResolution.js';
import { referencePrompt } from '../design/references.js';
import { ST, Block, inputSt, selectSt, btnSt } from './widgets.jsx';
import { SemanticCraftPanel } from './SemanticCraftPanel.jsx';
import {
  readArtworkFile, dataUrlToImage, artworkPlacement, readingBox,
  autoTrimBorder, detectFrame, DEFRAME_PROMPT,
  nearestAspect, mainPanelBox, contextPrompt, coverFit, containFit
} from '../design/ai.js';

export function AiPanel(props) {
  const s = useStore();
  if (!supportsAiArtwork(s.tpl)) return <Block><p>此结构暂未开放平面图组合流程。</p><p>可以继续在图层列表中手动导入图片、排版和设置工艺。</p></Block>;
  if (!heroPanelOf(props.g)) return <Block>此刀版没有预设主面板，请从图层列表放置图片。</Block>;
  return <ArtworkPanel key={s.projectId} {...props} />;
}

function ArtworkPanel({ g, addL }) {
  const s = store.get();
  const m = store.mat();
  const tplName = (TPLS.find(x => x.id === s.tpl) || TPLS[0]).name;
  const parameterSpec = parameterSpecOf(s.tpl);
  const hero = heroPanelOf(g);
  const panel = readingBox(mainPanelBox(g),hero.up), safePanel = readingBox(hero.safeBox,hero.up);

  const [prompt, setPrompt] = useState('');
  const [aspect, setAspect] = useState(() => nearestAspect(panel[2] - panel[0], panel[3] - panel[1]));
  const [size, setSize] = useState('2K');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [images, setImages] = useState([]);
  const [placed, setPlaced] = useState(null);
  const [fit,setFit] = useState('cover');
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { setAspect(nearestAspect(panel[2] - panel[0], panel[3] - panel[1])); }, [s.tpl, panel[2]-panel[0], panel[3]-panel[1]]);

  const selected = s.layers.find(l => l.id === s.sel && l.kind === 'image' && !l.locked && !l.finishLink && (!l.finish || l.finish==='none'));
  const placedLayer = placed && s.layers.find(l => l.id===placed.id && l.img===placed.img);
  const stale = preview && !placedLayer && !currentArtwork(preview.context);
  const references = React.useMemo(()=>referencePrompt(images),[images]);
  const brief = prompt.trim() ? [prompt.trim(),contextPrompt(tplName,m.name,panel),
    `建议画幅 ${aspect}，分辨率 ${size}。精确文字与标志另行排版，请勿自行添加。`,references].filter(Boolean).join('\n') : '';

  async function readPreview(context,read) {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const next=await read();
      if (!alive.current) return;
      if (!currentArtwork(context)) throw Error('工程或图层已改变，未导入本次文件。请重新选择。');
      setPreview({...next,context,frame:detectFrame(next.img)});
      setPlaced(null);
    } catch(e) { if (alive.current) setError(e.message + (preview ? ' 仍显示上一次的图片。' : '')); }
    finally { if (alive.current) setBusy(false); }
  }

  function trimPreview() {
    return readPreview(preview.context,async ()=>{
      const trim=autoTrimBorder(preview.img);
      if (!trim) throw Error('未识别到可裁切的围边。');
      const img=await dataUrlToImage(trim.dataUrl);
      return {dataUrl:trim.dataUrl,img,original:preview,removed:trim.box};
    });
  }

  function placeToPanel(replace) {
    if (!preview || busy || placedLayer) return;
    const {dataUrl,img,context}=preview;
    if (!currentArtwork(context) || (replace && (!selected || selected !== context.source || store.get().sel !== selected.id))) {
      setError('工程或目标图层已改变，请重新预览。'); return;
    }
    const asset={imgSrc:dataUrl,img,imgW:img.naturalWidth,imgH:img.naturalHeight,pxw:img.naturalWidth};
    let id;
    try {
      if (replace) {
        id=selected.id;
        store.historyBoundary();
        store.set(st=>({layers:st.layers.map(l=>l===selected?{...l,...asset,pattern:undefined}:l)}));
        store.historyBoundary();
      } else {
        const position=artworkPlacement(hero,img,fit);
        addL(next=>{
          id=next;
          return {id,kind:'image',...position,content:'主面平面图',finish:'none',visible:true,...asset};
        });
      }
      const layer=store.get().layers.find(l=>l.id===id);
      if (layer?.imgSrc!==dataUrl) throw Error('未变更图稿，请检查源图层及关联工艺是否锁定。');
      setPlaced({id,img:layer.img});
      setError('');
    } catch(e) { setError(e.message); }
  }

  const setBoxDim = (key, min, max) => e => {
    const value = Math.min(max, Math.max(min, Number(e.target.value)));
    if (!Number.isFinite(value)) return;
    store.set(st=>structureParameterPatch(st,{[key]:value},store.mat().t));
  };

  const meta = {fontSize:12,lineHeight:1.55,color:'var(--muted)',margin:'7px 0'};
  const disabled = busy || stale || !!placedLayer;
  const estimate = preview && !placedLayer && (fit==='cover'?coverFit:containFit)(
    fit==='cover'?panel:safePanel,preview.img.naturalWidth,preview.img.naturalHeight,0);
  const resolution = estimate && dpiDetailsOf({kind:'image',img:preview.img,w:estimate[2],h:estimate[3]});
  return <>
    <Block>
      {s.parameterError && <div role="alert" style={{ color: "var(--danger)", fontSize: 11, marginBottom: 8 }}>未应用：{s.parameterError}</div>}
      <ST>主面图稿</ST>
      <div style={{ marginBottom: 9, padding: '9px 10px', border: "1px solid var(--hairline)", borderRadius: 6, background: "var(--pink-soft)" }}>
        <div style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.55 }}>
          <b style={{ color: "var(--ink)" }}>{tplName}主面板</b>　展开 {Math.round((panel[2] - panel[0]) * 10) / 10}×{Math.round((panel[3] - panel[1]) * 10) / 10} mm<br />
          安全内容区 {Math.round((safePanel[2] - safePanel[0]) * 10) / 10}×{Math.round((safePanel[3] - safePanel[1]) * 10) / 10} mm（不是面板裁切尺寸）
        </div>
        <div style={{ marginTop: 5, fontSize: 9.5, color: "var(--pink)", fontWeight: 700 }}>{parameterSpec.title}</div>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(3, parameterSpec.dimensions.length)}, minmax(0, 1fr))`, gap: 6, marginTop: 7 }}>
          {parameterSpec.dimensions.map(p => (
            <label key={p.key} title={p.meaning} style={{ fontSize: 9.5, color: "var(--muted)" }}>{p.label}<input type="number" min={p.minimum} max={p.maximum} step={p.step} value={s[p.key]} onChange={setBoxDim(p.key, p.minimum, p.maximum)} style={{ ...inputSt, marginTop: 3, marginBottom: 0, padding: '6px 7px' }} /></label>
          ))}
        </div>
        <div style={{ marginTop: 6, fontSize: 9.5, color: "var(--muted)", lineHeight: 1.45 }}>{parameterSpec.dimensions.map(p => `${p.label}：${p.meaning}`).join('；')}</div>
        <button onClick={() => store.set({ view: 'structure' })} style={{ ...btnSt, width: '100%', marginTop: 7, padding: '6px 0' }}>到结构页调整完整刀版参数</button>
      </div>
      <textarea aria-label="主面设计需求"
        value={prompt}
        onChange={e => setPrompt(e.target.value)}
        rows={3}
        placeholder="描述画面或修改要求，如山水木刻、细密金色水纹"
        style={{ ...inputSt, resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5, marginBottom: 7 }}
      />
      <div style={{ display: 'flex', gap: 7, marginBottom: 8 }}>
        <select aria-label="建议画幅" value={aspect} onChange={e => setAspect(e.target.value)} style={{ ...selectSt, flex: 1, marginBottom: 0 }}>
          {['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9'].map(a => <option key={a} value={a}>{a}</option>)}
        </select>
        <select aria-label="建议分辨率" value={size} onChange={e => setSize(e.target.value)} style={{ ...selectSt, flex: 1, marginBottom: 0 }}>
          {['1K', '2K'].map(a => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>
      <ImageReferences images={images} onChange={setImages} disabled={busy}/>
      <PromptCopy text={brief} label="复制平面图提示词"/>
      <div style={meta}>请粘贴到你选择的图像对话中。这里只复制文字，不会发送素材。</div>
    </Block>
    <Block>
      <ST>导入平面图</ST>
      <ArtworkPicker label={busy?'正在检查图片…':'选择本机平面图'} disabled={busy} source={selected}
        onFiles={([file],context)=>readPreview(context,()=>readArtworkFile(file))}/>
      <div style={meta}>PNG、JPG 或 WebP · 最大 12 MB，1600 万像素。确认后加入图稿。</div>
      {error && <p role="alert" style={{...meta,color:'var(--danger)'}}>{error}</p>}
      {preview && <>
        <div style={{ border: "1px solid var(--hairline)", borderRadius: 6, overflow: 'hidden', marginBottom: 8, background: '#fff' }}>
          <img src={preview.dataUrl} alt="导入的平面图" style={{ width: '100%', maxHeight:260, objectFit:'contain',display:'block' }}/>
        </div>
        <div style={meta}>{preview.img.naturalWidth} × {preview.img.naturalHeight} px</div>
        {!placedLayer && <>
          {stale && <>
            <p role="alert" style={meta}>工程已修改，请按当前刀版重新核对图片。</p>
            <button className="button full-width" disabled={busy} onClick={()=>{
              setPreview({...preview,context:artworkContext(selected)});setError('');
            }}>按当前工程重新预览</button>
          </>}
          {preview.frame && !preview.removed && <div style={meta}>
            检测到疑似围边。可在对话中修改原图，或在本机试裁。
            <PromptCopy label="复制去框提示词" text={DEFRAME_PROMPT}/>
            <button className="button full-width" disabled={disabled} onClick={trimPreview}>试裁围边</button>
          </div>}
          {preview.removed && <div style={meta}>
            已试裁左、上、右、下各 {preview.removed.join(' / ')} px。
            <button className="button full-width" disabled={busy} onClick={()=>setPreview({...preview.original,context:preview.context})}>恢复未裁原图</button>
          </div>}
          <select aria-label="主面适配方式" value={fit} disabled={disabled} onChange={e=>setFit(e.target.value)} style={selectSt}>
            <option value="cover">铺满主面 · 边缘可能被裁</option>
            <option value="contain">完整放入安全区</option>
          </select>
          {resolution && <div style={meta}>新图层约 {dpiLabel(resolution.minimumDpi)} · {imageResolution(resolution.minimumDpi).label}</div>}
          <button className="button primary full-width" disabled={disabled} onClick={()=>placeToPanel(false)}>放入主面板</button>
          {selected && selected===preview.context.source && <div style={meta}>
            <button className="button full-width" disabled={disabled} onClick={()=>placeToPanel(true)}>替换所选图片并保留位置</button>
            将沿用原尺寸和裁片。替换后请核对独立工艺蒙版。
          </div>}
        </>}
        {placedLayer && <div role="status" style={meta}>已放入图层 #{placedLayer.id}。可以在图层列表继续调整或撤销。</div>}
      </>}
    </Block>
    {placedLayer && <SemanticCraftPanel selected={placedLayer} addL={addL} embDir={s.embDir}/>}
  </>;
}
