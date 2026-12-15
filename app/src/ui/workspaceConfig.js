// 工作区与画布命令的稳定索引。描述、归属和可用性由此生成文档。
export const WORKSPACES = [
  ['structure', '结构'], ['design', '图稿'], ['three', '材质与预览'], ['output', '交付'], ['review', '审稿'],
];
export const CANVAS_MODES = [
  { id: 'rotate', label: '旋转视角', description: '围绕盒子观察，不修改盒子位置。' },
  { id: 'pan', label: '平移视角', description: '移动观察中心，不修改盒子位置。' },
  { id: 'move', label: '移动盒子', description: '在地面上移动盒子，用于场景摆放。' },
  { id: 'turn', label: '转动盒子', description: '围绕盒心转动盒子，用于场景摆放。' },
];
export const CAMERA_VIEWS = [['front', '正视'], ['side', '侧视'], ['top', '顶视'], ['iso', '等轴']];
export const DIELINE_MODES = [['all', '裁切与压痕'], ['cut', '仅裁切线'], ['crease', '仅压痕线'], ['none', '隐藏刀线']];
// 按用户任务而非每个输入框建模；字段细节仍由领域 schema 定义。
