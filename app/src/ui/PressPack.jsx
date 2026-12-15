import {t as tr} from './language.js';
import { layerDomId } from '../design/identity.js';
import React, {useEffect,useMemo,useState} from 'react';
import {savedRevisionOf} from '../projects/projects.js';
import {product} from '../config/product.js';
import {preflightOf} from '../export/preflight.js';
import {dpiLabel} from '../export/imageResolution.js';
import {layerNameOf} from '../design/layers.js';
import {RULE_REVIEW_LABELS} from '../manufacturing/ruleReview.js';
import {PrintRisk} from './PrintRisk.jsx';

export function PressPack({s,g,t,dirty=false,customer,tools,history,restrictions=[]}) {
  const preflight=useMemo(()=>preflightOf(s,g,t),[s,g,t]);
  const revision=savedRevisionOf(s.projectId);
  const [saved,setSaved]=useState(null), [error,setError]=useState('');
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    setSaved(null); setError('');
    if (!revision || dirty || product.live) return;
    const ctrl=new AbortController();
    fetch('/api/review/'+s.projectId+'?revision='+revision,{signal:ctrl.signal})
      .then(async response=>{
        const result=await response.json();
        if (!response.ok) throw Error(result.error);
        if (!ctrl.signal.aborted) setSaved(result);
      }).catch(e=>{if (!ctrl.signal.aborted) setError(e.message);});
    return ()=>ctrl.abort();
  },[s.projectId,revision,dirty,refresh]);
  const savedPreflight = !dirty && saved?.revision===revision ? saved.preflight : null;
  const checkedReport = savedPreflight || preflight;
  const failed=!!checkedReport.errors.length, version=revision?.slice(0,8);
  const heading=failed?tr('印前检查 · 存在错误需修正','Preflight · Resolve errors'):checkedReport.warnings.length?tr('印前检查 · 有提示待复核','Preflight · Check warnings'):tr('印前检查 · 暂未发现阻断项','Preflight · No blockers found');
  const coverage=savedPreflight?.bleedCoverage,clearances=savedPreflight?.windowClearances;
  const list=(report,locate=true)=>[...report.errors,...report.warnings].map((issue,n)=>{
    const layer=s.layers.find(l=>l.id===issue.layerId);
    return <div key={issue.code+n} className={issue.severity==='error'?'delivery-block':'delivery-advice'}>
      {issue.severity==='error'?tr('阻断 · ','Blocked · '):tr('复核 · ','Check · ')}{layer?`［${layerNameOf(layer)}］`:''}{issue.message}
      {locate&&layer&&g.sbb&&issue.repair&&<PrintRisk layer={layer} g={g} issue={issue}/>}
    </div>;
  });
  const risks=<>
    {checkedReport.artwork?.kind==='review'&&<strong className="delivery-block">{checkedReport.artwork.label}，请先核对内容。</strong>}
    {checkedReport.artwork?.kind==='empty'&&<strong>{tr('无可见图稿，当前仅供结构核对。','No visible artwork. Check the structure only.')}</strong>}
    {restrictions.map(text=><div className="delivery-block" key={text}>{text}</div>)}
  </>;
  return <>
    <header className="delivery-overview">
      <div className="delivery-row">
        <h2>{dirty?tr('当前稿未保存','Unsaved changes'):version?tr('已保存 · ','Saved · ')+version:tr('未保存','Unsaved')} <span>{tr('／ 仅供校对',' / Draft for review')}</span></h2>
        {!product.live && <button className="button" disabled={!revision||dirty} onClick={()=>setRefresh(i=>i+1)}>{tr('刷新记录','Refresh checks')}</button>}
      </div>
      <div role="status">
        <strong className={failed?'delivery-block':''}>{heading}</strong>
        <span> · {failed?tr('请先处理阻断项','Resolve the flagged issues first'):tr('可导草案','Draft export available')} · {tr('量产前须印厂核型与实物打样','Ask the printer to check fit and make a physical proof before production.')}</span>
        {(failed||checkedReport.warnings.length>0)&&<button className="delivery-jump" onClick={()=>document.getElementById('delivery-risks').focus()}>{tr('查看风险及处理','Review issues')}</button>}
      </div>
      {risks}
      {error&&<p role="alert" className="delivery-block">{tr('已保存版本未能核验 · ','Could not check the saved version · ')}{error}</p>}
      {product.live?<p>{tr('当前为浏览器估算。需要检查实际出血覆盖、圆窗像素留空时，请将工程文件导入本机版。','Browser estimate. Import the project in the local app to check bleed coverage and pixels around windows.')}</p>:
        !dirty&&revision&&!error&&!savedPreflight&&<p role="status">{tr('正在核验已保存修订的图像与出血…','Checking images and bleed in the saved revision…')}</p>}
    </header>
    <section className="delivery-purposes" aria-label={tr('按用途导出','Export options')}>{customer}{tools}</section>
    {history}

    <section id="delivery-risks" tabIndex={-1} className="delivery-box">
      <h3>{tr('风险与印前检查','Preflight details · 中文')}</h3>
      {preflight.ruleReview&&<p>{RULE_REVIEW_LABELS[preflight.ruleReview.status]}（按行业规则推导，未经实物打样）</p>}
      {savedPreflight&&<>
        <h4>已保存版本预检（{version}）</h4>
        {list(savedPreflight)}
        {!!savedPreflight.imageResolutions?.length&&<details>
          <summary>图片分辨率 · {savedPreflight.imageResolutions.length} 项测量</summary>
          {savedPreflight.imageResolutions.map(r=><div key={JSON.stringify([r.layerId,r.imageIndex])}>
            图层 #{layerDomId(r.layerId)}{r.imageIndex?' · 内嵌图片 '+r.imageIndex:''} · {dpiLabel(r.minimumDpi)} · {r.label}
          </div>)}
        </details>}
        {coverage&&<p>{coverage.checked?'出血采样':'出血未完整核验'} · {coverage.gapSamples} 缺口 / {coverage.coveredSamples} 已覆盖 / {coverage.paperSamples} 留白</p>}
        {!!clearances?.length&&<details>
          <summary>圆窗留空 · 已核对 {clearances.length} 处图像</summary>
          <p>草稿按外框估算。此处按裁片与工艺遮罩计算，已扣除一个像素对角线，建议留 {savedPreflight.limits.safeMarginMm} mm。</p>
          {clearances.map(m=>{
            const layer=s.layers.find(l=>l.id===m.layerId);
            return <div key={JSON.stringify([m.holeId,m.layerId])}>{layer?layerNameOf(layer):layerDomId(m.layerId)} · {m.distanceMm==null?'无有效像素':`约 ${m.distanceMm} mm`}</div>;
          })}
        </details>}
        {savedPreflight.limitSource&&<details>
          <summary>筛查依据与限制</summary>
          {savedPreflight.limitSource}
          {coverage&&<p>沿裁线每 {coverage.sampleStepMm} mm、出血方向每 {coverage.depthStepMm} mm 采样。留白按纸白或未印刷识别，须确认设计意图。文字单独检查安全距离，细于采样间隔的缺口可能漏报。</p>}
        </details>}
      </>}
      <details open={!savedPreflight||dirty}>
        <summary>当前草稿估算 · {preflight.errors.length} 错误 / {preflight.warnings.length} 提示</summary>
        {list(preflight)}
      </details>
    </section>
  </>;
}
