// 手动检查在按钮边界运行；结果绑定输入，切换相机不重复碰撞扫描。
import React,{useMemo,useState} from 'react';
import {store} from '../state/store.js';
import {manufacturingInputKey} from '../manufacturing/materialProfile.js';
import {manufacturingProcessOf,validateProcessPlan} from '../manufacturing/processPlan.js';
import {useArtworkWarnings} from './useArtworkWarnings.js';
import {Block,ST,Note,btnSt,selectSt} from './widgets.jsx';

export function ManufacturingEngineeringPanel({s,g,t,graph}){
 const plan=useMemo(()=>manufacturingProcessOf(s,t,g),[g,s.tpl,s.matId,t,s.manufacturing]),validation=useMemo(()=>validateProcessPlan(plan,g),[plan,g]);
 const warnings=useArtworkWarnings(s,graph,g);
 const key=useMemo(()=>manufacturingInputKey(s),[g,s.tpl,s.matId,s.manufacturing,s.layers,s.fx,s.embDepth,s.embDir]);
 const [fold,setFold]=useState(100),[result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const stale=result&&(result.key!==key||result.fold!==fold);
 const check=async()=>{setBusy(true);setError('');try{const {sampleTemplateCollisions}=await import('../manufacturing/templateCollision.js');const data=await sampleTemplateCollisions(s,t,g,{foldPercent:fold,parts:graph.parts});setResult({key,fold,data});}catch(e){setError(e.message);}finally{setBusy(false);}};
 const download=()=>{const doc={schema:'box3d-manufacturing-engineering-review',version:1,createdAt:new Date().toISOString(),inputKey:key,connections:graph,process:plan,processValidation:validation,artworkWarnings:warnings,collision:result?{...result,stale:!!stale}:null,productionRelease:false};const url=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=`${s.tpl}-manufacturing-engineering.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 const selected=graph.joints.some(j=>j.id===s.manufacturingJointId)?s.manufacturingJointId:'',joints=selected?graph.joints.filter(j=>j.id===selected):graph.joints;
 return <Block><ST>制造连接与层序 · 试点</ST>
  <label style={{display:'block',fontSize:12}}><input type="checkbox" checked={s.showManufacturing!==false} onChange={e=>store.set({showManufacturing:e.target.checked})}/> 胶区 / 接收面 / 禁印建议</label>
  <Note>青色胶区 · 蓝色接收区 · 黄虚线禁印建议；内外面投影显示，仅为说明，不进入刀模或印刷稿。</Note>
  <select aria-label="制造连接" style={selectSt} value={graph.joints.some(j=>j.id===selected)?selected:''} onChange={e=>store.set({manufacturingJointId:e.target.value})}><option value="">所有已声明连接（{graph.joints.length}）</option>{graph.joints.map(j=><option key={j.id} value={j.id}>{j.label}</option>)}</select>
  <details style={{marginTop:8}}><summary>材料区域与连接（{graph.parts.length} 区）</summary>
   <Note>{typeof graph.scope==='string'?graph.scope:graph.scope.limitations.join('；')}</Note>
   {joints.map(j=><div key={j.id} style={{borderTop:"1px solid var(--hairline)",marginTop:8,paddingTop:6,fontSize:11,overflowWrap:'anywhere'}}><b>{j.label}</b><div>{j.from?.partId||'待声明'} · {j.from?.side==='inside'?'内面':j.from?.side==='outside'?'外面':'面向待核'} → {j.to?.partId||'接收面待核'} · {j.to?.side==='inside'?'内面':j.to?.side==='outside'?'外面':'面向待核'}</div><div>阶段：{j.stage||'待核'} · {j.status==='model-proposal'?'模型建议':j.status==='unresolved'?'未解析':j.status}</div>{j.reason&&<div>{j.reason}</div>}</div>)}
   {graph.issues.map(i=><p key={i.id} style={{fontSize:11,color:"var(--pink)"}}>{i.message}</p>)}
   <details><summary>真实材料区域身份</summary>{graph.parts.map(p=><div key={p.id} style={{fontSize:10,overflowWrap:'anywhere'}}>{p.label||p.id} · {p.role} · {p.id}</div>)}</details>
  </details>
  <details style={{marginTop:10}}><summary>底糊 / 包边工序与材料层</summary>
   <Note>{plan.scope}</Note>
   <div style={{fontSize:11}}>工序依赖：{validation.valid?'图结构检查通过，非工艺验收':'存在错误'}</div>
   {validation.errors.map((e,i)=><div key={i} style={{color:"var(--danger)",fontSize:11}}>{typeof e==='string'?e:JSON.stringify(e)}</div>)}
   {plan.stages.map((p,i)=><div key={p.id} style={{marginTop:8,fontSize:11}}><b>{i+1}. {p.label}</b> · {p.status==='unresolved'?'待核定':'已声明'}<div>{p.action}</div><div style={{color:"var(--muted)"}}>依赖：{p.dependsOn.join('、')||'无'}{p.requirements?.length?'；条件：'+p.requirements.join('；'):''}</div></div>)}
   <div style={{marginTop:10,fontWeight:700,fontSize:12}}>材料层（未知不按 0 计算）</div>
   {plan.layers.map(l=><div key={l.id} style={{fontSize:11,marginTop:5}}>{l.label}：{l.thicknessMm==null?'厚度未知':`${l.thicknessMm} mm`}<div style={{color:"var(--muted)"}}>{typeof l.source==='string'?l.source:JSON.stringify(l.source)}</div></div>)}
   {(validation.stacks||[]).map((stack,i)=><div key={stack.id||i} style={{fontSize:11,marginTop:7}}>局部层叠 {stack.label||stack.id||i+1}：{stack.totalThicknessMm==null?`总厚未知；已知部分 ${Number(stack.knownThicknessMm).toFixed(3)} mm`:`总厚 ${stack.totalThicknessMm} mm`}</div>)}
   {plan.issues.map(i=><p key={i.id} style={{fontSize:11,color:"var(--pink)"}}>{i.message}</p>)}
  </details>
  <details style={{marginTop:10}}><summary>图稿与禁印建议（{warnings.length}）</summary><Note>按图层旋转包络检查外面建议区，不解析透明像素或字形，不自动裁掉图稿；内面尚无设计层时不冒报。</Note>{warnings.map((w,i)=><p key={i} style={{fontSize:11,color:"var(--pink)"}}>{w.message}</p>)}</details>
  <details style={{marginTop:10}}><summary>刚性厚片碰撞 · 手动单态</summary>
   <Note>首批 RTE / STE / 自动底。未建模附件和材料形变不会被算作通过；不扫描每一帧，不自动豁免胶接或相邻板。</Note>
   <label style={{fontSize:11}}>检测装配进度 %<input aria-label="碰撞检测进度" type="number" min="0" max="100" step="1" value={fold} onChange={e=>setFold(Math.max(0,Math.min(100,Number(e.target.value))))} style={selectSt}/></label>
   <button onClick={check} disabled={busy} style={{...btnSt,width:'100%',marginTop:6}}>{busy?'正在检查…':'运行当前进度碰撞检查'}</button>
   {error&&<p role="alert" style={{color:"var(--danger)"}}>{error}</p>}
   {result?.data.coverage&&<details style={{fontSize:11,marginTop:8}}><summary>检测范围：{result.data.coverage.evaluatedPartIds.length} 区已检测 / {result.data.coverage.excludedPartIds.length} 区排除</summary>
    <Note>有内部切缝或活动压痕却未拆片的材料区域，不按完整刚性面参与检测。下列缺项仍需结构建模。</Note>
    {result.data.coverage.unsupportedFeatures.map((f,i)=><div key={i} style={{marginTop:6,overflowWrap:'anywhere',color:"var(--pink)"}}>{f.message}{f.partIds?.length?'：'+f.partIds.join('、'):''}{f.segmentIndex!=null?'；刀线段 #'+f.segmentIndex:''}</div>)}
    <div style={{marginTop:6}}>未映射材料区域：{result.data.coverage.unmappedPartIds.length}；未映射折叠节点：{result.data.coverage.unmappedFoldNodes.length}。</div>
   </details>}
   {result&&<div role="status" style={{fontSize:11,marginTop:8}}><b>{stale?'输入已变化，结果过期':result.data.completeness==='unsupported'?'当前盒型未支持':`已检查 ${result.fold}% 单一姿态`}</b><div>{result.data.completeness==='partial'?'覆盖不完整，不能判定全盒通过':result.data.completeness==='sample-only'?'仅此采样姿态，不代表全过程':'检查范围未完成'}</div><div>已发现穿透 {result.data.penetrations?.length||0} 对 · 边界接触 {result.data.contacts?.length||0} 对</div><Note>{result.data.scope}。零半径参考折边的干涉须结合真实压痕核定，不等于实物已失败。</Note><Note>{result.data.coordinateMeaning}</Note>{(result.data.unknownReasons||[]).map((m,i)=><div key={i} style={{color:"var(--pink)"}}>{typeof m==='string'?m:JSON.stringify(m)}</div>)}{(result.data.penetrations||[]).slice(0,12).map((p,i)=><div key={i} style={{borderTop:"1px solid var(--hairline)",marginTop:5,paddingTop:5,overflowWrap:'anywhere'}}>{p.partIds.join(' ↔ ')}<br/>凸片相交深度 {Number(p.convexWitnessDepthMm).toFixed(3)} mm<br/>位置 {p.positionMm?p.positionMm.map(v=>Number(v).toFixed(1)).join(', ')+' mm':'未解出'}</div>)}</div>}
  </details>
  <button onClick={download} style={{...btnSt,width:'100%',marginTop:10}}>导出连接 / 层序 / 检查 JSON</button>
 </Block>;
}
