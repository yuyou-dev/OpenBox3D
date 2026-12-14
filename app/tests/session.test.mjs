import test from 'node:test'
import assert from 'node:assert/strict'
import {store} from '../src/state/store.js'
import {blank} from '../src/projects/projects.js'
import {library} from '../src/projects/library.js'
import {start,open,save,locate} from '../src/projects/session.js'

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
