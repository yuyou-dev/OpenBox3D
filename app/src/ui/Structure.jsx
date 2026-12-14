import React from 'react'
import {store,useStore} from '../state/store.js'
import {geomOf} from '../dieline/geom.js'
import {reflowLayersToContainers} from '../design/containers.js'
import {MATS} from '../dieline/templates.js'
import {NumberField,t,title,types} from './common.jsx'

export function Dimensions({g}){
  const s=useStore()
  function update(k,v){
    if(s[k]===v)return
    const change={[k]:v,...(k==='tpl'?{ovr:{},typeOvr:{},selSeg:null,panel:null}:{})}
    const next={...s,...change}
    const mat=MATS.find(x=>x.id===next.matId)
    if(k!=='bleed'&&k!=='glue'){
      change.layers=reflowLayersToContainers(s.layers,g,geomOf(next,mat.t))
    }
    store.set({...change,fitNonce:s.fitNonce+1})
  }
  const dim=(k,label,min=20,max=600)=><NumberField label={label} value={s[k]} min={min} max={max} onChange={v=>update(k,v)}/>
  const round=['cyl','hex'].includes(s.tpl)
  const seam=['rte','ste','sleeve'].includes(s.tpl)
  return <>
    <h3>{t('Structure','结构')}</h3>
    <select aria-label={t('Box style','盒型')} value={s.tpl} onChange={e=>update('tpl',e.target.value)}>{Object.keys(types).map(id=><option key={id} value={id}>{title(id)}</option>)}</select>
    <p>{t('Switching templates remaps face layers and resets manual lines. Undo to restore.','换型会重排绑定层并重置手动刀线，可撤销。')}</p>
    <h3>{s.tpl==='sleeve'?t('Insert size','内件尺寸'):t('Inside size','内尺寸')} · mm</h3>
    {s.tpl!=='hex'&&dim('L',s.tpl==='cyl'?t('Diameter','直径'):t('Length','长 L'))}
    {s.tpl!=='cyl'&&dim('W',s.tpl==='hex'?t('Edge','边长'):t('Width','宽 W'))}
    {dim('H',t('Height','高 H'),10)}
    <label>{t('Board','结构基材')}<select value={s.matId} onChange={e=>update('matId',e.target.value)}>{MATS.map(m=><option key={m.id} value={m.id}>{t(m.id,m.name)} · {m.t} mm</option>)}</select></label>
    {dim('bleed',t('Bleed mm','出血 mm'),0,20)}
    {seam?dim('glue',t('Glue flap mm','糊口 mm'),1,Math.min(60,s.tpl==='sleeve'?s.W-1:s.L-1)):(round||s.tpl==='drawer')&&<p>{t('Glue flap','糊口')} · 12 mm</p>}
    <p>{t('Suggested bleed','建议出血')} ≥ {store.mat().bleed} mm</p>
  </>
}
export function Lines({g}){
  const s=useStore()
  const i=s.selSeg,seg=g.segs[i]
  return <>
    <h3>{t('Flat size','刀版展开')} · mm</h3>
    <strong>{(g.sbb[2]-g.sbb[0]).toFixed(2)} × {(g.sbb[3]-g.sbb[1]).toFixed(2)}</strong>
    <p>{g.panels.length} {t('faces','面板')} · {g.cutN} {t('cuts','裁切')} · {g.creaseN} {t('creases','压线')}</p>
    {['bleed','safe','dims','labels'].map((k,i)=><label className="row" key={k}><input type="checkbox" checked={s.show[k]} onChange={()=>store.set({show:{...s.show,[k]:!s.show[k]}})}/>{t(['Bleed','Safe area','Dimensions','Labels'][i],['出血','安全区','尺寸','名称'][i])}</label>)}
    <button aria-pressed={!!s.editMode} onClick={()=>store.set({editMode:!s.editMode})}>{t('Edit cut lines','编辑刀线')}</button>
    {s.editMode&&<>
      <p>{t('Pick a line. Overrides affect line output only, not folding or artwork.','点选线段。手动调整只影响输出线条，折叠与图稿不随之改变。')}</p>
      {seg&&<>
        <strong>{t('Line','线段')} {i+1}</strong>
        <select value={seg.t} onChange={e=>store.set({typeOvr:{...s.typeOvr,[i]:e.target.value}})}><option value="cut">Cut · 切</option><option value="crease">Crease · 压</option></select>
        {seg.pts.map((_,j)=>{
          const node=seg.nodes?seg.nodes.indexOf(seg.pts[j]):j
          const key=i+'-'+node,v=s.ovr[key]||[0,0]
          return <div className="grid2" key={key}>{v.map((d,k)=><NumberField key={k} label={'Δ'+'XY'[k]+' '+(j+1)} value={d} onChange={n=>store.set({ovr:{...s.ovr,[key]:v.map((item,a)=>a===k?n:item)}})}/>)}</div>
        })}
      </>}
      <button onClick={()=>store.set({ovr:{},typeOvr:{},selSeg:null})}>{t('Reset lines','重置刀线')}</button>
    </>}
    <p>{t('Geometry draft. Check gaps, fit and folding with a physical sample.','结构草案。刀距、套合与成型需实物打样。')}</p>
  </>
}
