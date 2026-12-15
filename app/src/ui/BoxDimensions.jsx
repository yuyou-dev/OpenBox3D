import React from 'react';
import { store } from '../state/store.js';
import { parameterSpecOf } from '../dieline/parameterSpecs.js';
import { dimensionPatch } from '../dieline/parameterChanges.js';
import { NumberInput, inputSt, btnSt } from './widgets.jsx';
import {t, templateLabel} from './language.js';

// Match the template's wording. The same L/W/H keys describe different axes on a drawer and a sleeve.
const sizes = {
  '管式盒内尺寸 · mm': 'Carton inside dimensions · mm',
  '圆窗管式盒内尺寸 · mm': 'Window carton inside dimensions · mm',
  '套筒成品内尺寸 · mm': 'Sleeve inside dimensions · mm',
  '内盒尺寸 · mm': 'Drawer inside dimensions · mm',
  '底盒内尺寸 · mm': 'Base inside dimensions · mm',
  '正面内宽 L': 'Width L', '侧面内深 W': 'Depth W', '盒身内高 H': 'Height H',
  '套筒深度 L': 'Depth L', '截面内宽 W': 'Width W', '截面内高 H': 'Height H',
  '抽拉方向内长 L': 'Length L', '内盒净宽 W': 'Width W', '内盒墙高 H': 'Height H',
  '底盒内宽 L': 'Width L', '底盒内深 W': 'Depth W', '底盒墙高 H': 'Height H',
  '纵向糊口': 'Glue flap',
  '成盒后正面方向的净宽': 'inside width across the front',
  '成盒后侧面方向的净深': 'inside depth from front to back',
  '顶底压痕之间的净高': 'between the top and bottom creases',
  '套筒两端开口之间的轴向净深': 'between the two open ends',
  '套筒主展示面方向的截面净宽': 'inside width across the main panel',
  '套筒侧面方向的截面净高': 'inside height of the opening',
  '抽屉进出套筒方向的内长': 'inside length in the sliding direction',
  '垂直抽拉方向的内盒净宽': 'inside width across the drawer',
  '内盒托盘墙板高度': 'drawer wall height',
  '底盒左右方向净宽': 'inside width from left to right',
  '底盒前后方向净深': 'inside depth from front to back',
  '底盒墙板成型高度': 'height of the folded base wall',
  '管身纵向粘合片宽度': 'width of the side seam flap',
  '管身纵向粘合片展开宽度': 'flat width of the side seam flap',
  '套筒纵向粘合片宽度': 'width of the sleeve seam flap'
};
export const dimensionText = text => t(text, sizes[text] || text);
function meaningOf(p) {
  if (p.meaning === p.label + '；沿用母型成品内尺寸口径，最终压线与纸厚补偿须核型') {
    return t(p.meaning, 'inside dimension of the base carton');
  }
  return dimensionText(p.meaning);
}
export function dimensionNotes(fields) {
  return fields.map(p => t(`${p.label}：${p.meaning}`, `${dimensionText(p.label)} — ${meaningOf(p)}`)).join(t('；', '. '));
}

export const commitDimension = spec => value =>
  store.set(st => dimensionPatch(st, spec, value, store.mat().t));

export function ArtworkDimensions({ s, tplName, panel, safePanel }) {
  const parameterSpec = parameterSpecOf(s.tpl);
  return (
    <div style={{ marginBottom: 9, padding: '9px 10px', border: "1px solid var(--hairline)", borderRadius: 6, background: "var(--pink-soft)" }}>
      <div style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.55 }}>
        <b style={{ color: "var(--ink)" }}>{templateLabel(tplName)}{t('主面板',' · main panel')}</b>{t('　展开 ', ' · Flat size ')}{Math.round((panel[2] - panel[0]) * 10) / 10}×{Math.round((panel[3] - panel[1]) * 10) / 10} mm<br />
        {t('安全内容区 ', 'Safe area ')}{Math.round((safePanel[2] - safePanel[0]) * 10) / 10}×{Math.round((safePanel[3] - safePanel[1]) * 10) / 10} mm{t('（不是面板裁切尺寸）',' (keep text inside this area)')}
      </div>
      <div style={{ marginTop: 5, fontSize: 12, color: "var(--pink)", fontWeight: 700 }}>{dimensionText(parameterSpec.title)}</div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(3, parameterSpec.dimensions.length)}, minmax(0, 1fr))`, gap: 6, marginTop: 7 }}>
        {parameterSpec.dimensions.map(p => (
          <label key={p.key} title={meaningOf(p)} style={{ fontSize: 12, color: "var(--muted)" }}>{dimensionText(p.label)}<NumberInput min={p.minimum} max={p.maximum} step={p.step} value={s[p.key]} onCommit={commitDimension(p)} style={{ ...inputSt, marginTop: 3, marginBottom: 0, padding: '6px 7px' }} /></label>
        ))}
      </div>
      <div style={{ marginTop: 6, fontSize: 12, color: "var(--muted)", lineHeight: 1.45 }}>{dimensionNotes(parameterSpec.dimensions)}</div>
      <button onClick={() => store.set({ view: 'structure' })} style={{ ...btnSt, width: '100%', marginTop: 7, padding: '6px 0' }}>{t('到结构页调整完整刀版参数','Edit dieline settings in Structure')}</button>
    </div>
  );
}
