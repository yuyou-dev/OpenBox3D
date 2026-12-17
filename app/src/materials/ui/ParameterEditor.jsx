import React from 'react';
import './materials.css';
import { t, useLanguage } from '../../ui/language.js';
import { parameterOption, parameterText } from './labels.js';
import { PAPER_PRESETS } from '../substrates.js';
import { parameterSpecs } from '../parameters.js';
import { Range, ColorRow } from '../../ui/materialControls.jsx';

export function ParameterEditor({ category, values, onChange, scope = 'surface', disabled = false, paperColor }) {
  useLanguage();
  return <fieldset className="material-parameter-editor" disabled={disabled}>
    {parameterSpecs(category).filter(spec => !spec.when || values[Object.keys(spec.when)[0]] === Object.values(spec.when)[0]).map(spec => {
      const { label, description } = parameterText(spec);
      const value = values[spec.key] ?? spec.default;
      const globalOnly = scope === 'layers' && spec.scope === 'finish-default';
      return <fieldset className="material-parameter" key={spec.key} title={description} disabled={globalOnly}>
        {spec.enum ? <label className="field">{label}<select aria-label={label} value={value} disabled={globalOnly} onChange={e => onChange({ [spec.key]: e.target.value })}>{spec.enum.map(v => <option key={v} value={v} disabled={scope === 'layers' && spec.key === 'embModel3d' && v === 'legacy'}>{parameterOption(spec.key, v)}</option>)}</select></label>
          : spec.color ? <><ColorRow label={label} value={value || paperColor || PAPER_PRESETS.find(p => p.id === values.paper3d)?.color || '#f4f1e8'} onChange={v => onChange({ [spec.key]: v })} />{spec.key === 'paperTint3d' && <button className="material-text-button" type="button" onClick={() => onChange({ paperTint3d: '' })}>{t('使用纸种原色','Restore paper color')}</button>}</>
          : spec.boolean ? <label className="material-check"><input type="checkbox" checked={value} onChange={e => onChange({ [spec.key]: e.target.checked })} />{label}</label>
          : <Range label={label} value={value} min={spec.range[0]} max={spec.range[1]} step={spec.unit === 'mm' && spec.key === 'grainScale' ? .1 : .01} suffix={spec.unit === 'mm' ? 'mm' : ''} onChange={v => onChange({ [spec.key]: v })} />}
        {globalOnly && <small className="muted">{t('当前渲染器仅支持全局调整','Adjust this setting in the project defaults.')}</small>}
        <small className="material-param-help">{description}</small>
      </fieldset>;
    })}
  </fieldset>;
}
