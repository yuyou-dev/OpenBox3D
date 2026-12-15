// 全局基础控件；尺寸与颜色来自 workspace.css 设计变量。
import React from 'react';

export const C = { ink: "var(--ink)", brand: "var(--pink)", paper: "var(--subtle)", panel: "var(--surface)", bd: "var(--hairline)", bd2: "var(--hairline)", mut: "var(--muted)", dim: "var(--muted)" };

export const inputSt = { width: '100%', boxSizing: 'border-box', padding: 'var(--control-padding)', border: "1px solid var(--hairline)", borderRadius: 'var(--control-radius)', background: 'var(--surface)', fontFamily: "var(--mono)", fontSize: 'var(--control-font-size)', color: C.ink };
export const selectSt = { ...inputSt, fontFamily: 'inherit' };
export const btnSt = { padding: 'var(--control-padding)', borderRadius: 'var(--control-radius)', border: "1px solid var(--hairline)", background: 'var(--surface)', cursor: 'pointer', fontSize: 13, color: "var(--ink)", whiteSpace: 'nowrap' };

export function ST({ children, style }) {
  return <div style={{ fontSize: 12, letterSpacing: '0.18em', color: C.mut, fontWeight: 700, marginBottom: 9, ...style }}>{children}</div>;
}

export function Block({ children, style }) {
  return <div style={{ padding: 14, borderBottom: "1px solid var(--hairline)", ...style }}>{children}</div>;
}

export function Toggle({ on, onClick, label = '切换', disabled = false }) {
  return (
    <button type="button" role="switch" disabled={disabled} aria-checked={!!on} aria-label={label} onClick={onClick} style={{ border: 0, padding: 0, ...{ cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? .5 : 1, width: 30, height: 16, borderRadius: 99, background: on ? C.brand : "var(--hairline)", position: 'relative', transition: 'background .15s', flex: 'none' } }}>
      <span style={{ position: 'absolute', top: 2, left: on ? 16 : 2, width: 12, height: 12, borderRadius: 99, background: 'var(--surface)', transition: 'left .15s' }} />
    </button>
  );
}

export function ToggleRow({ label, on, onClick }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '5px 0' }}>
      <span style={{ fontSize: 'var(--control-font-size)', color: "var(--ink)" }}>{label}</span>
      <Toggle on={on} onClick={onClick} label={label} />
    </div>
  );
}

export function NumField({ label, value, onChange, step, style }) {
  return (
    <div style={style}>
      <div style={{ fontSize: 12, color: C.mut, marginBottom: 3 }}>{label}</div>
      <input aria-label={label} type="number" step={step} value={value} onChange={e => onChange(e)} style={inputSt} />
    </div>
  );
}

export function Note({ children }) {
  return (
    <div style={{ background: "var(--subtle)", border: "1px solid var(--hairline)", borderRadius: 'var(--control-radius)', padding: '10px 12px', fontSize: 12, lineHeight: 1.65, color: "var(--muted)" }}>
      {children}
    </div>
  );
}

export function KV({ k, v, mono = true }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '4px 0', fontSize: 12 }}>
      <span style={{ color: "var(--muted)", whiteSpace: 'nowrap' }}>{k}</span>
      <span style={{ fontFamily: mono ? "var(--mono)" : 'inherit', color: C.ink, textAlign: 'right' }}>{v}</span>
    </div>
  );
}
