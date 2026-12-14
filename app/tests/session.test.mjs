import test from 'node:test'
import assert from 'node:assert/strict'
import {store} from '../src/state/store.js'
import {blank} from '../src/projects/projects.js'
import {library} from '../src/projects/library.js'
import {start,open,save} from '../src/projects/session.js'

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
