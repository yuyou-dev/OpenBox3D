import { hasCoverage } from '../design/artworkStatus.js';
import { loadLayerFonts } from '../design/layerFonts.js';
import { printPlanOf } from './printPlan.js';
import {layoutExportState} from '../layout/hydrate.js';
// 工艺覆盖净版：每个工艺一个单色 1:1 PDF；不包含刀线或标注，需印厂核验。
import { geomOf } from '../dieline/geom.js';
import { boxCatalogEntryOf, reviewOnly } from '../catalog/boxCatalog.js';
import { specialtyEntryOf } from '../dieline/specialtyRegistry.js';
import { drawLayer } from '../design/layers.js';
import { clipPtsOf } from '../design/containers.js';
import { writePdf, pageBoxes, zlib, pdfTextStream, paperProofStamp, assertRasterBudget } from './pdf.js';

export async function exportSeparations(s, mat, options = {}) {
  if (specialtyEntryOf(s.tpl)?.outputPolicy.separations === false) throw new Error('本款尚未建立生产工艺层，不开放工艺分版');
  if(reviewOnly(boxCatalogEntryOf(s.tpl))&&!options.geometry?.rigidPaperProof)throw Error('精装盒未开放生产工艺分版，独立面纸仅供校对');
  await loadLayerFonts(s.layers);
  const missing = s.layers.filter(l => hasCoverage(l) && l.finish && l.finish !== 'none' && l.kind === 'image' && !l.img);
  if (missing.length && !options.onFailure) throw new Error('工艺分版未导出：存在 ' + missing.length + ' 个尚未加载的工艺图片图层。');
  const g = options.geometry || geomOf(s, mat.t);
  const { ox, oy, Wmm, Hmm, Wpt, Hpt, trim } = pageBoxes(s, g);
  const S = 300 / 25.4;
  assertRasterBudget(Wmm, Hmm, S, '工艺分版 PDF');
  s = await layoutExportState(s,S);
  const PROCS = printPlanOf(s).plates;
  const base = options.filenamePrefix || s.tpl + '_' + s.L + 'x' + s.W + 'x' + s.H + '_DRAFT_UNVERIFIED';

  for (const proc of PROCS) {
    const relief = proc.process.startsWith('emboss-');
    const ls = s.layers.filter(l => hasCoverage(l) && (relief ? l.finish === 'emboss' : proc.layerIds.includes(l.id)));
    // 多张裱纸各自的工艺子集可能只有一种箔料，仍沿用整份清单的编号。
    const key=options.plateKeys?options.plateKeys.get(proc.recipeKey):proc.key;
    if(!key)throw Error('纸件工艺配方与工程清单不一致，请重新核对');
    const filename = base + '_' + key + '_plate.pdf';
    const absent = ls.filter(l => missing.some(m=>m.id===l.id));
    if (absent.length) {
      options.onFailure(filename, Error(`未加载工艺图片 #${absent.map(l=>l.id).join('、#')}`));
      continue;
    }
    const cv = document.createElement('canvas');
    cv.width = Math.round(Wmm * S); cv.height = Math.round(Hmm * S);
    // Read back all 300 dpi pixels. Use the readback canvas for repeatable
    // antialiased edges between linked plates and across separate tabs.
    const c = cv.getContext('2d', {willReadFrequently:true});
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, cv.width, cv.height);
    c.save(); c.translate(-ox * S, -oy * S);
    for (const l of ls) drawLayer(c, l, S, proc.layerIds.includes(l.id) ? '#000000' : '#ffffff', clipPtsOf(g.panels, l));
    c.restore();
    const rgba = c.getImageData(0, 0, cv.width, cv.height).data, gray = new Uint8Array(cv.width * cv.height);
    for (let i = 0, j = 0; i < rgba.length; i += 4, j++) gray[j] = Math.round(rgba[i] * 0.299 + rgba[i + 1] * 0.587 + rgba[i + 2] * 0.114);
    if(g.rigidPaperProof&&!gray.some(v=>v<255))throw Error('工艺版 '+key+' 在本纸件内没有可见覆盖，请检查图层位置与遮罩');
    const packed = await zlib(gray);
    const imgObj = { bin: packed, pre: '<< /Type /XObject /Subtype /Image /Width ' + cv.width + ' /Height ' + cv.height + ' /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ' + packed.length + ' >>\nstream\n', post: '\nendstream' };
    const font=g.proofHeader?' /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >>':'';
    const content = 'q ' + Wpt.toFixed(2) + ' 0 0 ' + Hpt.toFixed(2) + ' 0 0 cm /Im0 Do Q\n' + (g.proofHeader?paperProofStamp(Hpt,true):'');
    const mediaHeight=(Hpt+(g.proofHeader?6*72/25.4:0)).toFixed(2);
    await writePdf([
      '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + Wpt.toFixed(2) + ' ' + mediaHeight + '] /TrimBox [' + trim + '] /BleedBox [0 0 ' + Wpt.toFixed(2) + ' ' + Hpt.toFixed(2) + '] /CropBox [0 0 ' + Wpt.toFixed(2) + ' ' + mediaHeight + '] /Resources << /XObject << /Im0 4 0 R >>' + font + ' >> /Contents 5 0 R >>',
      imgObj,
      pdfTextStream(content),
      ...(g.rigidPaperProof?['<< /Title (DRAFT_UNVERIFIED - finish proof only) /Subject (DeviceGray - NOT FOR PRODUCTION) >>']:[])
    ], filename, {output:options.output,infoRef:g.rigidPaperProof?6:null});
  }
  if (!PROCS.length) throw Error('没有可分版的工艺图层，请先在图稿页添加工艺。');
}
