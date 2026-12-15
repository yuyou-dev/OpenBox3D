// 连片轮廓在同一条基准线上一次分段，避免各边先舍入比例后产生不同端点。
// 只有树中直接铰接的两个板件共边才是压痕；相邻翼片的接触边仍须裁开。
const EPS = 1e-6; // mm，仅消除坐标计算误差，不吸附实际刀距。
const round = n => Math.round(n * 1e8) / 1e8;
export function panelBoundaryLines(panels) {
  const hinges = new Set(panels.flatMap(({node}) => (node.kids || []).map(child => [node.panelId, child.panelId].sort().join('|'))));
  const groups = [];
  for (const {node,pts} of panels) for (let i=0;i<pts.length;i++) {
    const a=pts[i], b=pts[(i+1)%pts.length], length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(length<EPS)continue;
    let group=groups.find(g => [a,b].every(p => Math.abs((p[0]-g.a[0])*g.uy-(p[1]-g.a[1])*g.ux)<EPS));
    if(!group){group={a,ux:(b[0]-a[0])/length,uy:(b[1]-a[1])/length,edges:[]};groups.push(group);}
    const at=p=>(p[0]-group.a[0])*group.ux+(p[1]-group.a[1])*group.uy;
    const ends=[at(a),at(b)].sort((x,y)=>x-y);
    group.edges.push({start:ends[0],end:ends[1],id:node.panelId});
  }
  const lines=[];
  for(const g of groups) {
    const stops=[];
    for(const t of g.edges.flatMap(e=>[e.start,e.end]).sort((a,b)=>a-b))if(!stops.length||t-stops.at(-1)>EPS)stops.push(t);
    for(let i=1;i<stops.length;i++) {
      const mid=(stops[i-1]+stops[i])/2, owners=[...new Set(g.edges.filter(e=>mid>e.start-EPS&&mid<e.end+EPS).map(e=>e.id))];
      if(!owners.length)continue;
      const crease=owners.length===2&&hinges.has([...owners].sort().join('|'));
      lines.push({t:crease?'crease':'cut',pts:[stops[i-1],stops[i]].map(t=>[round(g.a[0]+t*g.ux),round(g.a[1]+t*g.uy)])});
    }
  }
  return lines;
}
