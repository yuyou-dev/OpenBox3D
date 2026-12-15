// 装配预览路线；不参与绳长、孔位或刀版制造参数。
export function throughHoleRopePath(T,{a,c,lift,diameter,out,outerOffset=0,entryOffsetY=0}){
 const z=a[2]+out*(diameter+4),mid=new T.Vector3((a[0]+c[0])/2,lift,z);
 // 留足绳半径，使弯段从最外纸面之外开始；上方轮廓保留原曲线。
 const bendRadius=Math.min(diameter,diameter+4-outerOffset-diameter/2-.25),handle=bendRadius*4*(Math.SQRT2-1)/3;
 const half=q=>{
  const A=new T.Vector3(q[0],q[1],z),P=new T.Vector3(q[0],lift,z),t=1-Math.cbrt(1-(bendRadius+entryOffsetY)/(lift-q[1]));
  // de Casteljau 精确裁去起点附近的一小段，不重新拟合上半段。
  const p01=A.clone().lerp(P,t),p12=P.clone(),p23=P.clone().lerp(mid,t),p012=p01.clone().lerp(p12,t),p123=p12.clone().lerp(p23,t),join=p012.clone().lerp(p123,t);
  const upper=new T.CubicBezierCurve3(join,p123,p23,mid.clone()),entry=new T.Vector3(q[0],q[1]+entryOffsetY,z-out*bendRadius),inner=new T.Vector3(q[0],q[1]+entryOffsetY,q[2]-out*diameter);
  const bend=new T.CubicBezierCurve3(entry,entry.clone().add(new T.Vector3(0,0,out*handle)),join.clone().addScaledVector(p123.clone().sub(join).normalize(),-handle),join);
  return [new T.LineCurve3(inner,entry),bend,upper];
 };
 const reverse=q=>q.isLineCurve3?new T.LineCurve3(q.v2,q.v1):new T.CubicBezierCurve3(q.v3,q.v2,q.v1,q.v0),curve=new T.CurvePath();
 for(const q of [...half(a),...half(c).reverse().map(reverse)])curve.add(q);
 // 旧 48 段会跨过整段小圆弯；至少每四分之一弯约六段，才显示真实切向。
 const tubularSegments=Math.max(48,Math.ceil(curve.getLength()/(bendRadius*Math.PI/12)));
 return {curve,bendRadius,tubularSegments};
}
