import test from 'node:test'
import assert from 'node:assert/strict'
import {store} from '../src/state/store.js'
import {blank,decode,pack} from '../src/projects/projects.js'
import {api,library} from '../src/projects/library.js'
import {start,open,save,locate,heartbeat,disconnect,notify} from '../src/projects/session.js'

test('a late open cannot clear edits made during project loading',async()=>{
  globalThis.__LOCAL__=false
  globalThis.addEventListener=()=>{}
  globalThis.location={pathname:'/OpenBox3D/',search:''}
  globalThis.history={pushState(){},replaceState(){}}
  const a=blank('A'),b=blank('B')
  a.meta.id='a';b.meta.id='b'
  let finish,written
  library.list=async()=>[]
  library.get=id=>id==='a'?{project:a,revision:'1'}:new Promise(resolve=>{finish=()=>resolve({project:b,revision:'2'})})
  library.save=async(project,id)=>{written={id,name:project.meta.name};return {project,revision:'3'}}
  start()
  await open({id:'a'})
  const pending=open({id:'b'})
  store.set({name:'Edited during load'})
  finish()
  await assert.rejects(pending,/retained/)
  assert.equal(store.get().id,'a')
  assert.equal(store.get().dirty,true)
  await save()
  assert.deepEqual(written,{id:'a',name:'Edited during load'})
})

test('broken deep links show the existing library and a late failure cannot replace a working project',async()=>{
  globalThis.__LOCAL__=false
  globalThis.location={pathname:'/OpenBox3D/',search:''}
  globalThis.history={pushState(){},replaceState(){}}
  const list=[{id:'a',updatedAt:'2026-01-01'},{id:'b',updatedAt:'2026-05-01'}]
  library.get=async()=>{throw Error('Missing project')}
  for(const search of ['?example=bad-link','?project=missing']){
    library.list=async()=>[]
    await open()
    library.list=async()=>list.slice()
    location.search=search
    await locate()
    assert.deepEqual(store.get().list?.map(p=>p.id),['b','a'])
    assert.match(store.get().notice,/Unknown example|Missing project/)
  }
  let rejectRequest
  library.get=id=>id==='a'?{project:blank('Kept'),revision:'7'}:new Promise((_,reject)=>{rejectRequest=reject})
  const stale=locate()
  await open({id:'a'})
  rejectRequest(Error('Too late'))
  await stale
  assert.equal(store.get().id,'a')
  assert.ok(!store.get().notice)
  location.search='?example=bad-link'
  await locate()
  assert.equal(store.get().id,'a')
  assert.match(store.get().notice,/Unknown example/)
})

test('an agent revision replaces the last autosave timestamp in the downloaded draft',async()=>{
  const doc=blank('New')
  doc.meta={...doc.meta,id:'a',updatedAt:'2026-11-11T00:00:00Z'}
  store.reset({id:'a',meta:{...doc.meta,updatedAt:'2026-11-10T00:00:00Z'}})
  store.accept(await decode(doc))
  assert.deepEqual(pack(store.get()).meta,doc.meta)
})

test('a late heartbeat cannot rebind a disconnected tab, retry clears the error and conflicts stay specific',async t=>{
  globalThis.__LOCAL__=true
  globalThis.document={hidden:false,documentElement:{lang:'en'}}
  t.after(()=>{delete globalThis.document;globalThis.__LOCAL__=false})
  let resume
  const fetch=t.mock.method(globalThis,'fetch',()=>new Promise(resolve=>{resume=resolve}))
  const delayed=heartbeat()
  fetch.mock.mockImplementation(async()=>{throw new TypeError('Failed to fetch')})
  await heartbeat()
  resume(Response.json({bindingId:'old'}))
  await delayed
  assert.equal(store.get().connected,false)
  assert.equal(store.get().bindingId,null)
  assert.match(store.get().connectionError,/Download your draft/)
  document.documentElement.lang='zh-CN'
  await assert.rejects(api('projects'),/先下载当前稿/)
  fetch.mock.mockImplementation(async()=>Response.json({error:'Revision conflict'},{status:409}))
  await assert.rejects(api('projects'),/^Error: Revision conflict$/)
  fetch.mock.mockImplementation(async()=>Response.json({bindingId:'new'}))
  await heartbeat()
  assert.equal(store.get().bindingId,'new')
  assert.equal(store.get().connectionError,null)
})

test('retry uses the persistent save alert once and still reports an error inside a modal',()=>{
  const error=Error('No reply')
  store.reset({dirty:true,saveError:error.message})
  notify(error)
  assert.ok(!store.get().notice)
  store.set({dialog:'help'})
  notify(error)
  assert.equal(store.get().notice,error.message)
})

test('disconnect invalidates an older heartbeat including its pending edit',async t=>{
  globalThis.__LOCAL__=true
  globalThis.document={hidden:false}
  t.after(()=>{delete globalThis.document;globalThis.__LOCAL__=false})
  store.reset({id:'a',revision:'r1',connected:true,bindingId:'old'})
  let resume
  const read=t.mock.method(library,'get',async()=>{throw Error('unexpected read')})
  const fetch=t.mock.method(globalThis,'fetch',(_url,{method})=>method==='DELETE'
    ? Promise.resolve(Response.json({unbound:true}))
    : new Promise(resolve=>{resume=resolve}))
  const old=heartbeat()
  await disconnect()
  resume(Response.json({bindingId:'old',update:{projectId:'a',revision:'r2',planId:'edit'}}))
  await old
  assert.equal(read.mock.callCount(),0)
  assert.equal(store.get().bindingId,null)
  assert.equal(store.get().revision,'r1')
  fetch.mock.mockImplementation(async()=>Response.json({bindingId:'new'}))
  await heartbeat()
  assert.equal(store.get().bindingId,'new')
})
