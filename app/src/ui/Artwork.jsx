import React,{useState} from 'react'
import {store,useStore,blocked} from '../state/store.js'
import {detached} from '../design/links.js'
import {readImageFile,imageLayerAt} from '../design/images.js'
import {bboxOfPts,containerOfLayer,heroContainerOf,outsideFace} from '../design/containers.js'
import {bboxOf} from '../design/layers.js'
import {imageDpi} from '../export/delivery.js'
import {finish,typed,t,layerName,NumberField} from './common.jsx'
import {findLayers} from './layerSearch.js'
import {changeView,heartbeat,notify} from '../projects/session.js'

const {set,get}=store
const patch=(id,fields,gesture)=>set(s=>({layers:s.layers.map(l=>l.id===id?{...l,...fields}:l)}),gesture)
const editable=l=>l.sourceId==null&&!blocked(get().layers,l.id)
export const remove=id=>set(s=>({layers:s.layers.filter(l=>l.id!==id),sel:null}))
const append=layer=>set(s=>({layers:[...s.layers,{...layer,id:s.seq}],sel:s.seq,seq:s.seq+1,drawer:'right'}))
export function duplicate(l){
  const copy=detached(l)
  append({...copy,x:l.x+2,y:l.y+2,locked:false})
}
function add(kind,panel){
  const [x,y,r,b]=bboxOfPts(panel.pts),cx=(x+r)/2,cy=(y+b)/2
  const text=kind==='text'
  const size=Math.min(8,(r-x)/5)
  append({kind,panelId:panel.panelId,rot:panel.up==='left'?-90:0,opacity:1,visible:true,locked:false,
    color:'#135746',finish:'none',...(text?{content:t('Hello','春涧'),font:'Noto Serif SC',weight:700,x:cx,y:cy+size*.345,size}:
    {name:t('Block','色块'),x:cx-10,y:cy-6,w:20,h:12})})
}
export async function addImages(files,point,panel,replace){
  const s=get()
  try{
    const list=await Promise.all(Array.from(files).map(readImageFile))
    if(s.original!==get().original||s.edit!==get().edit)throw Error(t('The design changed. Choose the file again.','设计已变动，请重新选择图片'))
    if(replace!=null)patch(replace,{...list[0],pattern:undefined,crop:undefined})
    else for(const img of list)append(imageLayerAt(get().seq,img,panel,point))
  }catch(e){notify(e)}
}
function ImagePicker({panel,replace}){
  const label=replace!=null?t('Replace image','替换图片'):t('Image','图片')
  return <label className="file">{label}<input aria-label={label} type="file" accept="image/png,image/webp,image/jpeg" onChange={e=>{
    if(!e.target.files.length)return
    const [x,y,r,b]=bboxOfPts(panel.pts)
    addImages(e.target.files,[(x+r)/2,(y+b)/2],panel,replace)
    e.target.value=''
  }}/></label>
}
export function Layers({g}){
  const s=useStore(),[q,search]=useState('')
  const p=g.panels.find(p=>p.panelId===s.panel)||heroContainerOf(g)
  const face=l=>l.panelId||t('Sheet','整版')
  const results=findLayers(s.layers,q).reverse()
  const label=l=>' #'+typed(l.id)+' '+layerName(l)
  return <>
    <h3>{t('Add to','添加到')}</h3>
    <select aria-label={t('Target face','目标面')} value={p.panelId} onChange={e=>set({panel:e.target.value})}>{g.panels.map(x=><option key={x.panelId}>{x.panelId}</option>)}</select>
    <div className="row tools"><button onClick={()=>add('text',p)}>{t('Text','文字')}</button><ImagePicker panel={p}/><button onClick={()=>add('shape',p)}>{t('Shape','色块')}</button></div>
    <h3>{t('Layers','图层')} · {s.layers.length}</h3>
    <input type="search" aria-label={t('Find layer, face or finish','搜索图层、盒面或工艺')} placeholder={t('Layer, face or finish','图层、盒面或工艺')} onChange={e=>search(e.target.value)}/>
    {q.trim()&&!results.length&&<p role="status">{t('No matching layers. Clear the search or try a finish.','没有匹配图层，请清空搜索或换个工艺名。')}</p>}
    {results.map(l=>
      <div className="layer" key={typed(l.id)} data-selected={s.sel===l.id}>
        <button onClick={()=>{set({sel:l.id,panel:l.panelId,drawer:'right',hit:null});heartbeat()}}>
          <b>{l.sourceId!=null?'↳ ':''}{layerName(l)}</b><small>{face(l)} · {finish[l.finish||'none']}</small>
        </button>
        <button title={t('Visibility','显隐')} aria-label={(l.visible===false?t('Show','显示'):t('Hide','隐藏'))+label(l)}
          onClick={()=>patch(l.id,{visible:l.visible===false})}>{l.visible===false?'○':'●'}</button>
        <button title={t('Lock','锁定')} aria-label={(l.locked?t('Unlock','解锁'):t('Lock','锁定'))+label(l)}
          onClick={()=>patch(l.id,{locked:!l.locked})}>{l.locked?'◆':'◇'}</button>
      </div>)}
  </>
}
function align(l,panel,i){
  const [a,b,c,d]=bboxOfPts(panel.pts),[x,y,w,h]=bboxOf(l)
  const k=(i%3)/2
  patch(l.id,i<3?{x:l.x-x+a+(c-a-w)*k}:{y:l.y-y+b+(d-b-h)*k})
}
function ColorField({value,onChange}){
  const [input,write]=useState(null)
  return <div className="row color-value">
    <input type="color" aria-label={t('Color','颜色')} value={value} onChange={e=>onChange(e.target.value)}/>
    <input aria-label={t('Hex color','颜色代码')} value={input??value} maxLength={7} onChange={e=>{
      e.target.dataset.editing='true';write(e.target.value);heartbeat()
    }} onKeyDown={e=>{
      if(e.key==='Escape'){e.stopPropagation();write(null);e.target.dataset.editing='false';heartbeat()}
      if(e.key==='Enter')e.target.blur()
    }} onBlur={e=>{
      if(input==null)return
      e.target.dataset.editing='false';write(null)
      if(/^#?[0-9a-f]{6}$/i.test(input))onChange('#'+input.slice(-6).toLowerCase())
      else notify(t('Enter six hex digits','请输入六位十六进制颜色'))
      heartbeat()
    }}/>
  </div>
}
export function Inspector({g}){
  const s=useStore()
  const l=s.layers.find(l=>l.id===s.sel)
  if(!l)return <p>{t('Select a layer on the sheet or add one on the left.','在画布中选择图层，或从图层栏添加。')}</p>
  const panel=containerOfLayer(g,l)||heroContainerOf(g)
  const links=s.layers.filter(x=>x.sourceId===l.id)
  const update=(key,value,group)=>patch(l.id,{[key]:value},group)
  const field=(k,label,min,max)=> <NumberField label={label} min={min} max={max} value={l[k]??0} onChange={v=>update(k,v)}/>
  const move=dir=>{
    const layers=[...s.layers],n=layers.indexOf(l)
    layers.splice(n,1)
    layers.splice(Math.max(0,n+dir),0,l)
    set({layers})
  }
  function link(type){
    const {name,...art}=l
    append({...art,sourceId:l.id,finish:type,embDir:'up'})
  }
  return <div key={typed(l.id)}>
    <div className="row"><h3>{t('Layer','图层')} {typed(l.id)}</h3><button className="end" onClick={()=>update('locked',!l.locked)}>{l.locked?t('Unlock','解锁'):t('Lock','锁定')}</button></div>
    <strong>{l.panelId||t('Across the sheet','跨面整版')} · {finish[l.finish||'none']}</strong>
    {l.sourceId!=null?<section>
      <p>{t('Linked plate. Edit the original for text and placement.','关联工艺版，文字与位置跟随原稿。')}</p>
      <button className="primary" onClick={()=>set({sel:l.sourceId})}>{t('Edit source','编辑原稿')}</button>
      <button disabled={l.locked} onClick={()=>set({layers:s.layers.map(a=>a===l?detached(l):a)})}>{t('Unlink','解除关联')}</button>
    </section>:<fieldset disabled={!editable(l)}>
      {l.kind==='text'&&<>
        <label>{t('Text content','文字内容')}<input value={l.content||''} onChange={e=>update('content',e.target.value,'content')}/></label>
        <div className="grid2">{field('size',t('Size mm','字号 mm'),.1,300)}
          <label>{t('Weight','字重')}<select value={l.weight||400} onChange={e=>update('weight',+e.target.value)}>{[400,500,600,700].map(w=><option key={w}>{w}</option>)}</select></label></div>
        <select aria-label={t('Font','字体')} value={l.font||'Noto Sans SC'} onChange={e=>update('font',e.target.value)}>{['Noto Serif SC','Noto Sans SC','JetBrains Mono'].map(f=><option key={f}>{f}</option>)}</select>
      </>}
      {l.kind==='image'&&<>
        <p>{l.img?(imageDpi(l)?Math.floor(imageDpi(l))+' dpi':t('Empty area','无有效面积')):t('Missing image. Select the original.','缺少原图，请替换图片。')}</p>
        <ImagePicker panel={panel} replace={l.id}/>
        {l.pattern&&<details><summary>{t('Pattern recipe','图案参数')}</summary><pre>{JSON.stringify(l.pattern,null,1)}</pre></details>}
        <details><summary>{t('Crop','裁切图片')}</summary><div className="grid2">{['X','Y','W','H'].map((k,i)=>{
          const crop=l.crop||[0,0,1,1]
          return <NumberField key={k} label={k+' %'} value={crop[i]*100} min={i<2?0:1} max={100} onChange={v=>{
            const c=crop.slice();c[i]=v/100
            if(i<2)c[i+2]=Math.min(c[i+2],1-c[i])
            if(c[2]>0&&c[3]>0&&c[0]+c[2]<=1&&c[1]+c[3]<=1)update('crop',c)
          }}/>
        })}</div></details>
      </>}
      <label>{t('Layer name','图层名称')}<input value={l.name||''} placeholder={l.content} onChange={e=>update('name',e.target.value,'name')}/></label>
      <div className="grid2">
        {l.kind!=='image'&&<div>{t('Color','颜色')}<ColorField value={l.color||'#182822'} onChange={v=>update('color',v,'color')}/></div>}
        <label>{t('Opacity','不透明度')}<input type="range" min="0" max="1" step=".01" value={l.opacity??1} onChange={e=>update('opacity',+e.target.value,'opacity')}/></label>
      </div>
      <label>{t('Bind to face','绑定面板')}<select value={l.panelId??''} onChange={e=>update('panelId',e.target.value||null)}>
        <option value="">{t('Across the sheet','跨面整版')}</option>{g.panels.map(p=><option key={p.panelId}>{p.panelId}</option>)}
      </select></label>
      <div className="grid2">{field('x','X mm')}{field('y','Y mm')}{l.kind!=='text'&&<>{field('w','W mm',0)}{field('h','H mm',0)}</>}{field('rot',t('Angle °','旋转 °'),-360,360)}</div>
      {outsideFace(l,panel)&&<p className="warn" role="status">{t('Outside this face. Center with ↔ and ↕, or choose Across the sheet.','图层在绑定面外。点 ↔ 和 ↕ 居中，或选择跨面整版。')}</p>}
      <div className="row tools">{['⊢','↔','⊣','⊤','↕','⊥'].map((k,i)=><button key={k} aria-label={t(['Align left','Center horizontally','Align right','Align top','Center vertically','Align bottom'][i],['左对齐','水平居中','右对齐','顶对齐','垂直居中','底对齐'][i])} onClick={()=>align(l,panel,i)}>{k}</button>)}</div>
      <label>{t('Print finish','印刷工艺')}<select value={l.finish||'none'} onChange={e=>update('finish',e.target.value)}>{Object.entries(finish).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <div className="row wrap">{['foil','emboss','uv'].filter(k=>l.finish!==k&&!links.some(u=>u.finish===k)).map(k=><button key={k} onClick={()=>link(k)}>＋ {finish[k]}</button>)}</div>
    </fieldset>}
    {l.finish==='emboss'&&<select disabled={l.locked} value={l.embDir||s.embDir} onChange={e=>update('embDir',e.target.value)}><option value="up">{t('Emboss','击凸')}</option><option value="down">{t('Deboss','击凹')}</option></select>}
    {links.map(x=><div className="row" key={typed(x.id)}><button onClick={()=>set({sel:x.id})}>↳ {finish[x.finish]}</button><button disabled={x.locked} onClick={()=>set({layers:s.layers.filter(a=>a!==x)})}>{t('Remove','移除')+' '+finish[x.finish]}</button></div>)}
    <div className="row wrap"><button disabled={l.locked} onClick={()=>move(1)}>{t('Up','上移')}</button><button disabled={l.locked} onClick={()=>move(-1)}>{t('Down','下移')}</button>
      <button onClick={()=>duplicate(l)}>{t('Duplicate','复制')}</button>
      <button disabled={blocked(s.layers,l.id)} onClick={()=>remove(l.id)}>{links.length?t('Delete with plates','连同关联版删除'):t('Delete','删除')}</button>
    </div>
  </div>
}
export function Hotkeys(e){
  const s=get(),l=s.layers.find(l=>l.id===s.sel)
  if(e.isComposing||s.dialog||s.view==='home'||s.loading)return
  if(e.key==='Escape'){
    if(s.drawer)set({drawer:null})
    else if(s.focus)set({focus:false})
    else set({sel:null,hit:null})
    return
  }
  if(e.target.matches('input,textarea,select,[contenteditable]'))return
  if(e.metaKey||e.ctrlKey){
    const k=e.key.toLowerCase()
    if(k==='z'){e.preventDefault();e.shiftKey?store.redo():store.undo()}
    if(k==='d'&&l){e.preventDefault();duplicate(l)}
  }
  if(s.view!=='design'||!l||blocked(s.layers,l.id))return
  if(['Delete','Backspace'].includes(e.key)&&!e.target.matches('button'))remove(l.id)
  const d=e.shiftKey?5:1
  const key={ArrowLeft:{x:l.x-d},ArrowRight:{x:l.x+d},ArrowUp:{y:l.y-d},ArrowDown:{y:l.y+d}}[e.key]
  if(key&&editable(l)){e.preventDefault();patch(l.id,key)}
}
