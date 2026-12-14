// The drawing units below are millimetres in the Classic flat sheet.
import {writeFileSync} from 'node:fs'
import {createCanvas} from '@napi-rs/canvas'
import {waveImage} from '../server/pattern.mjs'
import {geomOf} from '../src/dieline/geom.js'
import {bboxOfPts} from '../src/design/containers.js'
import {scenePreset} from '../src/render3d/rig.js'
import {normalizeMaterial} from '../src/render3d/materialPresets.js'
import {validateProject} from '../src/projects/validate.js'

const serif='Noto Serif SC', mono='JetBrains Mono', sans='Noto Sans SC'
function artwork(w,h,paint){
  const imgW=Math.ceil(w*12),imgH=Math.ceil(h*12)
  const c=createCanvas(imgW,imgH),ctx=c.getContext('2d')
  ctx.scale(imgW/w,imgH/h)
  paint(ctx)
  return {imgSrc:c.toDataURL('image/png'),imgW,imgH,pxw:imgW}
}
function edition(id,name,tpl,L,W,H,paperTint3d,backdrop){
  const box={tpl,L,W,H,glue:12,matId:'sbs350',bleed:3,ovr:{},typeOvr:{}}
  const g=geomOf(box,.45),layers=[]
  function add(props){
    const l={id:layers.length+1,visible:true,locked:false,opacity:1,rot:0,finish:'none',...props}
    layers.push(l)
    return l
  }
  function panel(panelId){
    const p=g.panels.find(p=>p.panelId===panelId)
    const [a,b,c,d]=bboxOfPts(p.pts)
    const turn=p.up==='left'
    function center(u,v){
      return turn ? [a+(c-a)*v,b+(d-b)*(1-u)] : [a+(c-a)*u,b+(d-b)*v]
    }
    function text(content,u,v,size,color,font=mono,weight=500,more={}){
      const [x,y]=center(u,v)
      return add({kind:'text',content,panelId,x,y:y+size*.345,size,color,font,weight,rot:turn?-90:0,...more})
    }
    function rect(name,u,v,w,h,color,more={}){
      const [x,y]=center(u,v)
      return add({kind:'shape',name,panelId,x:x-w/2,y:y-h/2,w,h,color,rot:turn?-90:0,...more})
    }
    function image(name,u,v,w,h,paint,more={}){
      return rect(name,u,v,w,h,'#ffffff',{kind:'image',...artwork(w,h,paint),...more})
    }
    return {text,rect,image}
  }
  function save(extra={}){
    const scene=scenePreset('lab-default')
    scene.environment.backgroundColor=backdrop
    if(id==='tea'){
      scene.environment.dome.softboxes.push({w:34,h:12,energy:1.62,tint:'#fff4da',azimuth:114,elevation:-10,distance:46})
    }
    if(id==='mist')scene.shadow.opacity=.21
    const material=normalizeMaterial({paper3d:'ivory-uncoated',surfaceRoughness:.64,grainStrength:.58,paperTint3d,foilColor3d:'#e4b561',foilRoughness3d:.26,...extra})
    const doc={schema:'box3d-project',version:1,meta:{id,name,createdAt:'2026-12-15T00:00:00Z',updatedAt:'2026-12-15T00:00:00Z'},box,design:{layers,seq:layers.length+1},appearance:{material,fx:{foil:true,emb:true,gloss:true,holo:true,suv:true},embDir:'up'},scene}
    validateProject(doc)
    writeFileSync(new URL('../../examples/'+id+'.boxproj',import.meta.url),JSON.stringify(doc,null,2)+'\n')
  }
  return {add,panel,save,g}
}

{
  const {add,panel,save,g}=edition('tea','春涧 · 溪山初醒','ste',80,40,120,'#f5efd9','#e0e3d9')
  const f=panel('front'),b=panel('back'),green='#103d31',clay='#b34223'
  const title=f.text('春涧',.5,.305,19,green,serif,700,{finish:'foil'})
  add({...title,id:2,sourceId:1,finish:'emboss',embDir:'up'})
  f.text('S P R I N G    /    0 1',.5,.092,2.45,green)
  f.text('溪  山  初  醒',.5,.461,3.7,green,serif,600)
  f.rect('朱印',.805,.226,6,7.5,clay)
  f.text('初',.805,.226,4,'#fff4d3',serif,700)
  f.text('GREEN TEA     ·     50 g',.5,.923,2.8,green)
  const w=bboxOfPts(g.panels.find(p=>p.panelId==='back').pts)[0],h=34
  add({kind:'image',name:'溪山 · Mountain',x:0,y:65,w,h,...artwork(w,h,c=>{
    for(let i=0;i<4;i++){
      c.fillStyle=['#d0d5b2','#9bb597','#568975',green][i]
      c.beginPath();c.moveTo(0,h)
      for(let x=0;x<=w;x+=.1){
        const y=10+5*i-5*Math.cos(.098*x+2*i)-2.3*Math.sin(.22*x+.71*i)-1.4*Math.sin(.41*x+i)
        c.lineTo(x,y)
      }
      c.lineTo(w,h);c.fill()
    }
  })})
  add({kind:'image',name:'山岚 · Mist lines',x:0,y:61,w,h:29,...waveImage(w,29,{lines:30,color:green,strokeMm:.105,wavelengthMm:68,amplitudeMm:5,phase:174}),opacity:.7})
  add({kind:'image',name:'水波 · Ripples',x:0,y:86,w,h:18,...waveImage(w,18,{lines:13,color:'#f5efd9',strokeMm:.22,wavelengthMm:66,amplitudeMm:3,phase:15})})
  b.text('春涧',.5,.151,7,green,serif,700)
  b.rect('Rule',.5,.24,53,.27,green)
  b.text('LOOSE LEAF   /   GREEN TEA',.5,.334,2.8,green)
  b.text('山间新绿，静候一盏。',.5,.47,3.65,green,serif,600)
  b.text('3 g   ·   150 ml   ·   80 °C',.5,.62,2.9,green)
  b.rect('Imprint',.5,.773,6,6,clay)
  b.text('山',.5,.773,3.6,'#fff4d3',serif,700)
  b.text('SPRING CREEK',.5,.914,2.6,green)
  panel('side-right').text('雨 前 绿 茶',.5,.34,3.7,green,serif,600)
  panel('side-left').text('CHUN JIAN',.5,.34,3,green)
  panel('top').text('春涧',.5,.5,9,green,serif,700)
  save()
}
{
  const {panel,save,add}=edition('mist','雾庭 · 晨雾香氛','drawer',132,82,32,'#d8d4d2','#d3c8c5')
  const f=panel('sleeve-top'), inside=panel('drawer-bottom'),ink='#393440',light='#f5eddf'
  f.image('Dawn',.73,.498,61,74,c=>{
    const wash=c.createLinearGradient(0,0,54,64)
    for(const [i,color] of [[0,'#ffefe2'],[.45,'#d99874'],[1,'#7f6a86']])wash.addColorStop(i,color)
    c.fillStyle=wash;c.beginPath();c.arc(30,33,28,Math.PI,2*Math.PI);c.lineTo(58,70);c.lineTo(2,70);c.fill()
    c.fillStyle='#eee6db88'
    for(let x=3;x<59;x+=1.6)c.fillRect(x,34,.58,36)
  })
  const wordmark=f.text('MIST',.25,.457,14.8,ink,serif,600)
  f.text('G A R D E N',.25,.61,3.5,ink,sans,500)
  f.text('雾   庭',.25,.148,4.8,ink,serif,600)
  f.text('EAU DE PARFUM',.25,.869,2.6,ink)
  f.text('01',.735,.365,9,light,serif,600)
  panel('sleeve-side-right').text('M I S T     /     01      30 ml',.5,.5,3.4,ink)
  panel('sleeve-bottom').text('Cedar   /   Iris   /   Rain',.5,.5,4.1,ink,serif,600)
  inside.rect('Inner dusk',.5,.5,132,82,'#675970')
  inside.text('AFTER RAIN',.237,.52,5,light,serif,600)
  inside.text('雨 后',.75,.52,6,light,serif,600)
  add({...wordmark,id:12,sourceId:wordmark.id,finish:'uv'})
  save({paper3d:'pearlescent-white',uvRoughness3d:.04})
}
{
  const {add,panel,save,g}=edition('cocoa','折线 · 72% 可可','sleeve',142,76,19,'#f7ce88','#eadbc7')
  const f=panel('sleeve-top'),ink='#36191b',red='#cb341a'
  const span=bboxOfPts(g.panels.find(p=>p.panelId==='sleeve-bottom').pts)[0]
  add({kind:'shape',name:'Flavor · Band',x:0,y:7,w:span,h:55,color:red})
  f.image('Cacao geometry',.757,.5,49,71,c=>{
    for(let i=0;i<3;i++){
      c.fillStyle=[ink,'#faac67','#ffe199'][i]
      c.beginPath();c.moveTo(1,23*i+1);c.lineTo(48,23*i+1);c.arc(25,23*i+1,23,0,Math.PI);c.fill()
      c.globalCompositeOperation='destination-out';c.beginPath();c.arc(25,23*i+1,8,0,Math.PI);c.fill()
      c.globalCompositeOperation='source-over'
    }
  })
  f.text('FOLD',.296,.263,18,ink,sans,700)
  f.text('72%',.22,.652,14,ink,mono,700)
  f.text('DARK',.429,.629,4,ink,mono,700)
  f.text('CACAO',.429,.71,3.5,ink,mono,700)
  f.text('折 线    /    SINGLE ORIGIN',.298,.9,2.8,ink,mono,700)
  panel('sleeve-side-right').text('BAR    03',.273,.5,4,ink)
  panel('sleeve-bottom').text('COCOA  /  80 g',.28,.5,4,ink)
  save({film3d:'matte',filmClearcoat3d:.38,filmRoughnessFactor3d:.92})
}
