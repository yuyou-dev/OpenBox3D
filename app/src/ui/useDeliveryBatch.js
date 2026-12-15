import {useState} from 'react';
import {DEMO_MODE} from '../config/runtime.js';
import {savedRevisionOf} from '../projects/projects.js';
import {useNotifications} from '../status/Notifications.jsx';
import {getOutputSink} from '../export/download.js';
import {exportDeliveryReport} from '../export/deliveryReport.js';
import {fileDownloadAction, BATCH_LABELS, batchSummary, runDeliveryBatch, downloadBatch} from '../export/batch.js';

// 整盒与排版容器在点击时绑定同一份稿件、保存修订和诊断。
export function useDeliveryBatch(s,thickness,dirty) {
  const notifications=useNotifications();
  const [busy,setBusy]=useState(''),[latest,setLatest]=useState(null);
  const [exportError,setExportError]=useState('');
  const revision=savedRevisionOf(s.projectId);
  const canBatch=!!s.projectId&&!DEMO_MODE;
  const run=(kind,...jobs)=>async()=>{
    const scope=s.projectId,id='export:'+crypto.randomUUID();
    setBusy(kind);setExportError('');
    const report=opts=>exportDeliveryReport(s,thickness,opts);
    try {
      if(!canBatch){
        const opts={output:getOutputSink()};
        for(const [,generate] of jobs)await generate(opts);
        await report(opts);
        return;
      }
      const message=BATCH_LABELS[kind]+' · '+(dirty||!revision?'未保存草稿':revision.slice(0,8));
      notifications.publish({id,scope,kind:'export.running',message});
      const batch=await runDeliveryBatch({projectId:scope,revision:dirty?null:revision,kind,jobs,report});
      setLatest(batch);
      const failed=batch.failures.length>0;
      const vector = kind==='layout' && batch.files.find(f=>!f.batch?.final);
      if(failed&&kind==='layout')setExportError(batch.failures.map(f=>f.name+' · '+f.reason).join('、'));
      notifications.publish({
        id,scope,kind:!failed?'export.saved':batch.files.length?'export.partial':'export.failed',message:message+' · '+batchSummary(batch),
        actions:[
          ...(vector?[{label:'下载文件',...fileDownloadAction(vector)}]:[]),
          ...(batch.files.length?[{label:failed?'下载已有文件':'整批下载 ZIP',run:()=>downloadBatch(batch)}]:[]),
          ...(failed?[{label:'知道了',run:()=>notifications.resolve(id,scope)}]:[])
        ]
      });
    }catch(error){
      setExportError(error.message);
      if(canBatch)notifications.publish({id,scope,kind:'export.failed',message:error.message});
    }finally{setBusy('');}
  };
  return {run,busy,latest,exportError,revision,canBatch};
}
