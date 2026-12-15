import { lowpassHeights } from '../../vendor/card-relief/1.0.0/lowpass.mjs';
// Box panels retain their verified topology and 240-segment budget. Card's 640
// sample mesh is for one card; multiplying it over a folded box is not suitable.
export const reliefSegments = mm => Math.max(40, Math.min(240, Math.round(mm * 2.2)));
export function displacementField(heights,W,H,S,panels) {
  let pitch=1/2.2;
  for(const panel of panels){
    const xs=panel.pts.map(p=>p[0]),ys=panel.pts.map(p=>p[1]);
    for(const size of [Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)])pitch=Math.max(pitch,size/reliefSegments(size));
  }
  const sigma=Math.min(4,Math.max(.5,pitch*S/2));
  return {values:lowpassHeights(heights,W,H,sigma,sigma),sigmaPx:sigma,meshPitchMm:pitch};
}

// Rectangular tray panels use the final filtered height map. Include both halves
// of a crease and a texel of linear filtering on either side of the UV boundary.
export function reliefPanelIds(panels,{relief,W,H,atlasSbb:[x,y,X,Y]},t) {
  const field=relief.displacementHeights, sx=W/(X-x),sy=H/(Y-y);
  return panels.filter(({pts})=>{
    const us=pts.map(p=>p[0]),vs=pts.map(p=>p[1]);
    const left=Math.max(0,Math.floor((Math.min(...us)-x-2*t)*sx)-1);
    const right=Math.min(W,Math.ceil((Math.max(...us)-x+2*t)*sx)+1);
    const top=Math.max(0,Math.floor((Math.min(...vs)-y-2*t)*sy)-1);
    const bottom=Math.min(H,Math.ceil((Math.max(...vs)-y+2*t)*sy)+1);
    for(let row=top;row<bottom;row++){
      for(let i=row*W+left,end=row*W+right;i<end;i++)if(field[i]!==0)return true;
    }
    return false;
  }).map(p=>p.panelId);
}
