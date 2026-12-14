import { Raycaster } from 'three'
import { containerAt } from '../design/containers.js'
import { drawLayer } from '../design/layers.js'

// Hits follow paint order from the top. A finish leads back to its artwork.
export function pickedLayer(layers,hit){
  const first=layers.find(l=>l.id===hit?.layerIds[0])
  return first?.sourceId??first?.id??null
}

// Use the first physical intersection. Hitting an unprinted face or the core
// must never select an object on the far side of the box.
export function pick(engine,event){
  const {camera,boxRoot,props,folder}=engine
  const bounds=engine.renderer.domElement.getBoundingClientRect()
  const ray=new Raycaster()
  ray.setFromCamera({x:2*(event.clientX-bounds.left)/bounds.width-1,y:1-2*(event.clientY-bounds.top)/bounds.height},camera)
  const [hit]=ray.intersectObject(boxRoot)
  if(!hit?.uv || hit.face.materialIndex!==0)return null
  const [a,b,c,d]=folder.sbb
  const x=a+(c-a)*hit.uv.x,y=b+(d-b)*(1-hit.uv.y)
  const panel=containerAt(props,[x,y])
  if(!panel)return null
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=3
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  const layerIds=[]
  for(const l of [...props.layers].reverse()){
    if(l.visible===false || l.opacity===0 || (l.panelId!=null&&l.panelId!==panel.panelId))continue
    ctx.setTransform(1,0,0,1,1.5-8*x,1.5-8*y)
    ctx.clearRect(x*8-2,y*8-2,5,5)
    drawLayer(ctx,l,8,'#fff')
    if(ctx.getImageData(0,0,3,3).data.some((v,i)=>i%4===3&&v>12))layerIds.push(l.id)
  }
  return {panelId:panel.panelId,x,y,layerIds}
}
