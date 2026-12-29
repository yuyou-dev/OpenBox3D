import {t,templateLabel} from './language.js';
import { layerDomId } from '../design/identity.js';
// 盒型轻量预览：直接读取参数化二维几何生成 SVG，不创建 WebGL 上下文。
// 新模板只要登记 TPLS、参数契约并能由 geomOf 生成几何，就会自动得到真实展开预览。
import { holeConflicts, layerPolygon } from '../design/layerFootprint.js';
import { bboxOfPts } from '../design/containers.js';
import { readingAngle } from '../design/panelSpace.js';
import React, { useEffect, useMemo, useState } from 'react';
import { boxCatalogEntryOf } from '../catalog/boxCatalog.js';
import { geomOf } from '../dieline/geom.js';
import { defaultParameterValuesOf } from '../dieline/parameterSpecs.js';
import { rigidManufacturingView } from '../dieline/rigidProduction.js';
import { rigidWrapGeomOf } from '../dieline/rigidWrap.js';
import { roundTubeOverviewGeomOf } from '../dieline/roundTubeOverview.js';
import { specialtyEntryOf } from '../dieline/specialtyRegistry.js';
import { MATS, TPLS } from '../dieline/templates.js';

const cache = new Map();
const palette = {
  'folding-carton': { paper: '#f4f4f2', line: '#333333', wash: '#eeeeeb' },
  'corrugated-case': { paper: '#f4f4f2', line: '#333333', wash: '#eeeeeb' },
  'rigid-set-up-box': { paper: '#f4f4f2', line: '#333333', wash: '#eeeeeb' },
  'fitment-accessory': { paper: '#f4f4f2', line: '#333333', wash: '#eeeeeb' }
};

function previewOf(tpl, parameters) {
  const key = parameters ? JSON.stringify([tpl, parameters]) : tpl;
  if (cache.has(key)) { const hit = cache.get(key); cache.delete(key); cache.set(key, hit); return hit; }
  const runtime = TPLS.find(item => item.id === tpl);
  const entry = boxCatalogEntryOf(tpl);
  if (!runtime || !entry) return null;
  try {
    const params = { ...defaultParameterValuesOf(tpl), ...parameters };
    const mat = MATS.find(item => item.id === (parameters?.matId || runtime.defaultMatId)) || MATS[0];
    const state = { tpl, ...params, matId:mat.id, bleed: params.bleed ?? mat.bleed, ovr: params.ovr || {}, typeOvr: params.typeOvr || {} };
    const geom = entry.productClass==='rigid-set-up-box'&&state.parameterValues?.rigidProduction?rigidManufacturingView(geomOf(state,mat.t),'paper')
      : entry.productClass === 'paper-tube' ? roundTubeOverviewGeomOf(state, mat.t) : entry.productClass === 'rigid-set-up-box' && !specialtyEntryOf(entry.tplId) ? rigidWrapGeomOf(state, mat.t) : geomOf(state, mat.t);
    const sourceBounds = geom.sbb && geom.sbb.every(Number.isFinite) ? geom.sbb : geom.vbb;
    const width = Math.max(1, sourceBounds[2] - sourceBounds[0]), height = Math.max(1, sourceBounds[3] - sourceBounds[1]);
    const pad = Math.max(5, Math.min(width, height) * 0.08);
    const data = {
      geom,
      viewBox: [sourceBounds[0] - pad, sourceBounds[1] - pad, width + 2 * pad, height + 2 * pad].join(' '),
      colors: palette[entry.productClass] || palette['folding-carton'],
      code: runtime.code
    };
    cache.set(key, data);
    // 展开图按需缓存，但不随长期浏览上千款无限增长。
    if (cache.size > 64) cache.delete(cache.keys().next().value);
    return data;
  } catch (error) {
    if(error?.then)throw error;
    console.warn('[盒型预览] 几何生成失败：', tpl, error);
    return null;
  }
}

function ImpactOverlay({g,layers}) {
  return <g>
    {layers.filter(l=>l.visible!==false).map(l=><polygon key={layerDomId(l.id)} points={layerPolygon(l).join(' ')}
      fill={holeConflicts(l,g).length?'#d12534':'#3c6f97'} fillOpacity=".45" />)}
    {g.panels.filter(p=>p.up).map(p=>{
      const [x,y,X,Y]=bboxOfPts(p.pts);
      const hole=g.holes?.find(h=>h.panelId===p.panelId);
      const scale=Math.min(X-x,Y-y)*(hole ? .08 : .14);
      const cx=hole?x+scale*1.2:(x+X)/2, cy=hole?y+scale*1.5:(y+Y)/2;
      return <path key={p.panelId} d="M0 1 V-1 M-.6 -.4 L0 -1 .6 -.4"
        transform={`translate(${cx} ${cy}) rotate(${readingAngle[p.up]}) scale(${scale})`}
        stroke="#363c37" strokeWidth=".22" fill="none"/>;
    })}
    {g.holes?.map(h=><polygon key={h.id} points={h.pts.join(' ')} stroke="#be3646" fill="white" vectorEffect="non-scaling-stroke"/>)}
  </g>;
}

function StructureSvg({ data, compact, title, change }) {
  const { geom, colors } = data;
  return (
    <svg viewBox={data.viewBox} preserveAspectRatio="xMidYMid meet" aria-hidden="true" style={{ width: '100%', height: '100%', display: 'block', padding: compact ? 8 : 10, boxSizing: 'border-box' }}>
      <title>{`${title}${geom.displayOnly ? '整体展开示意 · 非生产刀版' : '参数化结构展开'}`}</title>
      <g style={{ filter: "drop-shadow(0 2px 2px rgba(0,0,0,.12))" }}>
        <path d={geom.fillPath} fill={colors.paper} stroke="none" fillRule="evenodd" />
      </g>
      {geom.boundaryPath && <path d={geom.boundaryPath} fill="none" stroke={colors.line} strokeWidth="1.25" strokeDasharray={geom.geometryKind === 'assembly-overview' ? undefined : '5 2.8'} vectorEffect="non-scaling-stroke" />}
      {geom.connectionPath && <path data-testid="assembly-connections" d={geom.connectionPath} fill="none" stroke="#4382bd" strokeWidth="1" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />}
      {geom.referencePath && <path d={geom.referencePath} fill="none" stroke="#6d6557" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />}
      <path d={geom.creasePath} fill="none" stroke="#43805a" strokeWidth="1" strokeDasharray="3 2" vectorEffect="non-scaling-stroke" opacity=".9" />
      <path d={geom.cutPath} fill="none" stroke={colors.line} strokeWidth="1.35" vectorEffect="non-scaling-stroke" />
      {geom.boardPath && <path d={geom.boardPath} fill="rgba(109,101,87,.06)" stroke="#6d6557" strokeWidth="1" strokeDasharray="3.5 2.2" vectorEffect="non-scaling-stroke" />}
      {change && !geom.displayOnly && <ImpactOverlay {...change} />}
    </svg>
  );
}

export function BoxTypePreview({ tpl, height = 164, label = '', compact = false, mode = 'three', preview3dUrl = '', parameters, change }) {
  const runtime = TPLS.find(item => item.id === tpl);
  const title = templateLabel(label || runtime?.name) || t('包装结构','Box');
  const [imageState, setImageState] = useState('loading');
  useEffect(() => setImageState('loading'), [tpl, preview3dUrl]);
  const needsStructure = mode === 'two' || imageState === 'error';
  // 默认 3D 图卡不计算刀版；仅悬浮/聚焦切到 2D，或静态图缺失时按需生成并缓存。
  const data = useMemo(() => needsStructure ? previewOf(tpl, parameters) : null, [tpl, needsStructure, parameters]);
  const previewHeight = compact ? Math.min(height, 126) : height;
  if (!runtime) return <div role="img" aria-label={`${title}待建模，无实物预览`} style={{ height: previewHeight, display: 'grid', placeItems: 'center', background: "var(--subtle)", color: "var(--muted)", fontSize: 12 }}>结构规划 · 待建模</div>;
  if (needsStructure && !data) return <div role="img" aria-label={title + t('预览不可用',' unavailable')} style={{ height: previewHeight, display: 'grid', placeItems: 'center' }}>{t('暂时无法生成结构预览','Preview unavailable')}</div>;
  const showThree = !needsStructure;
  const colors = data?.colors || palette[runtime?.productClass] || palette['folding-carton'];
  return (
    <div role="img" aria-label={title + (showThree ? t('三维白模预览',' 3D preview') : t('参数化结构展开预览',' dieline preview'))} style={{ position: 'relative', height: previewHeight, overflow: 'hidden', background: showThree ? '#e8e8e6' : '#f8f8f6' }}>
      {!showThree && <StructureSvg change={change} data={data} compact={compact} title={title} />}
      {showThree && imageState !== 'ready' && <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: "linear-gradient(110deg,#e8e8e6 20%,var(--subtle) 38%,#e8e8e6 56%)", backgroundSize: '220% 100%' }} />}
      {showThree && <img src={preview3dUrl || `${import.meta.env.BASE_URL}previews/box-types/${tpl}.png`} alt="" loading="lazy" decoding="async" onLoad={() => setImageState('ready')} onError={() => setImageState('error')}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', objectFit: 'contain', opacity: imageState === 'ready' ? 1 : 0, transition: 'opacity .18s ease' }} />}
      <span style={{ position: 'absolute', left: 8, top: 7, padding: '3px 6px', borderRadius: 4, border: '1px solid var(--hairline)', background: 'rgba(255,255,255,.95)', color: colors.line, fontFamily: "var(--mono)", fontSize: 11, fontWeight: 700, letterSpacing: '.04em' }}>{data?.code || runtime?.code || '—'}</span>
      <span style={{ position: 'absolute', right: 8, bottom: 6, padding: '2px 5px', borderRadius: 3, background: 'rgba(255,255,255,.9)', color: colors.line, fontSize: 11, letterSpacing: '.05em' }}>{showThree ? t('3D 白模','3D form') : data?.geom.displayOnly ? t('面纸结构','Wrap') : t('参数化展开','Dieline')}</span>
    </div>
  );
}
