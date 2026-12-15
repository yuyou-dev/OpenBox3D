// A homography recovers a visible plane's coordinates, not its unlit reflectance.
export function homographyToQuad(quad) {
  if (!Array.isArray(quad) || quad.length !== 4 || quad.some(p => p.length !== 2 || !p.every(Number.isFinite))) throw Error('需要四个有限像素坐标：左上、右上、右下、左下');
  const turns = quad.map((a,i) => { const b=quad[(i+1)%4],c=quad[(i+2)%4]; return (b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]); });
  if (!turns.every(v=>v>1e-6)) throw Error('四点必须按图像顺时针组成非退化凸四边形');
  const rows=[];
  for (const [i,[u,v]] of [[0,[0,0]],[1,[1,0]],[2,[1,1]],[3,[0,1]]]) {
    const [x,y]=quad[i];rows.push([u,v,1,0,0,0,-x*u,-x*v,x],[0,0,0,u,v,1,-y*u,-y*v,y]);
  }
  for(let k=0;k<8;k++) {
    let pivot=k;for(let i=k+1;i<8;i++)if(Math.abs(rows[i][k])>Math.abs(rows[pivot][k]))pivot=i;
    [rows[k],rows[pivot]]=[rows[pivot],rows[k]];
    const d=rows[k][k];if(Math.abs(d)<1e-10)throw Error('透视四点不可解');
    rows[k]=rows[k].map(v=>v/d);
    for(let i=0;i<8;i++)if(i!==k){const f=rows[i][k];rows[i]=rows[i].map((v,j)=>v-f*rows[k][j]);}
  }
  const h=[...rows.map(r=>r[8]),1];
  if([[0,0],[1,0],[1,1],[0,1]].some(([u,v])=>h[6]*u+h[7]*v+1<=1e-8))throw Error('投影跨越无穷远');
  return h;
}
export function projectPlane(h,u,v) {const d=h[6]*u+h[7]*v+h[8];return [(h[0]*u+h[1]*v+h[2])/d,(h[3]*u+h[4]*v+h[5])/d];}

// Sample the smallest Jacobian singular value in pixels/mm: upsampling is not resolution recovery.
export function sampledSourceDpi(h,widthMm,heightMm) {
  if(![widthMm,heightMm].every(v=>Number.isFinite(v)&&v>0))throw Error('平面毫米尺寸必须为正');
  let minimum=Infinity;
  for(let i=0;i<=16;i++)for(let j=0;j<=16;j++) {
    const u=i/16,v=j/16,d=h[6]*u+h[7]*v+1,[x,y]=projectPlane(h,u,v);
    const a=(h[0]-x*h[6])/d/widthMm,b=(h[1]-x*h[7])/d/heightMm,c=(h[3]-y*h[6])/d/widthMm,e=(h[4]-y*h[7])/d/heightMm;
    const trace=a*a+b*b+c*c+e*e,det=(a*e-b*c)**2;
    minimum=Math.min(minimum,Math.sqrt(Math.max(0,(trace-Math.sqrt(Math.max(0,trace*trace-4*det)))/2))*25.4);
  }
  return minimum;
}
export function rectifyRgba(data,sourceWidth,sourceHeight,quad,width,height) {
  if(![sourceWidth,sourceHeight,width,height].every(v=>Number.isInteger(v)&&v>=2)||data.length!==sourceWidth*sourceHeight*4)throw Error('RGBA尺寸不匹配');
  if(quad.some(([x,y])=>x<0||y<0||x>sourceWidth-1||y>sourceHeight-1))throw Error('四点超出源图像，禁止补造不可见区域');
  const h=homographyToQuad(quad),output=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
    const [sx,sy]=projectPlane(h,x/(width-1),y/(height-1)),x0=Math.max(0,Math.min(sourceWidth-1,Math.floor(sx))),y0=Math.max(0,Math.min(sourceHeight-1,Math.floor(sy))),dx=sx-x0,dy=sy-y0;
    const samples=[[x0,y0,(1-dx)*(1-dy)],[Math.min(x0+1,sourceWidth-1),y0,dx*(1-dy)],[x0,Math.min(y0+1,sourceHeight-1),(1-dx)*dy],[Math.min(x0+1,sourceWidth-1),Math.min(y0+1,sourceHeight-1),dx*dy]];
    let alpha=0;const rgb=[0,0,0];
    for(const [xx,yy,w] of samples){const k=(yy*sourceWidth+xx)*4,a=data[k+3]/255;alpha+=a*w;for(let c=0;c<3;c++)rgb[c]+=data[k+c]*a*w;}
    const k=(y*width+x)*4;for(let c=0;c<3;c++)output[k+c]=alpha>0?Math.round(rgb[c]/alpha):0;output[k+3]=Math.round(alpha*255);
  }
  return {data:output,homography:h};
}
