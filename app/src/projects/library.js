import {validateProject} from './validate.js'

export async function api(path,body,method=body?'POST':'GET'){
  const binary=body instanceof Blob
  const payload=binary?body:JSON.stringify(body)
  let res,result
  try{
    res=await fetch('/api/'+path,{method,headers:body?{'Content-Type':binary?body.type:'application/json'}:{},
      body:payload,signal:AbortSignal.timeout(15000)})
    result=await res.json()
  }catch(cause){
    const zh=globalThis.document?.documentElement?.lang?.startsWith('zh')
    throw Error(zh?'未收到本机服务的有效回复。请先下载当前稿，再从终端显示的地址重开。':
      'No valid reply from the local service. Download your draft before reopening the URL shown in the terminal.',{cause})
  }
  if(!res.ok)throw Error(result.error||res.statusText)
  return result
}

let opening
function open(){
  if(!opening)opening=new Promise((resolve,reject)=>{
    const key=location.pathname.replace(/index\.html$/,'')
    const req=indexedDB.open('openbox3d:1:'+key,1)
    let blocked=false
    req.onupgradeneeded=()=>{
      for(const k of ['projects','previous','exports'])req.result.createObjectStore(k)
    }
    req.onsuccess=()=>{
      const db=req.result
      if(blocked)return db.close()
      db.onversionchange=()=>{db.close();opening=null}
      resolve(db)
    }
    req.onerror=()=>reject(req.error)
    req.onblocked=()=>{blocked=true;reject(Error('Close other tabs · 请先关闭其他标签页'))}
  }).catch(error=>{opening=null;throw error})
  return opening
}
// Resolve only on commit. A successful put can still be followed by a quota failure.
async function transaction(stores,mode,action){
  const db=await open()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(stores,mode)
    let value
    tx.oncomplete=()=>resolve(value)
    tx.onabort=()=>reject(tx.error||Error('Storage unavailable · 存储失败'))
    action(k=>tx.objectStore(k),v=>{value=v},err=>{tx.abort();reject(err)})
  })
}
function read(table,id){
  return transaction([table],'readonly',(get,done)=>{
    const q=id?get(table).get(id):get(table).getAll()
    q.onsuccess=()=>done(q.result)
  })
}
export const library={
  async list(){
    if(__LOCAL__)return (await api('projects')).projects
    return (await read('projects')).map(({project:p,revision})=>({...p.meta,box:p.box,layers:p.design.layers.length,revision}))
  },
  async get(id,previous=false){
    if(!/^[a-zA-Z0-9_-]+$/.test(id))throw Error('Invalid project ID')
    if(__LOCAL__)return api('projects/'+id+(previous?'/previous':''))
    const entry=await read(previous?'previous':'projects',id)
    if(!entry)throw Error('No saved version · 未找到存档')
    return entry
  },
  async save(project,id,revision){
    validateProject(project)
    if(__LOCAL__)return api('projects'+(id?'/'+id:''),{project,revision},id?'PUT':'POST')
    const key=id||crypto.randomUUID()
    return transaction(['projects','previous'],'readwrite',(get,done,fail)=>{
      const q=get('projects').get(key)
      q.onsuccess=()=>{
        if(id&&(!q.result||q.result.revision!==revision))return fail(Error('Changed in another tab · 其他标签已保存，请另存副本'))
        const old=q.result?.project
        if(old&&old.meta.name===project.meta.name&&['box','appearance','design','scene'].every(k=>JSON.stringify(old[k])===JSON.stringify(project[k]))){
          done(q.result)
          return
        }
        const now=new Date().toISOString()
        const meta={...project.meta,id:key,createdAt:q.result?.project.meta.createdAt||now,updatedAt:now}
        const entry={project:{...project,meta},revision:crypto.randomUUID()}
        if(q.result)get('previous').put(q.result,key)
        get('projects').put(entry,key)
        done(entry)
      }
    })
  },
  async archive(id,revision,zip,requestId){
    const blob=new Blob([zip.bytes],{type:zip.type})
    if(__LOCAL__)return api('exports/'+id+'?'+new URLSearchParams({revision,name:zip.name,...(requestId?{requestId}:{})}),blob)
    const row={revision,name:zip.name,createdAt:new Date().toISOString(),blob}
    return transaction(['exports'],'readwrite',(get,done)=>{
      const q=get('exports').get(id)
      q.onsuccess=()=>{get('exports').put([row,...(q.result||[])].slice(0,5),id);done(row)}
    })
  },
  async archives(id){
    if(__LOCAL__)return (await api('exports/'+id)).exports
    return (await read('exports',id))||[]
  }
}
