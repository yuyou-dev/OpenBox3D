// Optical paper structure, in mm. No tiles, manufacturing displacement or random state.
// Elongated, differently oriented bands approximate a fibre network. Unresolved
// bands fade out; their subpixel scattering belongs to the material roughness.
function hash(x,y,seed) {
  let h=Math.imul(x,374761393)^Math.imul(y,668265263)^seed;
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967295*2-1;
}
const gradients=[[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
function noise(x,y,seed) {
  // Simplex gradient noise avoids the flat grid intersections of value noise,
  // which otherwise show up as a woven/checkered pattern in grazing highlights.
  const skew=(x+y)*.3660254037844386,ix=Math.floor(x+skew),iy=Math.floor(y+skew),unskew=(ix+iy)*.21132486540518713;
  const u=x-ix+unskew,v=y-iy+unskew,jx=u>v?1:0,jy=1-jx;
  const corner=(ox,oy,cx,cy)=>{
    const t=.5-ox*ox-oy*oy;if(t<=0)return 0;
    const g=gradients[Math.min(7,Math.floor((hash(cx,cy,seed)+1)*4))];
    return t*t*t*t*(g[0]*ox+g[1]*oy);
  };
  return 70*(corner(u,v,ix,iy)+corner(u-jx+.21132486540518713,v-jy+.21132486540518713,ix+jx,iy+jy)+corner(u-1+.42264973081037427,v-1+.42264973081037427,ix+1,iy+1));
}
export function paperSurface(kind,scaleMm,pixelsPerMm) {
  const scale=scaleMm/9,open=kind==='open'||kind==='kraft';
  const bands=[
    [.23,.23,.003,.47,13],[.51,.39,.0025,.7,37],
    [.9,.16,open?.0035:.0012,.35,71],
    [.7,.18,open?.0025:.001,kind==='kraft'?.1:1.9,101],
  ].map(([sx,sy,amp,angle,seed])=>({sx:sx*scale,sy:sy*scale,seed,c:Math.cos(angle),s:Math.sin(angle),
    amp:amp*Math.max(0,Math.min(1,(Math.min(sx,sy)*scale*pixelsPerMm-2)/2))}));
  return (x,y)=>{
    let h=0;
    for(const b of bands)if(b.amp)h+=b.amp*noise((x*b.c+y*b.s)/b.sx,(-x*b.s+y*b.c)/b.sy,b.seed);
    return h;
  };
}

// Change only the optical fibre slope, retaining the complete process slope.
// Coverage is applied to slopes (never a masked height, which would invent a rim).
export function substrateNormal(nx,ny,nz,dx,dy,transfer,coverage) {
  const x=nx+dx*(1-transfer)*coverage*nz,y=ny-dy*(1-transfer)*coverage*nz,l=Math.hypot(x,y,nz);
  return [x/l,y/l,nz/l];
}
