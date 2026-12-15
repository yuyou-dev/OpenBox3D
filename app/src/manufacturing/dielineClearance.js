// Millimetre screening of the actual cut polylines. Curves use the template's
// tessellation; this is not a die-maker's kerf/material/press specification.
const EPS = 1e-7;
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const cross = (a,b) => a[0]*b[1]-a[1]*b[0];
const sub = (a,b) => [a[0]-b[0],a[1]-b[1]];
function pointDistance(p,a,b) {
  const d=sub(b,a),length2=d[0]**2+d[1]**2;
  const t=length2?Math.max(0,Math.min(1,((p[0]-a[0])*d[0]+(p[1]-a[1])*d[1])/length2)):0;
  return distance(p,[a[0]+d[0]*t,a[1]+d[1]*t]);
}
export function dielineClearanceOf(g, minimumMm = 1) {
  const lines=[],paths=[];
  g.segs.forEach((s,si)=>{
    if(s.t!=='cut')return;
    let length=0;
    s.pts.slice(1).forEach((b,i)=>{const a=s.pts[i],len=distance(a,b);if(len>EPS)lines.push({a,b,si,index:i,start:length,end:length+len});length+=len;});
    paths[si]={length,closed:distance(s.pts[0],s.pts.at(-1))<EPS};
  });
  const crossings=[],near=[];
  for(let i=0;i<lines.length;i++)for(let j=i+1;j<lines.length;j++) {
    const p=lines[i],q=lines[j];
    // Adjacent edges meeting at a common endpoint are intentional contour joints.
    if([p.a,p.b].some(a=>[q.a,q.b].some(b=>distance(a,b)<EPS)))continue;
    const r=sub(p.b,p.a),s=sub(q.b,q.a),den=cross(r,s),delta=sub(q.a,p.a);
    if(Math.abs(den)>EPS){
      const t=cross(delta,s)/den,u=cross(delta,r)/den;
      // Endpoint-to-interior T joints are normal flap junctions, not self-crossings.
      if(t>EPS&&t<1-EPS&&u>EPS&&u<1-EPS){crossings.push({segments:[p.si,q.si],edges:[p.index,q.index],at:[p.a[0]+t*r[0],p.a[1]+t*r[1]]});continue;}
      if(t>=-EPS&&t<=1+EPS&&u>=-EPS&&u<=1+EPS)continue;
    }
    const gap=Math.min(pointDistance(p.a,q.a,q.b),pointDistance(p.b,q.a,q.b),pointDistance(q.a,p.a,p.b),pointDistance(q.b,p.a,p.b));
    // Zero separation is handled by the overlap audit, not called a narrow gap.
    if(gap<EPS||gap>=minimumMm-EPS)continue;
    if(p.si===q.si){
      const path=paths[p.si],along=Math.max(0,q.start-p.end),wrapped=path.closed?path.length-q.end+p.start:Infinity;
      // Do not report neighbouring tessellation chords as a narrow material bridge.
      if(r[0]*s[0]+r[1]*s[1]>0 && Math.min(along,wrapped)<minimumMm)continue;
    }
    near.push({segments:[p.si,q.si],edges:[p.index,q.index],distanceMm:gap,at:p.a});
  }
  return {crossings,near,minimumMm};
}
