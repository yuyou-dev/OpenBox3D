// 刚性均厚简单面片的离散碰撞：凹面先三角化，禁止以整片包围盒代替实体。
// SAT 轴集合依据 Eberly（面法线 + 跨实体边叉积）：
// https://www.geometrictools.com/Documentation/MethodOfSeparatingAxes.pdf
import {ShapeUtils,Vector2,Vector3,Matrix4} from 'three';
const EPS=1e-7; // 仅浮点数值容差（mm），不是制造公差或合法穿透量。
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=v=>{const l=Math.hypot(...v);return l>1e-12?v.map(x=>x/l):null;};
const bbox=vertices=>[0,1,2].map(i=>[Math.min(...vertices.map(v=>v[i])),Math.max(...vertices.map(v=>v[i]))]);
const boundsMeet=(a,b)=>a.every((v,i)=>Math.min(v[1],b[i][1])-Math.max(v[0],b[i][0])>=-EPS);
const average=vs=>[0,1,2].map(i=>vs.reduce((n,v)=>n+v[i],0)/vs.length);
const triangleCross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function trianglesOf(pts){
 if(!Array.isArray(pts)||pts.length<3||pts.length>256||pts.some(p=>!Array.isArray(p)||p.length!==2||p.some(x=>!Number.isFinite(x))))throw Error('碰撞轮廓需为 3–256 点有限坐标简单外环');
 const on=(a,b,p)=>Math.abs(triangleCross(a,b,p))<=EPS&&p.every((v,i)=>v>=Math.min(a[i],b[i])-EPS&&v<=Math.max(a[i],b[i])+EPS);
 for(let i=0;i<pts.length;i++){
  const a=pts[i],b=pts[(i+1)%pts.length];if(Math.hypot(...sub(a,b))<=EPS)throw Error('碰撞轮廓含零长边');
  for(let j=i+1;j<pts.length;j++){if(j===i+1||i===0&&j===pts.length-1)continue;const c=pts[j],d=pts[(j+1)%pts.length],abC=triangleCross(a,b,c),abD=triangleCross(a,b,d),cdA=triangleCross(c,d,a),cdB=triangleCross(c,d,b);if(abC*abD<0&&cdA*cdB<0||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b))throw Error('碰撞轮廓自交或重复触点');}
 }
 const ts=ShapeUtils.triangulateShape(pts.map(p=>new Vector2(...p)),[]),area=Math.abs(pts.reduce((n,p,i)=>n+triangleCross(pts[0],p,pts[(i+1)%pts.length]),0))/2,total=ts.reduce((n,t)=>n+Math.abs(triangleCross(...t.map(i=>pts[i])))/2,0);
 if(area<EPS||Math.abs(total-area)>Math.max(EPS,area*1e-9))throw Error('碰撞轮廓三角化不完整');return ts.filter(t=>Math.abs(triangleCross(...t.map(i=>pts[i])))>EPS);
}
const FACES=[[0,1,2],[3,5,4],[0,3,4,1],[1,4,5,2],[2,5,3,0]],EDGES=[[0,1],[1,2],[2,0],[3,4],[4,5],[5,3],[0,3],[1,4],[2,5]];
function prism(vertices){const center=average(vertices),planes=FACES.map(f=>{let n=norm(cross(sub(vertices[f[1]],vertices[f[0]]),sub(vertices[f[2]],vertices[f[0]])));if(!n)throw Error('退化碰撞棱柱');if(dot(n,sub(center,vertices[f[0]]))>0)n=n.map(v=>-v);return {n,d:dot(n,vertices[f[0]])};});return {vertices,planes,edges:EDGES.map(([i,j])=>sub(vertices[j],vertices[i])),bounds:bbox(vertices)};}
export function thickPanelSolid({id,pts,thicknessMm,matrix=new Matrix4(),holes=[]}){
 if(typeof id!=='string'||!id||!Number.isFinite(thicknessMm)||thicknessMm<=0||thicknessMm>10)throw Error('碰撞件 ID 或纸厚无效');
 if(holes.length)throw Error('首版厚实体尚不支持内孔，不得忽略孔后给出通过');
 if(!matrix.isMatrix4||matrix.elements.some(x=>!Number.isFinite(x)))throw Error('碰撞姿态无效');
 const e=matrix.elements,axes=[[e[0],e[1],e[2]],[e[4],e[5],e[6]],[e[8],e[9],e[10]]];
 if(axes.some(a=>Math.abs(dot(a,a)-1)>1e-8)||Math.abs(dot(axes[0],axes[1]))>1e-8||Math.abs(dot(axes[0],axes[2]))>1e-8||Math.abs(dot(axes[1],axes[2]))>1e-8||Math.abs(e[3])+Math.abs(e[7])+Math.abs(e[11])+Math.abs(e[15]-1)>1e-8)throw Error('厚实体姿态只允许刚性变换，不能缩放或透视改变纸厚');
 const solids=trianglesOf(pts).map(triangle=>prism([-thicknessMm/2,thicknessMm/2].flatMap(z=>triangle.map(i=>new Vector3(...pts[i],z).applyMatrix4(matrix).toArray()))));
 return {id,solids,bounds:bbox(solids.flatMap(p=>p.vertices)),thicknessMm};
}
function intersectionPoint(a,b){
 const points=[],inside=(p,body)=>body.planes.every(f=>dot(f.n,p)-f.d<=EPS);
 for(const [body,other]of [[a,b],[b,a]]){
  points.push(...body.vertices.filter(v=>inside(v,other)));
  for(const [i,j]of EDGES){const p=body.vertices[i],d=sub(body.vertices[j],p);for(const f of other.planes){const denominator=dot(f.n,d);if(Math.abs(denominator)<1e-12)continue;const t=(f.d-dot(f.n,p))/denominator;if(t>=-EPS&&t<=1+EPS){const q=p.map((v,k)=>v+t*d[k]);if(inside(q,body)&&inside(q,other))points.push(q);}}}
 }
 return points.length?average(points):null;
}
function convexRelation(a,b){
 if(!boundsMeet(a.bounds,b.bounds))return null;
 const axes=[...a.planes.map(p=>p.n),...b.planes.map(p=>p.n),...a.edges.flatMap(e=>b.edges.map(f=>norm(cross(e,f))).filter(Boolean))];let depth=Infinity;
 for(const axis of axes){const av=a.vertices.map(v=>dot(v,axis)),bv=b.vertices.map(v=>dot(v,axis)),amin=Math.min(...av),amax=Math.max(...av),bmin=Math.min(...bv),bmax=Math.max(...bv);if(Math.min(amax,bmax)-Math.max(amin,bmin)<-EPS)return null;
  // 使用退出距离而非区间交集长度：完全包含仍然有正穿透。
  depth=Math.min(depth,amax-bmin,bmax-amin);
 }
 return {state:depth<=EPS?'contact':'penetration',convexWitnessDepthMm:Math.max(0,depth),positionMm:intersectionPoint(a,b)};
}
export function detectThickPanelCollisions(parts,{maxPairTests=50000,foldPercent=null}={}){
 if(!Number.isInteger(maxPairTests)||maxPairTests<1||maxPairTests>200000)throw Error('碰撞预算需为 1–200000 次凸体配对');
 if(parts.length>100||new Set(parts.map(p=>p.id)).size!==parts.length)throw Error('碰撞件数量超限或 ID 重复');
 const penetrations=[],contacts=[];let pairTests=0,complete=true;
 outer:for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){
  const a=parts[i],b=parts[j];if(!boundsMeet(a.bounds,b.bounds))continue;let contact=null,penetration=null;
  pair:for(const pa of a.solids)for(const pb of b.solids){if(!boundsMeet(pa.bounds,pb.bounds))continue;if(pairTests>=maxPairTests){complete=false;break pair;}pairTests++;const result=convexRelation(pa,pb);if(!result)continue;const record={...result,partIds:[a.id,b.id],foldPercent};if(result.state==='penetration'){if(!penetration||record.convexWitnessDepthMm>penetration.convexWitnessDepthMm)penetration=record;}else contact??=record;}
  if(penetration)penetrations.push(penetration);else if(contact)contacts.push(contact);
  if(!complete)break outer;
 }
 return {status:!complete?'unknown':penetrations.length?'penetration':contacts.length?'contact':'separated',complete,pairTests,penetrations,contacts,numericalEpsilonMm:EPS,depthMeaning:'相交凸分片的 SAT 退出距离，不是整件凹实体最小平移量；接触仅为零体积边界，尚未核定是否工艺允许'};
}
