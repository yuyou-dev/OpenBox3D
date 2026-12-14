import {createCanvas, loadImage} from '@napi-rs/canvas'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'

const [input,output]=process.argv.slice(2)
if(!input||!output)throw Error('Use the directory with the original workbench captures, then an output directory.')
mkdirSync(output,{recursive:true})
const load=async id=>loadImage(join(input,id+'.png'))
const save=(name,c,q=91)=>writeFileSync(join(output,name+'.webp'),c.toBuffer('image/webp',q))
const canvas=(w,h,color)=>{
  const c=createCanvas(w,h),g=c.getContext('2d')
  g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high'
  g.fillStyle=color;g.fillRect(0,0,w,h)
  return g
}
const font='Helvetica Neue, Arial, sans-serif'
const pine='#135746',ink='#122d25',paper='#fdf8e8'
const mark=await loadImage(resolve('app/public/mark.svg'))
const fill=(g,x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)}
const word=(g,txt,x,y,size,color=pine,weight=650,max=1600)=>{
 g.save();g.font=weight+' '+size+'px '+font;g.fillStyle=color;g.letterSpacing=(-size*.044)+'px';g.fillText(txt,x,y,max);g.restore()
}
const brand=(g,x,y,n)=>{
  g.drawImage(mark,x,y,n,n)
  word(g,'OpenBox3D',x+n*1.16,y+n*.84,n*.86,pine,700)
}
const label=(g,txt,x,y,size,col=ink)=>{
 g.save();g.fillStyle=col;g.font='500 '+size+'px Menlo, monospace';g.letterSpacing=(size*.04)+'px';g.fillText(txt,x,y);g.restore()
}
const sample=img=>{
 const c=createCanvas(1,1),g=c.getContext('2d');g.drawImage(img,0,0)
 return 'rgb('+Array.from(g.getImageData(0,0,1,1).data.slice(0,3)).join(',')+')'
}
const cover=(g,img,x,y,w,h,zoom=1,fx=.5,fy=.5)=>{
 const factor=Math.max(w/img.width,h/img.height)*zoom
 const sw=w/factor,sh=h/factor
 g.drawImage(img,(img.width-sw)*fx,(img.height-sh)*fy,sw,sh,x,y,w,h)
}
const tea=await load('tea'),drawer=await load('mist-half'),sleeve=await load('cocoa')
const background=sample(tea)
const scale=(g,img,x,y,w)=>g.drawImage(img,x,y,w,img.height*w/img.width)

for(const [key,image] of [['tea',tea],['mist',drawer],['cocoa',sleeve]]){
 const g=canvas(1000,850,sample(image))
 cover(g,image,0,0,1000,850)
 save(key,g.canvas,93)
 const row=canvas(1800,484,paper)
 for(const [i,mode] of ['front','side','back','flat'].entries()){
   const img=await load(key+'-'+mode)
   const x=i*450
   fill(row,x,0,448,400,sample(img))
   scale(row,img,x+2,10,444)
   label(row,['01   FRONT','02   SIDE','03   BACK','04   FLAT'][i],x+24,452,23,pine)
 }
 save(key+'-views',row.canvas)
 const shot=await load(key+'-sheet')
 const sheet=canvas(1680,945,background)
 scale(sheet,shot,0,0,1680)
 save(key+'-artwork',sheet.canvas,93)
 const after=await load(key+(key==='tea'?'-rev':'-change'))
 const before=key==='tea'?image:await load(key+'-top')
 const pair=canvas(1512,key==='mist'?790:624,paper)
 for(const [index,picture]of [before,after].entries()){
  const x=index*760
  const zoom=key==='tea'?1.91:1.06
  cover(pair,picture,x,0,752,624,zoom, key==='tea' ? .405 : .5, key==='tea' ? .24 : .50)
  // Enlarge the same subtitle area below each overall view, without changing its type.
  if(key==='mist')pair.drawImage(picture,285,846,388,80,x,634,752,155)
 }
 save(key+'-edit',pair.canvas,94)
}
const position=canvas(1800,470,sample(drawer))
for(let i=0;i<3;i++){
 const panel=await load('drawer-'+i)
 cover(position,panel,i*600,0,598,470)
}
save('drawer',position.canvas)

function clip(g,x,y,w,h,r,fn){g.save();g.beginPath();g.roundRect(x,y,w,h,r);g.clip();fn();g.restore()}
const sheet=await load('tea-sheet')
// Keep the physical sheet's aspect ratio and all flaps. The left crop is
// a 2x workbench capture (1280 x 720 CSS px) with the title selected.
const net=(g,x,y,w)=>g.drawImage(sheet,630,197,1160,1070,x,y,w,w*1070/1160)
{
 const g=canvas(1840,820,background)
 clip(g,830,0,1010,820,0,()=>scale(g,tea,854,-21,1028))
 brand(g,76,47,105)
 const neutral=canvas(1,1,background)
 neutral.drawImage(sheet,560,180,1,1,0,0,1,1)
 const field=sample(neutral.canvas)
 clip(g,86,200,711,493,19,()=>{
  fill(g,86,200,711,493,field)
  net(g,195,213,501)
 })
 label(g,'80 × 40 × 120 mm',91,752,24)
 label(g,'FOIL + EMBOSS',589,752,24)
 fill(g,860,442,114,3,pine)
 g.strokeStyle=pine;g.lineWidth=4;g.beginPath();g.moveTo(953,425);g.lineTo(975,443.5);g.lineTo(953,462);g.stroke()
 save('hero',g.canvas,94)
}
{
 const g=canvas(1840,820,background)
 const field='#143e35'
 fill(g,0,0,908,820,field)
 const reverse=canvas(92,92,'rgba(0,0,0,0)')
 reverse.clearRect(0,0,92,92)
 reverse.drawImage(mark,0,0,90,90)
 reverse.globalCompositeOperation='source-in'
 reverse.fillStyle=paper;reverse.fillRect(0,0,92,92)
 g.drawImage(reverse.canvas,56,36)
 word(g,'OpenBox3D',161,111,78,paper,700)
 fill(g,0,165,908,655,background)
 clip(g,0,165,908,655,0,()=>scale(g,tea,24,123,860))
 fill(g,908,0,932,408,sample(drawer))
 scale(g,drawer,1038,-87,672)
 fill(g,908,408,932,412,sample(sleeve))
 clip(g,908,408,932,412,0,()=>scale(g,sleeve,1079,359,590))
 save('alternate',g.canvas,94)
}
{
 const g=canvas(1280,640,background)
 cover(g,tea,576,0,704,640,1,.5,.5)
 brand(g,96,154,74)
 word(g,'From a brief',97,333,72,ink,600)
 word(g,'to a folded box.',97,410,72,ink,600)
 label(g,'MADE BY SUVA',101,495,20)
 writeFileSync(join(output,'share.png'),g.canvas.toBuffer('image/png'))
}
