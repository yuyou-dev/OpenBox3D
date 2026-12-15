// 手选候选 → 通用质量门禁 → 用户确认 → PBR 灰度层
import React, { useEffect, useRef, useState } from 'react';
import { store } from '../state/store.js';
import { isDataImage } from '../assets/assets.js';
import { ArtworkPicker, PromptCopy, currentArtwork } from './ImageReferences.jsx';
import {
  cleanTarget, extractSemanticMaskCandidates, semanticReviewCandidates, semanticReviewCandidate,
  artworkThumbnail, cutoutPrompt, semanticIsolatePrompt, semanticDirectMaskPrompt, semanticAlphaMaskPrompt
} from '../design/ai.js';
import { ST, Block, inputSt, selectSt, btnSt } from './widgets.jsx';

const localPreview = value => typeof value==='string' && isDataImage(value) ? value : undefined;
const FINISHES = [
  ['foil', '烫金'],
  ['silver', '烫银'],
  ['uv', '局部 UV'],
  ['gloss', '亮面'],
  ['emboss', '压纹'],
  ['holo', '镭射']
];
export function semanticCraftDisabledReason(selected) {
  if (!selected) return '请先选择一个图片图层。';
  if (selected.kind !== 'image') return '仅普通栅格图片支持语义提取。';
  if (!selected.imgSrc || !selected.img) return '图片占位图不支持提取，请先上传真实图片。';
  if (!isDataImage(selected.imgSrc) && !/^\/api\/project\/assets\/content\?key=[a-f0-9]{64}\.(png|jpg|webp)$/.test(selected.imgSrc))
    return '请先将原图嵌入工程。';
  if (selected.finish && selected.finish !== 'none') return '已有工艺属性的图层不能再次提取，请选择原始四色图片。';
  return '';
}

function inheritedPlacement(source) {
  const out = {
    panelId: source.panelId,
    ...(source.scope === 'sheet' ? { scope: 'sheet' } : {}),
    x: source.x, y: source.y, w: source.w, h: source.h,
    rot: source.rot || 0,
    opacity: source.opacity == null ? 1 : source.opacity
  };
  if (source.crop) out.crop = source.crop.slice();
  return out;
}

export function SemanticMaskReview({ review, active, onActive, mode, onMode, busy, stale, onConfirm, onCancel, onRetry }) {
  if (!review) return null;
  const candidates = semanticReviewCandidates(review.result);
  const selectedIndex=Number.isInteger(active)?Math.max(0,Math.min(active,candidates.length-1)):0;
  const candidate = candidates[selectedIndex];
  if(!candidate)return null;
  const stats = candidate.stats, validCount=candidates.filter(item=>item.valid).length;
  const previewUrl = localPreview(mode==='raw'||!candidate.maskUrl ? candidate.rawUrl : candidate.maskUrl);
  const overlay = mode==='overlay'&&!!candidate.maskUrl;
  const low = review.result.confidence !== 'high';
  return (
    <div style={{ marginTop: 9, padding: 8, border: `1px solid ${low ? "var(--hairline)" : "var(--create)"}`, borderRadius: 6, background: "var(--surface)" }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'center', marginBottom: 6 }}>
        <strong style={{ fontSize: 11, color: "var(--ink)" }}>本次结果 {candidates.length} 项 · 可用蒙版 {validCount} 张</strong>
        {stats && <span style={{ fontSize: 9.5, color: "var(--muted)" }}>覆盖 {(stats.coverage * 100).toFixed(1)}%</span>}
      </div>
      {candidates.length > 1 && (
        <div role="group" aria-label="提取结果选择" style={{ display: 'grid', gridTemplateColumns:'repeat(2,minmax(0,1fr))', gap: 5, marginBottom: 6 }}>
          {candidates.map((item, index) => (
            <button key={item.source} aria-label={`查看结果 ${index+1}：${item.label||item.source}`} aria-pressed={candidate===item} onClick={() => onActive(index)} disabled={busy} style={{ ...btnSt, minWidth:0, padding: '5px', fontSize: 10, whiteSpace:'normal', overflowWrap:'anywhere', borderColor:active===index?"var(--pink)":"var(--hairline)", background: active === index ? "var(--pink-soft)" : "var(--surface)", color:"var(--ink)" }}>
              {(item.maskUrl||item.rawUrl)&&<img src={localPreview(item.maskUrl||item.rawUrl)} alt="" loading="lazy" style={{width:'100%',height:64,objectFit:'contain',background:'var(--ink)',display:'block',marginBottom:4}}/>}
              {index+1}. {item.label||item.source}<br/>
              <span style={{color:item.valid?"var(--create)":"var(--pink)"}}>{item.kind==='reference'?'中间图 · 仅参考':item.valid?'可选择创建':'未通过 · 可查看'}</span>
            </button>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: 5, marginBottom: 6 }}>
        <button onClick={() => onMode('mask')} disabled={!candidate.maskUrl} style={{ ...btnSt, flex: 1, padding: '4px 2px', fontSize: 11, background: mode === 'mask' ? "var(--hairline)" : "var(--surface)" }}>黑白蒙版</button>
        <button onClick={() => onMode('overlay')} disabled={!candidate.maskUrl} style={{ ...btnSt, flex: 1, padding: '4px 2px', fontSize: 11, background: mode === 'overlay' ? "var(--hairline)" : "var(--surface)" }}>叠加原图</button>
        <button onClick={() => onMode('raw')} disabled={!candidate.rawUrl} style={{...btnSt,flex:1,padding:'4px 2px',fontSize:11,background:mode==='raw'?"var(--hairline)":"var(--surface)"}}>导入原图</button>
      </div>
      <div style={{ position: 'relative', overflow: 'hidden', borderRadius: 4, border: "1px solid var(--hairline)", background: 'var(--ink)', marginBottom: 6 }}>
        {overlay && <img src={localPreview(review.overlayUrl)} alt="工艺原图" style={{ width: '100%', maxHeight:300, objectFit:'contain', display: 'block' }} />}
        {previewUrl ? <img
          src={previewUrl}
          alt={`当前结果：${candidate.label||candidate.source}`}
          style={overlay
            ? { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', opacity: 0.62, mixBlendMode: 'screen' }
            : { width: '100%', maxHeight:300, objectFit:'contain', display: 'block' }}
        /> : <div style={{padding:20,color:'#fff',fontSize:11}}>该步骤没有可显示的图片</div>}
      </div>
      <div style={{ fontSize: 9.5, color: "var(--muted)", lineHeight: 1.45, marginBottom: 7 }}>
        {stats && <>灰度分离 {(stats.separation * 100).toFixed(0)}% · 边缘前景 {(stats.edgeCoverage * 100).toFixed(1)}%<br/></>}
        {validCount>1 ? (low?'可用候选差异较大，请对照原图确认':'可用候选结果较一致') : validCount===1?'请叠加原图确认范围和套准':'暂无合格蒙版，请按下方原因检查原文件'}
        {!candidate.valid&&<div role="status" style={{color:"var(--danger)",marginTop:5}}>{(candidate.reasons||['该结果不可创建工艺层']).join('；')}</div>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
        {stale && <div role="alert" style={{gridColumn:'1/-1',color:"var(--danger)",fontSize:12}}>工程已修改，请重新选择蒙版。</div>}
        <button onClick={onConfirm} disabled={stale||busy||!candidate.valid||!candidate.maskImg} style={{ ...btnSt, background: candidate.valid?"var(--accent-bg)":"var(--muted)", color: '#fff', border: 'none' }}>确认创建</button>
        <button onClick={onRetry} disabled={busy} style={btnSt}>另选文件</button>
        <button onClick={onCancel} disabled={busy} style={{ ...btnSt, gridColumn: '1 / -1', color: "var(--pink)" }}>取消候选</button>
      </div>
    </div>
  );
}

const INPUTS = {
  mask:['黑底白色蒙版','白色选中、黑色留空。轻度清理灰雾，保留边缘过渡。'],
  gray:['工艺灰度图','黑色留空，白色覆盖，中间灰按亮度保留。灰阶表示覆盖量。'],
  alpha:['透明底图','直接取真实透明度作为工艺覆盖。请勿使用画出的棋盘格。'],
  isolated:['白底隔离图','将白底上的目标转为工艺灰度。指定对象后按轮廓提取。']
};

function maskPrompt(mode,finish,target,finishName) {
  const subject=cleanTarget(target);
  if (mode==='isolated') {
    if (subject) return semanticIsolatePrompt(subject);
    return ['foil','emboss'].includes(finish) ? cutoutPrompt(finish,'') : '';
  }
  if (!subject) return '';
  if (mode==='mask') return semanticDirectMaskPrompt(subject);
  const output = mode==='alpha' ? '保留目标的真实透明度，其余区域完全透明，输出透明背景 PNG。'
    : '用灰度表达工艺覆盖量。目标处白色代表满覆盖，纯黑背景代表没有覆盖，中间灰表示过渡强度。';
  return '为「'+subject+'」制作'+finishName+'独立蒙版。'+output+'严格保留原图像素尺寸和位置，不裁切、不重绘，不添加说明或阴影。';
}

export function SemanticCraftPanel({ selected, addL, embDir, onCreated }) {
  const [target, setTarget] = useState('');
  const [finish, setFinish] = useState('foil');
  const [mode,setMode] = useState('mask');
  const [direction,setDirection] = useState(embDir || 'up');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [review, setReview] = useState(null);
  const [active, setActive] = useState(0);
  const [previewMode, setPreviewMode] = useState('mask');
  const alive = useRef(true);
  const requestSeq = useRef(0);
  const inFlight = useRef(false);
  const picker = useRef(null);
  const projectId = store.get().projectId;

  useEffect(() => {
    alive.current=true;
    return () => { alive.current=false; requestSeq.current++; };
  }, []);
  useEffect(() => {
    requestSeq.current++;
    inFlight.current = false;
    setBusy(false);
    setTarget('');
    setError('');
    setNote('');
    setReview(null);
  }, [projectId, selected && selected.id, selected && selected.imgSrc]);
  useEffect(()=>setDirection(embDir || 'up'),[embDir]);

  const reason = semanticCraftDisabledReason(selected);
  const finishName = (FINISHES.find(x => x[0] === finish) || FINISHES[0])[1];

  async function extract(files,context) {
    if (inFlight.current) return;
    if (reason) { setError(reason); return; }
    if (typeof addL !== 'function') { setError('语义提取面板尚未连接图层创建入口。'); return; }
    if (selected !== context.source || !currentArtwork(context)) {
      setError('工程或源图层已改变，请重新选择蒙版。'); return;
    }
    const source = selected;
    const requestId = ++requestSeq.current;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setNote('');
    setReview(null);
    try {
      const result = await extractSemanticMaskCandidates({sourceImage:source.img,files,target,mode,finish});
      if (!alive.current || requestId !== requestSeq.current) return;
      if (!currentArtwork(context)) throw Error('工程已改变，请重新选择蒙版。');
      setActive(0);
      setPreviewMode('mask');
      setReview({sourceId:source.id,sourceImgSrc:source.imgSrc,overlayUrl:artworkThumbnail(source.img),
        target:result.target || '手选蒙版',finish,embDir:direction,context,result});
    } catch (e) {
      if (alive.current && requestId === requestSeq.current) setError(String(e && e.message || e).slice(0, 200));
    } finally {
      if (requestId === requestSeq.current) {
        inFlight.current = false;
        if (alive.current) setBusy(false);
      }
    }
  }

  function cancelReview() {
    requestSeq.current++;
    inFlight.current = false;
    setBusy(false);
    setReview(null);
    setNote('');
    setError('');
  }

  function confirmReview() {
    if (!review || busy) return;
    const source = store.get().layers.find(layer => layer.id === review.sourceId);
    if (!source || source !== selected || source.imgSrc !== review.sourceImgSrc || !currentArtwork(review.context)) {
      setReview(null);
      setError('工程或源图片已改变，请重新核对并选择蒙版。');
      return;
    }
    const currentReason = semanticCraftDisabledReason(source);
    if (currentReason) {
      setReview(null);
      setError(`源图层状态已变化：${currentReason}`);
      return;
    }
    const candidate = semanticReviewCandidate(review.result,active);
    if(!candidate?.valid||!candidate.maskImg){setError('请选择通过检查的蒙版；中间图或未通过结果不能创建工艺层。');return;}
    const placement = inheritedPlacement(source);
    let createdId;
    addL(id => {
      createdId = id;
      return {
        id,
        kind: 'image',
        ...placement,
        content: `${(FINISHES.find(x => x[0] === review.finish) || FINISHES[0])[1]}·${review.target}`,
        finish: review.finish,
        ...(review.finish === 'emboss' ? { embDir: review.embDir } : {}),
        visible: true,
        locked: false,
        maskMode: 'luminance-alpha',
        imgSrc: candidate.maskUrl,
        img: candidate.maskImg,
        imgW: candidate.maskImg.naturalWidth,
        imgH: candidate.maskImg.naturalHeight,
        pxw: candidate.maskImg.naturalWidth
      };
    });
    if (!store.get().layers.some(layer => layer.id === createdId && layer.img === candidate.maskImg)) {
      setError('未创建工艺图层，请检查锁定与关联状态。'); return;
    }
    setReview(null);
    setNote(`已确认“${review.target}”并创建工艺图层。`);
    if (onCreated) {
      try { onCreated({ sourceId: source.id, finish: review.finish, target: review.target, coverage: candidate.stats.coverage }); } catch { /* 图层已创建，回调错误不回滚 */ }
    }
  }

  const disabled=!!reason || busy || !!review;
  const help={fontSize:12,color:'var(--muted)',lineHeight:1.55,margin:'7px 0'};
  const prompt=maskPrompt(mode,finish,target,finishName);
  return (
    <Block>
      <ST>语义工艺蒙版</ST>
      {reason ? <p style={help}>{reason}</p> : <>
        <div style={help}>请按未裁切原图 {selected.img.naturalWidth} × {selected.img.naturalHeight} px 制作同画布蒙版，最多同时检查两张。</div>
        <input
          value={target}
          onChange={e => { setTarget(e.target.value); setReview(null); }}
          disabled={disabled}
          maxLength={80}
          placeholder="提取对象，如标题文字（已有文件可留空）"
          aria-label="语义提取对象"
          style={{ ...inputSt, marginBottom: 7, fontFamily: 'inherit' }}
        />
        <div style={{display:'flex',gap:6,marginBottom:7}}>
          <select value={finish} onChange={e=>setFinish(e.target.value)} aria-label="工艺类型" disabled={disabled} style={{...selectSt,flex:1}}>
            {FINISHES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {finish==='emboss' && <select value={review?.embDir || direction} onChange={e=>setDirection(e.target.value)}
            aria-label="压纹方向" disabled={disabled} style={{...selectSt,flex:1}}>
            <option value="up">击凸</option><option value="down">击凹</option>
          </select>}
        </div>
        <select aria-label="蒙版来源" value={mode} disabled={disabled} onChange={e=>setMode(e.target.value)} style={selectSt}>
          {Object.entries(INPUTS).map(([id,[label]])=><option key={id} value={id}>{label}</option>)}
        </select>
        <div style={help}>{INPUTS[mode][1]}{mode==='isolated' && finish==='foil' && !cleanTarget(target) && ' 未指定对象时只保留明亮金色。'}</div>
        {!review && <>
          {prompt ? <PromptCopy label="复制蒙版提示词" text={prompt}/> : <div style={help}>填写对象即可复制给自选图像工具的提示词。</div>}
          {mode==='isolated' && cleanTarget(target) && <details style={help}>
            <summary>已有白底隔离图，需要黑白蒙版</summary>
            <PromptCopy label="复制隔离图转蒙版提示词" text={semanticAlphaMaskPrompt(target)}/>
            返回文件请选择“黑底白色蒙版”检查。
          </details>}
        </>}
        <div hidden={!!review}>
          <ArtworkPicker label={busy?'检查中…':'选择本机蒙版'} source={selected} multiple inputRef={picker}
            disabled={!!reason || busy} onFiles={extract}/>
        </div>
        <SemanticMaskReview
          review={review}
          active={active}
          onActive={setActive}
          mode={previewMode}
          onMode={setPreviewMode}
          busy={busy}
          stale={!!review && !currentArtwork(review.context)}
          onConfirm={confirmReview}
          onCancel={cancelReview}
          onRetry={()=>picker.current.click()}
        />
      </>}
      {error && <div role="alert" style={{ marginTop: 8, fontSize: 12, color: "var(--danger)", lineHeight: 1.5, wordBreak: 'break-all' }}>{error}</div>}
      {note && <div role="status" style={{ marginTop: 8, fontSize: 12, color: "var(--create)", lineHeight: 1.5 }}>{note}</div>}
    </Block>
  );
}
