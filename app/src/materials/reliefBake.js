import {lowpassHeights} from '../../vendor/card-relief/1.0.0/lowpass.mjs';
import { displacementField } from '../render3d/reliefSampling.js';
import { textureHeightField } from './materialLab/texturePatterns.js';
import { bboxOf, drawLayer, dpiDetailsOf } from '../design/layers.js';
import { clipPtsOf } from '../design/containers.js';
import { embDirOf } from '../design/emboss.js';
import { imageCoverageOf } from '../design/artwork.js';
import { hasCoverage } from '../design/artworkStatus.js';
import { coverageLabel, finishCoverageWarning, GRAY_HEIGHT_WARNING, grayHeightOf } from './inspectionContract.js';
import { reliefFromCoverage, normalsFromMillimeters } from './relief.js';

// 依据实际光栅覆盖裁小计算域；一圈零边保留完整图集 EDT 的边界语义，
// 圆角另留 margin 容纳平滑后的裙边。
function coverageRegion(rgba, width, height, margin = 1) {
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!rgba[(y * width + x) * 4 + 3]) continue;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (right < left) return null;
  left = Math.max(0, left - margin); top = Math.max(0, top - margin);
  right = Math.min(width - 1, right + margin); bottom = Math.min(height - 1, bottom + margin);
  return { left, top, width: right - left + 1, height: bottom - top + 1 };
}

// Shapes/images/layout have exact boxes. Text keeps the full canvas because its
// estimated UI bbox is not a safe glyph bound (custom fonts can overhang it).
function layerWindow(layer,W,H,S,ox,oy,sy=S) {
  if(layer.kind==='text')return {left:0,top:0,width:W,height:H};
  const [x,y,w,h]=bboxOf(layer),cx=x+w/2,cy=y+h/2,a=(layer.rot||0)*Math.PI/180,c=Math.cos(a),sn=Math.sin(a);
  const pts=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([px,py])=>[(cx+(px-cx)*c-(py-cy)*sn-ox)*S,(cy+(px-cx)*sn+(py-cy)*c-oy)*sy]);
  const left=Math.max(0,Math.floor(Math.min(...pts.map(p=>p[0])))-2),top=Math.max(0,Math.floor(Math.min(...pts.map(p=>p[1])))-2);
  const right=Math.min(W,Math.ceil(Math.max(...pts.map(p=>p[0])))+2),bottom=Math.min(H,Math.ceil(Math.max(...pts.map(p=>p[1])))+2);
  return {left,top,width:Math.max(0,right-left),height:Math.max(0,bottom-top)};
}

// Mip filtering during reduction and interpolation during enlargement both
// spread the edge over several texels. EDT expects a single subpixel edge.
// For imported masks require a local transition between clear and opaque.
// Soft alpha artwork and the underlying grayscale must keep their values.
function hardEdge(coverage,i,w,h){
  const x=i%w,y=Math.floor(i/w);
  for(const [dx,dy] of [[3,0],[0,3],[3,3],[3,-3]]){
    const at=sign=>coverage[Math.min(h-1,Math.max(0,y+sign*dy))*w+Math.min(w-1,Math.max(0,x+sign*dx))];
    if(Math.abs(at(1)-at(-1))===1)return true;
  }
  return false;
}

function contourOf(layer,coverage,w,h,S) {
  if(layer.maskMode!=='alpha'||(layer.opacity??1)!==1||layer.pattern?.paths?.some(p=>(p.opacity??1)!==1))return coverage;
  const dpi=dpiDetailsOf(layer).minimumDpi;
  if(!dpi||(!layer.pattern&&S*25.4>=dpi))return coverage;
  const sigma=Math.max(.7,Math.min(2,S*25.4/dpi)),gain=sigma*Math.sqrt(2*Math.PI);
  const contour=lowpassHeights(coverage,w,h,sigma,sigma);
  for(let i=0;i<contour.length;i++){
    const c=coverage[i];
    contour[i]=c===0||c===1||(!layer.pattern&&!hardEdge(coverage,i,w,h))?c:Math.min(1,Math.max(0,.5+(contour[i]-.5)*gain));
  }
  return contour;
}

const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// 遮罩为零也可能是整黑图稿。用同一变换和面板裁切核对原图 alpha，不能把未命中归因给亮度。
export function alphaInAtlas(layer, panels, W, H, S, ox, oy, sy = S) {
  const { left, top, width, height } = layerWindow(layer, W, H, S, ox, oy, sy);
  if (!width || !height) return false;
  const ctx = canvasOf(width, height).getContext('2d');
  ctx.translate(-ox * S - left, -oy * sy - top);
  ctx.scale(1, sy / S);
  drawLayer(ctx, { ...layer, finish: 'none', opacity: 1 }, S, undefined, clipPtsOf(panels, layer));
  const rgba = ctx.getImageData(0, 0, width, height).data;
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i]) return true;
  return false;
}

function reliefIssues(layer, p, atlas, alphaHit, lowPeak, rounded) {
  const { maxCoverage, fullPixels, nonzeroPixels } = atlas;
  const issue = (code, message) => ({ code, severity: 'warning', layerId: layer.id, basis: 'atlas', ...atlas,
    message: `工艺层 #${JSON.stringify(layer.id)} ${message}` });
  if (!hasCoverage(layer)) return [issue('FINISH_NO_SAMPLES', '未参与本次烘焙')];
  const image = layer.kind === 'image';
  const needSource = image && (!fullPixels || (layer.maskMode ?? 'luminance-alpha') === 'luminance-alpha');
  const source = needSource && imageCoverageOf(layer);
  if (image && (!layer.img || (needSource && !source))) return [issue('FINISH_NO_SAMPLES', '源图像素未核验')];
  if (source && !source.maxAlpha) return [issue('FINISH_NO_SAMPLES', '源裁片全透明')];
  if (!nonzeroPixels && (!image || !alphaHit())) return [issue('FINISH_NO_SAMPLES', '本图集区域无样本')];
  if (grayHeightOf(layer, p)) {
    if (layer.maskMode !== 'alpha') return [issue('RELIEF_GRAY_HEIGHT', GRAY_HEIGHT_WARNING)];
    return [];
  }
  const attenuation = finishCoverageWarning(layer, p, { coverage: source });
  if (attenuation) {
    if (maxCoverage !== source.maxCoverage) {
      attenuation.message += `本次图集采样最大覆盖 ${coverageLabel(maxCoverage)}。`;
      if (source.fullPixels && !fullPixels) attenuation.message += '源裁片有满值，请核对裁切与采样。';
    }
    return [attenuation];
  }
  const issues = [];
  if (!fullPixels) {
    const hint = layer.opacity < 1 ? '图层透明度限制了覆盖'
      : source?.fullPixels ? '源裁片有满值，请核对裁切与采样'
      : layer.maskMode === 'inverse-luminance-alpha' ? '请核对反亮度遮罩的黑白极性'
      : source && source.maxAlpha < 255 ? '源裁片没有全不透明像素'
      : source ? '请核对灰度遮罩' : '请核对裁切与采样';
    issues.push(issue('FINISH_COVERAGE_LOW', `本次图集工艺覆盖未达 100%，最大 ${coverageLabel(maxCoverage)}。${hint}`));
    // 有满值的原稿经采样后可能只有 254/255，仍须独立核对实际峰值。
    // 半透明稿、反相或灰度遮罩的低覆盖本身不足以归因于细线。
    if (!nonzeroPixels || layer.opacity < 1 || (image && !source.fullPixels)) return issues;
  }
  if (lowPeak) issues.push(issue('RELIEF_LOW_PEAK', `未达到目标高度，请核对线宽、过渡宽度${rounded ? '、纸板顺应圆角' : ''}和采样率`));
  return issues;
}

export function bakeRelief({ layers, panels, W, H, S, ox, oy, defaults, paperCanvas, paperStrength, baseRelief }) {
  const heights = new Float32Array(W * H), polish = new Float32Array(W * H), diagnostics = [];
  const mask = canvasOf(1, 1), ctx = mask.getContext('2d');
  for (const layer of layers) {
    const p = { ...defaults, ...layer.finishMaterial?.parameters };
    const patterned = ['texture', 'sanding', 'flock'].includes(layer.finish);
    const physical = patterned || p.embModel3d === 'heightfield';
    // 纸板贴不住尖锐模具：轮廓剖面再按 σ 平滑，窄线尖脊变成圆顶，高度如实下降。
    const roundPx = physical && !patterned ? (p.embRound3d || 0) * S : 0, pad = Math.ceil(roundPx * 3);
    const base=layerWindow(layer,W,H,S,ox,oy),wl=Math.max(0,base.left-pad),wt=Math.max(0,base.top-pad);
    const window={left:wl,top:wt,width:Math.min(W,base.left+base.width+pad)-wl,height:Math.min(H,base.top+base.height+pad)-wt};
    mask.width=Math.max(1,window.width);mask.height=Math.max(1,window.height);
    ctx.save();ctx.translate(-ox*S-window.left,-oy*S-window.top);
    drawLayer(ctx,layer,S,'#ffffff',clipPtsOf(panels,layer));ctx.restore();
    const rgba=ctx.getImageData(0,0,mask.width,mask.height).data;
    const local=window.width&&window.height?coverageRegion(rgba,mask.width,mask.height,1+pad):null;
    const region=local?{...local,left:local.left+window.left,top:local.top+window.top}:null;
    const rw=region?.width||0,rh=region?.height||0,coverage=new Float32Array(rw*rh);
    let maxCoverage = 0, fullPixels = 0, nonzeroPixels = 0;
    for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){
      const byte = rgba[((y+local.top)*mask.width+x+local.left)*4+3];
      coverage[y*rw+x] = byte/255;
      maxCoverage = Math.max(maxCoverage, byte);
      if (byte === 255) fullPixels++;
      if (byte) nonzeroPixels++;
    }
    const atlas = { maxCoverage, fullPixels, nonzeroPixels };
    const depth = layer.finish === 'texture' ? p.texDepth3d : layer.finish === 'sanding' ? .06 * p.sandGrain3d : layer.finish === 'flock' ? .025 : p.embDepth ?? .3;
    const contour=region && physical && !patterned
      ? contourOf(layer,coverage,rw,rh,S) : coverage;
    let field = region && patterned ? textureHeightField(layer.finish === 'texture' ? p.texPattern3d : 'sand', rw, rh, layer.finish === 'texture' ? p.texScale3d : layer.finish === 'flock' ? .3 : .5, S, { x: ox + region.left / S, y: oy + region.top / S, widthMm: W / S, heightMm: H / S }).map((v, i) => v * depth * coverage[i]) : region ? reliefFromCoverage(contour, rw, rh, S, {
      depthMm: physical ? depth : depth * (p.embBoost ? 3 : 1) * (p.embDisplacementStrength3d ?? .35),
      edgeWidthMm: physical ? p.embEdgeWidth3d ?? .6 : Math.max(1 / S, (1 - (p.embSharpness3d ?? .85)) * .4),
      direction: embDirOf(layer, p.embDir), profile: p.embProfile3d || 'smooth'
    }) : new Float32Array(0);
    if (!patterned && physical && p.embHeightSource3d === 'luminance') {
      if (layer.kind !== 'image' || !layer.img) throw Error('灰度高度来源需要已加载的图片图层');
      const raw = canvasOf(W, H), rawContext = raw.getContext('2d');
      rawContext.save(); rawContext.translate(-ox * S, -oy * S); drawLayer(rawContext, { ...layer, finish: 'none', opacity: 1 }, S, undefined, clipPtsOf(panels, layer)); rawContext.restore();
      const pixels = rawContext.getImageData(region?.left || 0, region?.top || 0, rw || 1, rh || 1).data;
      for (let i = 0; i < field.length; i++) field[i] *= (pixels[i * 4] * .299 + pixels[i * 4 + 1] * .587 + pixels[i * 4 + 2] * .114) / 255;
    }
    if (roundPx && region) field = lowpassHeights(field, rw, rh, roundPx, roundPx);
    let peak = 0;
    for (let i = 0; i < field.length; i++) {
      // 圆角裙边落在轮廓外：叠加高度，不改写下层压光。
      if (coverage[i] === 0 && !(roundPx && Math.abs(field[i]) > 1e-6)) continue;
      // 与工艺覆盖一致：上层覆盖下层，不相加到未指定的双倍高度。
      const target = (Math.floor(i / rw) + region.top) * W + (i % rw) + region.left;
      heights[target] = field[i] + heights[target] * (1 - coverage[i]);
      if (coverage[i]) polish[target] = patterned ? 0 : (p.embPolish3d ?? .25) * coverage[i];
      peak = Math.max(peak, Math.abs(field[i]));
    }
    const issues = reliefIssues(layer, p, atlas, () => alphaInAtlas(layer, panels, W, H, S, ox, oy),
      !patterned && physical && depth > 0 && peak < depth * .95, roundPx > 0);
    diagnostics.push({ layerId: layer.id, model: physical ? 'heightfield' : 'legacy-displacement-in-mixed-atlas', targetHeightMm: depth,
      peakHeightMm: peak, edgeWidthMm: p.embEdgeWidth3d, roundMm: roundPx / S, pixelsPerMm: S, processedPixels: rw * rh, atlasPixels: W * H,
      ...atlas, issues,
      warnings: [...(!physical ? ['混合图集保留旧位移幅度，旧法线倍率不参与新高度场；需复核外观'] : []),
        ...(!patterned && physical && p.embEdgeWidth3d * S < 2 ? ['边缘过渡不足 2 像素，建议放大试样检查'] : []),
        ...issues.map(issue => issue.message)] });
  }
  const paperPixels = paperCanvas.getContext('2d').getImageData(0, 0, W, H).data;
  const combined = new Float32Array(heights.length), paper = new Float32Array(heights.length);
  const baseField = baseRelief ? textureHeightField(baseRelief.pattern, W, H, baseRelief.scaleMm, S, { x: ox, y: oy }) : null;
  for (let i = 0; i < heights.length; i++) {
    // 微结构独立于浮雕深度；纸纹在法线中表达，不推动整张纸板的几何轮廓。
    paper[i] = (paperPixels[i * 4] - 128) / 255 * .08 * paperStrength + (baseField ? baseField[i] * baseRelief.depthMm : 0);
    combined[i] = heights[i] + paper[i];
  }
  const normal = values => { const c = canvasOf(W, H), g = c.getContext('2d'), data = g.createImageData(W, H); data.data.set(normalsFromMillimeters(values, W, H, S)); g.putImageData(data, 0, 0); return c; };
  const check = canvasOf(W, H), cg = check.getContext('2d'), cd = cg.createImageData(W, H);
  let amplitude = 0; for (const v of heights) amplitude = Math.max(amplitude, Math.abs(v));
  for (let i = 0; i < heights.length; i++) {
    const v = amplitude ? 128 + heights[i] / amplitude * 127 : 128;
    cd.data[i * 4] = cd.data[i * 4 + 1] = cd.data[i * 4 + 2] = v; cd.data[i * 4 + 3] = 255;
  }
  cg.putImageData(cd, 0, 0);
  const displacement=amplitude?displacementField(heights,W,H,S,panels):null;
  return { opticalFullHeights: combined, heights, displacementHeights:displacement?.values||heights, displacementSampling:displacement?{sigmaPx:displacement.sigmaPx,meshPitchMm:displacement.meshPitchMm}:null, polish, normal: normal(combined), normalPaper: normal(paper), check, diagnostics, amplitude };
}
