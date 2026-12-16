import {createPrintImageDecoder,localPrintAsset,readPrintAsset} from './image-budget.mjs';
import {bleedReport} from './bleed-coverage.mjs';
import {windowClearanceMm} from './image-coverage.mjs';
import { finishCoverageWarning } from '../../src/materials/inspectionContract.js';
import { layoutImageSources, measureLayoutImages } from '../../src/layout/imageDiagnostics.js';
import { geometryOf, preflightOfProject } from '../../src/agent/design.js';

// Saved metadata is only a preview hint. Sign-off and export use decoded pixels.
export async function preflightSavedProject(project, directory, {assetCache,decodeImage=createPrintImageDecoder(directory,{assetCache})}={}) {
  const pixels=new Map();
  const errors = [], layoutImages = new Map(), decoded = new Map();
  const dimensions = href => {
    if(!decoded.has(href))decoded.set(href, decodeImage(href).then(({info})=>[info.width,info.height]));
    return decoded.get(href);
  };
  // 完整工程也嵌入隐藏层和旧稿扩展字段中的本机原图，仅检查能否读取。
  for(const layer of project.design.layers){
    if(layer.visible!==false && layer.kind==='image')continue;
    const local=localPrintAsset(layer.imgSrc);
    if(!local)continue;
    try { await readPrintAsset(directory,local.key,assetCache); }
    catch(error){
      errors.push({severity:'error',code:'IMAGE_UNREADABLE',layerId:layer.id,panelId:layer.panelId,
        message:`交付包需在完整工程中嵌入原图。${layer.visible===false?'隐藏':''}图层 ${JSON.stringify(layer.id)} 的${error.message}。`,
        repair:'重新导入该图层的原图并保存工程。'});
    }
  }
  const layers = await Promise.all(project.design.layers.map(async layer => {
    if (layer.visible === false) return layer;
    if(layer.kind==='layout') {
      const sizes=new Map();
      for(const href of layoutImageSources(layer)) {
        try { sizes.set(href,await dimensions(href)); }
        catch(error) { if(error.code==='IMAGE_PIXEL_BUDGET')throw error; errors.push({severity:'error',code:'IMAGE_UNREADABLE',layerId:layer.id,panelId:layer.panelId,repair:'替换排版内损坏的素材并重新编译快照。',message:`无法解码排版内嵌图片：${error.message}`}); }
      }
      layoutImages.set(layer.id,measureLayoutImages(layer,href=>{if(!sizes.has(href))throw Error('图片无法解码');return sizes.get(href);}));
      return layer;
    }
    if(layer.kind!=='image')return layer;
    try {
      const image=await decodeImage(layer.imgSrc);
      pixels.set(layer.id,image);
      const {info}=image;
      return { ...layer, imgW: info.width, imgH: info.height, pxw: info.width };
    } catch (error) {
      if(error.code==='IMAGE_PIXEL_BUDGET')throw error;
      errors.push({ severity: 'error', code: 'IMAGE_UNREADABLE', layerId: layer.id, panelId: layer.panelId, repair:'重新导入本机原图并检查裁片。', message: `无法核验图片像素：${error.message}` });
      return {...layer,imgW:null,imgH:null,pxw:null};
    }
  }));
  const measureWindow=(layer,hole)=>windowClearanceMm(layer,hole,pixels.get(layer.id));
  const result = preflightOfProject({ ...project, design: { ...project.design, layers } }, {layoutImages,measureWindow});
  result.errors.push(...errors);
  const coverage=await bleedReport(project,geometryOf(project),directory,{decodeImage});
  result.basis='saved-revision';
  result.bleedCoverage=coverage.stats;
  result.warnings.push(...coverage.warnings);
  if(result.warnings.length&&result.status==='pass')result.status='warn';
  if (result.errors.length) result.status = 'fail';
  // 已有印前结论不变。覆盖提示只供复核，复用本次解码的原图。
  for (const layer of layers) {
    const image = pixels.get(layer.id);
    if (!image) continue;
    const warning = finishCoverageWarning(layer, project.appearance?.material, { decoded: image });
    if (warning) result.warnings.push(warning);
  }
  return result;
}
