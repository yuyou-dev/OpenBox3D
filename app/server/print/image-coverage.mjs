// The same 8-bit coverage drives the saved-image check and the printed spot plate.
export function maskAlpha(data,i,mode) {
  if(mode==='alpha')return data[i+3];
  const lum=(.299*data[i]+.587*data[i+1]+.114*data[i+2])/255;
  return Math.round(data[i+3]*(mode==='inverse-luminance-alpha'?1-lum:lum));
}

// Inverse-transform the circle centre once. Subtract a pixel diagonal so
// resampling and partial pixels at a crop boundary cannot improve the margin.
export function windowClearanceMm(layer,hole,pixels) {
  if(!pixels || !(hole.r>0))return;
  const {data,info:{width,height}}=pixels;
  const [u,v,w,h]=layer.crop||[0,0,1,1];
  const sx=layer.w/(width*w),sy=layer.h/(height*h);
  const a=(layer.rot||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const dx=hole.cx-layer.x-layer.w/2,dy=hole.cy-layer.y-layer.h/2;
  const x0=(u+w/2)*width+(dx*c+dy*s)/sx;
  const y0=(v+h/2)*height+(dy*c-dx*s)/sy;
  const mode=layer.finish && layer.finish!=='none'?layer.maskMode:'alpha';
  let best=Infinity;
  const endX=Math.min(width,Math.ceil((u+w)*width)),endY=Math.min(height,Math.ceil((v+h)*height));
  for(let y=Math.max(0,Math.floor(v*height));y<endY;y++){
    const yy=((y+.5-y0)*sy)**2;
    if(yy>=best)continue;
    for(let x=Math.max(0,Math.floor(u*width));x<endX;x++){
      const i=(y*width+x)*4;
      if(!data[i+3] || !maskAlpha(data,i,mode))continue;
      const d2=((x+.5-x0)*sx)**2+yy;
      if(d2<=hole.r**2)return 0;
      if(d2<best)best=d2;
    }
  }
  return Math.max(0,Math.floor((Math.sqrt(best)-hole.r-Math.hypot(sx,sy))*1000)/1000);
}
