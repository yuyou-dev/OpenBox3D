// 制造信息独立于外观面板；检查按当前输入派生，人工证据不自动升级为生产许可。
import React,{useMemo,useState} from 'react';
import {store} from '../state/store.js';
import {materialProfileOf,manufacturingMaterialOf,normalizeManufacturing,manufacturingInputKey,reviewStatesOf,THICKNESS_SOURCES,REVIEW_STAGES,REVIEW_STATUSES} from '../manufacturing/materialProfile.js';
import {structureAuditOf} from '../manufacturing/structureAudit.js';
import {applyMaterialRecord} from '../state/materialChanges.js';
import {Block,ST,Note,btnSt,selectSt} from './widgets.jsx';

function MaterialEditor({s}){
 const [draft,setDraft]=useState(()=>({...materialProfileOf(s)})),[error,setError]=useState('');
 const field=(key,value)=>setDraft(d=>({...d,[key]:value}));
 const apply=async()=>{try{const applied=await applyMaterialRecord(store,draft);setError(applied===false?store.get().parameterError||'材料记录未应用':'');}catch(e){setError(e.message);}};
 return <details><summary style={{cursor:'pointer',marginBottom:9}}>编辑材料来源与纹向</summary>
  <label style={{display:'block',marginBottom:7}}>记录纸厚 mm<input aria-label="记录纸厚 mm" type="number" min="0.05" max="10" step="0.01" disabled={s.tpl==='fitment-molded-pulp'} value={draft.caliperMm??''} placeholder="空白沿用目录参考" onChange={e=>field('caliperMm',e.target.value===''?null:Number(e.target.value))} style={selectSt}/></label>
  <label>厚度来源<select aria-label="厚度来源" value={draft.thicknessSource} onChange={e=>field('thicknessSource',e.target.value)} style={selectSt}>{Object.entries(THICKNESS_SOURCES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
  {['supplier','grade','batch','evidence'].map((key,i)=><label key={key} style={{display:'block',marginTop:7}}>{['供应商','材料牌号','批次','厚度来源记录'][i]}<input aria-label={['供应商','材料牌号','批次','厚度来源记录'][i]} maxLength={500} value={draft[key]} onChange={e=>field(key,e.target.value)} style={selectSt}/></label>)}
  {['grainDirection','fluteDirection'].map((key,i)=><label key={key} style={{display:'block',marginTop:7}}>{i?'楞向（仅瓦楞）':'纤维方向'}<select aria-label={i?'楞向':'纤维方向'} value={draft[key]} onChange={e=>field(key,e.target.value)} style={selectSt}><option value="unknown">未知 / 待确认</option><option value="x">展开图 X 方向</option><option value="y">展开图 Y 方向</option></select></label>)}
  <Note>{s.tpl==='fitment-molded-pulp'?'模塑厚度只由专属壁厚参数控制；此处记录其来源，壁厚改变后原来源失效。':'记录纸厚参与结构、图层重排、3D 与导出。原克重名称不变；精装仅指灰板芯厚，未计入面纸/干胶层。'}范围为软件输入域，不是生产推荐。</Note>
  <button style={{...btnSt,width:'100%',marginTop:8}} onClick={apply}>应用材料记录并重新计算</button>{error&&<p role="alert" style={{color:"var(--danger)"}}>{error}</p>}
 </details>;
}
export function ManufacturingPanel({s,g}){
 const audit=useMemo(()=>structureAuditOf(g),[g]),profile=materialProfileOf(s),reviews=useMemo(()=>reviewStatesOf(s),[s.tpl,s.L,s.W,s.H,s.glue,s.bleed,s.matId,s.parameterValues,s.ovr,s.typeOvr,s.manufacturing,s.layers,s.embDir,s.embDepth,s.fx]);
 const [stage,setStage]=useState('geometry'),[status,setStatus]=useState('unknown'),[evidence,setEvidence]=useState(''),[error,setError]=useState('');
 const saveReview=()=>{try{const st=store.get(),record={stage,status,evidence,inputKey:manufacturingInputKey(st),at:new Date().toISOString()},manufacturing=normalizeManufacturing({schemaVersion:1,material:materialProfileOf(st),reviews:[...(st.manufacturing?.reviews||[]),record]});store.set({manufacturing});setEvidence('');setError('');}catch(e){setError(e.message);}};
 const download=()=>{const st=store.get(),doc={schema:'box3d-manufacturing-review',version:1,createdAt:new Date().toISOString(),template:st.tpl,inputKey:manufacturingInputKey(st),material:manufacturingMaterialOf(st),profile:materialProfileOf(st),checks:audit,reviews:reviewStatesOf(st),productionRelease:false,limitations:['面板关联不等于胶区配对','未实现全程厚实体碰撞或承载预测','人工记录不自动解锁生产导出']},a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}));a.href=url;a.download=`${st.tpl}-manufacturing-review.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 return <Block><ST>材料与制造校核</ST>
  <div style={{fontSize:11,lineHeight:1.7}}>纸厚来源：{THICKNESS_SOURCES[profile.thicknessSource]}{profile.caliperMm==null?' · 目录参考值':''}<br/>纤维方向：{profile.grainDirection==='unknown'?'未知':profile.grainDirection.toUpperCase()} · 楞向：{profile.fluteDirection==='unknown'?'未知':profile.fluteDirection.toUpperCase()}</div>
  <MaterialEditor key={`${s.projectId||'draft'}:${s.tpl}:${s.matId}:${JSON.stringify(materialProfileOf(s))}`} s={s}/>
  <details style={{marginTop:10}}><summary style={{cursor:'pointer'}}>刀线与面板关联检查</summary>
   <p>已关联双面压线 {audit.sharedCreases} 段；待关联 {audit.unresolvedCreases} 段。线型/数值异常 {audit.errors.length} 项。</p>
   <Note>{audit.scope}。胶接、锁扣、包边必须有配对关系，不能从“相邻”自动推断。</Note>
   {audit.errors.slice(0,8).map((e,i)=><div key={i} style={{color:"var(--danger)"}}>{e}</div>)}
  </details>
  <details style={{marginTop:10}}><summary style={{cursor:'pointer'}}>分层验证与证据记录</summary>
   {reviews.map(r=><div key={r.stage} style={{marginTop:6,fontSize:11}}>{REVIEW_STAGES[r.stage]}：{r.stale?'已过期，须复核':REVIEW_STATUSES[r.status]}{r.record&&<div style={{color:"var(--muted)",overflowWrap:'anywhere'}}>人工记录 · {r.record.evidence}</div>}</div>)}
   <select aria-label="复核阶段" style={{...selectSt,marginTop:8}} value={stage} onChange={e=>setStage(e.target.value)}>{Object.entries(REVIEW_STAGES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
   <select aria-label="复核结论" style={{...selectSt,marginTop:6}} value={status} onChange={e=>setStatus(e.target.value)}>{Object.entries(REVIEW_STATUSES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
   <textarea aria-label="复核证据" placeholder="记录人员、试样/文件编号、条件及结论；不得填入账号凭据" maxLength={2000} value={evidence} onChange={e=>setEvidence(e.target.value)} style={{...selectSt,marginTop:6,minHeight:72,resize:'vertical'}}/>
   <button style={{...btnSt,width:'100%',marginTop:6}} onClick={saveReview}>保存人工复核记录</button>{error&&<p role="alert" style={{color:"var(--danger)"}}>{error}</p>}
   <Note>修改尺寸、材料、刀线或图稿后，旧记录自动显示过期。记录只是证据索引，不代替专家核型，也不解除草案导出限制。</Note>
  </details>
  <button style={{...btnSt,width:'100%',marginTop:10}} onClick={download}>导出当前校核记录 JSON</button>
 </Block>;
}
