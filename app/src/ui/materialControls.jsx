// 材质共享控件与工程缩略图抓取
import React, { useState } from 'react';
import { t } from './language.js';

export const mono = { fontFamily: "var(--mono)", fontSize: 12, color: "var(--pink)" };

export function draftKey(e,draft,setDraft) {
  if (e.nativeEvent.isComposing) return;
  if (e.key==='Enter') e.currentTarget.blur();
  if (e.key==='Escape' && draft!==null) {
    e.preventDefault();
    setDraft(null);
  }
}

const clampStep = (v, min, max, step) => Math.min(max, Math.max(min, +(Math.round(v / step) * step).toFixed(6)));

export function Range({ label, value, min, max, step = 0.01, suffix = '', onChange }) {
  const dec = step < 0.1 ? 2 : (step % 1 ? 1 : 0);
  const [draft, setDraft] = useState(null); // 编辑中草稿；null=跟随滑杆值
  const commit = () => {
    if (draft === null) return;
    const n = draft.trim()==='' ? NaN : Number(draft);
    setDraft(null);
    if (!Number.isFinite(n)) return; // 非法输入直接丢弃，不回写
    const v = clampStep(n, min, max, step);
    if (v !== value) onChange(v);
  };
  return <div style={{ marginTop: 8 }}>
    <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 3 }}>{label}</div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
      <input aria-label={label} aria-valuetext={value+suffix} type="range" value={value} min={min} max={max} step={step} onInput={e => onChange(+e.currentTarget.value)} style={{ flex: 1, minWidth: 0, accentColor: "var(--pink)", margin: 0 }} />
      <input aria-label={label + t(' 数值', ' value')} aria-description={suffix || undefined} inputMode="decimal" value={draft !== null ? draft : Number(value).toFixed(dec)}
        onChange={e => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={e=>draftKey(e,draft,setDraft)}
        style={{ ...mono, width: 54, flex: 'none', padding: '3px 4px', textAlign: 'right', border: "1px solid var(--hairline)", borderRadius: 4, background: 'var(--surface)' }} />
      {suffix && <span style={{ ...mono, flex: 'none', marginLeft: -3 }}>{suffix}</span>}
    </div>
  </div>;
}

export function ColorRow({ label, value, onChange }) {
  return <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, fontSize: 12, color: "var(--muted)" }}>
    <span>{label}</span><input aria-label={label} type="color" value={value} onChange={e => onChange(e.target.value)} />
  </div>;
}

// 从主预览 renderer 抓 JPEG 缩略图（preserveDrawingBuffer 已开；先离屏缩到 ~160px 宽，控制 localStorage 体积）
export function captureThumb(engineRef, width = 160) {
  const eng = engineRef && engineRef.current;
  if (!eng?.ready || !eng.renderer?.domElement || eng.contextLost()) return '';
  try {
    if(eng.progressive)eng.requestRender(); // Restore the accumulated view after capture.
    eng.renderFrame(); // Static cover: optional live motion does not change the saved thumbnail.
    if (eng.contextLost()) return '';
    const src = eng.renderer.domElement, scale = width / src.width;
    const c = document.createElement('canvas');
    c.width = width; c.height = Math.max(1, Math.round(src.height * scale));
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.6);
  } catch (_) { return ''; }
}
