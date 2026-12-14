import {store} from '../state/store.js'
import {pack,decode,viewOf} from './projects.js'
import {api,library} from './library.js'
import {asset} from '../asset.js'
import {buildDelivery,batchZip} from '../export/delivery.js'

export const sessionId=crypto.randomUUID()
const views=['structure','design','three','output']
const routes=['tea','mist','cocoa']
let generation=0,timer,saving,seen=0,seq=0,lastResponse=0,handling,composing=false
const {get,set}=store
export function notify(e){
  const notice=e.message||String(e)
  if(!get().dialog&&notice===get().saveError)return
  set({notice})
}
export function attempt(fn){
  return (...args)=>Promise.resolve().then(()=>fn(...args)).catch(notify)
}
function url(replace=false){
  const {id,example,view}=get()
  const q=new URLSearchParams()
  if(id)q.set('project',id)
  else if(example)q.set('example',example)
  if(view!=='home')q.set('view',view)
  const href=location.pathname+(q.size?'?'+q:'')
  if(location.pathname+location.search!==href)history[replace?'replaceState':'pushState']({},'',href)
}
export function changeView(view){
  set({view,focus:false,drawer:null,editMode:false,dialog:null})
  url(true)
}
export async function save(copy=false){
  clearTimeout(timer)
  if(saving)await saving
  if(saving)return save(copy)
  const s=get()
  if(!s.original||(!s.dirty&&s.id&&!copy))return
  const token=generation
  const doc=pack(s)
  if(copy)doc.meta.name+=' · Copy'
  set({saving:true})
  saving=library.save(doc,copy?null:s.id,s.revision).then(({project,revision})=>{
    if(token!==generation)return
    const same=s.edit===get().edit
    set({id:project.meta.id,meta:project.meta,...(same?{name:project.meta.name}:{}),revision,dirty:!same,saveError:null,example:null,
      ...(copy&&same?{notice:'Copy saved · 副本已保存'}:{})})
    url(true)
  }).catch(e=>{
    if(token===generation)set({saveError:e.message,dirty:true})
    throw e
  }).finally(()=>{
    saving=null
    if(token===generation){set({saving:false});heartbeat()}
  })
  return saving
}

function reset(patch){
  clearTimeout(timer)
  seen=0
  store.reset({...patch,instance:generation})
  heartbeat()
}
async function home(token,replace,notice=null){
  reset({notice})
  url(replace)
  try{
    const list=await library.list()
    if(token===generation)set({list:list.sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)))})
  }catch(e){if(token===generation)notify(e)}
}
export async function open({id,example,project,view,previous=false}={},replace=false){
  if(composingNow())throw Error('Finish the current field first · 请先完成当前输入')
  if(get().dirty||saving)await save()
  if(get().dirty)throw Error('Save or download this revision first · 请先备份当前稿')
  const token=++generation, edit=get().edit
  set({loading:true,notice:null})
  try{
    if(!project&&!example&&!id)return home(token,replace)
    let revision
    if(example){
      if(!routes.includes(example))throw Error('Unknown example · 案例不存在')
      const response=await fetch(asset('/examples/'+example+'.boxproj'))
      if(!response.ok)throw Error('Example unavailable · 无法打开案例')
      project=await response.json()
    }else if(id){
      const entry=await library.get(id,previous)
      project=entry.project
      if(previous)id=null
      else revision=entry.revision
    }
    const decoded=await decode(project)
    if(token!==generation)return
    if(get().edit!==edit || get().dirty || composingNow())
      throw Error('Current edits retained. Try opening again. · 已保留刚才的修改，请重新打开目标工程')
    const actual=views.includes(view)?view:example?'three':'design'
    reset({...decoded,...viewOf(project),id,example,revision,view:actual,
      sel:decoded.layers.find(l=>l.kind==='text'&&l.sourceId==null)?.id??null,dirty:!id&&!example})
    url(replace)
    if(!id&&!example)await save()
  }catch(e){
    if(token!==generation)return
    if(replace&&get().view==='home')return home(token,true,e.message)
    throw e
  }finally{if(token===generation){set({loading:false});heartbeat()}}
}
export const navigate=attempt(open)
export function locate(){
  const q=new URLSearchParams(location.search)
  return open({id:q.get('project'),example:q.get('example'),view:q.get('view')},true)
    .catch(e=>{url(true);notify(e)})
}

export async function deliver(targets,job){
  if(get().exporting)throw Error('Export in progress · 正在导出')
  // Use the saved identity for local archives. Read-only samples and
  // unsaved work can still download drafts if the library is unavailable.
  if(get().dirty&&!job&&!get().saveError)await save()
  const s=get(), token=generation
  if(job && (s.dirty||s.id!==job.projectId||s.revision!==job.revision))throw Error('Stale export')
  const revision=s.dirty?null:s.revision
  set({exporting:true,batch:null})
  try{
    const batch=await buildDelivery(s,store.mat(),{projectId:s.id||s.example,revision,targets})
    const zip=batchZip(batch)
    if(job&&(token!==generation||get().bindingId!==s.bindingId||get().dirty||Date.now()>job.deadline))throw Error('Stale export')
    if(token===generation)set({batch:{...batch,zip}})
    if(s.id&&revision){
      await library.archive(s.id,revision,zip,job?.requestId)
      if(token===generation)set({archiveAt:Date.now()})
    }
  }finally{if(token===generation)set({exporting:false})}
}

const composingNow=()=>composing||globalThis.document?.activeElement?.dataset?.editing==='true'
const canAccept=(s,token)=>generation===token && s.id===get().id && s.revision===get().revision &&
  !get().loading&&!get().dirty&&!get().saving&&!document.hidden&&!composingNow()

export async function disconnect(){
  const token=generation
  await api('agent/sessions/'+sessionId+'/binding',null,'DELETE')
  if(token!==generation)return
  // A reply already in flight can still carry the released binding and a pending edit.
  lastResponse=++seq
  set({bindingId:null,conflict:false})
}

export async function heartbeat(){
  if(!__LOCAL__)return
  const s=get(),token=generation,n=++seq
  const {id,revision,view,sel,saving,lastAppliedPlanId,lastAppliedRevision}=s
  try{
    const result=await api('agent/sessions',{sessionId,seq:n,projectId:id||null,revision:revision||null,
      view,visible:!document.hidden,dirty:Boolean(s.dirty||s.loading||composingNow()),saving:!!saving,
      selectedLayerId:sel,lastAppliedPlanId,lastAppliedRevision})
    if(token!==generation||result.ignored||n<lastResponse)return
    lastResponse=n
    const {bindingId,update,conflict,exportRequest}=result
    set({connected:true,bindingId,conflict,connectionError:null})
    if(handling||!bindingId||!canAccept(s,token))return
    if(exportRequest&&!s.exporting){
      handling=exportRequest.requestId
      try{await deliver(undefined,exportRequest)}
      catch(e){
        notify(e)
        await api('agent/exports/'+exportRequest.requestId+'/fail',{sessionId})
      }finally{handling=null}
    }else if(update&&update.projectId===id&&update.planId!==lastAppliedPlanId){
      handling=update.planId
      try{
        const entry=await library.get(id)
        if(entry.revision!==update.revision)throw Error('Revision mismatch · 请重开工程核对修订')
        const patch=await decode(entry.project)
        if(!canAccept(s,token)||get().bindingId!==bindingId)return
        store.accept({...patch,revision:entry.revision,lastAppliedPlanId:update.planId,
          lastAppliedRevision:entry.revision,change:update.change,conflict:false})
        heartbeat()
      }finally{handling=null}
    }
  }catch(e){
    if(token!==generation||n<lastResponse)return
    lastResponse=n
    set({connected:false,bindingId:null,connectionError:e.message})
  }
}

export function start(){
  store.subscribe(()=>{
    const s=get()
    if(s.edit===seen)return
    seen=s.edit
    set({dirty:true,saveError:null})
    clearTimeout(timer)
    timer=setTimeout(()=>{if(!composing)save().catch(()=>{})},480)
    if(__LOCAL__&&s.id)heartbeat()
  })
  addEventListener('compositionstart',()=>{composing=true;heartbeat()})
  addEventListener('compositionend',()=>{composing=false;if(get().dirty)save().catch(()=>{});heartbeat()})
  addEventListener('beforeunload',e=>{if(get().dirty||get().saving||composingNow()){e.preventDefault();e.returnValue=true}})
  addEventListener('popstate',locate)
  addEventListener('pointerup',store.end)
  addEventListener('focusout',store.end)
  if(__LOCAL__){
    const stream=new EventSource('/api/agent/events?sessionId='+sessionId)
    stream.onmessage=heartbeat
    setInterval(heartbeat,2000)
    document.addEventListener('visibilitychange',heartbeat)
    addEventListener('pagehide',()=>{
      stream.close()
      fetch('/api/agent/sessions/'+sessionId,{method:'DELETE',keepalive:true}).catch(()=>{})
    })
  }
  locate()
}
