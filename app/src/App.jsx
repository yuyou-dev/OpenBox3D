import React,{Suspense,lazy,useEffect,useMemo,useRef,useState} from 'react'
import {store,useStore} from './state/store.js'
import {Home,Dialogs} from './ui/Home.jsx'
import {Brand,Notice,t,dialog,title,layerName,finish,typed} from './ui/common.jsx'
import {Dimensions,Lines} from './ui/Structure.jsx'
import {Layers,Inspector,Hotkeys,addImages} from './ui/Artwork.jsx'
import {Delivery} from './ui/Delivery.jsx'
import {SheetCanvas} from './ui/SheetCanvas.jsx'
import {geomOf} from './dieline/geom.js'
import {attempt,changeView,navigate,save,heartbeat} from './projects/session.js'
import {download,pack} from './projects/projects.js'

const load=name=>lazy(()=>import('./ui/Preview.jsx').then(m=>({default:m[name]})))
const Model=load('Model'),Materials=load('Materials'),Observation=load('Observation')
const views={
  structure:[t('Structure','结构'),Dimensions,Lines,t('Dimensions','尺寸'),t('Lines','刀线')],
  design:[t('Artwork','图稿'),Layers,Inspector,t('Layers','图层'),t('Edit','编辑')],
  three:['3D',Materials,Observation,t('Surface','纸张'),t('Inspect','观察')],
  output:[t('Export','交付')]
}
const {set}=store
function Panel({side,label,children,open}){
  const ref=useRef()
  useEffect(()=>{
    if(!open||!matchMedia('(max-width: 1050px)').matches)return
    const trigger=document.querySelector('footer [aria-controls="panel-'+side+'"]')
    ref.current.focus({preventScroll:true})
    return ()=>trigger?.focus({preventScroll:true})
  },[open])
  return <aside id={'panel-'+side} className={side+(open?' open':'')} aria-label={label}>
    <button className="mobile close" ref={ref} onClick={()=>set({drawer:null})}>{t('Done','完成')} ×</button>
    {children}
  </aside>
}

function Stage(){
  const s=useStore(),{view,drawer,focus}=s
  const [keep,retain]=useState(false)
  const active=view==='three'
  useEffect(()=>{
    if(active)retain(true)
    else if(keep){
      const timer=setTimeout(()=>retain(false),30000)
      return ()=>clearTimeout(timer)
    }
  },[active,keep])
  const g=useMemo(()=>geomOf(s,store.mat().t),[s.tpl,s.matId,s.L,s.W,s.H,s.glue,s.bleed,s.ovr,s.typeOvr])
  const [,Left,Right,left,right]=views[view]
  return <Suspense fallback={<div className="center">{t('Preparing studio…','正在准备影棚…')}</div>}>
    <div className={'stage'+(focus?' focus':'')} hidden={view==='output'}>
      {Left&&<Panel key={view+'-L'} side="left" label={left} open={drawer==='left'}><Left g={g}/></Panel>}
      <div className="workspace">
        {(active||keep)&&<div className="model" hidden={!active}><Model s={s} active={active}/></div>}
        {['design','structure'].includes(view)&&<SheetCanvas g={g} view={view} onImageDrop={addImages}/>}
        {drawer&&<button className="mobile scrim" aria-label={t('Close panel','收起面板')} onClick={()=>set({drawer:null})}/>}
      </div>
      {Right&&<Panel key={view+'-R'} side="right" label={right} open={drawer==='right'}><Right g={g}/></Panel>}
    </div>
    {view==='output'&&<Delivery/>}
  </Suspense>
}

function Editor(){
  const s=useStore()
  const [undo,redo]=store.histDepth()
  const [,Left,,left,right]=views[s.view]
  const layer=s.layers.find(l=>l.id===s.sel)
  const picked=s.view==='three' && s.hit
  const duplicate=layer&&s.layers.some(l=>l.id!==layer.id&&layerName(l)===layerName(layer))
  const caption=layer&&(duplicate?'#'+typed(layer.id)+' ':'')+layerName(layer)
  const target=layer&&[t('Edit','编辑'),caption,layer.panelId||t('Sheet','整版'),finish[layer.finish||'none']].join(' · ')
  const editPicked=()=>{changeView('design');set({drawer:'right'});heartbeat()}
  const backup=()=>download(pack(s))
  const archive=t('Download project','下载工程')
  const status=s.saveError?t('Not saved','未保存'):s.saving?t('Saving','保存中'):s.dirty?t('Edited','已修改'):
    s.example?t('Sample · edit a copy','示例 · 编辑会创建副本'):
    s.id?(__LOCAL__?t('Saved locally','本机已保存'):t('Saved in browser','浏览器已保存')):''
  return <div className={s.focus?'editor reviewing':'editor'} inert={s.loading?'':undefined} aria-busy={!!s.loading}>
    <header>
      <Brand/>
      <input className="name" maxLength={80} value={s.name} aria-label={t('Project name','工程名')} onChange={e=>set({name:e.target.value},'name')}/>
      <nav>{Object.entries(views).map(([key,[name]])=><button key={key} aria-pressed={s.view===key} onClick={()=>{changeView(key);heartbeat()}}>{name}</button>)}</nav>
      <div className="actions row">
        <button aria-label={t('Undo','撤销')} title={t('Undo','撤销')} disabled={!undo} onClick={store.undo}>↶</button>
        <button aria-label={t('Redo','重做')} title={t('Redo','重做')} disabled={!redo} onClick={store.redo}>↷</button>
        <button className={s.bindingId?'bound':'soft'} onClick={()=>dialog('agent')}>{s.bindingId?'● ':''}Agent</button>
        <button className="primary backup" onClick={backup} title={archive} aria-label={archive}>↓<span> .boxproj</span></button>
        <button aria-label={t('Help','帮助')} onClick={()=>dialog('help')}>?</button>
      </div>
    </header>
    {s.saveError&&<div className="problem" role="alert">{s.saveError} <button onClick={attempt(()=>save())}>{t('Retry','重试')}</button>
      <button onClick={attempt(()=>save(true))}>{t('Save copy','另存副本')}</button><button onClick={backup}>{archive}</button>
      <button onClick={()=>{if(confirm(t('Discard unsaved changes and return home?','放弃未保存的改动并回到首页？'))){store.set({dirty:false});navigate()}}}>{t('Discard','放弃改动')}</button></div>}
    {s.conflict&&!s.saveError&&<div className="problem">{t('Newer revision available. Save a copy or reopen.','有更新版本，请另存副本或重开。')}</div>}
    <Stage/>
    <footer>
      {Left&&<button className="mobile" aria-controls="panel-left" aria-expanded={s.drawer==='left'} onClick={()=>set({drawer:'left'})}>{left}</button>}
      <span className="wide">{title(s.tpl)} · {s.L} × {s.W} × {s.H} mm</span>
      {layer&&<span className="wide selection">{layer.panelId||t('Sheet','整版')} / {caption}</span>}
      <span className="mobile selection" aria-live="polite">
        {layer&&(s.view==='three'||s.view==='design')
          ? <button title={target} aria-label={target} onClick={editPicked}><span>{caption}</span> ↗</button>
          : picked?.panelId}
      </span>
      <span className="spacer"/>
      {s.change&&<button className="edit-summary" onClick={()=>dialog('agent')}>{t('Agent edit','Agent 改稿')}</button>}
      <span className="save-state" title={s.revision}>{status} <span>{s.revision?.slice(0,8)}</span></span>
      <button className="wide" onClick={attempt(()=>save(!!s.id))}>{t('Save copy','另存副本')}</button>
      {s.id&&<button className="wide" onClick={()=>navigate({id:s.id,previous:true})}>{t('Previous as copy','上版副本')}</button>}
      {Left&&<button className="mobile" aria-controls="panel-right" aria-expanded={s.drawer==='right'} onClick={()=>set({drawer:'right'})}>{right}</button>}
    </footer>
  </div>
}
export function App(){
  const s=useStore()
  useEffect(()=>{
    document.addEventListener('keydown',Hotkeys)
    return ()=>document.removeEventListener('keydown',Hotkeys)
  },[])
  useEffect(()=>{document.title=(s.name?s.name+' · ':'')+'OpenBox3D · Made by SUVA'},[s.name])
  return <>{s.view==='home'?<Home/>:<Editor key={s.instance}/>}<Notice/><Dialogs/>{s.loading&&<div className="busy" role="status">{t('Opening…','正在打开…')}</div>}</>
}
