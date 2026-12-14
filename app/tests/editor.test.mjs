import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { store } from '../src/state/store.js'
import { blank, pack, decode, viewOf } from '../src/projects/projects.js'
import { platePlan } from '../src/export/separations.js'
import { geomOf } from '../src/dieline/geom.js'
import { bboxOfPts } from '../src/design/containers.js'
import { MATS } from '../src/dieline/templates.js'

const sample=id=>JSON.parse(readFileSync(new URL('../../examples/'+id+'.boxproj',import.meta.url)))
const {get,set}=store

test('opening, viewing and setting the same value create no history',async()=>{
  const doc=blank('Study')
  const state=await decode(doc)
  store.reset({...state,...viewOf(doc)})
  set({sel:null,view:'three',fold:25,spin:true,opening:10,focus:true,check:'emb',fx:{foil:false}})
  set({layers:[],name:state.name,L:state.L})
  assert.equal(get().edit,0)
  assert.deepEqual(store.histDepth(),[0,0])
  assert.deepEqual(JSON.parse(JSON.stringify(pack(get()))),doc)
})

test('one drag is one undo and linked finishes follow the exact typed source',async()=>{
  const doc=blank('Ink')
  const a={id:7,kind:'text',content:'春涧',finish:'foil',size:6,x:72,y:58}
  doc.design.layers=[a,{...a,id:'7',content:'back',finish:'none'},{...a,id:8,finish:'emboss',sourceId:7}]
  store.reset(await decode(doc))
  const drag={}
  for(const x of [74,76,77])set(s=>({layers:s.layers.map(l=>l.id===7?{...l,x}:l)}),drag)
  assert.deepEqual(get().layers.map(l=>l.x),[77,72,77])
  assert.deepEqual(store.histDepth(),[1,0])
  store.undo()
  assert.deepEqual(get().layers.map(l=>l.x),[72,72,72])
  store.redo()
  set(s=>({layers:s.layers.map(l=>l.id===8?{...l,locked:true}:l)}))
  const saved=get()
  set({layers:get().layers.slice(1)})
  assert.ok(get().notice)
  assert.equal(get().edit,saved.edit)
  assert.deepEqual(get().layers,saved.layers)
  set({layers:saved.layers.map(l=>({...l,locked:false}))})
  set(s=>({layers:s.layers.filter(l=>l.id!==8)}))
  assert.deepEqual(platePlan(get()),[{key:'foil',layerIds:[7]}])
  store.undo()
  assert.equal(platePlan(get()).length,2)
})

test('sample art ends at the target folds and each original remains editable',()=>{
  for(const [name,ids,target] of [['tea',[8,9,10],'back'],['cocoa',[1],'sleeve-bottom']]){
    const {box,design}=sample(name)
    const board=MATS.find(m=>m.id===box.matId)
    const panel=geomOf(box,board.t).panels.find(p=>p.panelId===target)
    const end=bboxOfPts(panel.pts)[0]
    for(const id of ids){
      const art=design.layers.find(l=>l.id===id)
      assert.equal(art.x,0)
      assert.equal(art.w,end)
    }
  }
  const mist=sample('mist')
  assert.equal(platePlan({...mist,layers:mist.design.layers})[0].key,'uv')
  for(const name of ['tea','mist','cocoa']){
    const {design}=sample(name)
    assert.ok(design.layers.some(l=>l.kind==='text'&&!l.locked))
    assert.ok(design.layers.filter(l=>l.kind==='image').every(l=>l.imgSrc.startsWith('data:image/png;base64,')))
  }
})
