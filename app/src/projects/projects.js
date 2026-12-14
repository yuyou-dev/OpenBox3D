import { rigToStorePatch,scenePreset } from '../render3d/rig.js'
import { materialToStorePatch,DEFAULT_MATERIAL } from '../render3d/materialPresets.js'
import { validateProject } from './validate.js'
import { syncLinks } from '../design/links.js'

const boxDefaults={tpl:'ste',L:80,W:40,H:120,glue:14,bleed:3,matId:'sbs350',ovr:{},typeOvr:{}}
const fx={foil:true,emb:true,holo:true,suv:true,gloss:true}
export function blank(name,box={}){
  return {schema:'box3d-project',version:1,meta:{name},box:{...boxDefaults,...box},design:{layers:[],seq:1},
    appearance:{material:{...DEFAULT_MATERIAL},fx,embDir:'up'},scene:scenePreset('lab-default')}
}
export async function decode(raw){
  const doc=validateProject(raw)
  if(typeof document!=='undefined')await import('./fonts.js')
  const layers=await Promise.all(doc.design.layers.map(async l=>{
    if(l.kind==='image' && l.imgSrc?.startsWith('data:')){
      const img=new Image()
      img.src=l.imgSrc
      try{await img.decode();return {...l,img}}catch{return {...l}}
    }
    if(l.kind==='text' && typeof document!=='undefined'){
      try{await document.fonts.load((l.weight||400)+' 16px "' + (l.font||'Noto Sans SC')+'"',l.content||'')}catch{ /* delivery checks font availability separately */ }
    }
    return l
  }))
  const box={...boxDefaults}
  for(const k in box)box[k]=doc.box[k]??box[k]
  return {...box,name:doc.meta.name||'Untitled',original:doc,layers:syncLinks(layers),
    seq:Math.max(doc.design.seq||1,...layers.filter(l=>Number.isInteger(l.id)).map(l=>l.id+1)),
    ...materialToStorePatch(doc.appearance?.material),embDir:doc.appearance?.embDir||'up'}
}
export const viewOf=doc=>({...rigToStorePatch(doc.scene||scenePreset('lab-default')),fx:{...fx,...doc.appearance?.fx}})
export function pack(s){
  const d=s.original
  const box={...d.box},material={...d.appearance?.material}
  const old=materialToStorePatch(material)
  for(const k in boxDefaults)if(s[k]!== (d.box[k]??boxDefaults[k]))box[k]=s[k]
  const appearance={...d.appearance}
  for(const k in old)if(s[k]!==old[k]){
    material[k]=s[k]
    appearance.material=material
  }
  if(s.embDir!==(d.appearance?.embDir||'up'))appearance.embDir=s.embDir
  const layers=s.layers.map(({img,...l})=>l)
  const design={...d.design,layers}
  if(d.design.seq!=null || layers.length>d.design.layers.length)design.seq=s.seq
  const meta={...d.meta,...s.meta,name:s.name.trim()||'Untitled'}
  if(s.id)meta.id=s.id
  return {...d,meta,box,design,...(Object.keys(appearance).length?{appearance}:{})}
}
export function download(doc){
  const link=document.createElement('a')
  link.download=doc.meta.name.replace(/[\\/:*?"<>|]+/g,'-')+'.boxproj'
  link.href=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
