import {browserLibrary, libraryRequest} from '../config/storage.js';
import React, {useEffect,useState} from 'react';
import {BATCH_LABELS,batchSummary,deliveryBatches,downloadBatch} from '../export/batch.js';

const time = date => new Date(date).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'});

function SavedFile({file, onError}) {
  if (!browserLibrary) return <a href={file.url} download={file.name}>{file.name}</a>;
  const download = async () => {
    onError('');
    try { await browserLibrary.download(file); } catch (error) { onError(error.message); }
  };
  return <button className="button quiet" onClick={download}>{file.name}</button>;
}

function Batch({batch,revision}) {
  const [busy,setBusy]=useState(false), [error,setError]=useState('');
  const download=async()=>{
    setBusy(true);setError('');
    try{await downloadBatch(batch);}catch(e){setError(e.message);}finally{setBusy(false);}
  };
  const saved=batch.revision, current=saved&&saved===revision;
  const version=saved?(current?'当前修订 ':'历史修订 ')+saved.slice(0,8):'未保存草稿';
  return <article className="delivery-batch">
    <div className="delivery-row">
      <div>
        <strong>{BATCH_LABELS[batch.kind]} · {version}</strong>
        <span className="muted">　{time(batch.createdAt)}</span>
        <div className={batch.failures.length||batch.warning?'delivery-block':''}>{batchSummary(batch)}</div>
      </div>
      {!!batch.files.length&&<button className="button" disabled={busy} onClick={download}>{busy?'正在打包…':batch.failures.length?'下载已有文件':'整批下载 ZIP'}</button>}
    </div>
    {error&&<p className="delivery-block" role="alert">{error}</p>}
    {batch.failures.map(({name,reason},i)=><p key={i} className="delivery-block">未完成 · {name}{reason?' · '+reason:''}</p>)}
    {!current&&<p>{saved?'保存版本已变化，请重新导出本次修订。':'此批文件没有绑定保存修订，交付前请保存后重新导出。'}</p>}
    <div className="delivery-files">
      {batch.files.map(file=><SavedFile key={file.id} file={file} onError={setError}/>)}
    </div>
  </article>;
}

export function DeliveryHistory({projectId,revision,latest}) {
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
  return <section className="delivery-box" aria-label="草案交付记录">
    <div className="delivery-row">
      <h3>草案交付记录</h3>
      <button className="button quiet" onClick={()=>setRefresh(n=>n+1)}>刷新清单</button>
    </div>
    {error&&<p role="alert" className="delivery-block">{error}</p>}
    {last?<Batch key={last.id} batch={last} revision={revision}/>:<p>导出后可在这里逐项或整批下载，草案不用于生产。</p>}
    {!!older.length&&<details>
      <summary>更早的批次 · {older.length} 批</summary>
      {older.map(b=><Batch key={b.id} batch={b} revision={revision}/>)}
    </details>}
    {!!legacy.length&&<details>
      <summary>其他单独留存的文件 · {legacy.length} 份</summary>
      {legacy.map(a=><div key={a.id} className="delivery-history-row">
        <span>{time(a.createdAt)} · {a.revision?.slice(0,8)||'未记录修订'}</span>
        <SavedFile file={a} onError={setError}/>
      </div>)}
    </details>}
  </section>;
}
