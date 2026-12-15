import React from 'react';
import './materials.css';
import { PAPER_PRESETS, FILM_PRESETS } from '../substrates.js';
import { parameterSpecs } from '../parameters.js';
import { Range, ColorRow } from '../../ui/materialControls.jsx';

export function ParameterEditor({ category, values, onChange, scope = 'surface', disabled = false, paperColor }) {
  return <fieldset className="material-parameter-editor" disabled={disabled}>
    {parameterSpecs(category).filter(spec => !spec.when || values[Object.keys(spec.when)[0]] === Object.values(spec.when)[0]).map(spec => {
      const value = values[spec.key] ?? spec.default;
      const globalOnly = scope === 'layers' && spec.scope === 'finish-default';
      return <fieldset className="material-parameter" key={spec.key} title={spec.description} disabled={globalOnly}>
        {spec.enum ? <label className="field">{spec.label}<select aria-label={spec.label} value={value} disabled={globalOnly} onChange={e => onChange({ [spec.key]: e.target.value })}>{spec.enum.map(v => <option key={v} value={v} disabled={scope === 'layers' && spec.key === 'embModel3d' && v === 'legacy'}>{spec.key === 'ropeWeave3d' ? ({legacy:'保持原附件',smooth:'光滑提绳',braided:'编织提绳'}[v]) : v === 'fiber' ? '非周期纤维与涂层' : v === 'heightfield' ? '毫米高度场' : v === 'legacy' ? '旧版兼容' : v === 'smooth' ? '平滑柔边' : v === 'outline' ? '轮廓剖面' : v === 'luminance' ? '灰度高度图' : v === 'bevel' ? '线性斜面' : PAPER_PRESETS.find(p => p.id === v)?.name || FILM_PRESETS.find(p => p.id === v)?.name || v}</option>)}</select></label>
          : spec.color ? <><ColorRow label={spec.label} value={value || paperColor || PAPER_PRESETS.find(p => p.id === values.paper3d)?.color || '#f4f1e8'} onChange={v => onChange({ [spec.key]: v })} />{spec.key === 'paperTint3d' && <button className="material-text-button" type="button" onClick={() => onChange({ paperTint3d: '' })}>使用纸种原色</button>}</>
          : spec.boolean ? <label className="material-check"><input type="checkbox" checked={value} onChange={e => onChange({ [spec.key]: e.target.checked })} />{spec.label}</label>
          : <Range label={spec.label} value={value} min={spec.range[0]} max={spec.range[1]} step={spec.unit === 'mm' && spec.key === 'grainScale' ? .1 : .01} suffix={spec.unit === 'mm' ? 'mm' : ''} onChange={v => onChange({ [spec.key]: v })} />}
        {globalOnly && <small className="muted">当前渲染器仅支持全局调整</small>}
        <small className="material-param-help">{spec.description}</small>
      </fieldset>;
    })}
  </fieldset>;
}
