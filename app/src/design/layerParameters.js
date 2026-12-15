import {validateLayout} from '../layout/model.js';
// 当前绘制器实际支持的字段；形状只有矩形，不宣称任意路径能力。
export const LAYER_FIELDS = {
  pattern:{type:'object',description:'box3d_pattern 的完整可编辑配方。用于 image，保存版本、种子、相位、区间与路径，自动生成 PNG 回退。'},
  placement:{type:'object',description:'面内排版。panelId、anchor、u/v 比例、dxMm/dyMm、angle、widthRatio/heightRatio/sizeRatio。across 为之后连续面 ID，跨面按刀版方向。'},
  layout: { type: 'object', description: 'box3d-layout v1 source + validated outlined snapshot; 附带源稿及已转曲的有效快照，编辑内容请回原排版工具' },
  name: { type: 'string', description: '设计元素名称' }, content: { type: 'string', description: '精确文字或形状备注' },
  x: { type: 'number', unit: 'mm', description: '展开图坐标；图片/矩形左上角，文字水平中心' },
  y: { type: 'number', unit: 'mm', description: '展开图坐标；图片/矩形左上角，文字 alphabetic 基线' },
  w: { type: 'number', minimum: 0, unit: 'mm', description: '图片/矩形宽度' }, h: { type: 'number', minimum: 0, unit: 'mm', description: '图片/矩形高度' },
  size: { type: 'number', minimum: 0, unit: 'mm', description: '文字字号，非 pt' },
  panelId: { type: 'string', description: 'project.geometry.panels 中的实际 ID；绑定后按轮廓裁切' },
  scope: { type: 'string', enum: ['sheet'], description: '改为整版，解除原面裁切。改回单面请只传 panelId' },
  color: { type: 'string', description: 'CSS 图稿颜色；不是工艺类型' }, font: { type: 'string', description: '已加载字体名；不存在时浏览器回退' },
  weight: { type: 'number', minimum: 100, maximum: 900, description: '字体字重' },
  rot: { type: 'number', unit: 'deg', description: '绕元素边界中心顺时针旋转' },
  scaleX: { type: 'number', description: '文字横向倍率' }, scaleY: { type: 'number', description: '文字纵向倍率' },
  opacity: { type: 'number', minimum: 0, maximum: 1, description: '图层透明度；工艺层会影响覆盖，不用它增强/减弱预览' },
  visible: { type: 'boolean', description: '图层是否参与绘制与导出' }, locked: { type: 'boolean', description: '锁定编辑' },
  finish: { type: 'string', enum: ['none', 'foil', 'silver', 'uv', 'gloss', 'emboss', 'holo', 'texture', 'sanding', 'flock', 'luminous', 'thermal'], description: '实际工艺类型，修改会改变工艺分版' },
  embDir: { type: 'string', enum: ['up', 'down'], description: '该压纹图层的击凸/击凹方向' },
  imgSrc: { type: 'string', description: 'import_image 返回的素材引用' },
  imgW: { type: 'number', minimum: 1, unit: 'px', description: '原始图像宽度，来自解码结果' },
  imgH: { type: 'number', minimum: 1, unit: 'px', description: '原始图像高度，来自解码结果' },
  pxw: { type: 'number', minimum: 1, unit: 'px', description: '旧宽度字段；检查优先使用真实解码尺寸' },
  maskMode: { type: 'string', enum: ['alpha', 'luminance-alpha', 'inverse-luminance-alpha'], description: 'alpha 以可见图形透明度定义覆盖（排版默认）；luminance-alpha 为亮度乘透明度；inverse-luminance-alpha 为反亮度乘透明度。灰度高度与覆盖分开使用' },
  crop: { type: 'array', description: '[x,y,w,h] 归一化原图裁片；必须在 0–1 内且宽高大于零' }
};
export function assertLayerFields(patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw Error('图层参数需要对象');
  if ('panelId' in patch && 'scope' in patch) throw Error('panelId 单面裁切与 scope 整版范围不能同时指定');
  for (const [key, value] of Object.entries(patch)) {
    const spec = LAYER_FIELDS[key];
    if (!spec) throw Error(`layer.${key}: 未支持字段；查询 capabilities/layers`);
    if(key === 'layout'){validateLayout(value);continue;}
    if (key==='pattern') {
      if(value?.version!==1 || !Array.isArray(value.paths)) throw Error('需要 v1 数学图案与 PNG 回退');
      continue;
    }
    if (key==='placement') {
      if (typeof value?.panelId!=='string') throw Error('placement.panelId 需要实际面 ID');
      continue;
    }
    if (key === 'crop') {
      if (!Array.isArray(value) || value.length !== 4 || value.some(n => !Number.isFinite(n)) || value[0] < 0 || value[1] < 0 || value[2] <= 0 || value[3] <= 0 || value[0] + value[2] > 1 + 1e-8 || value[1] + value[3] > 1 + 1e-8) throw Error('layer.crop: 需要有效归一化裁片 [x,y,w,h]');
      continue;
    }
    if (typeof value !== spec.type || spec.type === 'number' && (!Number.isFinite(value) || spec.minimum != null && value < spec.minimum || spec.maximum != null && value > spec.maximum)) throw Error(`layer.${key}: 类型或输入范围错误`);
    if (spec.enum && !spec.enum.includes(value)) throw Error(`layer.${key}: 须为 ${spec.enum.join(' / ')}`);
  }
}
