import {t} from './language.js';
import {browserLibrary, libraryRequest} from '../config/storage.js';
import React, {useEffect,useState} from 'react';
import {BATCH_LABELS,batchSummary,deliveryBatches,downloadBatch} from '../export/batch.js';

const time = date => new Date(date).toLocaleString(t('zh-CN','en-US'),{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'});

function SavedFile({file, onError}) {
  if (!browserLibrary) return <a href={file.url} download={file.name}>{file.name}</a>;
  const download = async () => {
    onError('');
    try { await browserLibrary.download(file); } catch (error) { onError(error.message); }
  };
  return <button className="button quiet" onClick={download}>{file.name}</button>;
}

const batchNames = {review:'Review proof',die:'Dieline',board:'Board reference',plates:'Finish plates',complete:'Draft batch',
  cmyk:'CMYK',professional:'Clean CMYK',rigid:'Wrap and liner proof',foil:'Wrap plate proof',layout:'Layout'};
function Batch({batch,revision,boardOnly}) {
  const [busy,setBusy]=useState(false), [error,setError]=useState('');
  const download=async()=>{
    setBusy(true);setError('');
    try{await downloadBatch(batch);}catch(e){setError(e.message);}finally{setBusy(false);}
  };
  const saved=batch.revision, current=saved&&saved===revision;
  // 已归档的旧精装批次用 die，仍按参考件展示，不改写归档。
  const kind=boardOnly&&batch.kind==='die'?'board':batch.kind;
  const version=saved?(current?t('当前修订 ','Current '):t('历史修订 ','Older '))+saved.slice(0,8):t('未保存草稿','Unsaved draft');
  return <article className="delivery-batch">
    <div className="delivery-row">
      <div>
        <strong>{t(BATCH_LABELS[kind],batchNames[kind] || kind)} · {version}</strong>
        <span className="muted">　{time(batch.createdAt)}</span>
        <div className={batch.failures.length||batch.warning?'delivery-block':''}>{batchSummary(batch, t('zh','en'))}</div>
      </div>
      {!!batch.files.length&&<button className="button" disabled={busy} onClick={download}>{busy?t('正在打包…','Packing…'):batch.failures.length?t('下载已有文件','Download available files'):t('整批下载 ZIP','Download batch ZIP')}</button>}
    </div>
    {error&&<p className="delivery-block" role="alert">{error}</p>}
    {batch.failures.map(({name,reason},i)=><p key={i} className="delivery-block">{t('未完成 · ','Failed · ')}{name}{reason?' · '+reason:''}</p>)}
    {!current&&<p>{saved?t('保存版本已变化，请重新导出本次修订。','This batch is out of date. Export again for the current revision.'):t('此批文件没有绑定保存修订，交付前请保存后重新导出。','This batch has no saved revision. Save and export again.')}</p>}
    <div className="delivery-files">
      {batch.files.map(file=><SavedFile key={file.id} file={file} onError={setError}/>)}
    </div>
  </article>;
}

export function DeliveryHistory({projectId,revision,latest,boardOnly}) {
  const [records,setRecords]=useState([]),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
  useEffect(()=>{
    let active=true;
    setError('');
    libraryRequest('/api/exports?projectId='+encodeURIComponent(projectId))
      .then(res=>res.json())
      .then(result=>{
        if(!result.ok)throw Error(result.error || '交付记录读取失败');
        if(active)setRecords(result.artifacts.filter(a=>a.projectId===projectId));
      }).catch(e=>{if(active)setError(e.message);});
    return()=>{active=false;};
  },[projectId,latest,refresh]);
  const batches=deliveryBatches(records);
  // Keep local failure details on screen. Error messages can include private paths,
  // so the on-disk diagnostic stores only the failed filenames.
  if(latest&&latest.projectId===projectId){
    const index=batches.findIndex(b=>b.id===latest.id);
    if(index<0)batches.unshift(latest);
    else for(const failure of batches[index].failures){
      failure.reason=latest.failures.find(f=>f.name===failure.name)?.reason;
    }
  }
  const [last,...older]=batches;
  const legacy=records.filter(a=>!a.batch&&!a.proofOnly&&!a.production);
  return <section className="delivery-box" aria-label={t('草案交付记录','Draft exports')}>
    <div className="delivery-row">
      <h3>{t('草案交付记录','Draft exports')}</h3>
      <button className="button quiet" onClick={()=>setRefresh(n=>n+1)}>{t('刷新清单','Refresh')}</button>
    </div>
    {error&&<p role="alert" className="delivery-block">{error}</p>}
    {last?<Batch boardOnly={boardOnly} key={last.id} batch={last} revision={revision}/>:<p>{t('导出后可在这里逐项或整批下载，草案不用于生产。','Download files or batches here after export. Drafts require production checks.')}</p>}
    {!!older.length&&<details>
      <summary>{t('更早的批次 · ','Older batches · ')}{older.length} 批</summary>
      {older.map(b=><Batch boardOnly={boardOnly} key={b.id} batch={b} revision={revision}/>)}
    </details>}
    {!!legacy.length&&<details>
      <summary>{t('其他单独留存的文件 · ','Individual files · ')}{legacy.length} 份</summary>
      {legacy.map(a=><div key={a.id} className="delivery-history-row">
        <span>{time(a.createdAt)} · {a.revision?.slice(0,8)||t('未记录修订','No revision')}</span>
        <SavedFile file={a} onError={setError}/>
      </div>)}
    </details>}
  </section>;
}
