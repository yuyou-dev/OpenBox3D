import { paperColorOf } from '../materials/substrates.js';
import { hasCoverage, isOrdinaryInk } from '../design/artworkStatus.js';
import { boxCatalogEntryOf, reviewOnly } from '../catalog/boxCatalog.js';
import { loadLayerFonts } from '../design/layerFonts.js';
import {layoutExportState} from '../layout/hydrate.js';
// PDF 导出：1:1 矢量刀线 + 专色 Separation（CutContour/Crease）+ 叠印 + TrimBox/BleedBox
// 生产稿：兼容既有视觉；专业净稿：仅四色图层、纯白纸面、无页内说明。二者均无 ICC，不宣称 PDF/X。
// 评审稿：图稿 RGB JPEG（DCTDecode）
import { dielineAuditOf } from '../manufacturing/dielineAudit.js';
import { geomOf } from '../dieline/geom.js';
import { specialtyEntryOf } from '../dieline/specialtyRegistry.js';
import { pageMarginMm, reviewSizeOf } from './delivery.js';
import { drawLayer } from '../design/layers.js';
import { layerPolygon } from '../design/layerFootprint.js';
import { bboxOfPts, clipPtsOf } from '../design/containers.js';
import { printClipPolygons } from './bleed.js';
import { TPLS } from '../dieline/templates.js';
import { downloadFile } from './download.js';

const enc = new TextEncoder();
export function paperProofStamp(Hpt,gray=false) {
  const ink=gray?'0.12 g':'0 0 0 0.88 k';
  return 'q '+ink+' BT /F1 8 Tf 9 '+(Hpt+5).toFixed(2)+' Td (L1 PROOF ONLY - DO NOT PRINT) Tj ET Q\n';
}
export const pdfByteLength = text => enc.encode(text).length;
export const pdfTextStream = text => '<< /Length ' + pdfByteLength(text) + ' >>\nstream\n' + text + '\nendstream';

// 通用 PDF 写出：objs 元素为字符串或 { bin: Uint8Array, pre, post }
export function writePdf(objs, fname, options = {}) {
  const parts = [], offs = [];
  let len = 0;
  const push = p => { parts.push(p); len += p.length; };
  push(enc.encode('%PDF-1.4\n'));
  objs.forEach((o, i) => {
    offs.push(len);
    push(enc.encode((i + 1) + ' 0 obj\n'));
    if (o.bin) { push(enc.encode(o.pre)); push(o.bin); push(enc.encode(o.post)); }
    else push(enc.encode(o));
    push(enc.encode('\nendobj\n'));
  });
  const xr = len;
  const trailerExtra = (options.infoRef ? ' /Info ' + options.infoRef + ' 0 R' : '');
  let tail = 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')
    + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R' + trailerExtra + ' >>\nstartxref\n' + xr + '\n%%EOF';
  push(enc.encode(tail));
  const out = new Uint8Array(len);
  let pos = 0;
  for (const p of parts) { out.set(p, pos); pos += p.length; }
  return (options.output || downloadFile)(new Blob([out], { type: 'application/pdf' }), fname);
}

export function pageBoxes(s, g) {
  const b = s.bleed;
  // 模塑投影预留说明页边，不把页边距冒充印刷出血，也不缩放真实尺寸。
  const margin = pageMarginMm(s,g);
  const ox = g.sbb[0] - margin, oy = g.sbb[1] - margin;
  const Wmm = (g.sbb[2] - g.sbb[0]) + 2 * margin, Hmm = (g.sbb[3] - g.sbb[1]) + 2 * margin;
  const k = 72 / 25.4, Wpt = Wmm * k, Hpt = Hmm * k;
  const trim = [margin * k, margin * k, Wpt - margin * k, Hpt - margin * k].map(v => v.toFixed(2)).join(' ');
  const trimRect = [margin * k, margin * k, Wpt - 2 * margin * k, Hpt - 2 * margin * k].map(v => v.toFixed(2)).join(' ');
  return { b, ox, oy, Wmm, Hmm, k, Wpt, Hpt, trim, trimRect };
}

export function assertRasterBudget(Wmm, Hmm, scale, label = 'PDF') {
  const pixels = Math.ceil(Wmm * scale) * Math.ceil(Hmm * scale), limit = 50_000_000;
  if (pixels > limit) throw new Error(`${label}未导出：当前展开幅面在目标分辨率下约 ${(pixels / 1_000_000).toFixed(1)}MP，超过本机安全上限 50MP。请减小尺寸、降低图稿分辨率，或交由支持分块输出的生产流程处理。`);
  return pixels;
}

// 朴素 RGB→CMYK（无色彩管理）
function rgbToCmyk(img) {
  const n = img.length / 4;
  const out = new Uint8Array(n * 4);
  for (let i = 0, j = 0; i < img.length; i += 4, j += 4) {
    const r = img[i] / 255, g = img[i + 1] / 255, b = img[i + 2] / 255;
    const k = 1 - Math.max(r, g, b);
    if (k >= 0.9999) { out[j] = out[j + 1] = out[j + 2] = 0; out[j + 3] = 255; continue; }
    out[j] = Math.round((1 - r - k) / (1 - k) * 255);
    out[j + 1] = Math.round((1 - g - k) / (1 - k) * 255);
    out[j + 2] = Math.round((1 - b - k) / (1 - k) * 255);
    out[j + 3] = Math.round(k * 255);
  }
  return out;
}

export async function zlib(bytes) {
  const cs = new CompressionStream('deflate');
  const buf = await new Response(new Blob([bytes]).stream().pipeThrough(cs)).arrayBuffer();
  return new Uint8Array(buf);
}

// 图稿画布：面板底 + 图层
async function renderArt(s, g, boxes, S, mode) {
  const processOnly = mode === 'professional', printBleed = mode !== 'rgb';
  await loadLayerFonts(s.layers);
  const cv = document.createElement('canvas');
  cv.width = Math.round(boxes.Wmm * S); cv.height = Math.round(boxes.Hmm * S);
  // 与独立工艺版使用相同的读回画布，减少重复栅格化时文字边缘的色阶抖动。
  const c = cv.getContext('2d',g.rigidPaperProof?{willReadFrequently:true}:undefined);
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, cv.width, cv.height);
  const X = v => (v - boxes.ox) * S, Y = v => (v - boxes.oy) * S;
  if (!processOnly) {
    // 仅 RGB 评审模拟纸色。兼容 CMYK 保留历史底色，专业净稿跳过面板底。
    c.fillStyle = mode === 'rgb' ? paperColorOf(s) : s.paperTint3d || '#fdfcf7';
    g.fills.forEach(pts => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))); c.closePath(); c.fill(); });
  }
  c.save(); c.translate(-boxes.ox * S, -boxes.oy * S);
  for (const l of s.layers) {
    if (!hasCoverage(l) || (processOnly && !isOrdinaryInk(l))) continue;
    const useBleed=printBleed&&isOrdinaryInk(l);
    c.save();
    if(useBleed){const polygons=printClipPolygons(g,l,s.bleed);if(polygons){c.beginPath();for(const pts of polygons){pts.forEach((p,i)=>i?c.lineTo(p[0]*S,p[1]*S):c.moveTo(p[0]*S,p[1]*S));c.closePath();}c.clip();}}
    drawLayer(c,l,S,undefined,useBleed?null:clipPtsOf(g.panels,l));
    c.restore();
  }
  c.restore();
  return cv;
}

// 内置 Helvetica 无中文字形。中文盒型代码改用同一盒型的稳定标识。
function draftLegend(s, mat, g, boxes, mode, missing) {
  const {b,k,ox,oy,Wpt,Hpt}=boxes;
  const code=TPLS.find(t=>t.id===s.tpl)?.code;
  const id=code&&/^[ -~]+$/.test(code)?code:s.tpl;
  const cmyk=mode==='cmyk', projection=g.geometryKind==='projection';
  const rows=[
    [7,'0.13 0.11 0.09',`${id} DRAFT ${reviewSizeOf(s).legend} t=${mat.t} bleed=${b}mm scale 1:1 ${cmyk?'CMYK':'RGB'}`],
    ...(g.rigidProduction?.fit ? [
      [7,'0.65 0.10 0.12','L1 PROOF ONLY / NOT FOR PRODUCTION'],
      [6,'0.13 0.11 0.09','RED = OUTLINE / DASHED = TRIM REFERENCE / INTERNAL LINES = POSITION ONLY']
    ] : projection ? [
      [6,'0.5 0.25 0.1','MOLDED SURFACE PROJECTION - NOT A DIELINE OR TOOLING DRAWING'],
      [6,'0.5 0.25 0.1','DRAFT_UNVERIFIED - GEOMETRY REVIEW ONLY']
    ] : [
      [6,'0.78 0.06 0.18','RED = CUT'+(cmyk?' / CutContour spot overprint':'')],
      [6,'0.18 0.49 0.27','GREEN = CREASE'+(cmyk?' / Crease spot':'')+` / TRIM ${b}mm dashed`]
    ])
  ];
  if(missing) rows.push([8,'0.78 0.06 0.18',`MISSING IMAGES: ${missing} - DRAFT ONLY`]);

  // 只挪图例，不改图稿、刀线和页框。优先在坯料外，其次在无图稿、无切压线的区域。
  const width=Math.max(...rows.map(([size,,text])=>text.length*size*.6));
  const scale=Math.min(1,(Wpt-4*k)/width);
  const w=width*scale/k,h=rows.length*10*scale/k;
  const [left,top,right,bottom]=g.sbb;
  function gap(areas) {
    const rects=areas.map(bboxOfPts).sort((a,b)=>a[0]-b[0]);
    const starts=[top+1,...new Set(rects.map(r=>r[3]+1).filter(y=>y>top+1))];
    for(const y of starts) {
      if(y+h>bottom-1) continue;
      let x=left+1;
      for(const [l,t,r,b] of rects) {
        if(l>x+w+1) break;
        if(t<y+h+1&&b>y-1) x=Math.max(x,r+1);
      }
      if(x+w<=right-1) return [x,y];
    }
  }
  const art=s.layers.filter(hasCoverage).map(layerPolygon);
  const lines=[...g.segs.map(line=>line.pts),...(g.referenceLines||[])]
    .flatMap(pts=>pts.slice(1).map((p,i)=>[pts[i],p]));
  const [x,y]=projection ? [ox+2,oy+1] :
    gap([...g.fills,...lines,...art]) || gap([...lines,...art]) || gap(art) || [ox+2,oy+1];
  return rows.map(([size,rgb,text],i)=>{
    const label=text.replace(/[()\\]/g,'\\$&');
    return `BT /F1 ${(size*scale).toFixed(2)} Tf ${rgb} rg ${((x-ox)*k).toFixed(2)} ${(Hpt-(y-oy)*k-(i*10+7)*scale).toFixed(2)} Td (${label}) Tj ET\n`;
  }).join('');
}

export async function exportPDF(s, mat, mode = 'cmyk', options = {}) {
  const policy=specialtyEntryOf(s.tpl)?.outputPolicy;
  if (policy && !policy.pdfModes.includes(mode)) throw new Error('本款当前仅开放 RGB 评审参考，未开放印刷生产稿');
  const professional = mode === 'professional';
  const paper=professional&&!!options.geometry?.rigidPaperProof;
  const rigid=reviewOnly(boxCatalogEntryOf(s.tpl));
  if(rigid&&mode!=='rgb'&&!paper)throw Error('精装盒只允许 RGB 评审或独立面纸校对稿，禁止投产');
  const missing = s.layers.filter(l => hasCoverage(l) && (!professional || isOrdinaryInk(l)) && l.kind === 'image' && !l.img);
  if (professional && missing.length) throw new Error('专业净稿未导出：存在 ' + missing.length + ' 个尚未加载的四色图片图层。');
  const g = options.geometry || geomOf(s, mat.t);
  const dieErrors = dielineAuditOf(g).issues.filter(i => i.severity === 'error');
  if (dieErrors.length) throw new Error('刀版预检未通过，未导出 PDF：' + dieErrors.map(i=>i.message).join('；'));
  const boxes = pageBoxes(s, g);
  const { ox, oy, Wpt, Hpt, trim, trimRect } = boxes;
  const k = boxes.k;
  const S = mode === 'rgb' ? (policy?.rgbRasterDpi ? policy.rgbRasterDpi / 25.4 : g.rigidProduction?150/25.4:8) : 300 / 25.4; // 大幅客户评审稿可声明较低栅格分辨率；毫米页面与矢量刀线不缩放。
  assertRasterBudget(boxes.Wmm, boxes.Hmm, S, '印刷 PDF');
  s = await layoutExportState(s,S);
  const cv = await renderArt(s, g, boxes, S, mode);
  // 图像对象
  let imgObj;
  if (mode !== 'rgb') {
    const rgba = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const cmyk = await zlib(rgbToCmyk(rgba));
    imgObj = { bin: cmyk, pre: '<< /Type /XObject /Subtype /Image /Width ' + cv.width + ' /Height ' + cv.height + ' /ColorSpace /DeviceCMYK /BitsPerComponent 8 /Filter /FlateDecode /Length ' + cmyk.length + ' >>\nstream\n', post: '\nendstream' };
  } else {
    const jpg = Uint8Array.from(atob(cv.toDataURL('image/jpeg', 0.92).split(',')[1]), ch => ch.charCodeAt(0));
    imgObj = { bin: jpg, pre: '<< /Type /XObject /Subtype /Image /Width ' + cv.width + ' /Height ' + cv.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n', post: '\nendstream' };
  }
  const PX = v => ((v - ox) * k).toFixed(2), PY = v => (Hpt - (v - oy) * k).toFixed(2);
  const path = ty => g.segs.filter(sg => sg.t === ty).map(sg =>
    sg.pts.map((p, i) => PX(p[0]) + ' ' + PY(p[1]) + (i ? ' l' : ' m')).join(' ') + ' S').join('\n');
  // 刀线描边：生产稿 = 专色 Separation 叠印（RIP/Acrobat）；评审稿 = DeviceRGB（任何查看器可见）
  // 精装盒纸张仅作校对，不得写成 RIP 可识别的模切专色。
  const dieline = paper ? '' : mode !== 'rgb'
    ? '/OP1 gs\n/CS2 CS 1 SCN 0.9 w\n' + path('crease') + '\n/CS1 CS 1 SCN 0.9 w\n' + path('cut') + '\n'
    : '0.9 w 0.18 0.49 0.27 RG\n' + path('crease') + '\n0.9 w 0.78 0.06 0.18 RG\n' + path('cut') + '\n';
  const trimLine = professional || g.geometryKind==='projection' ? '' :
    '0.4 w 0.55 0.55 0.55 RG [2 2] 0 d ' + trimRect + ' re S [] 0 d\n';
  const legend = professional ? '' : draftLegend(s,mat,g,boxes,mode,missing.length);
  const references = mode==='rgb' && g.referenceLines?.length ? '0.7 w 0.43 0.40 0.34 RG\n'+g.referenceLines.map(pts=>pts.map((p,i)=>PX(p[0])+' '+PY(p[1])+(i?' l':' m')).join(' ')+' S').join('\n')+'\n' : '';
  // 套筒裱纸左上角也有印刷内容。新套筒/书壳校对页的提示放在出血框外，
  // 保持图像矩阵、TrimBox、BleedBox 和同原点工艺版全部不动。
  const header=paper&&g.proofHeader;
  const mediaHeight=(Hpt+(header?6*k:0)).toFixed(2);
  const stamp = header?paperProofStamp(Hpt):paper && g.shapedWrap
    ? `q 0 0 0 0.88 k BT /F1 7 Tf 9 ${(Hpt-16).toFixed(2)} Td (L1 PROOF ONLY) Tj 0 -10 Td (DO NOT PRINT) Tj ET Q\n` : '';
  const content = 'q ' + Wpt.toFixed(2) + ' 0 0 ' + Hpt.toFixed(2) + ' 0 0 cm /Im0 Do Q\n' + trimLine + legend + dieline + references + stamp;
  const sep = (name, cmyk) => '[ /Separation /' + name + ' /DeviceCMYK << /FunctionType 2 /Domain [0 1] /C0 [0 0 0 0] /C1 [' + cmyk + '] /N 1 >> ]';
  const spotResources=rigid?'':' /ColorSpace << /CS1 ' + sep('CutContour', '0 1 1 0') + ' /CS2 ' + sep('Crease', '1 0 1 0') + ' >> /ExtGState << /OP1 << /OP true /op true /OPM 1 >> >>';
  const created = new Date().toISOString();
  const catalog = '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >>'
    + (professional ? ' /Metadata 8 0 R' : '') + ' >>';
  const objs = [
    catalog,
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + Wpt.toFixed(2) + ' ' + mediaHeight + '] /TrimBox [' + trim + '] /BleedBox [0 0 ' + Wpt.toFixed(2) + ' ' + Hpt.toFixed(2) + ']'
      + ' /CropBox [0 0 ' + Wpt.toFixed(2) + ' ' + mediaHeight + ']'
      + ' /Resources << /XObject << /Im0 4 0 R >> /Font << /F1 5 0 R >>' + spotResources + ' >> /Contents 6 0 R >>',
    imgObj,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    pdfTextStream(content)
  ];
  if (professional) {
    const title=paper?'OpenBox3D DRAFT_UNVERIFIED - paper proof only':'OpenBox3D Print Draft';
    const subject=paper?'DeviceCMYK layout proof only - no cutting plate, ICC, PDF/X or production approval':'CMYK process-only artwork with spot dieline; no ICC or PDF/X claim';
    const xmp = '<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>\n'
      + '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
      + '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">'
      + '<dc:format>application/pdf</dc:format><dc:title><rdf:Alt><rdf:li xml:lang="x-default">' + title + '</rdf:li></rdf:Alt></dc:title>'
      + '<xmp:CreatorTool>Box3D Exporter</xmp:CreatorTool><xmp:CreateDate>' + created + '</xmp:CreateDate>'
      + '<pdf:Producer>Box3D Exporter</pdf:Producer><pdf:Keywords>' + subject + '</pdf:Keywords>'
      + '</rdf:Description></rdf:RDF></x:xmpmeta>\n<?xpacket end="w"?>';
    objs.push('<< /Title (' + title + ') /Creator (Box3D Exporter) /Producer (Box3D Exporter) /Subject (' + subject + ') /Trapped /False >>');
    objs.push('<< /Type /Metadata /Subtype /XML /Length ' + pdfByteLength(xmp) + ' >>\nstream\n' + xmp + '\nendstream');
  }
  const suffix = professional ? '_professional' : mode === 'cmyk' ? '_cmyk' : '_review_RGB';
  const filename = options.filename || s.tpl + '_' + reviewSizeOf(s).filename + suffix + (mode==='rgb'?'_DRAFT_UNVERIFIED.pdf':'_DRAFT_UNVERIFIED_print.pdf');
  return writePdf(objs, missing.length ? `缺图${missing.length}层_${filename}` : filename, {output:options.output, infoRef:professional ? 7 : null});
}
