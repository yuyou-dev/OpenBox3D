import {hasCoverage} from '../../src/design/artworkStatus.js';
import { projectBoxOf } from '../../src/projects/validate.js';
// A millimetre screen on the actual cut, including non-design tabs and inner
// windows. Never invent pixels or count a neighbouring piece as bleed.
import sharp from 'sharp';
import {layoutSVG} from '../../src/layout/model.js';
import {bboxOf} from '../../src/design/layers.js';
import {pointInPolygon} from '../../src/design/containers.js';
import {panelName} from '../../src/design/panelSpace.js';
import {printClipPolygons} from '../../src/export/bleed.js';
import {createPrintImageDecoder} from './image-budget.mjs';

const sampleStepMm=.4, depthStepMm=.2, nearMm=.05, inkThreshold=.05;
const round=x=>Math.round(x*1000)/1000;

async function sampler(layer,clip,decode) {
  const [x,y,w,h]=bboxOf(layer),angle=-(layer.rot||0)*Math.PI/180;
  const cos=Math.cos(angle),sin=Math.sin(angle),crop=layer.crop||[0,0,1,1];
  let pixels;
  if(layer.kind==='image')pixels=await decode(layer.imgSrc);
  else if(layer.kind==='layout'){
    const svg=layoutSVG(layer.layout,layer.id,w,h).replace(/width="[^"]+" height="[^"]+"/,`width="${Math.ceil(w*4)}" height="${Math.ceil(h*4)}"`);
    pixels=await decode(Buffer.from(svg));
  }else pixels=await sharp({create:{width:1,height:1,channels:4,background:layer.color||'#211d18'}}).raw().toBuffer({resolveWithObject:true});
  const {data,info}=pixels;
  return (point,below)=>{
    const dx=point[0]-x-w/2,dy=point[1]-y-h/2;
    const u=.5+(dx*cos-dy*sin)/w,v=.5+(dx*sin+dy*cos)/h;
    if(u<0||u>=1||v<0||v>=1||clip&&!clip.some(poly=>pointInPolygon(point,poly)))return;
    const ix=Math.min(info.width-1,Math.max(0,Math.floor((crop[0]+u*crop[2])*info.width)));
    const iy=Math.min(info.height-1,Math.max(0,Math.floor((crop[1]+v*crop[3])*info.height)));
    const i=(iy*info.width+ix)*4,alpha=data[i+3]/255*(layer.opacity??1);
    if(!alpha)return;
    const ink=1-Math.min(data[i],data[i+1],data[i+2])/255;
    below.ink=ink*alpha+below.ink*(1-alpha);
    if(ink*alpha>inkThreshold || below.layerId==null)below.layerId=layer.id;
  };
}

export async function bleedReport(project,g,directory,{decodeImage=createPrintImageDecoder(directory)}={}){
  const bleed=projectBoxOf(project.box).bleed;
  const stats={sampleStepMm,depthStepMm,inkThreshold,bleedMm:bleed,paperSamples:0,coveredSamples:0,gapSamples:0,sharedSamples:0};
  if(!(bleed>0)||g.displayOnly)return {warnings:[],stats:{...stats,checked:false}};
  const layers=[],clips=new Map(),warnings=[];
  for(const layer of project.design.layers){
    // Text uses the safe-zone rule. A text bounding box is not an ink mask.
    if(!hasCoverage(layer) || layer.finish&&layer.finish!=='none' || layer.kind==='text')continue;
    const key=layer.scope==='sheet'?null:layer.panelId;
    if(!clips.has(key))clips.set(key,printClipPolygons(g,layer,bleed));
    try {layers.push(await sampler(layer,clips.get(key),decodeImage));}
    catch(error){
      if(error.code==='IMAGE_PIXEL_BUDGET')throw error;
      warnings.push({severity:'warning',code:'BLEED_CONTENT_UNVERIFIED',message:'此图层无法完成实际出血筛查',layerId:layer.id,
        panelId:key,repair:'修复素材并在最终 PDF 核对裁边。'});
    }
  }
  stats.checked=!warnings.length;
  const inkAt=p=>{
    const sample={ink:0,layerId:null};
    for(const paint of layers)paint(p,sample);
    return sample.ink>inkThreshold?sample.layerId:null;
  };
  const surfaces=g.fills||g.panels.map(p=>p.pts),holes=g.holes||[],gaps=new Map();
  const holeAt=p=>holes.find(h=>pointInPolygon(p,h.pts));
  const paper=p=>surfaces.some(poly=>pointInPolygon(p,poly))&&!holeAt(p);
  for(const [index,seg] of g.segs.entries()){
    if(seg.t!=='cut')continue;
    for(let i=1;i<seg.pts.length;i++){
      const a=seg.pts[i-1],b=seg.pts[i],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
      const n=Math.ceil(length/sampleStepMm);
      for(let j=0;j<n;j++){
        const t=(j+.5)/n,x=a[0]+dx*t,y=a[1]+dy*t;
        let nx=dy/length,ny=-dx/length;
        const at=d=>[x+nx*d,y+ny*d];
        const plus=paper(at(nearMm)),minus=paper(at(-nearMm));
        if(plus===minus){stats.sharedSamples++;continue;}
        if(plus){nx=-nx;ny=-ny;}
        const inside=at(-nearMm);
        const layerId=inkAt(inside)??inkAt(at(-.25));
        if(layerId==null){stats.paperSamples++;continue;}
        let gapAtMm;
        const end=bleed-nearMm;
        for(let d=nearMm;d<=end+depthStepMm;d+=depthStepMm){
          const outside=at(Math.min(d,end));
          if(paper(outside)){stats.sharedSamples++;break;}
          if(inkAt(outside)==null){gapAtMm=round(Math.min(d,end));break;}
          if(d>=end){stats.coveredSamples++;break;}
        }
        if(gapAtMm==null)continue;
        stats.gapSamples++;
        const holeId=holeAt(at(nearMm))?.id;
        const panelId=g.panels.find(p=>pointInPolygon(inside,p.pts))?.panelId??null;
        const key=JSON.stringify([layerId,panelId,holeId]);
        const location={panelId,at:[round(x),round(y)],segment:index,part:i-1,gapAtMm};
        if(!gaps.has(key))gaps.set(key,{severity:'warning',code:'BLEED_CONTENT_GAP',layerId,panelId,holeId,
          edge:{type:'cut',index,part:i-1,from:a,to:b},count:0,locations:[],
          repair:`将底图沿裁切法线连续外扩至 ${bleed} mm，避免进入邻件或糊口。留纸白时让图文退离裁边并复核。`});
        const gap=gaps.get(key);
        gap.count++;
        if(gap.locations.length<20)gap.locations.push(location);
      }
    }
  }
  for(const gap of gaps.values()){
    const loc=gap.locations[0];
    gap.message=`${panelName(gap.panelId)}${gap.holeId?'孔 '+gap.holeId:'裁边'} ${gap.count} 个采样点出血不连续，首处 (${loc.at.join(', ')}) mm，向外 ${loc.gapAtMm} mm 缺墨`;
    warnings.push(gap);
  }
  return {stats,warnings};
}

export async function bleedCoverage(...args){
  return (await bleedReport(...args)).warnings;
}
