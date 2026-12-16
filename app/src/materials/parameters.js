// 材质参数唯一规格；UI、MCP、库写入共同消费。旧文件宽容归一化留在 presets。
import { PAPER_PRESETS, FILM_PRESETS } from './substrates.js';
import { TEXTURE_PATTERN_IDS } from './materialLab/texturePatterns.js';

export const MATERIAL_FIELDS = {
  ropeWeave3d: { enum: ["legacy", "smooth", "braided"] }, ropeColor3d: { color: true }, ropeRoughness3d: { range: [0, 1] }, ropeWeavePitch3d: { range: [0.5, 12] }, ropeWeaveStrength3d: { range: [0, 1.5] },
  paperOptics3d: { enum: ["legacy", "fiber"] }, foilSubstrate3d: { range: [0, 1] }, uvTexture3d: { range: [0, 1] },
  texPattern3d: { enum: TEXTURE_PATTERN_IDS }, texDepth3d: { range: [0.02, 1] }, texScale3d: { range: [0.5, 30] },
  sandRoughness3d: { range: [0.5, 1] }, sandGrain3d: { range: [0, 1] }, flockColor3d: { color: true }, flockSheen3d: { range: [0, 1] },
  lumColor3d: { color: true }, lumStrength3d: { range: [0, 4] }, thermColdColor3d: { color: true }, thermHotColor3d: { color: true }, thermState3d: { range: [0, 1] },
  paper3d: { enum: PAPER_PRESETS.map(x => x.id) }, film3d: { enum: FILM_PRESETS.map(x => x.id) }, paperTint3d: { color: true }, // 纸张底色：''=不覆盖，跟随纸种预设基色
  surfaceRoughness: { range: [0.12, 1] }, grainStrength: { range: [0, 1.2] }, grainScale: { range: [3, 20] },
  filmClearcoat3d: { range: [0, 1] }, filmClearcoatRoughness3d: { range: [0, 1] }, filmRoughnessFactor3d: { range: [0.25, 1.4] }, filmSheen3d: { range: [0, 1] },
  foilColor3d: { color: true }, silverColor3d: { color: true }, holoColor3d: { color: true }, holoRoughness3d: { range: [0.04, 0.65] }, holoMetalness3d: { range: [0, 1] }, foilMetalness3d: { range: [0, 1] }, foilRoughness3d: { range: [0.04, 0.65] }, iridescence3d: { range: [0, 1] }, holoStrength3d: { range: [0, 1] }, holoSpan3d: { range: [0, 1] }, holoRainbow3d: { range: [0, 1] },
  uvClearcoat3d: { range: [0, 1] }, uvRoughness3d: { range: [0.02, 0.7] }, glossRoughness3d: { range: [0.02, 0.5] },
  embSharpness3d: { range: [0, 1] }, embNormalStrength3d: { range: [0, 3] }, embDisplacementStrength3d: { range: [0, 2] }, embDepth: { range: [0, 1.5] }, embBoost: { boolean: true },
  embModel3d: { enum: ['legacy', 'heightfield'] }, embEdgeWidth3d: { range: [0.05, 5] }, embProfile3d: { enum: ['smooth', 'bevel'] }, embHeightSource3d: { enum: ['outline', 'luminance'] }, embPolish3d: { range: [0, 1] }, embRound3d: { range: [0, 1] }
};

export const DEFAULT_MATERIAL = {
  ropeWeave3d: "legacy", ropeColor3d: "#8a6744", ropeRoughness3d: .95, ropeWeavePitch3d: 3, ropeWeaveStrength3d: .65,
  paperOptics3d: "legacy", foilSubstrate3d: .35, uvTexture3d: .2,
  texPattern3d: 'linen', texDepth3d: 0.06, texScale3d: 3, sandRoughness3d: 0.85, sandGrain3d: 0.6,
  flockColor3d: '#7a2434', flockSheen3d: 0.7, lumColor3d: '#8cff9e', lumStrength3d: 1.2,
  thermColdColor3d: '#2b4fd8', thermHotColor3d: '#e8f0ff', thermState3d: 0,
  paper3d: 'coated-white', film3d: 'none', paperTint3d: '',
  surfaceRoughness: 0.48, grainStrength: 0.45, grainScale: 8,
  filmClearcoat3d: 0, filmClearcoatRoughness3d: 0.5, filmRoughnessFactor3d: 1, filmSheen3d: 0,
  foilColor3d: '#ffdb91', silverColor3d: '#faf7f2', holoColor3d: '#edf1f6', holoRoughness3d: 0.15, holoMetalness3d: 216 / 255, foilMetalness3d: 1, foilRoughness3d: 0.22, iridescence3d: 0, holoStrength3d: 0.9, holoSpan3d: 0.5, holoRainbow3d: 0,
  uvClearcoat3d: 1, uvRoughness3d: 0.05, glossRoughness3d: 0.08,
  embSharpness3d: 0.85, embNormalStrength3d: 1.2, embDisplacementStrength3d: 0.35, embDepth: 0.3, embBoost: false, embModel3d: 'legacy', embEdgeWidth3d: 0.6, embProfile3d: 'smooth', embHeightSource3d: 'outline', embPolish3d: 0.25, embRound3d: 0
};

const descriptions = {
  ropeWeave3d: ["rope", "提绳外观", "legacy 保留附件原材质；smooth 使用自定义颜色与粗糙度；braided 增加沿绳UV的交织法线。只作用于管状提绳，不是纸面工艺或承重规格。"],
  ropeColor3d: ["rope", "提绳颜色", "自定义提绳色；legacy 模式不覆盖原色。"],
  ropeRoughness3d: ["rope", "提绳粗糙度", "自定义提绳反射扩散；legacy 保留原材质。"],
  ropeWeavePitch3d: ["rope", "编织周期", "沿绳长的法线纹理周期，环向取整闭合；不改变绳径与下料。", "mm"],
  ropeWeaveStrength3d: ["rope", "编织法线强度", "交叉股线与细丝的光学起伏，不改变轮廓或制造几何。"],
  texPattern3d: ['texture', '压纹图案', '确定性程序纹理，按毫米周期在刀版坐标连续铺设。'],
  texDepth3d: ['texture', '纹理起伏', '预览纹理峰谷差，不是压模制造规格。', 'mm'],
  texScale3d: ['texture', '纹理周期', '程序纹理的物理周期。', 'mm'],
  sandRoughness3d: ['sanding', '磨砂粗糙度', '仅修改工艺覆盖区域的粗糙度。'],
  sandGrain3d: ['sanding', '砂粒强度', '控制局部微结构的法线与预览起伏。'],
  flockColor3d: ['flock', '植绒颜色', '植绒区域的视觉颜色。'],
  flockSheen3d: ['flock', '绒光强度', '局部绒光强度，非纤维密度。'],
  lumColor3d: ['luminous', '夜光颜色', '发光区预览颜色，需要供应商光谱与余辉测试确认生产表现。'],
  lumStrength3d: ['luminous', '夜光强度', '屏幕发光预览参数，不是物理亮度或余辉时长。'],
  thermColdColor3d: ['thermal', '冷态颜色', '温变油墨冷态预览颜色。'],
  thermHotColor3d: ['thermal', '热态颜色', '温变油墨热态预览颜色。'],
  thermState3d: ['thermal', '温变状态', '0 冷态至 1 热态的插值，不表示摄氏温度。'],
  paper3d: ['paper', '基础纸种', '选择纸面微结构与纸芯外观，不改变结构厚度。'],
  paperTint3d: ['paper', '纸张底色', '空字符串沿用纸种基色；色值同步彩图。'],
  surfaceRoughness: ['paper', '表面粗糙度', '数值越小，镜面反射越集中。'],
  grainStrength: ['paper', '纸纹强度', '纸面微结构强度，不是压纹深度。'],
  grainScale: ['paper', '纸纹平铺尺度', '一个纹理周期的实际尺寸，不是单根纤维宽度。', 'mm'],
  film3d: ['film', '基础覆膜', '选择覆膜类别，不改变纸种与工艺。'],
  filmClearcoat3d: ['film', '清漆强度', '表面清漆覆盖的反光强度。'],
  filmClearcoatRoughness3d: ['film', '清漆粗糙度', '清漆高光的扩散程度。'],
  filmRoughnessFactor3d: ['film', '表面粗糙度系数', '乘到纸面粗糙度，影响整张表面。'],
  filmSheen3d: ['film', '柔光强度', '触感膜柔光外观。'],
  paperOptics3d: ['paper', '表面光学模型', 'legacy 保留旧外观；fiber 启用非周期纸纤维、箔纸纹保留与独立涂层法线，不改变加工高度。'],
  foilSubstrate3d: ['foil,silver', '箔面纸纹保留', 'fiber 模型下保留纸纤维斜率的比例；不增加箔厚度。'],
  uvTexture3d: ['uv', 'UV 微纹理', 'fiber 模型下的光学橘皮强度；不改变涂层高度或分版。'],
  foilColor3d: ['foil', '金箔颜色', '视觉金属色调，不是金属成分。'],
  silverColor3d: ['silver', '银箔颜色', '视觉银箔色调。'],
  foilMetalness3d: ['foil,silver', '箔金属感', '金属反射权重。'],
  foilRoughness3d: ['foil,silver', '箔粗糙度', '低值镜面、高值柔和；局部实例为绝对值，工程默认值仍乘表面粗糙度系数。'],
  iridescence3d: ['foil,silver', '箔虹彩强度', '普通箔的虹彩外观；不改变工艺类型。'],
  holoRoughness3d: ['holo', '镭射粗糙度', '镭射区域反射扩散；局部实例为绝对值，旧工程默认值仍乘表面粗糙度系数。'],
  holoMetalness3d: ['holo', '镭射金属感', '镭射区域的金属反射权重，不增加烫银工艺。'],
  embHeightSource3d: ['emboss', '高度来源', 'outline 从轮廓构造剖面；luminance 用图片灰度调制高度，黑零白满；新应用显式采用 alpha 覆盖，勿先把灰度转成透明遮罩。多个压纹按层覆盖，不相加。'],
  holoColor3d: ['holo', '镭射底色', '镭射区域的金属基色。'],
  holoStrength3d: ['holo', '镭射强度', '随观察方向变化的薄膜虹彩权重。'],
  holoSpan3d: ['holo', '干涉色彩跨度', '映射到现有薄膜干涉厚度区间；非制造膜厚。'],
  holoRainbow3d: ['holo', '静态彩虹底纹', '固定 RGB 底纹，与动态虹彩不同。'],
  uvClearcoat3d: ['uv', 'UV 清漆强度', '局部 UV 区域的清漆反光。'],
  uvRoughness3d: ['uv', 'UV 粗糙度', '局部 UV 高光的扩散程度。'],
  glossRoughness3d: ['gloss', '局部亮面粗糙度', '局部亮面区域的反射粗糙度。'],
  embDepth: ['emboss', '目标起伏高度', '高度场模型为目标表面起伏；旧模型仍带历史倍率。不代表压模规格。', 'mm'],
  embModel3d: ['emboss', '压纹模型', 'legacy 保留旧外观；heightfield 使用毫米高度场。'],
  embEdgeWidth3d: ['emboss', '边缘过渡宽度', '轮廓向内过渡到平顶的距离；仅高度场模型。', 'mm'],
  embProfile3d: ['emboss', '边缘剖面', 'smooth 平滑柔边；bevel 线性斜面。'],
  embPolish3d: ['emboss', '压光程度', '压纹区减少表面粗糙度的比例。'],
  embRound3d: ['emboss', '纸板顺应圆角', '纸板贴不住尖锐模具：按此尺度（高斯 σ）平滑高度场，细线顶部变圆，实际高度可能低于目标；0 关闭；仅高度场模型。', 'mm'],
  embSharpness3d: ['emboss', '旧版边缘锐度', '仅旧模型，控制像素模糊。'],
  embNormalStrength3d: ['emboss', '旧版法线倍率', '仅旧模型的高光细节增强。'],
  embDisplacementStrength3d: ['emboss', '旧版位移倍率', '仅旧模型的几何位移倍率。'],
  embBoost: ['emboss', '旧版三倍预览增强', '仅旧模型诊断；不得改变制造工艺覆盖。']
};
export const MATERIAL_CATEGORIES = ['paper', 'film', 'rope', 'foil', 'silver', 'uv', 'gloss', 'emboss', 'holo', 'texture', 'sanding', 'flock', 'luminous', 'thermal', 'composite'];
for (const [key, spec] of Object.entries(MATERIAL_FIELDS)) {
  const [groups, label, description, unit = 'ratio'] = descriptions[key];
  Object.assign(spec, { key, groups: groups.split(','), label, description, unit: spec.color || spec.enum || spec.boolean ? null : unit,
    type: spec.enum || spec.color ? 'string' : spec.boolean ? 'boolean' : 'number', default: DEFAULT_MATERIAL[key],
    scope: groups === 'rope' ? 'accessory' : groups === 'paper' || groups === 'film' ? 'surface' : 'finish-default-or-layer',
    consumer: groups === 'rope' ? 'render3d/ropeAppearance' : groups === 'paper' ? 'render3d/bake+materials' : groups === 'film' ? 'render3d/materials+film-channels' : groups === 'emboss' ? 'materials/relief+render3d' : 'render3d/bake',
    output: key === 'paperTint3d' || key === 'paper3d' ? 'artwork-and-preview' : 'preview',
    ...(key.startsWith('emb') && !['embDepth', 'embModel3d'].includes(key) ? { when: { embModel3d: ['embEdgeWidth3d', 'embProfile3d', 'embHeightSource3d', 'embPolish3d', 'embRound3d'].includes(key) ? 'heightfield' : 'legacy' } } : {}) });
}
for (const key of ['holoSpan3d', 'embSharpness3d', 'embNormalStrength3d', 'embDisplacementStrength3d', 'embBoost']) MATERIAL_FIELDS[key].scope = 'finish-default';
export function parameterSpecs(category) {
  if (category === undefined) return Object.values(MATERIAL_FIELDS);
  if (!MATERIAL_CATEGORIES.includes(category)) throw Error(`未知材质类别：${category}`);
  return Object.values(MATERIAL_FIELDS).filter(spec => category === 'composite' ? spec.scope !== 'accessory' : spec.groups.includes(category));
}
export function pickParameters(values, category) {
  return Object.fromEntries(parameterSpecs(category).filter(s => values[s.key] !== undefined).map(s => [s.key, values[s.key]]));
}
export function assertMaterialParameters(parameters, category) {
  if (!parameters || typeof parameters !== 'object' || Array.isArray(parameters)) throw Error('parameters: 需要参数对象');
  const allowed = new Map(parameterSpecs(category).map(s => [s.key, s]));
  for (const [key, value] of Object.entries(parameters)) {
    const spec = allowed.get(key), at = `parameters.${key}`;
    if (!spec) throw Error(`${at}: 不属于 ${category}；请查询 capabilities/materials`);
    if (spec.range && (!Number.isFinite(value) || value < spec.range[0] || value > spec.range[1])) throw Error(`${at}: 须为 ${spec.range.join('–')} ${spec.unit} 有限数值`);
    if (spec.enum && !spec.enum.includes(value)) throw Error(`${at}: 须为 ${spec.enum.join(' / ')}`);
    if (spec.color && !(key === 'paperTint3d' && value === '') && (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value))) throw Error(`${at}: 需要 #RRGGBB 色值`);
    if (spec.boolean && typeof value !== 'boolean') throw Error(`${at}: 需要布尔值`);
  }
  return parameters;
}
