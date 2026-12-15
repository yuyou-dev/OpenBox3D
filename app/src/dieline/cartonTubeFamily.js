// 管式彩盒家族公共骨架：一个布局同时供刀版与折叠树使用。
// 这里只描述四面管身、纵向糊口与端部接口；封口策略由具体盒型提供。
export const panelMeta=(panelId,role='structural')=>({panelId,role,surface:'outside',up:'top'});
const rect=(w,h)=>[[0,0],[0,h],[w,h],[w,0]];
export function tubeBody(s){
 const {L,W,H,glue}=s,widths=[W,L,W,L],xs=[0,W,W+L,2*W+L,2*(W+L)],ids=['side-left','front','side-right','back'];
 const walls=ids.map((id,i)=>({...panelMeta(id,i===1?'hero':'design'),column:i,x:xs[i],y:0,width:widths[i],height:H,pts:rect(widths[i],H).map(([x,y])=>[x+xs[i],y])}));
 const chamfer=Math.min(4,H/10,glue/3),joint={...panelMeta('tube-glue','glue'),x:-glue,y:0,width:glue,height:H,pts:[[0,0],[-glue,chamfer],[-glue,H-chamfer],[0,H]]};
 return {L,W,H,glue,widths,xs,walls,joint,ends:[]};
}
// outline 始终采用“从根部朝外”的局部坐标；顶/底镜像由此接口统一处理。
export function addEnd(body,{column,top,depth,kind='seal',outline,angle=90,layer=0,tongueDepth=0,holes=[]}){
 const width=body.widths[column],x=body.xs[column],y=top?-depth:body.H,id=`${top?'top':'bottom'}-${body.walls[column].panelId}`;
 const p={...panelMeta(id),column,top,x,y,width,height:depth,kind,angle,layer,outline:outline||rect(width,depth),holes};
 p.pts=p.outline.map(([u,v])=>[x+u,top?-v:body.H+v]);
 if(tongueDepth){const inset=Math.min(3,width/12),h=tongueDepth;
  p.tongue={...panelMeta(`${id}-tuck`),x,y:top?-depth-h:body.H+depth,width,height:h,outline:[[0,0],[inset,h],[width-inset,h],[width,0]]};
  p.tongue.pts=p.tongue.outline.map(([u,v])=>[x+u,top?-depth-v:body.H+depth+v]);
 }
 body.ends.push(p);return p;
}
export const tubePanels=b=>[...b.walls,...b.ends.flatMap(p=>p.tongue?[p,p.tongue]:[p]),b.joint];
export function drawTube(ctx,b){
 const cuts=new Set(),cut=pts=>{for(let i=1;i<pts.length;i++){const pair=[pts[i-1],pts[i]],key=pair.map(p=>p.join(',')).sort().join('|');if(!cuts.has(key)){cuts.add(key);ctx.cut(pair);}}};
 for(const p of tubePanels(b)){ctx.fill(p.pts);ctx.region(p.pts,panelMeta(p.panelId,p.role));for(const h of p.holes||[])ctx.hole({...h,panelId:p.panelId,cx:p.x+h.cx,cy:p.y+h.cy});}
 for(const [i,p] of b.walls.entries()){ctx.safeR(p.x,0,p.width,b.H);ctx.label(p.x+p.width/2,b.H/2,['左侧','正面','右侧','背面'][i]);}
 cut(b.joint.pts);ctx.crease([[0,0],[0,b.H]]);for(let i=1;i<4;i++)ctx.crease([[b.xs[i],0],[b.xs[i],b.H]]);cut([[b.xs[4],0],[b.xs[4],b.H]]);
 for(const top of [true,false])for(let column=0;column<4;column++){
  const p=b.ends.find(p=>p.top===top&&p.column===column),y=top?0:b.H;
  if(!p){cut([[b.xs[column],y],[b.xs[column+1],y]]);continue;}
  // 挂板与背壁是一张连续纸；盒口位置是参考分界，不捏造一道需要折弯的压痕。
  if(p.kind!=='hanger')ctx.crease([[p.x,y],[p.x+p.width,y]]);
  if(p.tongue){cut([p.pts[0],p.pts[1]]);cut([p.pts[p.pts.length-2],p.pts[p.pts.length-1]]);const fy=top?-p.height:b.H+p.height;ctx.crease([[p.x,fy],[p.x+p.width,fy]]);cut(p.tongue.pts);}
  else cut(p.pts);
  ctx.label(p.x+p.width/2,p.y+p.height/2,p.kind==='hanger'?'连体直立挂板':p.kind==='cover'?'插口主盖':p.kind==='dust'?'防尘翼':'搭接粘封翼',2.5);
 }
 const bottom=Math.max(...tubePanels(b).flatMap(p=>p.pts.map(q=>q[1])));ctx.dimH(-b.glue,b.xs[4],bottom+12,`展开 ${ctx.fmt(b.xs[4]+b.glue)}`);ctx.dimV(0,b.H,b.xs[4]+10,`压线 H ${b.H}`);
}
export function tubePieces(b,t){
 const wall=i=>({...panelMeta(b.walls[i].panelId,b.walls[i].role),uv:[b.xs[i],0,b.widths[i],b.H]});
 const endNodes=(column,topEdge,bottomEdge)=>b.ends.filter(p=>p.column===column).map(p=>({
  edge:p.top?topEdge:bottomEdge,out:p.height,outline:p.outline,...panelMeta(p.panelId),uv:[p.x,p.y,p.width,p.height],attach:p.top?'t':'b',angle:p.angle,
  // 法向叠层偏移只用于装配参考，不改变刀版压线基准或声明净内尺寸补偿。
  sheetOffset:p.layer*t,holes:p.holes,phase:p.kind==='hanger'?0:p.kind==='dust'?.48:.68,duration:.18,
  kids:p.tongue?[{edge:'far',out:p.tongue.height,outline:p.tongue.outline,...panelMeta(p.tongue.panelId),uv:[p.tongue.x,p.tongue.y,p.width,p.tongue.height],attach:p.top?'t':'b',angle:90,sheetOffset:-t,phase:.84,duration:.16}]:[]
 }));
 const tree={lx:b.L,ly:b.H,...wall(1),kids:[
  {edge:'xmin',out:b.W,...wall(0),attach:'l',phase:0,duration:.32,kids:[...endNodes(0,'xmax','xmin'),{edge:'far',out:b.glue,outline:[[0,0],[b.H,0],[b.H-b.joint.pts[1][1],b.glue],[b.joint.pts[1][1],b.glue]],sheetOffset:-1.05*t,...panelMeta('tube-glue','glue'),uv:[-b.glue,0,b.glue,b.H],attach:'l',phase:.3,duration:.18}]},
  {edge:'xmax',out:b.W,...wall(2),attach:'r',phase:0,duration:.32,kids:[...endNodes(2,'xmin','xmax'),{edge:'far',out:b.L,...wall(3),attach:'r',phase:.16,duration:.32,kids:endNodes(3,'xmin','xmax')}]},
  ...endNodes(1,'far','near')
 ]};
 return [{tree,sign:-1,lift:Math.max(b.W,...b.ends.map(p=>p.height+(p.tongue?.height||0))),off:[0,0],stand:true}];
}
