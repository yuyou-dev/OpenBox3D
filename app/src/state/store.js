import { useSyncExternalStore } from 'react'
import { MATS } from '../dieline/templates.js'
import { DEFAULT_MATERIAL } from '../render3d/materialPresets.js'
import { syncLinks } from '../design/links.js'

const base = {
  view:'home', edit:0, sel:null, fold:100, opening:0, spin:false, check:'art', k:2, tx:0, ty:0,
  show:{bleed:true,safe:true,labels:true,dims:true}, layers:[], seq:1, fitNonce:0
}
const keys = ['original','name','tpl','L','W','H','matId','bleed','glue','ovr','typeOvr','layers','seq','embDir',...Object.keys(DEFAULT_MATERIAL)]
const frame = () => Object.fromEntries(keys.map(k=>[k,state[k]]))
let past=[],future=[],state=base, group
const listeners=new Set()
const emit=patch=>{
  const next={...state,...patch}
  if(patch.layers || next.view!==state.view)next.hit=null
  if(patch.layers && next.sel!=null && !next.layers.some(l=>l.id===next.sel))next.sel=null
  state=next
  listeners.forEach(fn=>fn())
}
function same(a,b){
  if(a===b)return true
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false
  if(Array.isArray(a)&&a.length!==b.length)return false
  const fields=new Set([...Object.keys(a),...Object.keys(b)])
  for(const k of fields)if(!same(a[k],b[k]))return false
  return true
}
const changed=(a,b)=>!keys.every(k=>a[k]===b[k] || same(a[k],b[k]))
export const blocked=(layers,id)=>layers.some(l=>l.locked && (l.id===id || l.sourceId===id))

function restore(from,to){
  if (!from.length) return
  group=null
  to.push(frame())
  const prev=from.pop()
  emit({...prev,sel:prev.layers.some(l=>l.id===state.sel)?state.sel:null,edit:state.edit+1})
}

export const store={
  get:()=>state,
  set(input,gesture){
    const patch=typeof input==='function'?input(state):input
    if(!patch)return
    if(patch.layers){
      patch.layers=syncLinks(patch.layers)
      for(const l of state.layers){
        if(!l.locked)continue
        const next=patch.layers.find(x=>x.id===l.id)
        if(next===l)continue
        if(!next || !same({...l,locked:false},{...next,locked:false}))return emit({notice:'Unlock the layer first · 请先解锁图层'})
      }
    }
    const design=keys.filter(k=>Object.hasOwn(patch,k))
    if(design.length){
      if(!changed(state,{...state,...patch})){
        for(const k of design)delete patch[k]
      }else{
        if(!gesture || gesture!==group){
          past.push(frame())
          if(past.length>60)past.shift()
        }
        group=gesture
        future=[]
        patch.edit=state.edit+1
      }
    }
    if(Object.keys(patch).some(k=>state[k]!==patch[k]))emit(patch)
  },
  end(){group=null},
  undo:()=>restore(past,future),
  redo:()=>restore(future,past),
  histDepth:()=>[past.length,future.length],
  reset(patch={}){
    past=[];future=[];group=null
    state={...base,edit:0,...patch}
    emit({})
  },
  accept(patch){
    past.push(frame());if(past.length>60)past.shift();future=[];group=null
    emit({...patch,meta:patch.original?.meta??state.meta,sel:patch.layers.some(l=>l.id===state.sel)?state.sel:null})
  },
  subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
  mat:()=>MATS.find(m=>m.id===state.matId) || MATS[0]
}
export const useStore=()=>useSyncExternalStore(store.subscribe,store.get)
