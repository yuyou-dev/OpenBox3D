import { featureSpecsOf } from './featureParameters.js';

// 枚举与数值共用完整编辑契约。几何数值求解仍只遍历数值项。
export function editableFeatureSpecs(tpl) {
  const features = featureSpecsOf(tpl);
  if (!features.some(p => p.key === 'tuckRootCut')) return features;
  return [...features, { key: 'tuckRootCutMode', label: '插舌根部短切模式', kind: 'enum', unit: '1', role: 'feature',
    default: 'auto', values: ['auto', 'manual'],
    meaning: 'auto 按盒宽计算；manual 使用 tuckRootCut。Agent 显式修改 tuckRootCut 时默认切为 manual，显式传入模式时尊重该模式；旧工程缺少模式沿用已存值。' }];
}
