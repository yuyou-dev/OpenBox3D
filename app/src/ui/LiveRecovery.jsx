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
  return <section className="notice" aria-label="未入库草稿">
    <strong>发现未入库的草稿</strong>
    <p>可能来自中断的首次保存，或其他标签页。恢复会另存副本。</p>
    {drafts.map(d=><div className="trash-project" key={d.token}>
      <div><strong>{d.name}</strong><span className="muted">{new Date(d.savedAt).toLocaleString('zh-CN')}</span></div>
      <button className="button" disabled={!!busy} onClick={()=>restore(d)}>
        {d.token===busy?'正在恢复…':'恢复为副本'}
      </button>
    </div>)}
    {error && <p role="alert">{error}<button className="button" onClick={refresh}>刷新列表</button></p>}
  </section>;
}
