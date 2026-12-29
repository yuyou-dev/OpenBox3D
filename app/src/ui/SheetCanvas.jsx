import {t as tr, useLanguage} from './language.js';
import { paperColorOf } from '../materials/substrates.js';
import { PaperGuides } from './RigidPaper.jsx';
import { boxCatalogEntryOf } from '../catalog/boxCatalog.js';
import { paperTargets } from '../design/rigidPaper.js';
import { sheetPoint } from '../design/panelSpace.js';
import { layerDomId } from '../design/identity.js';
import { snapAxis, snapGuideLines, zoomAt } from '../design/canvas.js';
import {layoutNamespace} from '../layout/model.js';
import {renderSnapshot} from '../../vendor/card-layout/v1/src/layout/index.mjs';
import { panelIdentity } from '../design/layerNavigation.js';
// 2D 画布：结构/设计视图共用 —— SVG 主画布（mm 世界坐标）+ 缩放平移 + 全部拖拽交互
import React, { useRef, useEffect, useState, useSyncExternalStore } from 'react';
import { store as defaultStore } from '../state/store.js';
import { bboxOf } from '../design/layers.js';
import { bboxOfPts, containerAt, containerOfLayer } from '../design/containers.js';
import { runtimeAssetUrl } from '../assets/assets.js';
import { mapPoint, rotateVector, visualBoundsOf, designPanelName } from '../design/overview.js';
import {ManufacturingOverlay} from './ManufacturingOverlay.jsx';
import {DielineOverlay} from './DielineOverlay.jsx';
import {canEditLineTypes} from './lineEditing.js';

// 缩放后的中心沿可见的旋转轴移动，保持对侧手柄不漂移。
function resizedCenter(x, y, w, h, b, rot) {
  const dx = x + w / 2 - b[0] - b[2] / 2, dy = y + h / 2 - b[1] - b[3] / 2;
  const d = rotateVector([dx, dy], rot);
  return [b[0] + b[2] / 2 + d[0], b[1] + b[3] / 2 + d[1]];
}

function FinishMask({ id, layer, children }) {
  const mode = layer.maskMode || (layer.kind === 'layout' ? 'alpha' : 'luminance-alpha');
  const inverse = mode === 'inverse-luminance-alpha', filterId = id + '-inverse';
  return <defs>
    {inverse && <filter id={filterId} colorInterpolationFilters="sRGB">
      <feColorMatrix type="matrix" values="-1 0 0 0 1 0 -1 0 0 1 0 0 -1 0 1 0 0 0 1 0" />
    </filter>}
    <mask id={id} maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x={layer.x} y={layer.y} width={layer.w} height={layer.h}
      style={{ maskType: mode === 'alpha' ? 'alpha' : 'luminance', colorInterpolation: 'sRGB' }}>
      {inverse ? <g filter={`url(#${filterId})`}>{children}</g> : children}
    </mask>
  </defs>;
}

export function SheetCanvas({ view, g: sourceG, layout, children, onImageDrop, editorStore = defaultStore, manufacturingZones=[], focusRequest, visibleLayers, paperFace }) {
  useLanguage();
  const store = editorStore;
  const s = useSyncExternalStore(store.subscribe, store.get, store.get);
  const g = layout?.g || sourceG;
  const paperColor = paperColorOf(s);
  const layers = layout ? s.layers.map(layout.toLayer) : visibleLayers||s.layers;
  // 交互在可见坐标中计算，只有实际修改的图层才反算写回；切排版不写工程。
  const setLayers = fn => store.set(st => ({ layers: st.layers.map(raw => {
    const shown = layout ? layout.toLayer(raw) : raw, next = fn(shown);
    return next === shown ? raw : layout ? layout.fromLayer(next) : next;
  }) }));
  const elRef = useRef(null);
  const legendRef=useRef(null),toolbarRef=useRef(null);
  const rigid=boxCatalogEntryOf(s.tpl)?.productClass==='rigid-set-up-box';
  // 高窄的精装盒展开图要给图例和缩放控件留出空间，避免遮住最下方的正面。
  const visibleRect=()=>{
    const r=elRef.current.getBoundingClientRect();
    if(!rigid)return r;
    const tops=[legendRef,toolbarRef].map(ref=>ref.current.getBoundingClientRect()).filter(b=>b.height).map(b=>b.top-6);
    return {width:r.width,height:Math.max(0,Math.min(r.bottom,...tops)-r.top)};
  };
  const drag = useRef(null);          // {type:'pan'|'move'|'resize'|'rot', ...}
  const userMoved = useRef(false);
  const [legendOpen,setLegendOpen] = useState(()=>!matchMedia('(max-width: 1100px), (max-height: 620px)').matches);
  const [snapG, setSnapG] = useState(null);
  const [dropPanel, setDropPanel] = useState(null);
  const k = s.k || 1;
  const editOn = s.editMode && view === 'structure' && canEditLineTypes(s, g);
  const lineControls=!g.displayOnly||!!layout;
  const lineMode=editOn?'all':(['all','cut','crease','none'].includes(s.dielineDisplay)?s.dielineDisplay:'all');
  const hasImageDrag = e => Array.from((e.dataTransfer && e.dataTransfer.items) || []).some(it => it.kind === 'file' && /^image\/(png|jpeg|webp)$/i.test(it.type));

  const mmPt = e => {
    const r = elRef.current.getBoundingClientRect();
    return [(e.clientX - r.left - s.tx) / s.k, (e.clientY - r.top - s.ty) / s.k];
  };
  const fit = () => {
    const el = elRef.current; if (!el) return;
    const r = visibleRect(); if (!r.width || !r.height) return;
    const bb = g.vbb, pad = Math.min(rigid ? 25 : 44, r.width / 4, r.height / 4);
    const w = bb[2] - bb[0], h = bb[3] - bb[1];
    const k2 = Math.min((r.width - 2 * pad) / w, (r.height - 2 * pad) / h);
    store.set({ k: k2, tx: (r.width - k2 * w) / 2 - k2 * bb[0], ty: (r.height - k2 * h) / 2 - k2 * bb[1] });
  };
  // 挂载 / 几何变化时适配（用户未手动平移过）；fitNonce 强制适配
  useEffect(() => { const raf = requestAnimationFrame(() => { if (!userMoved.current) fit(); }); return () => cancelAnimationFrame(raf); }, [g]);
  useEffect(() => { if (s.fitNonce > 0) { userMoved.current = false; const raf = requestAnimationFrame(fit); return () => cancelAnimationFrame(raf); } }, [s.fitNonce]);
  // 定位仅更新相机；不改变选择、绑定或工程坐标。再次点击可重新定位。
  useEffect(() => {
    if (!focusRequest || !elRef.current) return;
    const panel = g.panels.find(p => p.panelId === focusRequest.panelId);
    const layer = layers.find(l => l.id === focusRequest.layerId);
    const box = panel ? bboxOfPts(panel.pts) : null;
    const bounds = box ? [box[0], box[1], box[2] - box[0], box[3] - box[1]] : layer ? visualBoundsOf(layer) : null;
    if (!bounds) return;
    const r = visibleRect(), [x, y, w, h] = bounds;
    const scale = Math.max(.05, Math.min(12, (r.width - 100) / Math.max(10, w), (r.height - 100) / Math.max(10, h)));
    userMoved.current = true;
    store.set({ k: scale, tx: r.width / 2 - (x + w / 2) * scale, ty: r.height / 2 - (y + h / 2) * scale });
  }, [focusRequest]);
  const zoom = (factor, event) => {
    const r = elRef.current.getBoundingClientRect();
    const x = event ? event.clientX - r.left : r.width / 2;
    const y = event ? event.clientY - r.top : r.height / 2;
    userMoved.current = true;
    store.set(zoomAt(store.get(), factor, x, y));
  };
  useEffect(() => {
    const el = elRef.current;
    const onWheel = e => {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * .0016), e);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);
  useEffect(() => {
    const el = elRef.current; if (!el) return;
    const ro = new ResizeObserver(() => { if (!userMoved.current) fit(); });
    ro.observe(el);
    if(rigid){ro.observe(legendRef.current);ro.observe(toolbarRef.current);}
    return () => ro.disconnect();
  }, [g]);

  // —— 图层按下（设计视图）：选中 + 开始移动（带吸附） ——
  const onLayerDown = (e, l, b) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (s.sel !== l.id) store.set({ sel: l.id });
    if (l.locked || l.finishLink) return;
    try { elRef.current.setPointerCapture(e.pointerId); } catch (_) { /* 浏览器不支持时沿用窗口内拖拽 */ }
    const vT = [], hT = [];
    if(g.productionView==='paper')for(const {frame} of paperTargets(g)){
      if(!frame)continue;
      const [x,y]=frame.origin,[X,Y]=sheetPoint(frame,frame.width,frame.height);
      vT.push(x,(x+X)/2,X);hT.push(y,(y+Y)/2,Y);
    }
    (g.panels || []).forEach(panel => {
      const pb = bboxOfPts(panel.pts), x0 = pb[0], y0 = pb[1], x1 = pb[2], y1 = pb[3];
      vT.push(x0, (x0 + x1) / 2, x1); hT.push(y0, (y0 + y1) / 2, y1);
    });
    layers.forEach(o => { if (o.id === l.id || o.visible === false) return; const ob = visualBoundsOf(o); vT.push(ob[0], ob[0] + ob[2] / 2, ob[0] + ob[2]); hT.push(ob[1], ob[1] + ob[3] / 2, ob[1] + ob[3]); });
    b = visualBoundsOf(l);
    drag.current = { type: 'move', id: l.id, sx: e.clientX, sy: e.clientY, ox: l.x, oy: l.y, snap: { v: vT, h: hT }, bl: b[0] - l.x, bt: b[1] - l.y, bw: b[2], bh: b[3] };
  };
  const onPointerDown = e => {
    if (e.button !== 0 || e.target.closest('button, input, select, textarea, a')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { type: 'pan', x: e.clientX, y: e.clientY, tx: s.tx, ty: s.ty };
  };
  const onPointerMove = e => {
    const d = drag.current; if (!d) return;
    const kk = store.get().k;
    if (d.type === 'resize') {
      let dx = (e.clientX - d.sx) / kk, dy = (e.clientY - d.sy) / kk;
      const rr = (d.l0.rot || 0) * Math.PI / 180, co = Math.cos(rr), si = Math.sin(rr);
      const dxL = dx * co + dy * si, dyL = -dx * si + dy * co;
      if (d.cropMode) {
        // 裁剪：源图像素尺度不变，拖边调整显示区域与 crop 矩形
        setLayers(l => {
            if (l.id !== d.id) return l;
            const cr = (d.l0.crop || [0, 0, 1, 1]).slice();
            const sx = d.l0.w / cr[2], sy = d.l0.h / cr[3];
            let x = d.l0.x, y = d.l0.y, w = d.l0.w, h = d.l0.h;
            if (d.mode.includes('e')) { w = Math.max(2, d.l0.w + dxL); cr[2] = w / sx; }
            if (d.mode.includes('w')) { x = d.l0.x + dxL; w = Math.max(2, d.l0.w - dxL); cr[0] += (d.l0.w - w) / sx; }
            if (d.mode.includes('s')) { h = Math.max(1, d.l0.h + dyL); cr[3] = h / sy; }
            if (d.mode.includes('n')) { y = d.l0.y + dyL; h = Math.max(1, d.l0.h - dyL); cr[1] += (d.l0.h - h) / sy; }
            if (d.mode.includes('w')) x = d.l0.x + (d.l0.w - w);
            if (d.mode.includes('n')) y = d.l0.y + (d.l0.h - h);
            cr[0] = Math.min(0.95, Math.max(0, cr[0])); cr[1] = Math.min(0.95, Math.max(0, cr[1]));
            if (d.mode.includes('w')) cr[2] = w / sx;
            if (d.mode.includes('n')) cr[3] = h / sy;
            cr[2] = Math.min(1 - cr[0], Math.max(0.05, cr[2])); cr[3] = Math.min(1 - cr[1], Math.max(0.05, cr[3]));
            const [cx, cy] = resizedCenter(x, y, w, h, d.b0, d.l0.rot || 0);
            return { ...l, x: cx - w / 2, y: cy - h / 2, w, h, crop: cr, heroPreset: undefined };
          });
        return;
      }
      setLayers(l => {
          if (l.id !== d.id) return l;
          const b0 = d.b0;
          let x0 = b0[0], y0 = b0[1], x1 = b0[0] + b0[2], y1 = b0[1] + b0[3];
          if (d.mode.includes('e')) x1 += dxL;
          if (d.mode.includes('w')) x0 += dxL;
          if (d.mode.includes('s')) y1 += dyL;
          if (d.mode.includes('n')) y0 += dyL;
          let w = Math.max(0.1, x1 - x0), h = Math.max(0.1, y1 - y0);
          if (!e.shiftKey) {
            const fx = w / b0[2], fy = h / b0[3];
            const f = d.mode === 'n' || d.mode === 's' ? fy : d.mode === 'e' || d.mode === 'w' ? fx
              : Math.abs(fx - 1) >= Math.abs(fy - 1) ? fx : fy;
            w = Math.max(d.isText ? 0.2 : 2, b0[2] * f); h = Math.max(d.isText ? 0.2 : 1, b0[3] * f);
            if (d.mode.includes('w')) x0 = b0[0] + b0[2] - w; else if (d.mode.includes('e')) x0 = b0[0]; else x0 = b0[0] + (b0[2] - w) / 2;
            if (d.mode.includes('n')) y0 = b0[1] + b0[3] - h; else if (d.mode.includes('s')) y0 = b0[1]; else y0 = b0[1] + (b0[3] - h) / 2;
          } else {
            w = Math.max(d.isText ? 0.2 : 2, w); h = Math.max(d.isText ? 0.2 : 1, h);
            if (d.mode.includes('w')) x0 = b0[0] + b0[2] - w;
            if (d.mode.includes('n')) y0 = b0[1] + b0[3] - h;
          }
          const [cx, cy] = resizedCenter(x0, y0, w, h, b0, d.l0.rot || 0);
          if (d.isText) {
            if (!e.shiftKey) {
              const f = w / b0[2], size = Math.min(80, Math.max(1.5, d.l0.size * f));
              return { ...l, x: cx, y: cy + size * 0.345, size, heroPreset: undefined };
            }
            const base = { ...d.l0, scaleX: 1, scaleY: 1 }, ub = bboxOf(base);
            const sx = Math.max(0.05, w / Math.max(0.1, ub[2])), sy = Math.max(0.05, h / Math.max(0.1, ub[3]));
            return { ...l, x: cx, y: cy + d.l0.size * 0.345, scaleX: sx, scaleY: sy, heroPreset: undefined };
          }
          return { ...l, x: cx - w / 2, y: cy - h / 2, w, h, heroPreset: undefined };
        });
      return;
    }
    if (d.type === 'rot') {
      const p = mmPt(e);
      const a = Math.atan2(p[1] - d.cy, p[0] - d.cx);
      let rot = d.r0 + (a - d.a0) * 180 / Math.PI;
      if (e.shiftKey) rot = Math.round(rot / 15) * 15;
      rot = Math.round(rot * 10) / 10;
      setLayers(l => l.id === d.id ? { ...l, rot, heroPreset: undefined } : l);
      return;
    }
    if (d.type === 'move') {
      if (!d.moved && e.clientX === d.sx && e.clientY === d.sy) return;
      d.moved = true;
      let nx = d.ox + (e.clientX - d.sx) / kk, ny = d.oy + (e.clientY - d.sy) / kk;
      let gv = null, gh = null;
      if (d.snap && !e.altKey) {
        const thr = 6 / kk;
        const x = snapAxis(nx + d.bl, d.bw, d.snap.v, thr);
        const y = snapAxis(ny + d.bt, d.bh, d.snap.h, thr);
        nx += x.offset; ny += y.offset;
        gv = x.guide; gh = y.guide;
      }
      setSnapG(gv != null || gh != null ? { v: gv, h: gh } : null);
      setLayers(l => l.id === d.id ? { ...l, x: nx, y: ny, heroPreset: undefined } : l);
      return;
    }
    if (d.type === 'pan') {
      userMoved.current = true;
      store.set({ tx: d.tx + e.clientX - d.x, ty: d.ty + e.clientY - d.y });
    }
  };
  const onPointerUp = e => {
    const d = drag.current;
    if (d?.moved && e.type === 'pointerup') {
      const hit = containerAt(g, mmPt(e));
      if (hit) setLayers(l => l.id === d.id && l.scope !== 'sheet' && l.panelId !== hit.panelId ? { ...l, panelId: hit.panelId, heroPreset: undefined } : l);
    }
    drag.current = null; setSnapG(null);
  };
  const onDragOver = e => {
    if (view !== 'design' || !onImageDrop || !hasImageDrag(e)) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    setDropPanel(containerAt(g, mmPt(e)));
  };
  const onDragLeave = e => {
    if (!e.currentTarget.contains(e.relatedTarget)) setDropPanel(null);
  };
  const onDrop = e => {
    if (view !== 'design' || !onImageDrop || !hasImageDrag(e)) return;
    e.preventDefault();
    const panel = containerAt(g, mmPt(e));
    if (!panel) { setDropPanel(null); return; }
    const point = mapPoint(layout?.maps.get(panel.panelId), mmPt(e), true);
    setDropPanel(null);
    onImageDrop(e.dataTransfer.files, point, sourceG.panels.find(p => p.panelId === panel.panelId));
  };

  const sel = layers.find(l => l.id === s.sel);
  const activePanelId = focusRequest?.panelId || (sel?.scope !== 'sheet' ? sel?.panelId : null);
  const selB = sel && sel.visible !== false && view === 'design' ? bboxOf(sel) : null;

  // —— 结构视图：线段类型选择 ——
  const renderLineEditor = () => {
    const els = [];
    g.segs.forEach((sg, si) => {
      const dstr = 'M' + sg.pts.map(p => p[0] + ' ' + p[1]).join('L');
      if (s.selSeg === si) els.push(<path key={'sel' + si} d={dstr} fill="none" stroke="#1c6ee0" strokeWidth={3} style={{ vectorEffect: 'non-scaling-stroke' }} />);
      els.push(<path key={'hit' + si} d={dstr} fill="none" stroke="rgba(0,0,0,0.001)" strokeWidth={9 / k} style={{ cursor: 'pointer' }} onClick={e => { e.stopPropagation(); store.set({ selSeg: si }); }} />);
    });
    return <g>{els}</g>;
  };

  // —— 设计视图：图层 ——
  const renderLayer = l => {
    const b = bboxOf(l);
    let fill = l.color || '#211d18', stroke = 'none';
    if (l.finish === 'foil') fill = 'url(#foilG)';
    else if (l.finish === 'silver') fill = 'url(#silvG)';
    else if (l.finish === 'holo') fill = 'url(#holoG)';
    else if (l.finish === 'emboss') { fill = 'rgba(33,29,24,0.12)'; stroke = 'rgba(33,29,24,0.4)'; }
    const cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2;
    const rotTf = 'rotate(' + (l.rot || 0) + ' ' + cx + ' ' + cy + ')';
    const textScaleTf = 'translate(' + cx + ' ' + cy + ') scale(' + (l.scaleX || 1) + ' ' + (l.scaleY || 1) + ') translate(' + (-cx) + ' ' + (-cy) + ')';
    const op = l.opacity == null ? 1 : l.opacity;
    const els = [];
    if (l.kind === 'layout') {
      const content=<g transform={`translate(${l.x} ${l.y})`} dangerouslySetInnerHTML={{__html:renderSnapshot(l.layout,layoutNamespace(l.id),l.w,l.h)}} />;
      const maskId=`layout-mask-${layoutNamespace(l.id)}`;
      els.push(<g key={layerDomId(l.id)} transform={rotTf} opacity={op} onPointerDown={e=>onLayerDown(e,l,b)} style={{cursor:'move'}}>
        {l.finish && l.finish!=='none' ? <><FinishMask id={maskId} layer={l}>{content}</FinishMask><rect x={l.x} y={l.y} width={l.w} height={l.h} fill={fill} mask={`url(#${maskId})`}/></> : content}
        <rect x={l.x} y={l.y} width={l.w} height={l.h} fill="transparent"/>
      </g>);
    } else if (l.kind === 'image') {
      const imageEl = l.crop
        ? <svg x={l.x} y={l.y} width={l.w} height={l.h} viewBox={[l.crop[0] * 100, l.crop[1] * 100, l.crop[2] * 100, l.crop[3] * 100].join(' ')} preserveAspectRatio="none"><image href={runtimeAssetUrl(l.imgSrc)} x={0} y={0} width={100} height={100} preserveAspectRatio="none" /></svg>
        : <image href={runtimeAssetUrl(l.imgSrc)} x={l.x} y={l.y} width={l.w} height={l.h} preserveAspectRatio="none" />;
      const craft = !!l.finish && l.finish !== 'none';
      const maskId = 'craft-image-' + layoutNamespace(l.id);
      const imageFill = l.finish === 'uv' ? 'rgba(33,29,24,0.08)' : l.finish === 'gloss' ? 'rgba(33,29,24,0.12)' : fill;
      els.push(
        <g key={layerDomId(l.id)} transform={rotTf} opacity={op}>
          <g onPointerDown={e => onLayerDown(e, l, b)} style={{ cursor: 'move' }}>
            {l.imgSrc
              ? (craft ? <>
                {/* 按图层区分 alpha 与亮度遮罩，只改变屏幕显示，不改工艺数据。 */}
                <FinishMask id={maskId} layer={l}>{imageEl}</FinishMask>
                <rect x={l.x} y={l.y} width={l.w} height={l.h} fill={imageFill} mask={'url(#' + maskId + ')'} />
              </> : imageEl)
              : (<>
                <rect x={l.x} y={l.y} width={l.w} height={l.h} fill="#efe9dc" stroke="#b3a88f" strokeWidth={0.4} strokeDasharray="2 1.4" />
                <line x1={l.x} y1={l.y} x2={l.x + l.w} y2={l.y + l.h} stroke="#cfc4ab" strokeWidth={0.3} />
                <line x1={l.x} y1={l.y + l.h} x2={l.x + l.w} y2={l.y} stroke="#cfc4ab" strokeWidth={0.3} />
              </>)}
          </g>
        </g>
      );
    } else if (l.kind === 'shape') {
      els.push(
        <g key={layerDomId(l.id)} transform={rotTf} opacity={op}>
          <rect x={l.x} y={l.y} width={l.w} height={l.h} fill={fill} onPointerDown={e => onLayerDown(e, l, b)} style={{ cursor: 'move' }} />
        </g>
      );
    } else {
      els.push(
        <g key={layerDomId(l.id)} transform={rotTf} opacity={op}>
          <g transform={textScaleTf}>
            <text x={l.x} y={l.y} fontSize={l.size} textAnchor="middle" fill={fill} stroke={stroke} strokeWidth={0.25}
              onPointerDown={e => onLayerDown(e, l, b)}
              style={{ fontFamily: "'" + (l.font || 'Noto Sans SC') + "',sans-serif", fontWeight: l.weight, cursor: 'move', userSelect: 'none' }}>{l.content}</text>
          </g>
        </g>
      );
    }
    if (l.finish === 'uv') els.push(<rect key={l.id + 'uv'} x={b[0] - 1} y={b[1] - 1} width={b[2] + 2} height={b[3] + 2} fill="none" stroke="#5a9bc4" strokeWidth={1} strokeDasharray="4 3" style={{ vectorEffect: 'non-scaling-stroke', pointerEvents: 'none' }} />);
    if (l.finish === 'gloss') els.push(<rect key={l.id + 'gloss'} x={b[0] - 1} y={b[1] - 1} width={b[2] + 2} height={b[3] + 2} fill="none" stroke="#28a7a1" strokeWidth={1} strokeDasharray="7 2 1 2" style={{ vectorEffect: 'non-scaling-stroke', pointerEvents: 'none' }} />);
    const panel = containerOfLayer(g, l);
    const clipId = panel ? 'design-panel-' + String(panel.panelId).replace(/[^a-zA-Z0-9_-]/g, '-') : '';
    return <g key={layerDomId(l.id)} data-layer-id={layerDomId(l.id)} clipPath={clipId ? 'url(#' + clipId + ')' : undefined}>{els}</g>;
  };

  // —— 设计视图：选中框（8 手柄 + 旋转） ——
  const renderSelOverlay = () => {
    if (!selB || sel.locked || sel.finishLink) {
      return selB ? <rect transform={`rotate(${sel.rot || 0} ${selB[0] + selB[2] / 2} ${selB[1] + selB[3] / 2})`} x={selB[0]} y={selB[1]} width={selB[2]} height={selB[3]} fill="none" stroke="var(--pink)" strokeWidth={1.4} strokeDasharray="2 2" style={{ vectorEffect: 'non-scaling-stroke', pointerEvents: 'none' }} /> : null;
    }
    const hs = 7 / k, rot = sel.rot || 0;
    const scx = selB[0] + selB[2] / 2, scy = selB[1] + selB[3] / 2;
    const modes = sel.kind === 'text' ? ['nw', 'ne', 'sw', 'se'] : ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
    const pos = mo => [mo.includes('w') ? selB[0] : mo.includes('e') ? selB[0] + selB[2] : scx, mo.includes('n') ? selB[1] : mo.includes('s') ? selB[1] + selB[3] : scy];
    const curs = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' };
    const rp = [scx, selB[1] - 11 / k];
    return (
      <g transform={'rotate(' + rot + ' ' + scx + ' ' + scy + ')'}>
        <rect x={selB[0]} y={selB[1]} width={selB[2]} height={selB[3]} fill="none" stroke="var(--pink)" strokeWidth={1.4} strokeDasharray="5 3" style={{ vectorEffect: 'non-scaling-stroke', pointerEvents: 'none' }} />
        {modes.map(mo => {
          const p = pos(mo);
          return <rect key={mo} data-resize-handle={mo} x={p[0] - hs / 2} y={p[1] - hs / 2} width={hs} height={hs} fill="#fff" stroke="var(--pink)" strokeWidth={1.2 / k} style={{ cursor: curs[mo] }}
            onPointerDown={e => { if (e.button !== 0) return; e.stopPropagation(); elRef.current.setPointerCapture(e.pointerId); drag.current = { type: 'resize', id: sel.id, mode: mo, sx: e.clientX, sy: e.clientY, l0: { ...sel }, b0: selB, isText: sel.kind === 'text', cropMode: !!(s.uiCrop && sel.kind === 'image' && sel.imgSrc) }; }} />;
        })}
        <line x1={scx} y1={selB[1]} x2={rp[0]} y2={rp[1]} stroke="var(--pink)" strokeWidth={1 / k} />
        <circle data-testid="layer-rotate-handle" cx={rp[0]} cy={rp[1]} r={4.5 / k} fill="#9a5b1f" stroke="#fff" strokeWidth={1.2 / k} style={{ cursor: 'crosshair' }}
          onPointerDown={e => { if (e.button !== 0) return; e.stopPropagation(); elRef.current.setPointerCapture(e.pointerId); const p = mmPt(e); drag.current = { type: 'rot', id: sel.id, cx: scx, cy: scy, a0: Math.atan2(p[1] - scy, p[0] - scx), r0: rot }; }} />
      </g>
    );
  };

  const zoomPct = Math.round(k * 100) + '%';
  return (
    <div ref={elRef} aria-label={view === 'design' ? tr('设计画布，可拖拽图片到盒面','Artwork canvas. Drop an image on a panel.') : undefined} data-testid={view === 'design' ? 'design-drop-canvas' : undefined}
      style={{ flex: 1, position: 'relative', overflow: 'hidden', background: "var(--canvas-background)", userSelect: 'none', touchAction: 'none' }}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onLostPointerCapture={onPointerUp}
      onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}>
      <svg width="100%" height="100%" style={{ display: 'block' }}>
        {view === 'design' && (
          <defs>
            <linearGradient id="foilG" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#E9CB6E" /><stop offset="0.5" stopColor="#B08A1E" /><stop offset="1" stopColor="#E3BE55" />
            </linearGradient>
            <linearGradient id="silvG" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#EDEDF2" /><stop offset="0.5" stopColor="#9A9AA4" /><stop offset="1" stopColor="#DCDCE2" />
            </linearGradient>
            <linearGradient id="holoG" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#f5c6d6" /><stop offset="0.25" stopColor="#c9c3f0" /><stop offset="0.5" stopColor="#b7dcf5" /><stop offset="0.75" stopColor="#c2f0dd" /><stop offset="1" stopColor="#f7ecc8" />
            </linearGradient>
            {(g.panels || []).map(panel => {
              const id = 'design-panel-' + String(panel.panelId).replace(/[^a-zA-Z0-9_-]/g, '-');
              return <clipPath key={panel.panelId} id={id} clipPathUnits="userSpaceOnUse"><polygon points={panel.pts.map(p => p[0] + ',' + p[1]).join(' ')} /></clipPath>;
            })}
            {layout && sourceG.panels.map(panel => <clipPath key={panel.panelId} id={'source-panel-' + panel.panelId} clipPathUnits="userSpaceOnUse"><polygon points={panel.pts.map(p => p.join(',')).join(' ')} /></clipPath>)}
          </defs>
        )}
        <g transform={'translate(' + s.tx + ' ' + s.ty + ') scale(' + k + ')'}>
          {view === 'structure' && (<>
            {!g.displayOnly && s.show.bleed && s.bleed > 0 && <path d={g.fillPath} fill="none" stroke="rgba(154,91,31,0.22)" strokeWidth={s.bleed * 2} strokeLinejoin="round" strokeLinecap="round" />}
            <path d={g.fillPath} fillRule={g.holes?.length ? 'evenodd' : 'nonzero'} fill={paperColor} stroke="none" />
            {g.panels.filter(p=>p.color).map(p=><polygon key={p.panelId} points={p.pts.map(q=>q.join(',')).join(' ')} fill={p.color} pointerEvents="none"/>)}
            {s.show.safe && <path d={g.safePath} fill="none" stroke="#c9a227" strokeWidth={0.45} strokeDasharray="2.2 1.8" />}
            {g.boundaryPath && <path d={g.boundaryPath} fill="none" stroke="var(--pink)" strokeWidth={1.4} strokeDasharray={g.geometryKind === 'assembly-overview' ? undefined : '7 3'} style={{ vectorEffect: 'non-scaling-stroke' }} />}
            {g.connectionPath && <path data-testid="assembly-connections" d={g.connectionPath} fill="none" stroke="#4382bd" strokeWidth={1.3} strokeDasharray="5 4" style={{ vectorEffect: 'non-scaling-stroke' }} />}
            {g.productionView==='paper'&&<PaperGuides g={g} k={k} showLabels={s.show.labels} showLines={lineMode!=='none'}/>}
            {g.productionView!=='paper'&&g.referencePath && <path d={g.referencePath} fill="none" stroke={g.productionView?"#417dae":"#6d6557"} strokeWidth={1.2} style={{ vectorEffect: 'non-scaling-stroke' }} />}
            {!lineControls&&<><path d={g.creasePath} fill="none" stroke="#2E7D46" strokeWidth={1.5} style={{ vectorEffect: 'non-scaling-stroke' }} /><path d={g.cutPath} fill="none" stroke="#C8102E" strokeWidth={1.6} style={{ vectorEffect: 'non-scaling-stroke' }} /></>}
            {g.boardPath && <path d={g.boardPath} fillRule={g.holes?.length ? 'evenodd' : 'nonzero'} fill="rgba(109,101,87,0.06)" stroke="#6d6557" strokeWidth={1.2} strokeDasharray="5 3" style={{ vectorEffect: 'non-scaling-stroke' }} />}
            {!g.displayOnly && s.show.safe && (g.holes || []).filter(hole=>Number.isFinite(hole.r)).map(hole => <circle key={hole.id} cx={hole.cx} cy={hole.cy} r={hole.r + 3} fill="none" stroke="#c9a227" strokeWidth={0.4} strokeDasharray="2 1" />)}
            {s.show.labels && <g>{g.labels.map((p, i) => <text key={i} x={p.x} y={p.y} fontSize={g.geometryKind === 'assembly-overview'||g.rigidLayer||g.productionView ? Math.max(p.fs, 10 / k) : p.fs} textAnchor="middle" style={{ fill: "var(--muted)", fontWeight: 500, userSelect: 'none' }}>{p.name}</text>)}</g>}
            {s.show.dims && <g>{g.dims.map((d, i) => (
              <g key={i} transform={d.gtf}>
                <line x1={0} y1={0} x2={d.len} y2={0} stroke="#8a8071" strokeWidth={1} style={{ vectorEffect: 'non-scaling-stroke' }} />
                <line x1={0} y1={-2.4} x2={0} y2={2.4} stroke="#8a8071" strokeWidth={1} style={{ vectorEffect: 'non-scaling-stroke' }} />
                <line x1={d.len} y1={-2.4} x2={d.len} y2={2.4} stroke="#8a8071" strokeWidth={1} style={{ vectorEffect: 'non-scaling-stroke' }} />
                <text x={d.mid} y={-2.2} fontSize={3.4} textAnchor="middle" style={{ fill: "var(--muted)", fontFamily: "var(--mono)", userSelect: 'none' }}>{d.label}</text>
              </g>))}</g>}
            {editOn && renderLineEditor()}
          </>)}
          {view === 'design' && (<>
            {!!layout?.groupLabels?.length&&<g pointerEvents="none">{layout.groupLabels.map((p,i)=><text key={i} x={p.x} y={p.y} fontSize={Math.max(p.fs,10/k)} textAnchor="middle" fill="#6d6557" fontWeight={600}>{p.name}</text>)}</g>}
            {layout?.connectionPath && <path d={layout.connectionPath} fill="none" stroke="#4382bd" strokeDasharray="5 4" strokeWidth={1} vectorEffect="non-scaling-stroke" pointerEvents="none" />}
            <path d={g.fillPath} fillRule={g.holes?.length ? 'evenodd' : 'nonzero'} fill={paperColor} stroke="none" />
            {g.panels.filter(p=>p.color).map(p=><polygon key={p.panelId} points={p.pts.map(q=>q.join(',')).join(' ')} fill={p.color} pointerEvents="none"/>)}
            <path d={g.safePath} fill="none" stroke="#ddd0ab" strokeWidth={0.4} strokeDasharray="2.2 1.8" />
            {!lineControls&&<><path d={g.creasePath} fill="none" stroke="#2E7D46" strokeWidth={1.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke"/><path d={g.cutPath} fill="none" stroke="#C8102E" strokeWidth={2} vectorEffect="non-scaling-stroke"/></>}
            {layout && sourceG.panels.map(panel => {
              const m = layout.maps.get(panel.panelId);
              return <g key={panel.panelId} transform={`translate(${m.target.join(' ')}) rotate(${m.angle}) translate(${-m.source[0]} ${-m.source[1]})`}>
                <g clipPath={`url(#source-panel-${panel.panelId})`}>
                  <path d={sourceG.safePath} fill="none" stroke="#ddd0ab" strokeWidth={0.4} strokeDasharray="2.2 1.8" />
                </g>
              </g>;
            })}
            {dropPanel && <polygon points={dropPanel.pts.map(p => p[0] + ',' + p[1]).join(' ')} fill="rgba(40,167,161,0.18)" stroke="#28a7a1" strokeWidth={2} style={{ vectorEffect: 'non-scaling-stroke', pointerEvents: 'none' }} />}
            {layers.filter(l => l.visible !== false).map(renderLayer)}
            {(g.holes || []).map(hole => <g key={hole.id} pointerEvents="none">{Number.isFinite(hole.r)?<><circle cx={hole.cx} cy={hole.cy} r={hole.r} fill="#e5dfd1" /><circle cx={hole.cx} cy={hole.cy} r={hole.r + 3} fill="none" stroke="#c9a227" strokeWidth={0.3} strokeDasharray="2 1" /></>:<path d={'M'+hole.pts.map(p=>p.join(' ')).join('L')+'Z'} fill="#e5dfd1"/>}</g>)}
            {g.panels.filter(panel => panel.panelId === activePanelId).map(panel => <polygon key={panel.panelId} data-active-panel={panel.panelId} points={panel.pts.map(p => p.join(',')).join(' ')} fill="none" stroke="var(--pink)" strokeWidth={2} vectorEffect="non-scaling-stroke" pointerEvents="none" />)}
            {g.productionView==='paper'&&<PaperGuides g={g} k={k} showLabels={s.designShowLabels!==false} showLines={lineMode!=='none'&&s.showManufacturing!==false} active={paperFace}/>}
            {s.designShowLabels !== false && g.panels.map(panel => {
              if(g.productionView==='paper'&&(panel.productionKind==='wrap'||panel.panelId==='case-liner'))return null;
              const b = bboxOfPts(panel.pts);
              const fullName = panelIdentity(sourceG, panel, layout).label;
              const name = fullName;
              const active = activePanelId === panel.panelId;
              if ((panel.componentId||layout?.groupLabels?.length) && !active && Math.min(b[2] - b[0], b[3] - b[1]) * k < 28) return null;
              const vertical = (b[2] - b[0]) * k < name.length * 11 && (b[3] - b[1]) > (b[2] - b[0]);
              let labelX = vertical ? b[0] + 12 / k : (b[0] + b[2]) / 2, labelY = vertical ? (b[1] + b[3]) / 2 : b[1] + 14 / k;
              // 窄止挡/垫片不让长名称越出画布；完整名称保留在选中面详情。
              const labelLimit = Math.max(3, Math.floor(((vertical ? b[3]-b[1] : b[2]-b[0])*k-16)/11));
              const shownName = name.length > labelLimit ? name.slice(0,labelLimit-1)+'…' : name;
              if(layout?.groupLabels?.length || g.rigidProduction){
                // 屏幕标注不能盖住待核对的实字。避让后仍无空间时，保留图层栏完整名称。
                const width=(shownName.length*11+4)/k,height=15/k;
                const dx=(vertical?height:width)/2,dy=(vertical?width:height)/2;
                const text=layers.filter(l=>l.visible!==false&&l.kind==='text'&&l.panelId===panel.panelId);
                const clear=([x,y])=>x-dx>=b[0]&&x+dx<=b[2]&&y-dy>=b[1]&&y+dy<=b[3]&&text.every(l=>{
                  const [u,v,w,h]=visualBoundsOf(l);
                  return x+dx<u||x-dx>u+w||y+dy<v||y-dy>v+h;
                });
                const spot=[[labelX,labelY-(vertical?0:4/k)],[b[0]+dx+3/k,b[1]+dy+3/k],[b[2]-dx-3/k,b[3]-dy-3/k]].find(clear);
                if(!spot)return null;
                [labelX,labelY]=spot;
                if(!vertical)labelY+=4/k;
              }
              return <g key={panel.panelId} data-design-panel={panel.panelId} pointerEvents="none">
                <text x={labelX} y={labelY} transform={vertical ? `rotate(-90 ${labelX} ${labelY})` : undefined} textAnchor="middle" fontSize={11 / k} fill={active ? '#be1248' : '#45454a'} stroke="#faf7f0" strokeWidth={3 / k} paintOrder="stroke" fontWeight={active ? 700 : 400}><title>{fullName}</title>{shownName}</text>
              </g>;
            })}
            {(g.groups || []).map(group=><text key={group.id} x={(group.bb[0]+group.bb[2])/2} y={group.bb[1]-5/k} textAnchor="middle" fontSize={12/k} fontWeight="700" fill="var(--ink)" pointerEvents="none">{group.name}</text>)}
            {snapG && (
              <g stroke="#d6318c" strokeWidth={1} strokeDasharray="4 3">
                {snapGuideLines(g.sbb, snapG).map((line, i) =>
                  <line key={i} {...line} style={{ vectorEffect: 'non-scaling-stroke' }} />)}
              </g>
            )}
          </>)}
          {s.showManufacturing!==false&&manufacturingZones.length>0&&<ManufacturingOverlay zones={manufacturingZones} k={k}/>}
          {lineControls&&<DielineOverlay g={g} sourceG={sourceG} layout={layout} mode={lineMode} halo={view==='design'}/>}
          {view==='design'&&renderSelOverlay()}
        </g>
      </svg>
      {dropPanel && <div data-testid="image-drop-hint" style={{ position: 'absolute', left: '50%', top: 18, transform: 'translateX(-50%)', padding: '7px 12px', borderRadius: 6, background: "var(--ink)", color: "var(--surface)", fontSize: 12, fontWeight: 700, boxShadow: "0 6px 18px rgba(0,0,0,0.22)", pointerEvents: 'none' }}>{tr('释放图片到当前盒面','Drop image on this panel')}</div>}
      <details ref={legendRef} className="sheet-legend" open={legendOpen} onToggle={e=>setLegendOpen(e.currentTarget.open)}>
        <summary>{tr('图例','Key')}</summary>
        <div>
        {g.productionView==='paper'?<span>{g.rigidProduction?.fit?'红线为面纸轮廓　青色为角搭口　绿线为 5 mm 避让建议'+(g.rigidProduction.fit.kind==='book'?'　紫色虚圈仅标磁位，不开孔':''):'红框为矩形毛坯'}　蓝虚线为裱糊定位　斜线为合盖遮挡{paperFace&&'　青虚线为新增落位'}　均非量产刀模</span>:g.geometryKind === 'panel-exchange-draft' ? <span>实验中性面 · 红：待切接缝 / 绿：折叠边 · 无粘舌及厚度补偿 · 非生产稿</span> : view === 'structure' && g.geometryKind === 'assembly-overview' ? <span>棕色：部件轮廓　蓝色虚线：装配关联 · 非切线/压痕 · 非一片式刀版</span> : view === 'structure' && g.geometryKind === 'projection' ? <span>形面投影参考线 · 非切线/压痕 · 非生产模具图</span> : view === 'structure' && g.rigidLayer === 'wrap' ? (<>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 14, height: 0, borderTop: "2px dashed var(--pink)", display: 'inline-block' }} />面纸示意边界</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 14, height: 0, borderTop: "2px dashed var(--muted)", display: 'inline-block' }} />灰板定位</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 14, height: 0, borderTop: "2px dashed var(--pink)", display: 'inline-block' }} />{tr('安全区','Safe area')}</span>
          <span style={{ color: "var(--pink)" }}>{(s.tpl==='rigid-lid-base'||g.rigidProduction?.fit)?tr('展开包边（含板厚）','Flat allowance incl. board'):'自动参考包边'} {g.wrapTurnIn} mm</span>
        </>) : view === 'structure' ? (<>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 14, height: 2, background: '#C8102E', display: 'inline-block' }} />{tr(tr('裁切线','Cut'),'Cut')}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 14, height: 0, borderTop:'2px dashed #2E7D46', display: 'inline-block' }} />{tr('压痕线（不切断）','Crease (fold only)')}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 14, height: 0, borderTop: "2px dashed var(--pink)", display: 'inline-block' }} />{tr('安全区','Safe area')}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 14, height: 6, background: 'rgba(237,34,93,0.25)', display: 'inline-block' }} />{tr('出血带','Bleed')}</span>
        </>) : (<>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 14, height: 2, background: '#C8102E', display: 'inline-block' }} />{layout?tr('部件轮廓','Part outline'):tr('裁切线','Cut')}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 14, height: 0, borderTop:'2px dashed #2E7D46', display: 'inline-block' }} />{tr('压痕线（不切断）','Crease (fold only)')}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 12, height: 8, background: 'linear-gradient(135deg,#E9CB6E,#B08A1E)', display: 'inline-block', borderRadius: 2 }} />{tr('烫金','Gold foil')}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 12, height: 0, borderTop: '2px dashed #5a9bc4', display: 'inline-block' }} />{tr('局部UV','Spot UV')}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 12, height: 8, background: 'linear-gradient(135deg,#f8ffff,#74d8d1,#fff)', border: '1px solid #28a7a1', display: 'inline-block', borderRadius: 2 }} />{tr('亮面','Gloss')}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 12, height: 8, background: "rgba(0,0,0,0.12)", border: "1px solid rgba(0,0,0,0.35)", display: 'inline-block', borderRadius: 2 }} />{tr('击凸 / 击凹','Emboss / deboss')}</span>
        </>)}
        </div>
      </details>
      <div ref={toolbarRef} className="canvas-toolbar canvas-toolbar-bottom" role="group" aria-label={tr('二维视图','Sheet view')}>
        <button aria-label={tr('缩小','Zoom out')} onClick={() => zoom(1 / 1.25)}>−</button>
        <div style={{ minWidth: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "var(--mono)", fontSize: 12, color: "var(--muted)" }}>{zoomPct}</div>
        <button aria-label={tr('放大','Zoom in')} onClick={() => zoom(1.25)}>+</button>
        <button onClick={() => { userMoved.current = false; fit(); }} aria-label={tr('适配视图','Fit to view')} title={tr('适配视图','Fit to view')}>{tr('适配','Fit')}</button>
      </div>
      {children}
    </div>
  );
}
