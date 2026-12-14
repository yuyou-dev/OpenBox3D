import React,{useState,useLayoutEffect,useRef} from 'react'
import {store,useStore} from '../state/store.js'
import {asset} from '../asset.js'
import {navigate,heartbeat} from '../projects/session.js'
import {TPLS} from '../dieline/templates.js'

const read=key=>{try{return localStorage.getItem('openbox3d:'+key)}catch{return null}}
export const preference=(key,value)=>{
  try{localStorage.setItem('openbox3d:'+key,value)}catch{}
}
export const lang=read('language')||(navigator.language.startsWith('zh')?'zh':'en')
document.documentElement.lang=lang==='zh'?'zh-CN':'en'
document.documentElement.dataset.theme=read('theme')||'light'
export const t=(en,zh)=>lang==='zh'?zh:en
export const types={ste:'Straight tuck',rte:'Reverse tuck',sleeve:'Open sleeve',drawer:'Drawer',lidbase:'Lid & base',cyl:'Cylinder',hex:'Hexagon',mailer:'Mailer'}
export const title=id=>t(types[id],TPLS.find(x=>x.id===id)?.name)
export const finish={none:t('Ink','四色'),foil:t('Gold foil','烫金'),silver:t('Silver foil','烫银'),emboss:t('Emboss','击凸'),uv:t('Spot UV','局部 UV'),gloss:t('Gloss','亮面'),holo:t('Holographic','镭射')}
export const layerName=l=>l?.name||l?.content||l?.kind
export const typed=id=>JSON.stringify(id)
export const dialog=dialog=>store.set({dialog,notice:null})
export const installPrompt=t(
  'Follow docs/agent/README.md in this verified OpenBox3D 1.0.0-rc.1 copy. Install locally, preserve other plugins and projects, verify the connection, and open an editable tea carton.',
  '按这份 OpenBox3D 1.0.0-rc.1 的 docs/agent/zh-CN.md 在本机安装，保留既有工程与其他插件。验证连接，打开一份能继续修改的春涧茶盒。'
)
export const teaPrompt=t('Design an editable 80 × 40 × 120 mm straight tuck box for 春涧 green tea. Use ivory paper, deep green type and fine waves wrapping around the sides. Foil and emboss the title. Show the front and back.','给春涧绿茶做一只 80 × 40 × 120 mm 的直插盒，米白纸、深绿字、细线水波，标题烫金并击凸。给我能继续改的稿子，看看正面和背面。')
export function Brand(){
  return <button className="brand" title={t('Projects','工程首页')} onClick={()=>navigate()}><img src={asset('/mark.svg')} alt=""/><b>OpenBox3D</b></button>
}
export function Mode(){
  const [theme,setTheme]=useState(document.documentElement.dataset.theme)
  return <>
    <button onClick={()=>{
      const mode=theme==='light'?'dark':'light'
      document.documentElement.dataset.theme=mode;preference('theme',mode);setTheme(mode)
    }} aria-label={t('Switch theme','切换主题')}>{theme==='light'?'◐':'◑'}</button>
    <button onClick={()=>{preference('language',t('zh','en'));location.reload()}}>{t('中文','EN')}</button>
  </>
}
export function Modal({name,children}){
  const ref=useRef()
  useLayoutEffect(()=>{
    const el=ref.current, trigger=document.activeElement
    el.showModal()
    return ()=>{el.close();trigger?.focus({preventScroll:true})}
  },[])
  return <dialog ref={ref} aria-label={name} onCancel={()=>dialog(null)} onClick={e=>{if(e.target===ref.current)dialog(null)}}>
    <section><div className="row"><h2>{name}</h2><button className="end" aria-label={t('Close','关闭')} onClick={()=>dialog(null)}>×</button></div>{children}</section>
  </dialog>
}
export function NumberField({label,value,min=-2000,max=2000,onChange,step=.1}){
  const [draft,write]=useState(null)
  function commit(e){
    const text=e.currentTarget.value.trim()
    e.currentTarget.dataset.editing='false'
    write(null)
    if(text && Number.isFinite(+text) && +text!==Number(value.toFixed(4))){
      if(+text<min||+text>max)store.set({notice:t('Allowed range','允许范围')+' '+min+' – '+max})
      else onChange(+text)
    }
    heartbeat()
  }
  return <label>{label}<input type="number" aria-label={label} step={step} min={min} max={max}
    value={draft??Number(value.toFixed(4))} onChange={e=>{
      if(e.target.dataset.editing!=='true'){e.target.dataset.editing='true';heartbeat()}
      write(e.target.value)
    }}
    onKeyDown={e=>{
      if(e.key==='Escape'){
        e.stopPropagation();write(null);e.target.dataset.editing='false';heartbeat()
      }
      if(e.key==='Enter')e.target.blur()
    }} onBlur={e=>{if(e.target.dataset.editing==='true')commit(e)}}/></label>
}
export function Copy({text,label}){
  const [copied,set]=useState(false)
  return <button className="soft" aria-live="polite" onClick={async()=>{try{await navigator.clipboard.writeText(text);set(true)}catch{store.set({notice:t('Select the text to copy it','请选中文字手动复制')})}}}>{copied?t('Copied','已复制'):label||t('Copy prompt','复制需求')}</button>
}
export function Notice(){
  const {notice,loading}=useStore()
  return loading||notice?<div className="notice" role="alert">{loading?t('Opening…','正在打开…'):notice}{!loading&&<button aria-label={t('Dismiss','关闭提示')} onClick={()=>store.set({notice:null})}>×</button>}</div>:null
}
