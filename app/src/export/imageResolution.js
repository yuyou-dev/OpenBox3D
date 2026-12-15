export const DPI_LIMITS = {imageErrorDpi:150, imageWarnDpi:300};

// 保留实测值，不能把 299.9 四舍五入成达标，也不把未知当作 0 DPI。
export function imageResolution(dpi, finish) {
  const {imageErrorDpi, imageWarnDpi} = DPI_LIMITS;
  if (dpi == null) return {status:'unknown', severity:'warning', code:'UNKNOWN_IMAGE_DPI', label:'有效 DPI 未知'};
  if (dpi >= imageWarnDpi) return {status:'ok', label:'达到筛查值'};
  if (finish && finish !== 'none') return {status:'review', severity:'warning', code:'FINISH_IMAGE_DPI', label:`工艺遮罩低于 ${imageWarnDpi} DPI，须按制版要求确认`};
  if (dpi < imageErrorDpi) return {status:'blocked', severity:'error', code:'IMAGE_DPI_TOO_LOW', label:`低于 ${imageErrorDpi} DPI，无法稳定印刷`};
  return {status:'review', severity:'warning', code:'LOW_IMAGE_DPI', label:`低于 ${imageWarnDpi} DPI 筛查值`};
}

export const dpiLabel = dpi => dpi == null ? '未知' : `${Math.floor(dpi*10)/10} DPI`;
