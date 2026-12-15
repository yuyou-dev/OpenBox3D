import {t, useLanguage, stockLabel, templateLabel} from './language.js';
import {product} from '../config/product.js';
import { ImageReferences, ArtworkPicker, PromptCopy, artworkContext, currentArtwork } from './ImageReferences.jsx';
import { supportsAiArtwork } from '../design/scope.js';
// 在用户选择的对话中使用提示词，返回的平面图由用户选取、预览和放入。
import React, { useEffect, useRef, useState } from 'react';
import { store, useStore } from '../state/store.js';
import { TPLS } from '../dieline/templates.js';
import { heroPanelOf } from '../dieline/hero.js';
import { ArtworkDimensions } from './BoxDimensions.jsx';
import { dpiDetailsOf } from '../design/layers.js';
import { imageResolution, dpiLabel } from '../export/imageResolution.js';
import { referencePrompt } from '../design/references.js';
import { ST, Block, inputSt, selectSt } from './widgets.jsx';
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
  const language = useLanguage();
  const references = React.useMemo(()=>referencePrompt(images,language),[images,language]);
  const brief = prompt.trim() ? ['OpenBox3D '+product.version, prompt.trim(),contextPrompt(templateLabel(tplName),stockLabel(m.name),panel,language),
    t(`建议画幅 ${aspect}，分辨率 ${size}。精确文字与标志另行排版，请勿自行添加。`,`Suggested aspect ratio ${aspect}, resolution ${size}. Leave the text and logo for separate typesetting.`),references].filter(Boolean).join('\n') : '';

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

  const meta = {fontSize:12,lineHeight:1.55,color:'var(--muted)',margin:'7px 0'};
  const disabled = busy || stale || !!placedLayer;
  const estimate = preview && !placedLayer && (fit==='cover'?coverFit:containFit)(
    fit==='cover'?panel:safePanel,preview.img.naturalWidth,preview.img.naturalHeight,0);
  const resolution = estimate && dpiDetailsOf({kind:'image',img:preview.img,w:estimate[2],h:estimate[3]});
  return <>
    <Block>
      {s.parameterError && <div role="alert" style={{ color: "var(--danger)", fontSize: 11, marginBottom: 8 }}>未应用：{s.parameterError}</div>}
      <ST>{t('主面图稿','Main artwork')}</ST>
      <ArtworkDimensions s={s} tplName={tplName} panel={panel} safePanel={safePanel} />
      <textarea aria-label={t('主面设计需求','Artwork brief')}
        value={prompt}
        onChange={e => setPrompt(e.target.value)}
        rows={3}
        placeholder={t('描述画面或修改要求，如山水木刻、细密金色水纹','Describe the design or changes, such as fine gold ripples')}
        style={{ ...inputSt, resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5, marginBottom: 7 }}
      />
      <div style={{ display: 'flex', gap: 7, marginBottom: 8 }}>
        <select aria-label={t('建议画幅','Aspect ratio')} value={aspect} onChange={e => setAspect(e.target.value)} style={{ ...selectSt, flex: 1, marginBottom: 0 }}>
          {['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9'].map(a => <option key={a} value={a}>{a}</option>)}
        </select>
        <select aria-label={t('建议分辨率','Resolution')} value={size} onChange={e => setSize(e.target.value)} style={{ ...selectSt, flex: 1, marginBottom: 0 }}>
          {['1K', '2K'].map(a => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>
      <ImageReferences images={images} onChange={setImages} disabled={busy}/>
      <PromptCopy text={brief} label={t('复制平面图提示词','Copy artwork prompt')}/>
      <div style={meta}>{t('请粘贴到你选择的图像对话中。这里只复制文字，不会发送素材。','Paste into your image tool. Only text is copied. Images stay here.')}</div>
    </Block>
    <Block>
      <ST>{t('导入平面图','Import artwork')}</ST>
      <ArtworkPicker label={busy?t('正在检查图片…','Checking image…'):t('选择本机平面图','Choose an image')} disabled={busy} source={selected}
        onFiles={([file],context)=>readPreview(context,()=>readArtworkFile(file))}/>
      <div style={meta}>{t('PNG、JPG 或 WebP · 最大 12 MB，1600 万像素。确认后加入图稿。','PNG, JPG or WebP up to 12 MB and 16 MP. Preview before adding.')}</div>
      {error && <p role="alert" style={{...meta,color:'var(--danger)'}}>{t('','Check the file format and size, then choose a new image. ')}{error}</p>}
      {preview && <>
        <div style={{ border: "1px solid var(--hairline)", borderRadius: 6, overflow: 'hidden', marginBottom: 8, background: '#fff' }}>
          <img src={preview.dataUrl} alt={t('导入的平面图','Imported artwork')} style={{ width: '100%', maxHeight:260, objectFit:'contain',display:'block' }}/>
        </div>
        <div style={meta}>{preview.img.naturalWidth} × {preview.img.naturalHeight} px</div>
        {!placedLayer && <>
          {stale && <>
            <p role="alert" style={meta}>{t('工程已修改，请按当前刀版重新核对图片。','The project changed. Check the image against the new dieline.')}</p>
            <button className="button full-width" disabled={busy} onClick={()=>{
              setPreview({...preview,context:artworkContext(selected)});setError('');
            }}>{t('按当前工程重新预览','Preview again')}</button>
          </>}
          {preview.frame && !preview.removed && <div style={meta}>
            检测到疑似围边。可在对话中修改原图，或在本机试裁。
            <PromptCopy label={t('复制去框提示词','Copy border removal prompt')} text={t(DEFRAME_PROMPT,'Extend the pattern to all four edges. Remove the frame and keep the original scale, artwork, composition and canvas size.')}/>
            <button className="button full-width" disabled={disabled} onClick={trimPreview}>{t('试裁围边','Try trimming')}</button>
          </div>}
          {preview.removed && <div style={meta}>
            已试裁左、上、右、下各 {preview.removed.join(' / ')} px。
            <button className="button full-width" disabled={busy} onClick={()=>setPreview({...preview.original,context:preview.context})}>{t('恢复未裁原图','Restore original')}</button>
          </div>}
          <select aria-label={t('主面适配方式','Image fit')} value={fit} disabled={disabled} onChange={e=>setFit(e.target.value)} style={selectSt}>
            <option value="cover">{t('铺满主面 · 边缘可能被裁','Fill panel · may crop')}</option>
            <option value="contain">{t('完整放入安全区','Fit safe area')}</option>
          </select>
          {resolution && <div style={meta}>新图层约 {dpiLabel(resolution.minimumDpi)} · {imageResolution(resolution.minimumDpi).label}</div>}
          <button className="button primary full-width" disabled={disabled} onClick={()=>placeToPanel(false)}>{t('放入主面板','Place on main panel')}</button>
          {selected && selected===preview.context.source && <div style={meta}>
            <button className="button full-width" disabled={disabled} onClick={()=>placeToPanel(true)}>{t('替换所选图片并保留位置','Replace image in place')}</button>
            {t('将沿用原尺寸和裁片。替换后请核对独立工艺蒙版。','Size and crop stay the same. Recheck any separate finish masks.')}
          </div>}
        </>}
        {placedLayer && <div role="status" style={meta}>{t(`已放入图层 #${placedLayer.id}。可以在图层列表继续调整或撤销。`,`Added layer #${placedLayer.id}. Open Layers to edit it or undo.`)}</div>}
      </>}
    </Block>
    {placedLayer && <SemanticCraftPanel selected={placedLayer} addL={addL} embDir={s.embDir}/>}
  </>;
}
