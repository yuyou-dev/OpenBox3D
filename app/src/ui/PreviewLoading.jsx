import React from 'react';
export function PreviewLoading({ error, message }) {
  return <div className="preview-loading" role={error ? 'alert' : 'status'}>
    {!error && <span className="preview-spinner" aria-hidden="true" />}
    <strong>{error ? '3D 场景未能加载' : '正在准备 3D 场景'}</strong>
    <span>{error || message || '加载盒型、材质与灯光…'}</span>
  </div>;
}
