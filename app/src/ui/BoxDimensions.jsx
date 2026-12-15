import React from 'react';
import { store } from '../state/store.js';
import { parameterSpecOf } from '../dieline/parameterSpecs.js';
import { dimensionPatch } from '../dieline/parameterChanges.js';
import { NumberInput, inputSt, btnSt } from './widgets.jsx';

export const commitDimension = spec => value =>
  store.set(st => dimensionPatch(st, spec, value, store.mat().t));

export function ArtworkDimensions({ s, tplName, panel, safePanel }) {
  const parameterSpec = parameterSpecOf(s.tpl);
  return (
    <div style={{ marginBottom: 9, padding: '9px 10px', border: "1px solid var(--hairline)", borderRadius: 6, background: "var(--pink-soft)" }}>
      <div style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.55 }}>
        <b style={{ color: "var(--ink)" }}>{tplName}主面板</b>　展开 {Math.round((panel[2] - panel[0]) * 10) / 10}×{Math.round((panel[3] - panel[1]) * 10) / 10} mm<br />
        安全内容区 {Math.round((safePanel[2] - safePanel[0]) * 10) / 10}×{Math.round((safePanel[3] - safePanel[1]) * 10) / 10} mm（不是面板裁切尺寸）
      </div>
      <div style={{ marginTop: 5, fontSize: 12, color: "var(--pink)", fontWeight: 700 }}>{parameterSpec.title}</div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(3, parameterSpec.dimensions.length)}, minmax(0, 1fr))`, gap: 6, marginTop: 7 }}>
        {parameterSpec.dimensions.map(p => (
          <label key={p.key} title={p.meaning} style={{ fontSize: 12, color: "var(--muted)" }}>{p.label}<NumberInput min={p.minimum} max={p.maximum} step={p.step} value={s[p.key]} onCommit={commitDimension(p)} style={{ ...inputSt, marginTop: 3, marginBottom: 0, padding: '6px 7px' }} /></label>
        ))}
      </div>
      <div style={{ marginTop: 6, fontSize: 12, color: "var(--muted)", lineHeight: 1.45 }}>{parameterSpec.dimensions.map(p => `${p.label}：${p.meaning}`).join('；')}</div>
      <button onClick={() => store.set({ view: 'structure' })} style={{ ...btnSt, width: '100%', marginTop: 7, padding: '6px 0' }}>到结构页调整完整刀版参数</button>
    </div>
  );
}
