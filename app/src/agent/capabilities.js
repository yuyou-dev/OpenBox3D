import { patternGuide } from './patternGuide.js';
import { PREFLIGHT_LIMITS, LIMIT_SOURCE } from '../export/preflight.js';
import { PROCESS_PLATES } from '../export/printPlan.js';
import { PHOTO_FRAMES } from '../render3d/photoFrame.js';
import { SCENE_PRESETS } from '../render3d/rig.js';
import { blankSource } from '../../vendor/card-layout/v1/src/layout/index.mjs';
import {INTEROP_CAPABILITIES} from '../interop/capabilities.js';
import { parameterSpecs, MATERIAL_CATEGORIES } from '../materials/parameters.js';

import { LAYER_FIELDS } from '../design/layerParameters.js';
import { MATERIAL_INSPECTION_SIZES, MATERIAL_INSPECTION_VIEWS, MATERIAL_INSPECTION_CHANNELS, MATERIAL_INSPECTION_DETAILS } from '../materials/inspectionContract.js';

export const domains = ['overview', 'pattern', 'materials', 'layers', 'geometry', 'inspection', 'interop', 'layout', 'preview', 'delivery'];
export function capabilities({ domain = 'overview', category } = {}) {
  if (!domains.includes(domain)) throw Error(`domain: 须为 ${domains.join(' / ')}`);
  const common = { contractVersion: 1, domain, domains, workflow: ['context', 'bind', 'project', 'prepare', 'apply', 'context', 'inspect'] };
  if (domain === 'pattern') return { ...common, ...patternGuide, workflow: ['catalog(tpl,box)', 'prepare(layers[].pattern)', 'apply', 'project', 'inspect'] };
  if (domain === 'delivery') return { ...common, plates:PROCESS_PLATES, formats:['RGB review PDF','unprofiled CMYK PDF','DeviceGray process plates','DXF','boxproj','layout RGB SVG'], icc:'none', preflight:'project/prepare 按外框和元数据初筛（geometry-and-metadata）。inspect 返回已保存修订的 preflight（saved-revision），含实际出血采样、圆窗内外图像遮罩最近距离 windowClearances（mm，null 为裁片无有效像素）、层、面、边和修复建议。仅供校对，不能作为签样。',thresholds:PREFLIGHT_LIMITS,limitSource:LIMIT_SOURCE, pdfxDeclared:false, processingStepsDeclared:false, productionStatus:'unverified', limits:['所有盒型必须读取 catalog 的制造支持范围', 'PDF 图稿按所选分辨率栅格化，工艺净版不含参考刀线或说明', '标准盒型编号与软件折叠通过不等于印厂或实物认证'] };
  if (domain === 'preview') return { ...common, photoFrames:PHOTO_FRAMES, scenePresets: SCENE_PRESETS.map(({id,name,environment}) => ({id,name,source:environment.source})),
    lighting:{use:'prepare 写入 scene，preview(compose) 与 render_material 只调本次。基于 scenePresetId 或原场景。background 为 #RRGGBB 底色，实景会遮挡。',key:'主光 0° 右、90° 前、180° 左，elevation 向上。softness 0–30，exposure 0.6–1.8。',areas:'传数组整体替换面光。坐标与宽高为场景 mm，Y 向上。',softboxes:'仅 procedural 环境，数组替换穹顶灯箱，energy 0 为黑卡。旋转环境用 rotation。',example:{key:{azimuth:140,elevation:48},softness:28,areas:[{position:[-200,210,170],target:[0,36,0],areaWidth:205,areaHeight:180,intensity:2.7}]}},
    localComparison:'本机 preview(compose) 接受 1–4 组 planId/digest 或 id/revision。内置浏览器打开 openUrl 拍摄，preview(get,displayId) 读取对应 PNG。aspect 可按 photoFrames 指定两种渲染的画幅，省略则随窗口。可选 view=shelf/angle/hero/back/overhead，或 view={azimuth,elevation,fill?,ortho?}。方位角 -180 到 180（正面 0，向右为正），仰角 -89.9 到 89.9（上方为正），填充率 0.3 到 1，默认 0.78、透视。render=cycles 另拍同机位本地 Blender 版本，首次打开触发。', persistent: 'prepare.scenePresetId 保存工程场景，独立于材质', transient: { tool: 'box3d_preview', fields: ['naturalMotion','spin'], persisted: false, naturalMotionDefault: false, respectsReducedMotion: true }, limits: ['临时控制须绑定准确工作台；完成后查询指令回执', '自然晃动不进入折叠几何或模型导出'] };
  if (domain === 'layout') return { ...common, sourceSchema: 'box3d-layout', schemaVersion: 1, moduleVersion: '1.0.1', units: { page: 'mm', fontSize: 'pt' }, sourceExample: blankSource(), blockKinds: ['richtext', 'image', 'vector'], workflow: ['prepare.layers(kind=layout, layout, x, y, w, h)', 'apply'], limits: ['接受已有源稿和转曲快照，修改内容需回到原排版工具', '嵌入图片仍为位图，DPI 按实际摆放尺寸检查'] };
  if(domain==='interop')return {...common,...INTEROP_CAPABILITIES};
  if (domain === 'materials') return { ...common, categories: MATERIAL_CATEGORIES, parameters: parameterSpecs(category),
    operations: ['materials.list', 'materials.get', 'save_material', 'delete_material', 'prepare.materials', 'prepare.previewEffects', 'render_material'],
    composition: { accessory: 'category:rope 使用 target.scope:accessory；仅管状提绳外观，legacy 保留原材质，不改变纸面/工艺或承重规格', mode: ['replace','overlay'], links: 'overlay 复用同类关联层；图稿修改同步，删除源图稿同时删除关联层；独立编辑先 unlinkFinishLayerIds', independentMask: 'coverageImage 仅支持 overlay 于有宽高的图片/矩形；文字直接复用文字轮廓', previewEffects: 'foil/suv/gloss/emb/holo/texture/sanding/flock/luminous/thermal 为独立观察布尔开关，不改变工艺分版' },
    example: { materials: [{ category: 'foil', target: { scope: 'layers', layerIds: [1] }, parameters: { foilRoughness3d: .3 } }] },
    limits: ['材质库按服务数据目录共享，工程保存快照', '纸张与覆膜仅整体应用；局部工艺必须给明确图层', '诊断增强与摄影不是制造规格'] };
  if (domain === 'layers') return { ...common, kinds: ['text', 'shape', 'image', 'layout'], fields: LAYER_FIELDS,
    example:{layers:[{kind:'text',content:'岚汀',size:8,placement:{panelId:'front',anchor:'top',dyMm:12}}],
      updates:[{id:1,patch:{finish:'emboss',embDir:'down'}}],preserve:{layerIds:[2],text:true,fonts:true,logoLayerIds:[3]}},
    placement:'默认中心。anchor 为矩形九点之一，u/v 0–1 替换面上的目标点，dxMm/dyMm 沿阅读轴平移。文字用 size 或 sizeRatio × 短边。单面自动旋正，angle 相对旋转。不要同时指定 x/y/rot/scope/panelId。改为绝对坐标则解除面内锚点。',
    limits: ['shape 为矩形；没有已实现的任意矢量路径参数', '尺寸变更会调用正式面板重排', '参数推断与素材内容识别由 Agent 完成'] };
  if (domain === 'geometry') return { ...common, read: ['catalog(tpl, box).geometry', 'project(id).geometry'], unit:'mm',coordinates:'sheet',
    choose:'catalog(scope=featured,needs) 或 catalog(query,category) → catalog(tpl,styleId,box)。无参数返回可创建目录。面内由 local.origin / right / down 换算。context 的 selection 返回最近一次三维命中的面、刀版和面内毫米以及从上到下的图层 ID。',
    rigid:'RLB 盖底、RDR 套筒与内抽、RBM 书壳外裱与里纸及底托分别排纸。用 geometry.paperTargets 里未隐藏目标的 placement，按 label 选择成盒方向，勿猜 faceId。文字自动转向。整张底色用对应纸件的 panelId 和 area=stock，宽高比例各为 1。勿在灰板和内托上排稿。',
    strip:'placement.panelId 起始面，across 按 geometry.bridges 后续面 ID 排列，须连续共线并组成矩形。跨面按刀版方向，保持同一图稿相位，糊缝、孔、独立件须另查。',
    example:{kind:'shape',h:2,placement:{panelId:'front',across:['side-right'],widthRatio:1,v:.7}},
    limits: ['不同盒型尺寸含义不同，必须读取 catalog(tpl)', '面板边界不等同于无孔矩形', '精装仅 RLB 天地盖、RDR 抽屉和 RBM 书型磁吸开放 L1 设计审稿，旧稿仅供校对，禁止投产。材质不能修补裸边或错误映射'] };
  if (domain === 'inspection') return { ...common, sizes: MATERIAL_INSPECTION_SIZES, views: [...MATERIAL_INSPECTION_VIEWS.map(view=>view.name),'dieline'], focus:'fold 0–100。仅本地、selection.opening 有值且成型时，可传 opening 0–100，0 合拢，100 两件分离。focus.layerId 定位可见图层，或 focus.panelId 与阅读方向 u/v 0–1。spanMm 5–240。跨面须提供具体面。', channels: MATERIAL_INSPECTION_CHANNELS, optionalDetails: MATERIAL_INSPECTION_DETAILS, photography:'scenePresetId 临时选影棚，不写回工程。本地 render=cycles 须指定 focus.panelId 或 layerId，同一 detail 镜头追加 1920×1920 的 detailCycles，查看 diagnostics.cycles、detailAtlas。', read: ['inspect(id): 实际解码素材与有效材质', 'render_material(start/get): 固定角度、顶视、可定位平面近景与工艺/高度图，需绑定干净工作台'],
    limits: ['参数检查不等于视觉通过', 'DPI 没有真实像素数据时标注未知', '实际外观在绑定的 工作台页面检查', '网页材质与 GLB/Blender 的表达不保证等价'] };
  return { ...common, description: '按 domain 查询实际参数；界面与 Agent 共用材质定义。', editsPreserveProjectId: true };
}
