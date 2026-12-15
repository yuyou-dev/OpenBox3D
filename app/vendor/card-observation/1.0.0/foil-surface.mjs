// Foil microstructure is an optical normal/roughness treatment, never relief.
// Coordinates and wavelengths are millimetres; fade unresolved bands before sampling.
const BANDS=[[.38,.0012,17],[.91,.0021,53],[2.3,.0018,91]];
function noise(x,y,seed) {
  let h=Math.imul(x,374761393)^Math.imul(y,668265263)^seed;
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967295*2-1;
}
export function foilSurface(x, y, pixelsPerMm) {
  let dx=0,dy=0,variation=0;
  for(const [scale,amplitude,seed] of BANDS) {
    const weight=Math.max(0,Math.min(1,(pixelsPerMm*scale-2)/2));
    const u=x/scale,v=y/scale,ix=Math.floor(u),iy=Math.floor(v),fx=u-ix,fy=v-iy;
    const sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy);
    const a=noise(ix,iy,seed),b=noise(ix+1,iy,seed),c=noise(ix,iy+1,seed),d=noise(ix+1,iy+1,seed);
    dx+=((b-a)*(1-sy)+(d-c)*sy)*6*fx*(1-fx)*amplitude/scale*weight;
    dy+=((c-a)*(1-sx)+(d-b)*sx)*6*fy*(1-fy)*amplitude/scale*weight;
    variation+=((a+(b-a)*sx)*(1-sy)+(c+(d-c)*sx)*sy)*weight/3;
  }
  return {dx,dy,variation};
}

// Blend slopes inside coverage, not heights: mask edges must not become bevels.
export function foilNormal(nx,ny,nz,surface,coverage) {
  const x=nx-surface.dx*coverage*nz,y=ny+surface.dy*coverage*nz;
  const length=Math.hypot(x,y,nz);
  return [x/length,y/length,nz/length];
}
