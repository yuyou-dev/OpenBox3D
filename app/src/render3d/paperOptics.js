import {computePaperOptics} from './computePaperOptics.js';
import {drawLayer} from '../design/layers.js';
import {clipPtsOf} from '../design/containers.js';
import {isOrdinaryInk} from '../design/artworkStatus.js';

// Optical slopes only. The signed relief field, displacement and process masks
// are inputs and never modified. Half-float buffers avoid quantising fine fibres.
export function* paperOptics({W,H,S,opticalPixelsPerMm=S,ox,oy,paper,film,grainScale,grainStrength,layers,panels,defaults,enabled,normalFull,legacyRelief,relief,uniformRoughness,colorC,metalC,ccC,roughC,sheenC}, compute=computePaperOptics) {
  const canvas=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c;};
  const weights=canvas(),uvWeights=canvas();
  const g=weights.getContext('2d'),ug=uvWeights.getContext('2d',{willReadFrequently:true});
  for(const ctx of [g,ug]){ctx.save();ctx.translate(-ox*S,-oy*S);}
  let hasFoil = false;
  for(const layer of layers) {
    if (hasFoil && paper.metalBase > 0 && isOrdinaryInk(layer)) {
      g.globalCompositeOperation='destination-out';
      drawLayer(g,layer,S,undefined,clipPtsOf(panels,layer));
      g.globalCompositeOperation='source-over';
      continue;
    }
    const f=layer.finish,p={...defaults,...layer.finishMaterial?.parameters};
    if(!enabled[f])continue;
    if(f==='uv')drawLayer(ug,layer,S,`rgb(${Math.round(p.uvTexture3d*255)},0,0)`,clipPtsOf(panels,layer));
    else if(f==='foil'||f==='silver') {
      hasFoil = true;
      drawLayer(g,layer,S,`rgb(${Math.round(p.foilSubstrate3d*255)},0,255)`,clipPtsOf(panels,layer));
    }
    else if(['holo','flock','sanding','gloss','luminous','thermal'].includes(f)) {
      g.globalCompositeOperation='destination-out';drawLayer(g,layer,S,'#fff',clipPtsOf(panels,layer));g.globalCompositeOperation='source-over';
    }
    if(f==='flock'){ug.globalCompositeOperation='destination-out';drawLayer(ug,layer,S,'#fff',clipPtsOf(panels,layer));ug.globalCompositeOperation='source-over';}
  }
  for(const ctx of [g,ug])ctx.restore();
  const mask=hasFoil?g.getImageData(0,0,W,H).data:null;
  const uv=enabled.uv&&layers.some(l=>l.finish==='uv')?ug.getImageData(0,0,W,H).data:null;
  yield;
  const read=c=>c.getContext('2d').getImageData(0,0,W,H).data;
  // Without paper/film sheen the weight is zero, even under foil and spot UV.
  const hasSheen=paper.sheen>0||defaults.filmSheen3d>0;
  const full=legacyRelief&&!relief?read(normalFull):null;
  const metal=hasSheen?read(metalC):null,coat=hasSheen?read(ccC):null;
  yield;
  const color=hasSheen?read(colorC):null,flock=sheenC?read(sheenC):null,rough=uniformRoughness==null?read(roughC):null;
  const result=compute({W,H,S,opticalPixelsPerMm,ox,oy,paper:{grain:paper.grain,sheen:paper.sheen},film:{id:film.id},
    grainScale,grainStrength,filmSheen:defaults.filmSheen3d,heights:relief?.opticalFullHeights?.slice(),
    mask,uv,full,metal,coat,color,flock,rough,uniformRoughness});
  const finish=({rough,sheen,...optics})=>{
    const write=(target,bytes)=>{
      const ctx=target.getContext('2d');
      if(typeof ImageData!=='undefined')ctx.putImageData(new ImageData(bytes,W,H),0,0);
      else {
        const pixels=ctx.createImageData(W,H);
        pixels.data.set(bytes);ctx.putImageData(pixels,0,0);
      }
    };
    const sheenC=canvas();
    write(sheenC,sheen);write(roughC,rough);
    return {...optics,sheenC};
  };
  return result.then?result.then(finish):finish(result);
}
