// 工作台与材质检查复用 previewPropsOf，避免两套渲染参数逐渐分叉。
import React from 'react';
import { BoxCanvas } from './BoxCanvas.jsx';
import { boxPreviewContextOf } from './previewContext.js';
import { previewPropsOf } from './previewProps.js';
export { boxPreviewContextOf } from './previewContext.js';
export function BoxPreview({ s, m, context, engineRef, onPresented, previewSlot, reviewShot, interactive = false, fitFold = false, shadowSamples = 5, lightEdit = '0', selLight = '', onLightSelect, onLightEdit, onFoldSurfaceReady }) {
  const ctx = context || boxPreviewContextOf(s, m);
  return <BoxCanvas onPresented={onPresented} previewSlot={previewSlot} reviewShot={reviewShot} interactive={interactive} {...previewPropsOf(s, m, ctx)} shadowSamples={shadowSamples} lightEdit={lightEdit} selLight={selLight}
    onLightSelect={onLightSelect} onLightEdit={onLightEdit} fitFold={fitFold ? '1' : '0'} engineRef={engineRef} onFoldSurfaceReady={onFoldSurfaceReady} />;
}
