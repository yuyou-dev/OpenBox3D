import {t} from './language.js';
import React, {useState} from 'react';
import {recoverUnfiledDraft} from '../live/drafts.js';

export function LiveRecovery({drafts,onRecover,refresh}) {
  const [busy,setBusy] = useState('');
  const [error,setError] = useState('');
  async function restore(draft) {
    setBusy(draft.token); setError('');
    try { await recoverUnfiledDraft(draft,onRecover); }
    catch (e) { setError(e.message); }
    finally { setBusy(''); }
  }
  return <section className="notice" aria-label={t('未入库草稿','Unfiled drafts')}>
    <strong>{t('发现未入库的草稿','Unsaved drafts found')}</strong>
    <p>{t('可能来自中断的首次保存，或其他标签页。恢复会另存副本。','A first save may have been interrupted, or another tab is editing this draft. Recover it as a separate copy.')}</p>
    {drafts.map(d=><div className="trash-project" key={d.token}>
      <div><strong>{d.name}</strong><span className="muted">{new Date(d.savedAt).toLocaleString(t('zh-CN','en-US'))}</span></div>
      <button className="button" disabled={!!busy} onClick={()=>restore(d)}>
        {d.token===busy?t('正在恢复…','Recovering…'):t('恢复为副本','Recover a copy')}
      </button>
    </div>)}
    {error && <p role="alert">{error}<button className="button" onClick={refresh}>{t('刷新列表','Refresh list')}</button></p>}
  </section>;
}
