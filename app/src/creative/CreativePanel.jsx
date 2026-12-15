import {t, useLanguage} from '../ui/language.js';
import React from 'react';
import { creativeReviewState } from './reviewState.js';

const status = {暂无整体设计方案:'No concept yet',已自动采用:'Auto-selected',概念已确认:'Concept approved',待对话确认:'Awaiting your review',白模已就绪:'Mockups ready',准备白模中:'Preparing mockups'};

export function CreativePanel({ run, error, loading }) {
  useLanguage();
  const { concept, approved, pending, label, assetCount } = creativeReviewState(run);
  return <section className="creative-review" aria-label={t('整体设计方案','Design concept')}>
    <div className="creative-review-heading"><h3>{t('整体设计','Concept')}</h3><span className={`creative-stage${pending ? ' is-pending' : ''}`}>{t(label,status[label])}</span></div>
    {error && <p role="alert" className="error">{t('方案暂不可用：','Cannot load concept. ')}{error}{t('。正在自动重试。',' Retrying…')}</p>}
    {!run && <p className="muted">{loading ? t('正在读取方案…','Loading concept…') : t('在 Agent 对话中发起整体设计，方案会显示在这里。','Ask your agent for a packaging concept. It will appear here.')}</p>}
    {run && <>
      <div className="creative-review-body">
      {concept && <figure className="creative-concept"><img src={concept.image.imgSrc} alt={t('当前整体设计概念图','Current concept')} /><figcaption>{t('概念效果参考 · 实际图稿与工艺请在工程中检查','Concept only. Check artwork and finishes in the project.')}</figcaption></figure>}
      <div className="creative-review-notes">
      {pending && <div className="creative-next-step"><strong>{t('请在 Agent 对话中确认或提出修改','Approve or request changes in your agent chat')}</strong><p>{t('确认后由 Agent 继续设计，这里会同步显示状态。网页查看方案不会发送消息或唤醒任务。','After approval your agent continues and updates appear here. Viewing this page sends no messages and starts no jobs.')}</p><blockquote>{t('确认当前概念，继续素材和工程设计。','I approve this concept. Continue with assets and the editable project.')}</blockquote></div>}
      {concept?.rationale && <p className="creative-rationale">{concept.rationale}</p>}
      {approved && <p className="muted">{run.mode === 'automatic' ? t('系统已自动采用此概念。','The concept was selected automatically. ') : t('此概念已确认。','Concept approved. ')}{t(`当前概念已登记 ${assetCount} 份素材；实际完成情况以工程为准。`, `Assets registered for this concept: ${assetCount}. Check the project for progress.`)}</p>}
      </div></div>
      <details className="creative-reference-details"><summary>{t('设计需求与白模参考','Design brief and mockups')}</summary><p>{run.brief}</p>
        <div className="creative-references">{run.references?.images.filter(image => image.name !== 'dieline').map(image => <figure key={image.name}><img src={image.url} alt={image.name === 'white-front' ? t('结构白模正面','Blank mockup, front') : t('结构白模背面','Blank mockup, back')} /><figcaption>{image.name === 'white-front' ? t('白模正面','Front') : t('白模背面','Back')}</figcaption></figure>)}</div>
      </details>
    </>}
  </section>;
}
