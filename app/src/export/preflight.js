import { finishIssue } from './printPlan.js';
import { artworkStatusOf, hasCoverage } from '../design/artworkStatus.js';
import { DPI_LIMITS, imageResolution, dpiLabel } from './imageResolution.js';
import { dpiDetailsOf } from '../design/layers.js';
import { dielineAuditOf } from '../manufacturing/dielineAudit.js';
import { manufacturingConnectionsOf } from '../manufacturing/connections.js';
import { ruleReviewOf } from '../manufacturing/ruleReview.js';
import { layoutImageDiagnostics } from '../layout/imageDiagnostics.js';
import {panelName} from '../design/panelSpace.js';
import { clipPtsOf } from '../design/containers.js';
import {SAFE_MARGIN_MM,layerPolygon,holeConflicts,cross,edgesOf,segmentPolygonDistance} from '../design/layerFootprint.js';
export {layerPolygon,holeConflicts};
import { ShapeUtils, Vector2 } from 'three';

const PT = 25.4 / 72;
export const LIMIT_SOURCE='OpenBox3D 内置印前筛查值（PREFLIGHT_LIMITS），未录入印厂设备公差。项目须另核印厂配置。';
export const PREFLIGHT_LIMITS = {
  ...DPI_LIMITS,
  textErrorMm: 4 * PT, textWarnMm: 6 * PT, finishTextWarnMm: 8 * PT, reliefTextWarnMm: 10 * PT,
  lineWarnMm: 0.1, finishLineWarnMm: 0.3,
  safeMarginMm: SAFE_MARGIN_MM, registrationWarnMm: 1, bleedErrorMm: 2, bleedWarnMm: 3
};
const RELIEF = new Set(['emboss']), NO_GLUE_FINISH = new Set(['foil', 'silver', 'holo', 'uv', 'gloss', 'texture', 'sanding', 'flock', 'emboss']);

const area = poly => Math.abs(poly.reduce((sum, p, i) => sum + cross([0, 0], p, poly[(i + 1) % poly.length]), 0)) / 2;
const triangles = poly => ShapeUtils.triangulateShape(poly.map(p => new Vector2(...p)), []).map(indices => indices.map(i => poly[i]));
// Clip a convex polygon against a triangle. Triangulation retains concave panel exclusions.
function clipTriangle(poly, triangle) {
  const sign = Math.sign(cross(...triangle));
  for (const [a, b] of edgesOf(triangle)) {
    const out = [];
    for (const [p, q] of edgesOf(poly)) {
      const dp = sign * cross(a, b, p), dq = sign * cross(a, b, q);
      if (dp >= 0) out.push(p);
      if ((dp < 0) !== (dq < 0)) {
        const u = dp / (dp - dq);
        out.push([p[0] + u * (q[0] - p[0]), p[1] + u * (q[1] - p[1])]);
      }
    }
    poly = out;
  }
  return poly;
}
function layerOverlapsRegions(layer, panels, regions) {
  const poly = layerPolygon(layer), clip = clipPtsOf(panels, layer);
  const visible = clip ? triangles(clip).map(t => clipTriangle(poly, t)).filter(p => area(p) > 1e-6) : [poly];
  return regions.some(part => triangles(part.pts).some(t => visible.some(p => area(clipTriangle(p, t)) > 1e-6)));
}

export {layerOverlapsRegions as layerOverlapsGlue};

function minimumWidth(l) {
  if(l.kind==='shape')return Math.min(Math.abs(l.w),Math.abs(l.h));
  if(l.kind!=='image'||l.pattern?.version!==1)return Infinity;
  const {paths,w,h}=l.pattern,crop=l.crop||[0,0,1,1];
  const scale=Math.min(l.w/(w*crop[2]),l.h/(h*crop[3]));
  return Math.min(...(paths||[]).filter(p=>!p.mode||p.mode==='line'||p.mode==='dots').map(p=>(p.width??.25)*scale));
}

function nearestLine(lines,poly,measuredHoles) {
  let best=Infinity,edge;
  for(const segment of lines){
    if(measuredHoles.has(segment.holeId))continue;
    const distance=segmentPolygonDistance(segment.from,segment.to,poly);
    if(distance<best){best=distance;edge=segment;}
    if(best===0)break;
  }
  return {edge,distanceMm:Math.round(best*1000)/1000};
}

export function preflightOf(s, g, t, { layoutImages = new Map(), measureWindow } = {}) {
  const issues = [], L = PREFLIGHT_LIMITS, add = (severity, code, message, layerId = null, extra = {}) => issues.push({ severity, code, message, layerId, ...extra });
  const layers = (s.layers || []).filter(l => l.visible !== false);
  const artwork = artworkStatusOf(layers), imageResolutions = [];
  const nodes=Object.keys(s.ovr||{}), types=Object.keys(s.typeOvr||{});
  if (nodes.length || types.length) {
    const missed=nodes.filter(key=>{const [line,node]=key.split('-');return !g.segs[line]?.pts[node];});
    const missingTypes=types.filter(key=>!g.segs[key]);
    if (missed.length || missingTypes.length) add('error','DIE_OVERRIDE_MISSING','部分手动修改找不到对应刀线或节点，无法完整重放。',null,
      {nodes:missed,lines:missingTypes,repair:'请保留原件，核对原盒型及参数，在副本中重新编辑对应节点或线型。'});
    add('warning','DIE_OVERRIDE_FOLD','手动节点与线型修改会进入刀版输出。成盒仍按模板折叠，不能验证修改后的装配。',null,
      {nodeCount:nodes.length,lineCount:types.length,repair:'请核对刀线、压痕和糊口，打白样确认连接及开合。'});
  }
  for (const id of artwork.reviewIds) add('warning','TEXT_REVIEW','文字为空或保留了编辑提示，请核对实际文案',id,{repair:'请修改原稿文字，或删除不需要的文字层。'});
  if (g.geometryKind === 'projection') add('warning', 'PROJECTION_ONLY', '模塑件只提供尺寸投影，页边用于说明，不生成平面刀版或印刷出血。');
  else if (s.bleed < L.bleedErrorMm) add('error', 'BLEED_TOO_SMALL', `出血 ${s.bleed} mm 小于 ${L.bleedErrorMm} mm，裁切偏差会露白`, null, {repair:'请在结构页按印厂要求设置出血。'});
  else if (s.bleed < L.bleedWarnMm) add('warning', 'BLEED_REVIEW', `出血 ${s.bleed} mm 小于常用的 ${L.bleedWarnMm} mm，按印厂要求确认`);
  for(const warning of g.trayFit?.warnings||[])issues.push({severity:'warning',layerId:null,...warning});
  const windowClearances=[];
  const lines=g.segs.flatMap((sg,index)=>sg.pts.slice(1).map((to,part)=>({type:sg.t,index,part,holeId:sg.holeId,from:sg.pts[part],to})));
  const glue = (() => { try { return manufacturingConnectionsOf(s, t, g).parts.filter(p => p.role === 'glue'); } catch { return []; } })();
  for (const l of layers) {
    const issue=finishIssue(l);
    if(issue)add('error',issue.code,issue.message,l.id);
    if(l.opacity===0) {
      add('warning','ZERO_COVERAGE','图层透明度为零，分版不含该层',l.id);
      continue;
    }
    if(!hasCoverage(l)) {
      add('error','ZERO_AREA','图层尺寸或缩放为零，分版不含该层',l.id,{repair:'请调整为有效尺寸，或隐藏不需要印刷的图层。'});
      continue;
    }
    const finish = l.finish && l.finish !== 'none' ? l.finish : null;
    const images = l.kind === 'image' ? [dpiDetailsOf(l)] :
      l.kind === 'layout' ? layoutImages.get(l.id) || layoutImageDiagnostics(l) : [];
    for (const {minimumDpi:dpi, imageIndex, reason} of images) {
      const resolution = imageResolution(dpi, finish);
      imageResolutions.push({layerId:l.id, imageIndex, minimumDpi:dpi, ...resolution});
      if (!resolution.severity) continue;
      const name = imageIndex ? `排版内嵌图片 ${imageIndex}` : '图片';
      const description = dpi == null ? (reason ? '（'+reason+'）' : '') : ` · ${dpiLabel(dpi)}`;
      add(resolution.severity, resolution.code, name+resolution.label+description, l.id, {dpi,imageIndex});
    }
    if (l.kind === 'layout') add('warning','OUTLINED_ART_REVIEW','排版转曲文字最小笔画及细线尚需按最终尺寸核对；矢量输出不代表可稳定印刷',l.id);
    if (l.kind === 'text' && (l.content || '').trim()) {
      const size = l.size * Math.min(Math.abs(l.scaleX ?? 1), Math.abs(l.scaleY ?? 1)), pt = (size / PT).toFixed(1);
      const warnAt = RELIEF.has(finish) ? L.reliefTextWarnMm : finish ? L.finishTextWarnMm : L.textWarnMm;
      if (size < L.textErrorMm) add('error', 'TEXT_TOO_SMALL', `文字约 ${pt} pt，小于 4 pt，无法稳定印刷`, l.id);
      else if (size < warnAt) add('warning', 'TEXT_SMALL', `文字约 ${pt} pt，${finish ? '该工艺建议' : '正常印刷建议'}不小于 ${(warnAt / PT).toFixed(0)} pt`, l.id);
    }
    const thin=minimumWidth(l),limit=finish?L.finishLineWarnMm:L.lineWarnMm;
    if(thin<limit)add('warning','LINE_TOO_THIN',`${l.pattern?'图案缩放后笔宽或点径':'图形短边'} ${thin.toFixed(2)} mm，小于${finish?'工艺':'印刷'}建议的 ${limit} mm`,
      l.id,{widthMm:thin,limitMm:limit,repair:'增大线宽或点径，转曲字形、小间隙和位图细节另核。'});
    const poly = layerPolygon(l);
    if(g.trayFit && (l.kind==='text'||l.kind==='layout') && l.opacity!==0){
      for(const [panelId,band] of Object.entries(g.trayFit.covered)){
        if(!layerOverlapsRegions(l,g.panels,[band]))continue;
        const {coveredBy,coveredFromTopMm}=band;
        add('warning','LID_COVERS_TEXT',
          `${panelName(panelId)}文字或排版框进入合盖遮挡区（从上沿约 ${coveredFromTopMm.toFixed(2)} mm）。`,
          l.id,{panelId,coveredBy,coveredFromTopMm,repair:'货架信息请下移至盖裙以下，或移至盖件。仅供开盒阅读的内容可保留。'});
      }
    }
    const measuredHoles=new Set();
    for (const hole of holeConflicts(l,g)) {
      const distanceMm=measureWindow?.(l,hole);
      const detail={panelId:hole.panelId,holeId:hole.id,at:[hole.cx,hole.cy]};
      if(distanceMm!==undefined){
        if(hole.id)measuredHoles.add(hole.id);
        windowClearances.push({layerId:l.id,...detail,distanceMm:Number.isFinite(distanceMm)?distanceMm:null});
        if(distanceMm>=L.safeMarginMm)continue;
        detail.distanceMm=distanceMm;
        if(finish && distanceMm<L.registrationWarnMm)add('warning','PLATE_REGISTRATION',
          `工艺遮罩距开孔 ${hole.id} 约 ${distanceMm} mm，近边套准风险`,l.id,
          {...detail,repair:`工艺尽量退让 ${L.registrationWarnMm} mm，核实孔边套准。`});
      }
      const reason=distanceMm===undefined?`外框进入开孔 ${hole.id} 或其 ${L.safeMarginMm} mm 避让区，请检查透明留空`:
        `有效像素距开孔 ${hole.id} 约 ${distanceMm} mm，未达到 ${L.safeMarginMm} mm 避让距离`;
      add('warning','WINDOW_CLEARANCE',`${hole.panelId || '整版'} 图层 ${l.id} ${reason}`,
        l.id,{...detail,repair:'文字和标识退至孔外安全区，满版底图须核实孔缘出血。'});
    }
    const text=l.kind==='text' && (l.content||'').trim();
    if(text||finish){
      const near=nearestLine(lines,poly,measuredHoles),name=near.edge?.type==='cut'?'刀线':'压痕线';
      if(text && near.distanceMm<L.safeMarginMm)add('warning','SAFE_ZONE',
        `文字距${name} ${near.distanceMm} mm，小于安全距离 ${L.safeMarginMm} mm`,l.id,
        {...near,repair:`将文字向面内移动，距此${name}至少 ${L.safeMarginMm} mm。`});
      if(finish && near.distanceMm<L.registrationWarnMm)add('warning','PLATE_REGISTRATION',
        `工艺外框距${name} ${near.distanceMm} mm，近边套准风险`,l.id,
        {...near,repair:`核实实际遮罩，尽量退让 ${L.registrationWarnMm} mm，跨折边工艺另请印厂确认套准和爆线风险。`});
    }
    if (finish && NO_GLUE_FINISH.has(finish) && layerOverlapsRegions(l, g.panels, glue)) add('error', 'FINISH_ON_GLUE', '工艺覆盖到糊口，会导致粘合失败；糊口须留空', l.id);
  }
  if (glue.length && s.film3d && s.film3d !== 'none') add('warning', 'FILM_ON_GLUE', '整张覆膜会覆盖糊口；请与印厂确认糊口局部不覆膜或使用覆膜专用胶');
  issues.push(...dielineAuditOf(g).issues);
  // 理论核型：结构规则不合格阻止交付；刀线类规则已由刀版预检报告，不重复。
  let ruleReview = null;
  try { ruleReview = ruleReviewOf(s, g, t); } catch { ruleReview = null; }
  for (const r of ruleReview?.rules || []) if (!/^G-0[123]$/.test(r.id) && (r.status === 'fail' || r.status === 'warn'))
    add(r.status === 'fail' ? 'error' : 'warning', r.status === 'fail' ? 'RULE_REVIEW_FAIL' : 'RULE_REVIEW_WARN', `结构核型${r.status === 'fail' ? '未通过' : '提示'}：${r.title}，实测 ${r.measured}，应为 ${r.expected}`, null, { ruleId: r.id });
  for(const issue of issues){
    if(issue.layerId==null)continue;
    const layer=layers.find(l=>l.id===issue.layerId);
    issue.panelId??=layer?.panelId??null;
    if(issue.code.includes('DPI'))issue.repair='提供更高像素的原图或减小印刷尺寸，按实际裁片复核。';
    if(issue.code.startsWith('TEXT_'))issue.repair??='增大实际字号或取消过度缩放，转曲后检查细笔画。';
    if(issue.code==='FINISH_ON_GLUE')issue.repair='将工艺移开糊口，核实粘接面未被覆盖。';
  }
  const errors = issues.filter(i => i.severity === 'error'), warnings = issues.filter(i => i.severity === 'warning');
  return { basis: 'geometry-and-metadata', status: errors.length ? 'fail' : warnings.length ? 'warn' : 'pass', errors, warnings, artwork, imageResolutions, windowClearances, limits: L, limitSource:LIMIT_SOURCE, ruleReview };
}

export const preflightSummary = r => r.errors.map(e => e.message).join('；');
