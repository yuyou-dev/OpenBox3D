import { layerDomId } from '../design/identity.js';
import React, { useMemo, useState } from 'react';
import { filterBoxCatalog } from '../catalog/filter.js';
import { assortmentOf, featuredIds, fitIssue, primaryTemplate, selectionStatus, styleOf } from '../catalog/assortment.js';
import { BOX_CATALOG, PRODUCT_CLASSES, STRUCTURAL_FAMILIES, MATERIAL_SYSTEMS, boxCatalogEntryOf, standardLabelOf } from '../catalog/boxCatalog.js';
import { changeTemplate, initialBox } from '../dieline/templateChange.js';
import { holeConflicts } from '../design/layerFootprint.js';
import { panelName } from '../design/panelSpace.js';
import { layerNameOf } from '../design/layers.js';
import { BoxTypePreview } from './BoxTypePreview.jsx';
import { RULE_REVIEW_LABELS } from '../manufacturing/ruleReview.js';
import { Dialog } from './Dialog.jsx';

const tabs = [
  ['simple','精选纸盒','从款式开始'],
  ['archive','归档盒型',`${BOX_CATALOG.length-featuredIds.length} 款 · 显式选用`],
  ['custom','定制盒型','专用结构']
];
const idOf = e=>e.tplId || e.id;
const includes = (e,id)=>idOf(e)===id || e.variants?.some(v=>v.tpl===id);

function StructureImpact({change,current}) {
  const {layers,g}=change;
  const holes=layers.filter(l=>holeConflicts(l,g).length);
  const moved=layers.filter((l,i)=>l!==current.layers[i]);
  const layerList=items=>items.map(l=>`${layerNameOf(l)} (#${layerDomId(l.id)})`).join('、');
  return <>
    <p>阅读方向 · {g.panels.map(p=>`${panelName(p.panelId)} ${({top:'↑',left:'←',right:'→',bottom:'↓'})[p.up] || '待核对'}`).join(' · ')}</p>
    {!!g.holes?.length && <p>开孔 · {g.holes.map(h=>`${panelName(h.panelId)} ${h.id}`).join('、')}，保留孔边安全距离。</p>}
    {!!holes.length && <p role="alert" className="fit-issue">外框进入开孔避让区 · {layerList(holes)}，图片透明留空可在保存后预检核对。</p>}
    {!!layers.length && <details><summary>{moved.length} 层随结构调整 · 共 {layers.length} 层</summary>{layers.map((l,i)=><p key={layerDomId(l.id)}>{layerList([l])} · {panelName(current.layers[i].panelId)}{moved.includes(l)?` → ${panelName(l.panelId)}`:l.locked?' · 已锁定，坐标不变':' · 不变'}</p>)}</details>}
  </>;
}

export function BoxTypeChooser({ selectedTpl=primaryTemplate, current, onConfirm, creating=false, busy=false }) {
  const [tab,setTab]=useState(assortmentOf(selectedTpl)?'simple':'archive');
  const [selected,setSelected]=useState(selectedTpl), [query,setQuery]=useState('');
  const [category,setCategory]=useState('all'), [name,setName]=useState('');
  const [family,setFamily]=useState('all'), [availability,setAvailability]=useState('all');
  const [page,setPage]=useState(0), [mode,setMode]=useState('three');
  const [styleId,setStyleId]=useState(''), [support,setSupport]=useState(current?.sleeveFit?.supportMm || ['','','']);
  const entries=useMemo(()=>filterBoxCatalog(BOX_CATALOG,{tab,category,query,family,availability}),[tab,category,query,family,availability]);
  const entry=entries.find(e=>includes(e,selected)) || entries[0];
  const choice=entry && (includes(entry,selected)?selected:idOf(entry));
  const candidate=entry && (boxCatalogEntryOf(choice)||entry);
  const group=entry?.group;
  const retain=group && group===assortmentOf(current?.tpl);
  const style=group?.styles.find(p=>p.id===styleId) || (retain ? undefined : group?.styles[0]);
  const tpl=candidate?.tplId;
  const selection=useMemo(()=>{
    if (!tpl) return {};
    try {
      const dims=style?.support?support.map(Number):undefined;
      if (current && (tpl!==current.tpl || style)) {
        const change=changeTemplate(current,tpl,style?.id,dims);
        return {box:change.box,change};
      }
      const box=current || initialBox(tpl,style?.id,dims);
      return {box,issue:current?'':fitIssue(tpl,style,box,dims)};
    } catch (error) {
      if (error?.then) throw error;
      return {issue:error.message};
    }
  },[current,tpl,style,support]);
  const {box,issue,change}=selection;
  const proportion=box || style?.box;
  const previewUrl=style && style!==styleOf(tpl) ? `${import.meta.env.BASE_URL}previews/box-styles/${tpl}-${style.id}.png` : candidate?.preview3dUrl;
  function filterTab(value) {
    setTab(value); setFamily('all'); setAvailability('all'); setCategory('all'); setQuery(''); setPage(0); setStyleId('');
  }
  function select(e) { setSelected(idOf(e)); setStyleId(''); }
  return <div className="chooser">
    <div className={tab==='simple'?'featured-filters':undefined}>
    <div className="chooser-tabs" role="group" aria-label="设计起点">{tabs.map(([id,title,desc])=>
      <button key={id} aria-pressed={tab===id} onClick={()=>filterTab(id)}><strong>{title}</strong><span>{desc}</span></button>)}</div>
    <div className="chooser-filters">
      <input aria-label="搜索盒型" placeholder="搜索名称、用途或编号" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);setStyleId('');}} />
      {tab!=='simple' && <select aria-label="制造体系" value={category} onChange={e=>{setCategory(e.target.value);setPage(0);}}>
        <option value="all">全部制造体系</option>{PRODUCT_CLASSES.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}
    </div>
    </div>
    {tab!=='simple' && <details><summary>高级筛选</summary><div className="chooser-filters">
      <select aria-label="结构家族" value={family} onChange={e=>{setFamily(e.target.value);setPage(0);}}><option value="all">全部结构家族</option>{STRUCTURAL_FAMILIES.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select>
      <select aria-label="可用状态" value={availability} onChange={e=>{setAvailability(e.target.value);setPage(0);}}><option value="all">全部可用状态</option><option value="available">软件可创建</option><option value="planned">规划中 · 不可创建</option></select>
    </div></details>}
    <div className="chooser-body"><div className="chooser-list">
      <div className={`preset-grid${tab==='simple'?' featured-grid':''}`}>
        {entries.slice(page*8,page*8+8).map(e=><button key={e.id} className={`preset-card${entry===e?' selected':''}`} aria-pressed={entry===e} onClick={()=>select(e)}>
          <BoxTypePreview tpl={e.tplId} label={e.name} height={group?112:108} mode="three" preview3dUrl={e.preview3dUrl} compact />
          <strong>{e.name}</strong>{e.group && <span>{e.group.uses.join(' · ')}</span>}
        </button>)}
      </div>
      {!entries.length && <p className="notice">没有匹配盒型，请调整筛选{tab==='simple'?'或切换到归档盒型':''}。</p>}
      {entries.length>8 && <div className="pagination">
        <button className="button" disabled={!page} onClick={()=>setPage(p=>p-1)}>上一页</button><span>{page+1} / {Math.ceil(entries.length/8)} · {entries.length} 款</span>
        <button className="button" disabled={(page+1)*8>=entries.length} onClick={()=>setPage(p=>p+1)}>下一页</button>
      </div>}
      {group && <div className="style-choices">
        {entry.variants.length>1 && <div role="group" aria-label="结构款型">{entry.variants.map(v=><button className="button" key={v.tpl} aria-pressed={tpl===v.tpl} onClick={()=>setSelected(v.tpl)}>{v.name}</button>)}</div>}
        {(group.styles.length>1 || retain) && <div role="group" aria-label="尺寸款式">
          {retain && <button className="button" aria-pressed={!style} onClick={()=>setStyleId('')}>保留当前尺寸</button>}
          {group.styles.map(p=><button className="button" key={p.id} aria-pressed={style===p} onClick={()=>setStyleId(p.id)}>{p.name}</button>)}
        </div>}
        {style?.support && <fieldset><legend>支撑物外尺寸 · mm</legend>{['轴向长','宽','高'].map((label,i)=><label key={label}>{label}<input type="number" min="0.1" step="0.1" value={support[i]} onChange={e=>setSupport(support.map((v,k)=>i===k?e.target.value:v))}/></label>)}</fieldset>}
        {group.packing==='wrap' && <p>需有内盒或产品支撑。截面需有正余量，须试滑并核对糊口。</p>}
      </div>}
    </div><aside className="preset-detail">{candidate && <>
      <div className="segmented" role="group" aria-label="盒型预览方式">{[['three','成型'],['two','展开']].map(([id,label])=><button key={id} aria-pressed={mode===id} onClick={()=>setMode(id)}>{label}</button>)}</div>
      <BoxTypePreview tpl={tpl} label={candidate.name} height={176} mode={mode} parameters={box} change={change} preview3dUrl={previewUrl} />
      <h3>{candidate.name}</h3>
      {proportion && <p className="choice-size">{proportion.L} × {proportion.W} × {proportion.H} mm{retain && !style && mode==='three'?' · 成型为参考比例':''}</p>}
      {issue && <p role="alert" className="fit-issue">{issue}</p>}
      {change && <StructureImpact change={change} current={current} />}
      {selectionStatus(tpl)==='candidate' && <p className="fit-issue">候选结构 · 装配待核定</p>}
      <p>{group?.id==='carton' && !group.variants.find(v=>v.tpl===tpl)?.window ? '图文请避开插舌、糊口和折边。' : group?.avoid || candidate.summary}</p>
      <details open={!group}><summary>材料与结构依据</summary>
        <p>{candidate.materialSystems?.map(id=>MATERIAL_SYSTEMS.find(m=>m.id===id)?.name || id).join('、')} · {candidate.useCases?.join('、')}</p>
        <p>{candidate.summary}</p><p>{group?.assembly.join(' → ')}</p>{group && <p>不适用 · {group.exclude}</p>}
        <p className="muted">{candidate.sourceScope || '目录结构参考'}</p><p className="muted">{standardLabelOf(candidate)}</p>
        <p className="muted">{candidate.capabilityLabel} · {RULE_REVIEW_LABELS[candidate.validationSummary?.ruleReview] || '理论核型未运行'} · 未实物打样</p>
      </details>
    </>}</aside></div>
    <div className="chooser-footer">
      {creating && <label>项目名称<input maxLength={60} placeholder={candidate?.name || '新项目'} value={name} onChange={e=>setName(e.target.value)} /></label>}
      <button className="button primary" disabled={busy || !!issue || !box || candidate?.availability!=='available'} onClick={()=>onConfirm(tpl,name.trim() || candidate.name,{box,change})}>
        {busy?'正在创建…':`${creating?'新建':'使用'} · ${candidate?.name || '请选择盒型'}`}
      </button>
    </div>
  </div>;
}
export function BoxTypeChooserDialog({onClose,creating,...props}) {
  return <Dialog title={creating?'从什么盒子开始？':'选择包装结构'} wide onClose={onClose}>
    {!creating && <p className="muted">切换会重新放置未锁定图稿，清除结构线编辑。确认前请检查朝向和避让区，应用后可撤销。</p>}
    <BoxTypeChooser {...props} creating={creating} />
  </Dialog>;
}
