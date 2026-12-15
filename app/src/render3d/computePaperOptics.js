import {DataUtils} from 'three';
import {substrateNormal} from '../../vendor/card-optics/1.0.0/paper-surface.mjs';
import {paperFiberSurface,fiberFilteredRoughness} from './paperFiberSurface.js';
import {foilSurface,foilNormal} from '../../vendor/card-observation/1.0.0/foil-surface.mjs';

// DOM-free kernel shared by synchronous inspection/export and the preview worker.
export function computePaperOptics({W,H,S,opticalPixelsPerMm,ox,oy,paper,film,grainScale,grainStrength,
  filmSheen,heights,mask,uv,full,metal,coat,color,flock,rough,uniformRoughness}) {
  if(!rough)rough=new Uint8ClampedArray(W*H*4).fill(255);
  const sampling=paperFiberSurface(paper.grain,grainScale,opticalPixelsPerMm,grainStrength);
  const grain=sampling.height,fibres=new Float32Array(W*H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)fibres[y*W+x]=grain(x/S+ox,y/S+oy)*grainStrength;
  const missingVariance=sampling.diagnostics.unresolvedSlopeVariance;
  const paperRoughness=Uint8ClampedArray.from({length:256},(_,value)=>fiberFilteredRoughness(value/255,missingVariance)*255);
  const output=new Uint16Array(W*H*4),coating=new Uint16Array(W*H*4);
  const sheen=new Uint8ClampedArray(W*H*4);
  const sample=(a,x,y)=>a[Math.max(0,Math.min(H-1,y))*W+Math.max(0,Math.min(W-1,x))];
  const slope=(a,x,y)=>[(sample(a,x+1,y)-sample(a,x-1,y))*S/2,(sample(a,x,y+1)-sample(a,x,y-1))*S/2];
  const filmTransfer=film.id==='none'?1:film.id==='gloss'||film.id==='holo-film'?.08:.2;
  const paperSheen=Math.max(paper.sheen||0,filmSheen||0);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++) {
    const n=y*W+x,i=n*4,[dx,dy]=slope(fibres,x,y);
    let nx,ny,nz;
    if(heights){const [sx,sy]=slope(heights,x,y);nx=-sx;ny=sy;nz=1;}
    else if(full){nx=full[i]/127.5-1;ny=full[i+1]/127.5-1;nz=full[i+2]/127.5-1;}
    else {nx=0;ny=0;nz=1;}
    const length=Math.hypot(nx-dx*nz,ny+dy*nz,nz);
    let normal=[(nx-dx*nz)/length,(ny+dy*nz)/length,nz/length];
    if(uniformRoughness!=null)rough[i]=uniformRoughness;
    const foil=mask?mask[i+2]/255*(mask[i+3]/255):0;
    if(foil){const surface=foilSurface(x/S+ox,y/S+oy,opticalPixelsPerMm);normal=substrateNormal(...normal,dx,dy,mask[i]/255,foil);normal=foilNormal(...normal,surface,foil);const v=rough[i]*(1+.12*surface.variation*foil);rough[i]=rough[i+1]=rough[i+2]=v;}
    // The same substrate transfer attenuates resolved slopes and their missing
    // variance. Do not invent visible fibres when the atlas cannot resolve them.
    const retained=foil?1-foil*(1-mask[i]/255):1;
    rough[i]=rough[i+1]=rough[i+2]=foil?fiberFilteredRoughness(rough[i]/255,missingVariance*retained*retained)*255:paperRoughness[rough[i]];
    const ua=uv?uv[i+3]/255:0,transfer=filmTransfer*(1-ua)+.16*ua;
    const cl=Math.hypot(nx-dx*nz*transfer,ny+dy*nz*transfer,nz);
    let cn=[(nx-dx*nz*transfer)/cl,(ny+dy*nz*transfer)/cl,nz/cl];
    const texture=ua?uv[i]/255*ua:0;
    if(texture)cn=foilNormal(...cn,foilSurface((x/S+ox)*2,(y/S+oy)*2,opticalPixelsPerMm/2),texture);
    for(let k=0;k<3;k++){output[i+k]=DataUtils.toHalfFloat(normal[k]*.5+.5);coating[i+k]=DataUtils.toHalfFloat(cn[k]*.5+.5);}
    output[i+3]=coating[i+3]=DataUtils.toHalfFloat(1);
    if(paperSheen){
      const weight=(1-metal[i+2]/255)*(film.id==='soft'?1:1-coat[i]/255)*paperSheen;
      for(let k=0;k<3;k++)sheen[i+k]=Math.max(color[i+k]*weight,flock?.[i+k]||0);
    }else if(flock){
      for(let k=0;k<3;k++)sheen[i+k]=flock[i+k];
    }
    sheen[i+3]=255;
  }
  return {normalData:output,coatData:coating,rough,sheen,fiberSampling:sampling.diagnostics};
}
