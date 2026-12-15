// 正式引擎、HTTP 与 MCP 共用的检查输出。额外视图保持可选，兼容已有六图记录。
export const MATERIAL_INSPECTION_SIZES = [768, 1024, 1536];
export const MATERIAL_INSPECTION_VIEWS = [
  { name: 'front', azimuth: 0, elevation: 0 },
  { name: 'oblique', azimuth: 35, elevation: 20 },
  { name: 'grazing', azimuth: 68, elevation: 12 },
  { name: 'top', azimuth: 0, elevation: 78 },
  { name: 'back', azimuth: 180, elevation: 0 }
];
export const MATERIAL_INSPECTION_CHANNELS = ['height', 'foil', 'holo', 'uv', 'silver', 'gloss', 'emboss-up', 'emboss-down'];
export const MATERIAL_INSPECTION_DETAILS = ['detail', 'detailRaking', 'detailCycles'];
export const REQUIRED_INSPECTION_IMAGES = [...MATERIAL_INSPECTION_VIEWS.slice(0, 3).map(view => view.name), ...MATERIAL_INSPECTION_CHANNELS.slice(0,3)];
export const OPTIONAL_INSPECTION_IMAGES = ['top', 'back', 'dieline', ...MATERIAL_INSPECTION_CHANNELS.slice(3), ...MATERIAL_INSPECTION_DETAILS];
