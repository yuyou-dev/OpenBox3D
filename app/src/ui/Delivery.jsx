import React,{useEffect,useState} from 'react'
import {unzipSync} from 'fflate'
import {store,useStore} from '../state/store.js'
import {batchVersion,inspectDelivery,downloadFile} from '../export/delivery.js'
import {attempt,changeView,deliver,notify} from '../projects/session.js'
import {library} from '../projects/library.js'
import {t,typed,finish,title} from './common.jsx'

const names={...finish,'emboss-up':finish.emboss,'emboss-down':t('Deboss','击凹'),rgb:t('RGB proof','RGB 评审'),
  structure:t('Cut & crease','结构刀版'),professional:t('CMYK ink draft','CMYK 四色净稿（草案）'),cmyk:t('CMYK estimate','CMYK 近似'),diagnostics:t('Diagnostics','诊断单')}
const status={complete:t('Generated','已生成'),partial:t('Partial failure','部分失败'),failed:t('Failed','生成失败')}

function Findings({report,active}){
  return <>
    {report.items?.filter(i=>i.status==='failed').map(i=><p className="error" key={i.key}>{names[i.key]} · {t(i.errorEn,i.error)}</p>)}
    {report.diagnostics.map((d,i)=><p className={d.level==='error'?'error':'warn'} key={i}>
      {d.layerId!=null&&<button disabled={!active} onClick={()=>{changeView('design');store.set({sel:d.layerId,drawer:'right'})}}>#{typed(d.layerId)} {d.panelId} ↗</button>}
      {d.key&&names[d.key]+' · '}{t(d.messageEn,d.message)}</p>)}
  </>
}

function History({id,revision,archiveAt}){
  const [entries,set]=useState([]),[report,show]=useState()
  useEffect(()=>{
    let ignore=false
    library.archives(id).then(list=>{if(!ignore)set(list)}).catch(notify)
    return ()=>{ignore=true}
  },[id,archiveAt])
  async function openArchive(row){
    const blob=row.blob||await (await fetch(row.url)).blob()
    const bytes=new Uint8Array(await blob.arrayBuffer())
    const data=unzipSync(bytes,{filter:file=>file.name==='OpenBox3D-diagnostics.json'})
    show({report:JSON.parse(new TextDecoder().decode(data['OpenBox3D-diagnostics.json'])),zip:{name:row.name,type:'application/zip',bytes}})
  }
  if(!entries.length)return null
  return <section><h2>{t('Saved batches','历史批次')}</h2>
    {entries.map((a,i)=><button key={a.key||i} onClick={attempt(()=>openArchive(a))}>
      {a.revision===revision?t('Current','当前'):t('Earlier','历史')} · {a.revision.slice(0,8)} · {new Date(a.createdAt).toLocaleString()}</button>)}
    {report&&<Batch batch={report} id={id} revision={revision} archived/>}
  </section>
}

function Batch({batch,id,revision,archived}){
  const {report}=batch
  const active=batchVersion(report,{projectId:id,revision})==='current'
  return <div className="results">
    <h3>{status[report.status]} · {report.revision?.slice(0,8)||t('Draft','临时稿')}</h3>
    {!active&&<p className="warn">{report.revision?t('Earlier revision. Generate again for this design.','历史修订，请重新生成当前设计。'):t('Not linked to a saved revision.','未关联已保存的修订。')}</p>}
    <p>{report.items.filter(f=>f.status==='ok').map(f=>names[f.key]).join(' · ')}</p>
    <Findings report={report} active={active}/>
    <button className="primary" onClick={()=>downloadFile(batch.zip)}>{archived?t('Download saved ZIP','下载归档 ZIP'):t('Download ZIP','下载 ZIP')}</button>
    {batch.files?.map(f=><button key={f.name} onClick={()=>downloadFile(f)}>{names[f.key]} ↓</button>)}
  </div>
}

export function Delivery(){
  const s=useStore()
  const report=inspectDelivery(s,store.mat())
  const one=key=><button disabled={s.exporting} key={key} onClick={attempt(()=>deliver([key]))}>{names[key]} PDF</button>
  const revision=s.dirty?null:s.revision
  return <main className="delivery"><div>
    <div className="eyebrow">OpenBox3D / {t('Review copy','评审副本')}</div>
    <h1>{t('Review & export','检查与交付')}</h1>
    <p>{t('Drafts only. No ICC proof or production approval. Check tolerances, artwork, fonts and separations with your printer.','仅供评审，未经 ICC 校样或生产签样。容差、图稿、字体及分版需交印厂复核。')}</p>
    <section>
      <div className="row wrap"><h2>{title(s.tpl)}</h2><strong>{report.sizeMm.join(' × ')} mm</strong></div>
      <p>{t('Page','页面')} {report.sheet.mediaMm.map(n=>n.toFixed(2)).join(' × ')} mm · {t('Bleed','出血')} {report.sheet.bleedMm} mm · {report.stock.id}</p>
      {report.plates.map(p=><div className="row wrap" key={p.key}>
        {one(p.key)}<small>{t('Layers','图层')} {p.layerIds.map(typed).join(' / ')}</small>
      </div>)}
      {!report.plates.length&&<p>{t('No visible finish layers. Add one in Artwork.','未发现可输出工艺层，可在图稿页添加。')}</p>}
      <Findings report={report} active/>
      <div className="row wrap">{['structure','rgb','professional','cmyk'].map(one)}</div>
      <p>{t('CMYK is an unprofiled conversion. Use RGB for screen review. Batch includes structure, RGB, all visible plates and diagnostics.','CMYK 仅为无配置文件的近似转换。屏幕检查用 RGB。批量生成包含结构、RGB、可见工艺版和诊断单。')}</p>
      <button disabled={s.exporting} className="primary" onClick={attempt(()=>deliver())}>{s.exporting?t('Generating…','正在生成…'):t('Generate batch','批量生成')}</button>
    </section>
    {s.batch&&<section aria-live="polite"><Batch batch={s.batch} id={s.id||s.example} revision={revision}/></section>}
    {s.id&&<History id={s.id} revision={revision} archiveAt={s.archiveAt}/>}
  </div></main>
}
