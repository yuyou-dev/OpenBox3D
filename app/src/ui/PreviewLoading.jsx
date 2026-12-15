import {t} from './language.js';
import React from 'react';
export function PreviewLoading({ error, message }) {
  return <div className="preview-loading" role={error ? 'alert' : 'status'}>
    {!error && <span className="preview-spinner" aria-hidden="true" />}
    <strong>{error ? t('3D 场景未能加载','3D failed to load. Check WebGL 2 and retry.') : t('正在准备 3D 场景','Preparing the 3D scene')}</strong>
    <span>{error || t(message || '加载盒型、材质与灯光…', 'Loading geometry, materials and lights…')}</span>
  </div>;
}
