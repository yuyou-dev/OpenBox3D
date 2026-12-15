import { imageResolution } from '../../src/export/imageResolution.js';
import { layoutImageDiagnostics } from '../../src/layout/imageDiagnostics.js';
import {readPrintAsset} from '../print/image-budget.mjs';
import sharp from 'sharp';
import { dpiDetailsOf } from '../../src/design/layers.js';
import { inspectMaterials } from '../../src/materials/library.js';
import { materialToStorePatch } from '../../src/materials/presets.js';
import { preflightSavedProject } from '../print/preflight.mjs';

export async function inspectMaterialProject(agent, { id, layerIds }) {
  const { project, revision } = await agent.read(id);
  const layers = project.design.layers.filter(l => !layerIds || layerIds.includes(l.id)), images = [];
  for (const layer of layers.filter(l => l.kind === 'image')) {
    try {
      const source = layer.imgSrc || '', local = source.match(/^\/api\/project\/assets\/content\?key=([a-f0-9]{64}\.(?:png|jpg|webp))$/);
      let bytes;
      if (local) bytes = await readPrintAsset(agent.directory,local[1]);
      else if (/^data:image\/(png|jpeg|webp);base64,/.test(source)) bytes = Buffer.from(source.split(',')[1], 'base64');
      else { images.push({ id: layer.id, status: 'unverified', reason: '远程素材未解码，不用元数据冒充真实像素' }); continue; }
      const metadata = await sharp(bytes, { limitInputPixels: 16_000_000 }).metadata();
      const { data, info } = await sharp(bytes, { limitInputPixels: 16_000_000 }).toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const crop = layer.crop || [0, 0, 1, 1];
      const x0 = Math.max(0, Math.floor(crop[0] * info.width)), y0 = Math.max(0, Math.floor(crop[1] * info.height));
      const x1 = Math.min(info.width, Math.ceil((crop[0] + crop[2]) * info.width)), y1 = Math.min(info.height, Math.ceil((crop[1] + crop[3]) * info.height));
      let count = 0, transparent = 0, opaque = 0, gray = 0, luminanceMin = 255, luminanceMax = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = (y * info.width + x) * 4, a = data[i + 3]; count++;
        if (a === 0) transparent++; if (a === 255) opaque++;
        if (!a) continue;
        if (Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) <= 12) gray++;
        const lum = .299 * data[i] + .587 * data[i + 1] + .114 * data[i + 2];
        luminanceMin = Math.min(luminanceMin, lum); luminanceMax = Math.max(luminanceMax, lum);
      }
      const warnings = [];
      if (!count || transparent === count) warnings.push('裁片全空');
      if (layer.finish && layer.finish !== 'none' && opaque === count) warnings.push('无透明区域；须确认是完整覆盖还是灰度遮罩，不能按文件扩展名推定已抠图');
      if (layer.opacity != null && layer.opacity < 1 && layer.finish !== 'none') warnings.push('图层透明度降低会进入工艺覆盖；不是单纯预览调整');
      images.push({ id: layer.id, status: 'decoded', ...dpiDetailsOf({ ...layer, imgW: metadata.width, imgH: metadata.height, pxw: metadata.width }), source: 'decoded-image',
        alpha: { hasChannel: metadata.hasAlpha, transparentFraction: count ? transparent / count : 0, opaqueFraction: count ? opaque / count : 0 },
        grayscaleFraction: count - transparent ? gray / (count - transparent) : null, luminance: count - transparent ? [luminanceMin, luminanceMax] : null, warnings });
    } catch (error) { images.push({ id: layer.id, status: 'unverified', reason: error.message }); }
  }
  images.push(...layers.filter(l => l.kind === 'layout').flatMap(layoutImageDiagnostics));
  const state = { ...materialToStorePatch(project.appearance?.material), materialSources: project.appearance?.materialSources, fx: project.appearance?.fx, embDir: project.appearance?.embDir, layers };
  const preflight = await preflightSavedProject(project, agent.directory);
  for (const image of images) {
    const measured = preflight.imageResolutions.find(r => r.layerId === image.id && r.imageIndex === image.imageIndex);
    image.resolution = measured || imageResolution(image.minimumDpi, layers.find(l => l.id === image.id)?.finish);
  }
  return { ok: true, projectId: id, revision, materials: inspectMaterials(state), images, preflight, ruleReview: preflight.ruleReview,
    limitations: ['此结果验证工程数据与素材，不等于实际 3D 视觉验收', '旧模型和高度场同时存在时，需要查看混合图集诊断', '形态参数为目标外观，不是模具制造规格'] };
}
