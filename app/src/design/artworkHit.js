import {hasCoverage} from './artworkStatus.js';
import {drawLayer} from './layers.js';

// A five-pixel patch also lets a narrow rule be selected. The actual paint
// path accounts for rotation, glyph outlines, normalized crops and alpha.
export function layersAt({panelId,sheetMm:[x,y]},layers,canvas=document.createElement('canvas')) {
  canvas.width=canvas.height=5;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const hits=[];
  for(let i=layers.length-1;i>=0;i--) {
    const l=layers[i];
    if(!hasCoverage(l) || l.scope!=='sheet' && l.panelId!=null && l.panelId!==panelId) continue;
    ctx.clearRect(0,0,5,5);
    ctx.save();ctx.translate(2.5-x*10,2.5-y*10);
    drawLayer(ctx,{...l,_physicalRaster:true},10,l.finish && l.finish!=='none'?'#fff':undefined);
    ctx.restore();
    if(ctx.getImageData(0,0,5,5).data.some((v,k)=>k%4===3 && v>8)) hits.push(l.id);
  }
  return hits;
}
