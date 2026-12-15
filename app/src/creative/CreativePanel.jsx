import React from 'react';
import { creativeReviewState } from './reviewState.js';

export function CreativePanel({ run, error, loading }) {
  const { concept, approved, pending, label, assetCount } = creativeReviewState(run);
  return <section className="creative-review" aria-label="整体设计方案">
    <div className="creative-review-heading"><h3>整体设计</h3><span className={`creative-stage${pending ? ' is-pending' : ''}`}>{label}</span></div>
    {error && <p role="alert" className="error">方案暂不可用：{error}。正在自动重试。</p>}
    {!run && <p className="muted">{loading ? '正在读取方案…' : '在 Agent 对话中发起整体设计，方案会显示在这里。'}</p>}
    {run && <>
      <div className="creative-review-body">
      {concept && <figure className="creative-concept"><img src={concept.image.imgSrc} alt="当前整体设计概念图" /><figcaption>概念效果参考 · 实际图稿与工艺请在工程中检查</figcaption></figure>}
      <div className="creative-review-notes">
      {pending && <div className="creative-next-step"><strong>请在 Agent 对话中确认或提出修改</strong><p>确认后由 Agent 继续设计，这里会同步显示状态。网页查看方案不会发送消息或唤醒任务。</p><blockquote>确认当前概念，继续素材和工程设计。</blockquote></div>}
      {concept?.rationale && <p className="creative-rationale">{concept.rationale}</p>}
      {approved && <p className="muted">{run.mode === 'automatic' ? '系统已自动采用此概念。' : '此概念已确认。'}当前概念已登记 {assetCount} 份素材；实际完成情况以工程为准。</p>}
      </div></div>
      <details className="creative-reference-details"><summary>设计需求与白模参考</summary><p>{run.brief}</p>
        <div className="creative-references">{run.references?.images.filter(image => image.name !== 'dieline').map(image => <figure key={image.name}><img src={image.url} alt={image.name === 'white-front' ? '结构白模正面' : '结构白模背面'} /><figcaption>{image.name === 'white-front' ? '白模正面' : '白模背面'}</figcaption></figure>)}</div>
      </details>
    </>}
  </section>;
}
