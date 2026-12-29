import { layerDomId } from '../design/identity.js';
import React, { useMemo, useState } from 'react';
import { filterBoxCatalog, heldBoxQuery, heldQueryReason } from '../catalog/filter.js';
import { assortmentOf, fitIssue, primaryTemplate, selectionStatus, styleOf } from '../catalog/assortment.js';
import { SELECTABLE_CATALOG as BOX_CATALOG, PRODUCT_CLASSES, STRUCTURAL_FAMILIES, MATERIAL_SYSTEMS, boxCatalogEntryOf, standardLabelOf } from '../catalog/boxCatalog.js';
import { changeTemplate, initialBox } from '../dieline/templateChange.js';
import { holeConflicts } from '../design/layerFootprint.js';
import { panelName } from '../design/panelSpace.js';
import { layerNameOf } from '../design/layers.js';
import { BoxTypePreview } from './BoxTypePreview.jsx';
import { RULE_REVIEW_LABELS } from '../manufacturing/ruleReview.js';
import { Dialog } from './Dialog.jsx';
import { t, templateLabel, faceLabel } from './language.js';
const isRigid = entry => entry?.productClass==='rigid-set-up-box';
const rigidCount = BOX_CATALOG.filter(isRigid).length;
const tabs = [
  ['simple','精选纸盒','从款式开始'],
  ['rigid','精装礼盒',`${rigidCount} 款 · 灰板裱纸`],
  ['all','全部盒型',`${BOX_CATALOG.length} 款`],
  ['custom','定制盒型','专用结构']
];
const idOf = e=>e.tplId || e.id;
const includes = (e,id)=>idOf(e)===id || e.variants?.some(v=>v.tpl===id);

const featured = {
  carton: ['Tuck boxes', 'Tea · Fragrance · Snacks · Retail', 'Keep artwork clear of tabs, the glue flap, folds and the window. Window film is not included.'],
  sleeve: ['Open sleeve', 'Coffee · Bands · Inner boxes', 'Keep the seam and open edges clear. L runs along the sleeve. W and H are inside dimensions.'],
  slide: ['Drawer box', 'Gifts · Stationery', 'Avoid the seam, tray tabs and sliding surfaces. The drawer slides along L.'],
  cover: ['Lid and base', 'Gifts · Treats · Collectibles', 'Keep fine lines clear of the corners and overlap. The lid and base are cut separately.']
};
const options = {
  直插:'Straight tuck', 反插:'Reverse tuck', 直插圆窗:'Straight tuck · round window', 反插圆窗:'Reverse tuck · round window',
  标准茶盒:'Tea box', 窄高香氛:'Tall fragrance', 近方点心:'Square snack box',
  全包:'Full sleeve', 窄腰封:'Belly band', 横向抽拉:'Wide drawer', 横向礼盒:'Wide gift box'
};
const optionName = option => t(option.name, options[option.name] || option.name);
const cardName = e => e.group && e.name===e.group.name ? t(e.name,featured[e.group.id][0]) : templateLabel(e.name);
const face = id => faceLabel(panelName(id));

// Keep the catalog, template IDs and saved projects independent of display language.
function searchEntry(entry) {
  const group = assortmentOf(entry.tplId);
  if (!group) return entry;
  const variant = group.variants.find(v=>v.tpl===entry.tplId);
  return {...entry, aliases:[...entry.aliases,templateLabel(entry.name),...featured[group.id].slice(0,2),
    optionName(variant),...group.styles.map(optionName)]};
}

export function fitMessage(issue) {
  const messages = {
    '圆孔到板边至少保留 5 mm；请缩小孔径、偏移或孔距，或增大目标板件':'Leave at least 5 mm around the window. Reduce the diameter or offset, or enlarge the panel.',
    '请填写支撑物的三项正数外尺寸':'Enter three positive dimensions for the inner box or product.',
    '截面没有正套合余量，请增大 W 或 H':'The sleeve needs clearance. Its inside width and height must exceed the product dimensions.',
    '腰封轴向长度必须小于支撑物长度':'The band must be shorter than the product.',
    '全包长度小于支撑物长度':'The full sleeve is shorter than the product.',
    '糊口超过粘合面或没有有效粘合长度':'Check the glue flap width and seam length.'
  };
  return t(issue, messages[issue] || `Check the structure before continuing. ${issue}`);
}

function StructureImpact({change,current}) {
  const {layers,g}=change;
  const holes=layers.filter(l=>holeConflicts(l,g).length);
  const moved=layers.filter((l,i)=>l!==current.layers[i]);
  const layerList=items=>items.map(l=>`${layerNameOf(l)} (#${layerDomId(l.id)})`).join(t('、',', '));
  return <>
    <p>{t('阅读方向','Reading direction')} · {g.panels.map(p=>`${face(p.panelId)} ${({top:'↑',left:'←',right:'→',bottom:'↓'})[p.up] || t('待核对','Check')}`).join(' · ')}</p>
    {!!g.holes?.length && <p>{t('开孔','Cutouts')} · {g.holes.map(h=>`${face(h.panelId)} ${h.id}`).join(t('、',', '))}{t('，保留孔边安全距离。','. Keep artwork away from the edges.')}</p>}
    {!!holes.length && <p role="alert" className="fit-issue">{t('外框进入开孔避让区','Bounds overlap a cutout margin')} · {layerList(holes)}{t('，图片透明留空可在保存后预检核对。','. Save and run preflight to check transparent areas.')}</p>}
    {!!layers.length && <details><summary>{t(`${moved.length} 层随结构调整 · 共 ${layers.length} 层`,`Layers adjusted · ${moved.length} of ${layers.length}`)}</summary>{layers.map((l,i)=><p key={layerDomId(l.id)}>{layerList([l])} · {face(current.layers[i].panelId)}{moved.includes(l)?` → ${face(l.panelId)}`:l.locked?t(' · 已锁定，坐标不变',' · Locked in place'):t(' · 不变',' · Unchanged')}</p>)}</details>}
  </>;
}

export function BoxTypeChooser({ selectedTpl=primaryTemplate, current, onConfirm, creating=false, busy=false }) {
  const [tab,setTab]=useState(assortmentOf(selectedTpl)?'simple':rigidCount && isRigid(boxCatalogEntryOf(selectedTpl))?'rigid':'all');
  const [selected,setSelected]=useState(selectedTpl), [query,setQuery]=useState('');
  const [category,setCategory]=useState('all'), [name,setName]=useState('');
  const [family,setFamily]=useState('all'), [availability,setAvailability]=useState('all');
  const [page,setPage]=useState(0), [mode,setMode]=useState('three');
  const [styleId,setStyleId]=useState(''), [support,setSupport]=useState(current?.sleeveFit?.supportMm || ['','','']);
  const language=t('zh','en'), compact=tab==='simple' || tab==='rigid';
  const entries=useMemo(()=>filterBoxCatalog(language==='en' && query.trim() ? BOX_CATALOG.map(searchEntry) : BOX_CATALOG,
    {tab,category,query,family,availability}),[tab,category,query,family,availability,language]);
  const entry=entries.find(e=>includes(e,selected)) || entries[0];
  const choice=entry && (includes(entry,selected)?selected:idOf(entry));
  const candidate=entry && (boxCatalogEntryOf(choice)||entry);
  const title=templateLabel(candidate?.name);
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
    <div className={compact?'featured-filters':undefined}>
    <div className="chooser-tabs" role="group" aria-label={t('设计起点','Choose a starting point')}>{t(tabs,[
      ['simple','Featured','7 designs'], ['rigid','Rigid boxes',`${rigidCount} · Chinese`], ['all','All boxes',`${BOX_CATALOG.length} · Chinese`], ['custom','Specialty','Chinese']
    ]).filter(([id])=>id!=='rigid'||rigidCount).map(([id,title,desc])=>
      <button key={id} aria-pressed={tab===id} onClick={()=>filterTab(id)}><strong>{title}</strong><span>{desc}</span></button>)}</div>
    <div className="chooser-filters">
      <input aria-label={t('搜索盒型','Search boxes')} placeholder={t('搜索名称、用途或编号',tab==='simple'?'Search by name, use or ID':'Search in Chinese or by ID')} value={query} onChange={e=>{setQuery(e.target.value);setPage(0);setStyleId('');}} />
      {!compact && <select aria-label={t('制造体系','Box type')} value={category} onChange={e=>{setCategory(e.target.value);setPage(0);}}>
        <option value="all">{t('全部制造体系','All box types')}</option>{PRODUCT_CLASSES.filter(c=>BOX_CATALOG.some(e=>e.productClass===c.id)).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}
    </div>
    </div>
    {!compact && <details><summary>{t('高级筛选','Advanced filters · Chinese')}</summary><div className="chooser-filters">
      <select aria-label={t('结构家族','Structure family')} value={family} onChange={e=>{setFamily(e.target.value);setPage(0);}}><option value="all">{t('全部结构家族','All families')}</option>{STRUCTURAL_FAMILIES.filter(f=>BOX_CATALOG.some(e=>e.familyId===f.id)).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select>
      <select aria-label={t('可用状态','Availability')} value={availability} onChange={e=>{setAvailability(e.target.value);setPage(0);}}><option value="all">{t('全部可用状态','All statuses')}</option><option value="available">{t('软件可创建','Available')}</option><option value="planned">{t('规划中 · 不可创建','Planned · unavailable')}</option></select>
    </div></details>}
    <div className="chooser-body"><div className="chooser-list">
      <div className={`preset-grid${tab==='simple'?' featured-grid':''}`}>
        {entries.slice(page*8,page*8+8).map(e=><button key={e.id} className={`preset-card${entry===e?' selected':''}`} aria-pressed={entry===e} onClick={()=>select(e)}>
          <BoxTypePreview tpl={e.tplId} label={cardName(e)} height={group?112:108} mode="three" preview3dUrl={e.preview3dUrl} compact />
          <strong>{cardName(e)}</strong>{isRigid(e)&&<span>{t('L1 设计审稿 · 禁止投产','L1 proof only · Do not print')}</span>}{tab==='simple' && <span>{e.group?t(e.group.uses.join(' · '),featured[e.group.id][1]):t(e.useCases.join(' · '),e.tplId)}</span>}
        </button>)}
      </div>
      {!entries.length && <p className="notice">{heldBoxQuery(query)?t(heldQueryReason(query),'This rigid box is unavailable pending review. Existing projects are for review only.'):t(`没有匹配盒型，请换个叫法${compact?'':'或调整筛选'}。`,compact?'No matches. Try a different search.':'No matches. Try a different search or filter.')}</p>}
      {entries.length>8 && <div className="pagination">
        <button className="button" disabled={!page} onClick={()=>setPage(p=>p-1)}>{t('上一页','Previous')}</button><span>{page+1} / {Math.ceil(entries.length/8)} · {entries.length} {t('款','designs')}</span>
        <button className="button" disabled={(page+1)*8>=entries.length} onClick={()=>setPage(p=>p+1)}>{t('下一页','Next')}</button>
      </div>}
      {group && <div className="style-choices">
        {entry.variants.length>1 && <div role="group" aria-label={t('结构款型','Box style')}>{entry.variants.map(v=><button className="button" key={v.tpl} aria-pressed={tpl===v.tpl} onClick={()=>setSelected(v.tpl)}>{optionName(v)}</button>)}</div>}
        {(group.styles.length>1 || retain) && <div role="group" aria-label={t('尺寸款式','Size preset')}>
          {retain && <button className="button" aria-pressed={!style} onClick={()=>setStyleId('')}>{t('保留当前尺寸','Keep current size')}</button>}
          {group.styles.map(p=><button className="button" key={p.id} aria-pressed={style===p} onClick={()=>setStyleId(p.id)}>{optionName(p)}</button>)}
        </div>}
        {style?.support && <fieldset><legend>{t('支撑物外尺寸','Inner box or product dimensions')} · mm</legend>{t(['轴向长','宽','高'],['Length','Width','Height']).map((label,i)=><label key={i}>{label}<input type="number" min="0.1" step="0.1" value={support[i]} onChange={e=>setSupport(support.map((v,k)=>i===k?e.target.value:v))}/></label>)}</fieldset>}
        {group.packing==='wrap' && <p>{t('需有内盒或产品支撑。截面需有正余量，须试滑并核对糊口。','Use an inner box or product for support. Allow clearance, test the fit and check the glue seam.')}</p>}
      </div>}
    </div><aside className="preset-detail">{candidate && <>
      <div className="segmented" role="group" aria-label={t('盒型预览方式','Box preview')}>{[['three',t('成型','Folded')],['two',t('展开','Flat')]].map(([id,label])=><button key={id} aria-pressed={mode===id} onClick={()=>setMode(id)}>{label}</button>)}</div>
      <BoxTypePreview tpl={tpl} label={title} height={176} mode={mode} parameters={box} change={change} preview3dUrl={previewUrl} />
      <h3>{title}</h3>
      {isRigid(candidate)&&<p className="fit-issue">{t('L1 仅供设计与审稿。按部件分别排整张裱纸。未经工厂签样，禁止投产。','L1 proof only. Separate continuous wraps. No factory approval. Do not print.')}</p>}
      {proportion && <p className="choice-size">{proportion.L} × {proportion.W} × {proportion.H} mm{retain && !style && mode==='three'?t(' · 成型为参考比例',' · Approximate proportions'):''}</p>}
      {issue && <p role="alert" className="fit-issue">{fitMessage(issue)}</p>}
      {change && <StructureImpact change={change} current={current} />}
      {selectionStatus(tpl)==='candidate' && <p className="fit-issue">{t('候选结构 · 装配待核定','Candidate structure · assembly unverified')}</p>}
      {!isRigid(candidate)&&<p>{group?.id==='carton' && !group.variants.find(v=>v.tpl===tpl)?.window ? t('图文请避开插舌、糊口和折边。','Keep artwork clear of tabs, the glue flap and folds.') : group ? t(group.avoid,featured[group.id][2]) : candidate.summary}</p>}
      <details open={!group&&!isRigid(candidate)}><summary>{t('材料与结构依据','Materials and structure · Chinese')}</summary>
        <p>{candidate.materialSystems?.map(id=>MATERIAL_SYSTEMS.find(m=>m.id===id)?.name || id).join('、')} · {candidate.useCases?.join('、')}</p>
        <p>{candidate.tplId==='rigid-lid-base'?t('直拼灰板，前后墙先包，左右墙盖住搭口。内贴和内托按需求选用。','Butt-jointed board. Wrap the long walls first. Liners and inserts are optional.'):candidate.summary}</p><p>{group?.assembly.join(' → ')}</p>{group && <p>不适用 · {group.exclude}</p>}
        <p className="muted">{candidate.sourceScope || '目录结构参考'}</p><p className="muted">{standardLabelOf(candidate)}</p>
        <p className="muted">{candidate.capabilityLabel} · {isRigid(candidate)?'仅几何规则':RULE_REVIEW_LABELS[candidate.validationSummary?.ruleReview] || '理论核型未运行'} · 未实物打样</p>
      </details>
    </>}</aside></div>
    <div className="chooser-footer">
      {creating && <label>{t('项目名称','Project name')}<input maxLength={60} placeholder={title || t('新项目','New project')} value={name} onChange={e=>setName(e.target.value)} /></label>}
      <button className="button primary" disabled={busy || !!issue || !box || candidate?.availability!=='available'} onClick={()=>onConfirm(tpl,name.trim() || title,{box,change})}>
        {busy?t('正在创建…','Creating…'):`${creating?t('新建','Create'):t('使用','Apply')} · ${title || t('请选择盒型','Choose a box')}`}
      </button>
    </div>
  </div>;
}
export function BoxTypeChooserDialog({onClose,creating,...props}) {
  return <Dialog title={creating?t('从什么盒子开始？','Choose a box to start'):t('选择包装结构','Choose a box type')} wide onClose={onClose}>
    {!creating && <p className="muted">{t('切换会重新放置未锁定图稿，清除结构线编辑。确认前请检查朝向和避让区，应用后可撤销。','Switching repositions unlocked artwork and clears dieline edits. Check orientation and margins first. You can undo the change.')}</p>}
    <BoxTypeChooser {...props} creating={creating} />
  </Dialog>;
}
