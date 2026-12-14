import React,{useRef,useEffect,useState} from 'react'
import {pickedLayer} from '../render3d/pick.js'
import {BoxPreview} from '../render3d/BoxPreview.jsx'
import {store,useStore} from '../state/store.js'
import {STAGES} from '../render3d/studioSpecs.js'
import {STUDIO_PRESETS,PAPER_PRESETS,FILM_PRESETS,paperPreset,filmPreset} from '../render3d/presets.js'
import {scenePreset,rigToStorePatch} from '../render3d/rig.js'
import {t,finish,typed,layerName} from './common.jsx'
import {changeView,heartbeat} from '../projects/session.js'

const {set}=store
function options(items){
  return items.map(x=><option key={x.id} value={x.id}>{t(x.id.replaceAll('-',' '),x.name)}</option>)
}
export function Materials(){
  const s=useStore()
  const slider=(k,label,min=0,max=1,step=.01)=><label>{label} · {s[k]}<input type="range" min={min} max={max} step={step} value={s[k]} onChange={e=>set({[k]:+e.target.value},k)}/></label>
  const color=(k,label,defaultColor)=><label>{label}<input type="color" value={s[k]||defaultColor} onChange={e=>set({[k]:e.target.value},k)}/></label>
  return <>
    <h3>{t('Surface','纸张与覆膜')}</h3>
    <label>{t('Paper','表面纸张')}<select value={s.paper3d} onChange={e=>{
      const p=paperPreset(e.target.value)
      set({paper3d:p.id,paperTint3d:'',surfaceRoughness:p.roughness,grainStrength:p.grainStrength,grainScale:p.grainMm})
    }}>{options(PAPER_PRESETS)}</select></label>
    {color('paperTint3d',t('Paper tint','纸张底色'),paperPreset(s.paper3d).color)}
    <label>{t('Film','覆膜')}<select value={s.film3d} onChange={e=>{
      const f=filmPreset(e.target.value)
      set({film3d:f.id,filmClearcoat3d:f.clearcoat,filmClearcoatRoughness3d:f.clearcoatRoughness,filmSheen3d:f.sheen,filmRoughnessFactor3d:f.roughnessFactor})
    }}>{options(FILM_PRESETS)}</select></label>
    <p>{t('Surface settings keep the board thickness unchanged.','表面参数不改变结构纸厚。')}</p>
    {slider('surfaceRoughness',t('Roughness','粗糙度'),.12)}
    {slider('grainStrength',t('Grain','纸纹'),0,1.2)}
    {slider('grainScale',t('Grain scale','颗粒尺度'),3,20,.1)}
    <details><summary>{t('Finish appearance','工艺外观')}</summary>
      {color('foilColor3d',t('Foil color','箔色'))}
      {slider('foilRoughness3d',t('Foil roughness','箔面粗糙度'),.04,.65)}
      {slider('iridescence3d',t('Iridescence','镭射强度'))}
      {slider('holoSpan3d',t('Hue span','色彩跨度'))}
      {slider('holoRainbow3d',t('Rainbow base','彩虹底纹'))}
      {color('holoColor3d',t('Holo color','镭射底色'))}
      {slider('uvRoughness3d',t('UV roughness','光油粗糙度'),.02,.7)}
      {slider('glossRoughness3d',t('Gloss roughness','亮面粗糙度'),.02,.5)}
      {slider('embDepth',t('Relief mm','压纹 mm'),.05,1.5)}
      {slider('embSharpness3d',t('Sharpness','锐度'))}
      {slider('embNormalStrength3d',t('Normals','法线强度'),0,3)}
      {slider('embDisplacementStrength3d',t('Displacement','几何位移'),0,2)}
    </details>
  </>
}
const channels={
  art:t('Artwork with finishes','彩稿与工艺'),foil:t('Gold and silver foil','金银箔覆盖'),
  suv:t('Spot UV','局部 UV 覆盖'),gloss:t('Gloss','亮面覆盖'),emb:t('Raised / recessed relief','压纹高度 · 白凸黑凹'),
  holo:t('Holographic foil','镭射覆盖'),checker:t('20 mm grid','20 mm 棋盘格')
}
export function Observation(){
  const s=useStore(),[playing,play]=useState(false)
  useEffect(()=>{
    if(!playing)return
    let raf,start
    const initial=store.get().fold<100?store.get().fold:0
    function step(now){
      start??=now
      const fold=Math.min(100,initial+(now-start)/34)
      set({fold})
      if(fold<100)raf=requestAnimationFrame(step)
      else play(false)
    }
    raf=requestAnimationFrame(step)
    return ()=>cancelAnimationFrame(raf)
  },[playing])
  const layer=s.layers.find(l=>l.id===s.sel)
  return <>
    <h3>{t('Fold','折叠')} · {Math.round(s.fold)}%</h3>
    <input aria-label={t('Fold','折叠')} type="range" value={s.fold} onChange={e=>{play(false);set({fold:+e.target.value})}}/>
    <div className="row tools">
      <button onClick={()=>{play(false);set({fold:0})}}>{t('Flat','展开')}</button>
      <button onClick={()=>play(!playing)}>{playing?t('Pause','暂停'):t('Play','播放')}</button>
      <button onClick={()=>{play(false);set({fold:100})}}>{t('Fold','成型')}</button>
    </div>
    {s.tpl==='drawer'&&<>
      <label>{t('Open drawer','抽拉')} · {s.opening}%<input type="range" value={s.opening} onChange={e=>set({opening:+e.target.value,fold:100})}/></label>
      <div className="row tools">{[0,50,100].map((v,i)=><button key={v} onClick={()=>set({fold:100,opening:v})}>{t(['Close','Half','Open'][i],['闭合','半开','全开'][i])}</button>)}</div>
      <label className="row"><input type="checkbox" checked={!!s.fixedFrame} onChange={()=>set({fixedFrame:!s.fixedFrame})}/>{t('Lock drawer framing','固定抽拉机位')}</label>
    </>}
    <h3>{s.hit?.panelId||layer?.panelId||t('Selection','选区')}</h3>
    {s.hit?.layerIds.map(id=><button key={typed(id)} aria-pressed={s.sel===id} onClick={()=>set({sel:id})}>{finish[s.layers.find(l=>l.id===id)?.finish||'none']}</button>)}
    {layer?<button className="soft full" onClick={()=>{changeView('design');set({drawer:'right'})}}>{t('Edit','编辑')} · {layerName(layer)} ↗</button>:<p>{t('Click the artwork on the box to select a layer.','点击盒身图案选中图层。')}</p>}
    <h3>{t('Studio','观察环境')}</h3>
    <select aria-label={t('Studio','影棚')} value={s.studio3d} onChange={e=>set(rigToStorePatch(scenePreset(e.target.value)))}>{options(STUDIO_PRESETS)}</select>
    <label>{t('Background','背景')}<input type="color" value={s.backgroundColor3d} onChange={e=>set({backgroundColor3d:e.target.value,backgroundMode3d:'color',showEnvironmentBackground:false})}/></label>
    <label>{t('Ground','地面')}<select value={s.stage3d} onChange={e=>set({stage3d:e.target.value})}>{options(STAGES)}</select></label>
    <select aria-label={t('Lens','镜头')} value={s.cameraProjection3d} onChange={e=>set({cameraProjection3d:e.target.value})}><option value="perspective">{t('Perspective','透视')}</option><option value="orthographic">{t('Orthographic','正交')}</option></select>
    <label className="row"><input type="checkbox" checked={s.spin} onChange={()=>set({spin:!s.spin})}/>{t('Turntable','自动旋转')}</label>
    <h3>{t('Preview only','仅影响预览')}</h3>
    <select aria-label={t('Inspection','检查模式')} value={s.check} onChange={e=>set({check:e.target.value})}>{Object.entries(channels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>
    <div className="grid2">{Object.entries({foil:'foil',emb:'emboss',suv:'uv',holo:'holo',gloss:'gloss'}).map(([k,v])=><label className="row" key={k}><input type="checkbox" checked={!!s.fx[k]} onChange={()=>set({fx:{...s.fx,[k]:!s.fx[k]}})}/>{finish[v]}</label>)}</div>
    <p>{t('Studio and preview switches do not change plates or saved artwork.','环境与预览开关不改动工程和分版。')}</p>
  </>
}
export const Model=React.memo(function Model({s}){
  const [failed,fail]=useState(false)
  const engine=useRef(),[mode,setMode]=useState('rotate')
  function face(view){
    if(s.spin)set({spin:false})
    engine.current?.setView(view)
  }
  function onPick(hit){
    set({hit,sel:pickedLayer(s.layers,hit),panel:hit?.panelId})
    heartbeat()
  }
  if(failed)return <div className="fallback"><section>
    <h2>{t('3D needs WebGL 2','三维预览需要 WebGL 2')}</h2>
    <p>{t('Keep working in Artwork. Project download and draft PDFs remain available.','仍可在图稿中编辑，支持备份工程与下载 PDF 草稿。')}</p>
    <button className="primary" onClick={()=>changeView('design')}>{t('Edit artwork','编辑图稿')}</button>
    <button onClick={()=>fail(false)}>{t('Try again','重试')}</button></section></div>
  return <>
    <BoxPreview fixedFrame={s.tpl==='drawer'&&s.fixedFrame} onFailure={()=>fail(true)} engineRef={engine} s={s} m={store.mat()} onPick={onPick} fitFold={true}/>
    <div className="hud top">{['rotate','pan','move','turn'].map((k,i)=><button key={k} aria-pressed={mode===k} onClick={()=>{engine.current?.setMode(k);setMode(k)}}>{t(['Orbit','Pan','Move','Turn'][i],['旋转','平移','移动','转盒'][i])}</button>)}
      <button onClick={()=>face('reset')}>{t('Reset','回正')}</button>
    </div>
    <div className="hud bottom">{['front','side','back','top','iso'].map((k,i)=><button key={k} onClick={()=>face(k)}>{t(['Front','Side','Back','Top','Iso'][i],['正面','侧面','背面','顶面','等轴'][i])}</button>)}
      <button onClick={()=>engine.current?.frame()}>{t('Fit','适配')}</button>
      <button aria-pressed={!!s.focus} onClick={()=>set({focus:!s.focus,drawer:null})}>{s.focus?t('Exit','退出'):t('Review','审稿')}</button>
    </div>
  </>
},(prev,next)=>!next.active)
