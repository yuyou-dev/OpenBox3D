import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { store } from '../src/state/store.js'
import { blank, pack, decode, viewOf } from '../src/projects/projects.js'
import { platePlan } from '../src/export/separations.js'
import { geomOf } from '../src/dieline/geom.js'
import { bboxOfPts, reflowLayersToContainers } from '../src/design/containers.js'
import { MATS } from '../src/dieline/templates.js'
import { findLayers } from '../src/ui/layerSearch.js'

const sample=id=>JSON.parse(readFileSync(new URL('../../examples/'+id+'.boxproj',import.meta.url)))
const {get,set}=store

test('layer search accepts face and finish names in both languages and distinguishes typed IDs',()=>{
  const tea=sample('tea').design.layers
  const ids=(q,layers=tea)=>findLayers(layers,q).map(l=>l.id)
  assert.deepEqual(ids('正面'),[1,2,3,4,5,6,7])
  assert.deepEqual(ids('FRONT 烫金'),[1])
  assert.deepEqual(ids('正面 Gold foil'),[1])
  assert.deepEqual(ids('背面 春涧'),[11])
  assert.deepEqual(ids('跨面'),[8,9,10])
  assert.deepEqual(ids('外套 顶面 局部 UV',sample('mist').design.layers),[12])
  assert.deepEqual(ids('外套 局部UV',sample('mist').design.layers),[12])
  const mixed=[{id:7},{id:'7'},{id:77}]
  assert.deepEqual(ids('#7',mixed),[7])
  assert.deepEqual(ids('#"7"',mixed),['7'])
  assert.equal(findLayers(tea,'').reverse().at(-1),tea[0])
})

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

test('topmost visible hit selects its own artwork, including mixed IDs and linked finishes',async()=>{
  const {pickedLayer}=await import('../src/render3d/pick.js')
  const layers=[{id:7},{id:'7'},{id:9,sourceId:'7'}]
  assert.equal(pickedLayer(layers,{layerIds:['7',7]}),'7')
  assert.equal(pickedLayer(layers,{layerIds:[9,'7',7]}),'7')
  assert.equal(pickedLayer(layers,{layerIds:[7]}),7)
  assert.equal(pickedLayer(layers,null),null)
})

test('sparse v1 edit preserves unknown fields and leaves optional defaults implicit',async()=>{
  const raw={schema:'box3d-project',version:1,meta:{name:'Thin'},
    box:{tpl:'ste',L:80,W:40,H:120},design:{layers:[{kind:'text',id:5,content:'Before',comment:'keep'}]}}
  const state=await decode(raw)
  const after=pack({...state,layers:[{...state.layers[0],content:'After'}]})
  const expected=structuredClone(raw)
  expected.design.layers[0].content='After'
  assert.deepEqual(after,expected)
  assert.deepEqual(pack({...state,paper3d:'ivory'}).appearance.material,{paper3d:'ivory'})
})

test('oversized PNG is rejected at selection time, before decoding or changing a layer',async t=>{
  const {readImageFile}=await import('../src/design/images.js')
  const head=Buffer.alloc(48)
  head.write('89504e470d0a1a0a0000000d49484452',0,'hex')
  head.writeUInt32BE(4001,16)
  head.writeUInt32BE(4000,20)
  globalThis.FileReader=class {
    readAsDataURL(){this.result='data:image/png;base64,'+head.toString('base64');this.onload()}
  }
  t.after(()=>delete globalThis.FileReader)
  await assert.rejects(readImageFile({type:'image/png'}),/16 MP/)
})

test('cap texture coordinates hit their physical dieline vertices, including the hinge ends', async()=>{
  const THREE=await import('three')
  const {Folder,makePieces}=await import('../src/render3d/fold.js')
  const {t}=MATS.find(m=>m.id==='sbs350')
  for(const tpl of ['hex','cyl']){
    const spec={tpl,L:80,W:40,H:120,bleed:3,glue:14}
    const g=geomOf(spec,t)
    const [x,y,r,b]=g.sbb
    const pieces=makePieces(tpl,80,40,120,t,14)
    const folder=new Folder(THREE,g.sbb)
    folder._dims={...spec,t}
    const body=folder.build(pieces,t,new THREE.MeshBasicMaterial(),new THREE.MeshBasicMaterial())
    const caps=g.panels.filter(p=>p.panelId==='tube-top'||p.panelId==='tube-bottom')
    let count=0
    body.traverse(({geometry:geo})=>{
      if(geo?.type!=='ExtrudeGeometry')return
      const {position,uv}=geo.attributes
      const {start,count:n}=geo.groups.find(group=>group.materialIndex===0)
      const ring=caps[count++].pts
      for(let i=start;i<start+n;i++){
        if(Math.abs(position.getZ(i)-t)>1e-5)continue
        const sx=x+uv.getX(i)*(r-x),sy=y+(1-uv.getY(i))*(b-y)
        assert.ok(ring.some(([u,v])=>Math.hypot(u-sx,v-sy)<.001),tpl+' '+[sx,sy])
      }
    })
    assert.equal(count,2)
  }
})

test('placing a normal image at 300 dpi never rounds the size above native resolution',async()=>{
  const {imageLayerAt}=await import('../src/design/images.js')
  const {imageDpi}=await import('../src/export/delivery.js')
  const panel=geomOf(blank('Box').box,.45).panels.find(p=>p.panelId==='front')
  for (const pixels of [32,48,72,128,256,512,720,768,1024]){
    const asset={imgW:pixels,imgH:pixels,img:{naturalWidth:pixels,naturalHeight:pixels}}
    assert.ok(imageDpi(imageLayerAt(1,asset,panel,[80,60]))>=300)
  }
})

test('resizing preserves thin rules and never creates ink from zero or sparse layers',()=>{
  const doc=sample('tea')
  const s=doc.box
  const thin=doc.design.layers.find(l=>l.id===12)
  const tiny={kind:'text',content:'x',panelId:'front',size:.7,x:60,y:40,id:23}
  const empty={...thin,id:24,w:0,h:10,finish:'gloss'}
  const sparse={...tiny,id:25}
  delete sparse.size
  const layers=[{...thin,finish:'foil'},tiny,empty,sparse,{...tiny,id:26,size:0,finish:'silver'}]
  const from=geomOf(s,.45)
  const resized=reflowLayersToContainers(layers,from,geomOf({...s,H:121},.45))
  assert.deepEqual(resized.map(l=>[l.w,l.h,l.size]),layers.map(l=>[l.w,l.h,l.size]))
  assert.deepEqual(resized[3],sparse)
  assert.deepEqual(platePlan({layers:resized}),[{key:'foil',layerIds:[12]}])
  const smaller=reflowLayersToContainers(layers,from,geomOf({...s,H:60},.45))
  assert.ok(smaller[0].h>0 && smaller[0].h<.14 && smaller[1].size<.36)
  assert.equal(smaller[2].w,0)
  assert.equal(smaller[4].size,0)
})

test('paint hits expire on view, artwork and history changes but selecting a finish preserves the stack',()=>{
  const layers=sample('tea').design.layers
  const hit={panelId:'front',layerIds:[2,1]}
  store.reset({view:'three',layers,sel:1,hit})
  set({sel:2})
  assert.equal(get().hit,hit)
  set({sel:1,view:'design'})
  assert.equal(get().hit,null)
  assert.equal(get().sel,1)
  assert.deepEqual(store.histDepth(),[0,0])
  set({view:'three',hit,sel:2})
  set({layers:layers.filter(l=>l.id!==2)})
  assert.equal(get().hit,null)
  assert.equal(get().sel,null)
  set({hit:{...hit,layerIds:[1]},sel:1})
  store.undo()
  assert.equal(get().hit,null)
  set({hit})
  store.redo()
  assert.equal(get().hit,null)
  set({hit:{...hit,layerIds:[1]},sel:1})
  store.accept({layers})
  assert.equal(get().hit,null)
  assert.equal(get().sel,1)
})
