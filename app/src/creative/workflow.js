// Creative direction and generated assets live outside the editable production document.
// Geometry stays authoritative; generated pixels never redefine a box structure.
export function conceptPrompt(run) {
  return `确认获得素材与工具使用授权后，使用宿主提供的图片生成工具。第一张参考是本工程真实盒型白模，保持结构、开窗、比例和相机视角；其余为风格参考。\n设计简报：${run.brief}\n先完成整体包装概念：主视觉、字体气质、信息层级、留白、跨面关系与工艺形成统一方案。可以有艺术字、插画、纹样和金属工艺效果，但不要改变盒型。不把白模当作审美配色限制。此阶段输出完整盒子效果图；它是设计参考，不能直接冒充刀版或印刷层。`;
}
export function assetPrompt(run) {
  return `依据已采用概念 ${run.approvedConceptId} 拆分可编辑生产素材。保持同一视觉语言，规划主图、跨面连续图案、艺术字、独立透明装饰和工艺遮罩，可用透明 PNG 或精灵图。精确配料/规格使用原文 text 图层，原始 logo 不重绘。\n读取 references.layout 的真实毫米面板、轮廓和孔洞。用明确的归一化 crop 和目标 panelId/x/y/w/h 映射素材；不能把透视效果图裁切后直接当印刷图稿。烫金/UV 使用独立有透明背景的图案遮罩；概念里的金属高光不是工艺遮罩。生成后检查内容、透明度、拼接、阅读方向和有效分辨率。`;
}
export function compileAssets(run, { nativeLayers = [] } = {}) {
  if (!run.approvedConceptId) throw Error('先确认整体概念，再回填素材');
  if (!run.assets.length) {
    if (nativeLayers.length && nativeLayers.every(l => ['shape','text','layout'].includes(l.kind))) return [];
    throw Error('尚未登记设计素材；纯原生方案须提供文字、形状或已编译排版图层');
  }
  const assets = run.assets.filter(asset => asset.conceptId === run.approvedConceptId);
  if (!assets.length) throw Error('素材来自旧概念，请重新选择或生成后登记');
  return assets.flatMap(asset => {
    const finish = asset.role === 'foil-mask' ? 'foil' : asset.role === 'uv-mask' ? 'uv' : 'none';
    return asset.placements.map((placement, i) => ({
      kind: 'image', name: `${asset.name}${asset.placements.length > 1 ? ` · ${i + 1}` : ''}`,
      ...(finish !== 'none' ? { maskMode: 'alpha' } : {}), ...asset.layerImage, ...placement, finish
    }));
  });
}
