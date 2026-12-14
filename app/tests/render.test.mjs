import test from 'node:test'
import assert from 'node:assert/strict'
import {getEventListeners} from 'node:events'
import {createCanvas} from '@napi-rs/canvas'
import * as THREE from 'three'
import {Folder, makePieces} from '../src/render3d/fold.js'
import {geomOf} from '../src/dieline/geom.js'
import {normalFromHeight} from '../src/render3d/paper.js'

test('closing a detached preview releases both Control hooks and leaves other previews working',async()=>{
  const {CanvasControls}=await import('../src/render3d/engine.js')
  const doc=new EventTarget()
  const counts=()=>['keydown','keyup'].map(key=>getEventListeners(doc,key).length)
  const open=()=>{
    const canvas=Object.assign(new EventTarget(),{style:{},ownerDocument:doc,getRootNode:()=>doc})
    return new CanvasControls(new THREE.PerspectiveCamera(),canvas)
  }
  const current=open(),previous=open()
  doc.dispatchEvent(Object.assign(new Event('keydown'),{key:'Control'}))
  assert.deepEqual(counts(),[2,2])
  previous.domElement.getRootNode=()=>previous.domElement
  previous.dispose()
  assert.deepEqual(counts(),[1,1])
  doc.dispatchEvent(Object.assign(new Event('keyup'),{key:'Control'}))
  assert.deepEqual(counts(),[1,0])
  current.dispose()
  assert.deepEqual(counts(),[0,0])
})

test('a project releases the renderer hook on the shared physical-lighting table before teardown',async()=>{
  const {BoxEngine}=await import('../src/render3d/engine.js')
  const order=[],lut=new THREE.DataTexture()
  lut.addEventListener('dispose',()=>order.push('table'))
  const faceMat=new THREE.MeshPhysicalMaterial(),coreMat=new THREE.MeshStandardMaterial()
  const renderer={
    properties:{get:mat=>mat===coreMat?{uniforms:{dfgLUT:{value:lut}}}:{}},
    domElement:{},dispose(){order.push('renderer')},forceContextLoss(){order.push('context')}
  }
  const engine=Object.assign(Object.create(BoxEngine.prototype),{renderer,faceMat,coreMat,setStage(){}})
  engine.dispose()
  assert.deepEqual(order,['table','renderer','context'])
})

test('steep relief preserves the positive tangent normal and unit length', () => {
  const source=createCanvas(4,4),g=source.getContext('2d')
  g.fillStyle='#fff'
  g.fillRect(2,0,2,4)
  const restore=globalThis.document
  try {
    globalThis.document={createElement:()=>createCanvas(1,1)}
    const map=normalFromHeight(source,3)
    const rgb=map.getContext('2d').getImageData(1,1,1,1).data.slice(0,3)
    const [x,y,z]=Array.from(rgb,c=>c/127.5-1)
    assert.ok(z>0 && x<0 && Math.abs(Math.hypot(x,y,z)-1)<.01)
  } finally {
    if(restore)globalThis.document=restore
    else delete globalThis.document
  }
})

test('outer sheet follows the real fold from either panel without a white core gap',()=>{
  const t=.45, standard=new THREE.MeshBasicMaterial()
  for(const tpl of ['ste','sleeve','drawer']){
    const box={tpl,L:132,W:82,H:32,glue:14,bleed:3}
    const {sbb}=geomOf(box,t)
    const pieces=makePieces(tpl,132,82,32,t,14)
    const folder=new Folder(THREE,sbb)
    folder._dims={...box,t}
    folder.build(pieces,t,standard,new THREE.MeshBasicMaterial())
    const joints=folder.nodes.filter(n=>n.crease)
    assert.ok(joints.length>=3)
    for (const fold of [0,25,65,100]) {
      folder.applyFold(pieces,fold,0)
      for(const {fg,crease:{mesh}} of joints){
        assert.equal(mesh.visible,fg.rotation.x<0)
        const {position,uv}=mesh.geometry.attributes
        const a=new THREE.Vector3(0,0,t).applyEuler(fg.rotation)
        const expected=new THREE.Vector3(0,0,t)
        assert.ok(a.distanceTo(new THREE.Vector3().fromBufferAttribute(position,0))<1e-5)
        assert.ok(expected.distanceTo(new THREE.Vector3().fromBufferAttribute(position,position.count-2))<1e-5)
        assert.ok(uv.array.every(c=>c>=0 && c<=1))
        assert.equal(mesh.material,standard)
      }
    }
  }
})

test('orthographic review and perspective use the actual workspace aspect and framing',async()=>{
  const {BoxEngine}=await import('../src/render3d/engine.js')
  const model=Object.create(BoxEngine.prototype)
  const target=new THREE.Vector3(10,10,10)
  const camera=new THREE.PerspectiveCamera(35,1.8,1,9000)
  camera.position.set(10,10,310)
  Object.assign(model,{T:THREE,props:{fov:35},el:{clientWidth:900,clientHeight:500},
    controls:{target,update(){}},camera})
  model.switchCamera('orthographic')
  const c=model.camera
  assert.ok(c.isOrthographicCamera)
  assert.ok(Math.abs((c.right-c.left)/(c.top-c.bottom)-1.8)<1e-6)
  assert.ok(Math.abs(c.top-c.bottom-600*Math.tan(35*Math.PI/360))<1e-5)
  model.switchCamera('perspective')
  assert.ok(model.camera.isPerspectiveCamera)
  assert.equal(model.camera.aspect,1.8)
  assert.ok(model.camera.position.distanceTo(camera.position)<1e-5)
})

test('review presets face the box even after a turn, pan or spin',async()=>{
  const {BoxEngine}=await import('../src/render3d/engine.js')
  for(const tpl of ['ste','sleeve','cyl','hex']){
    const model=Object.create(BoxEngine.prototype)
    const boxRoot=new THREE.Group()
    const body=new THREE.Mesh(new THREE.BoxGeometry(80,120,40))
    body.position.set(40,60,20)
    boxRoot.add(body)
    const camera=new THREE.PerspectiveCamera(35,1.5,1,9000)
    const target=new THREE.Vector3()
    Object.assign(model,{T:THREE,boxRoot,camera,el:{clientWidth:900,clientHeight:600},
      props:{tpl,fov:35},controls:{target,update(){camera.lookAt(target)}}})
    model.frame()
    const sign=['cyl','hex'].includes(tpl)?-1:1
    for(const [face,x,z] of [['front',0,sign],['side',sign,0],['back',0,-sign]]){
      model.turnBox(1.95)
      target.x+=26
      model.setView(face)
      assert.ok(boxRoot.rotation.y===0)
      assert.ok(camera.position.clone().sub(target).normalize().distanceTo(new THREE.Vector3(x,0,z))<1e-7)
      assert.ok(body.getWorldPosition(new THREE.Vector3()).distanceTo(target)<1e-6)
    }
  }
})

test('short mailer ears and narrow dust flaps keep clearance and editable node indices',async()=>{
  const {MATS}=await import('../src/dieline/templates.js')
  const mailer=(W,H,t)=>geomOf({tpl:'mailer',L:132,W,H,glue:14,bleed:3},t)
  const ref=mailer(82,32,.45)
  assert.deepEqual(ref.segs[12].pts.slice(2,4),[[-25.6,11],[-25.6,73.35]])
  assert.equal(ref.arcRuns[2].p1[0]-ref.arcRuns[2].p0[0],6)
  for(const {t} of MATS)for(const W of [20,20.2,21,22,82])for(const H of [10,10.5,11,11.5,32]){
    const g=mailer(W,H,t)
    assert.deepEqual(g.segs.map(s=>s.pts.length),ref.segs.map(s=>s.pts.length))
    for(const i of [12,16]){
      const p=g.segs[i].pts
      assert.ok(p[2][1]<p[3][1], 'dust flap tips must not overlap')
    }
    for(const [i,sign] of [[26,1],[33,-1]]){
      const p=g.segs[i].pts
      assert.ok((p[7][0]-p[6][0])*sign>0,'ear radii must fit between the folds')
    }
  }
})

test('camera movement reuses shadows without losing pending scene, turn or fold updates',async()=>{
  const {BoxEngine}=await import('../src/render3d/engine.js')
  const shadowMap={needsUpdate:false}
  const boxRoot=new THREE.Group()
  const model=Object.assign(Object.create(BoxEngine.prototype),{
    T:THREE,ready:true,boxRoot,renderer:{domElement:{dataset:{}},shadowMap},props:{fold:100},
    controls:{target:new THREE.Vector3(),update(){}},camera:new THREE.PerspectiveCamera()
  })
  model.invalidate('camera')
  assert.equal(model._dirty,true)
  assert.equal(shadowMap.needsUpdate,false)
  model.turnBox(.1)
  model.invalidate('camera')
  assert.equal(shadowMap.needsUpdate,true)
  shadowMap.needsUpdate=false
  model.update({...model.props,lightsSpec:'[]'})
  assert.equal(shadowMap.needsUpdate,true)
  shadowMap.needsUpdate=false
  model._fitGoal={boxX:4,boxZ:2,target:new THREE.Vector3(),camera:new THREE.Vector3(0,0,100)}
  model.stepFrame(.016)
  assert.ok(boxRoot.position.x>0)
  assert.equal(shadowMap.needsUpdate,true)
})
