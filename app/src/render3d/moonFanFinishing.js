// 扇匣裱糊成品层：从权威灰板轮廓派生连续外裱、包口、内里和有松量布桥。
// 板件 panelId/UV 不变；这些有厚度的辅材面不冒充新增灰板，也不生成生产裁版。
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
import {offsetMoonFanContour as offsetContour} from '../dieline/moonFanManufacturingProfile.js';
export {offsetContour};
export function bridgeSection(spec){
 const {axisY,alpha,hingeGap:g,coverMm,clothMm,turnInMm,freeBridgeLengthMm}=spec,e=coverMm+clothMm/2+spec.clothGlueMm,D=axisY-spec.meetingGap/2;
 const rotate=([y,z])=>[axisY+(y-axisY)*Math.cos(alpha)-z*Math.sin(alpha),(y-axisY)*Math.sin(alpha)+z*Math.cos(alpha)];
 const a=[D+e,-g/2+e],b=rotate([D+e,g/2-e]),dy=b[0]-a[0],dz=b[1]-a[1],distance=Math.hypot(dy,dz),normal=[dz/distance,-dy/distance],mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
 if(distance>freeBridgeLengthMm+1e-6)throw Error('布桥自由段不足，不能用贴图拉伸补足');
 const u=[dy/distance,dz/distance],length=ps=>ps.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-ps[i][0],p[1]-ps[i][1]),0),cornerRadius=clothMm/2+spec.clothGlueMm;
 const round=(p,vin,vout)=>{const dot=clamp(vin[0]*vout[0]+vin[1]*vout[1],-1,1),angle=Math.acos(dot);if(angle<1e-7)return{points:[p],cut:0,extra:0};const sign=Math.sign(vin[0]*vout[1]-vin[1]*vout[0]),cut=cornerRadius*Math.tan(angle/2),start=[p[0]-vin[0]*cut,p[1]-vin[1]*cut],center=[start[0]-sign*vin[1]*cornerRadius,start[1]+sign*vin[0]*cornerRadius],q=[start[0]-center[0],start[1]-center[1]],points=Array.from({length:25},(_,i)=>{const theta=sign*angle*i/24;return[center[0]+q[0]*Math.cos(theta)-q[1]*Math.sin(theta),center[1]+q[0]*Math.sin(theta)+q[1]*Math.cos(theta)];});return{points,cut,extra:length(points)-cut};};
 const below=spec.freeAnchorBelowRimMm,first=round(a,[1,0],normal),last=round(b,normal.map(n=>-n),[-Math.cos(alpha),-Math.sin(alpha)]),radius=Math.min(distance/2,.3),N=48,arcLength=4*N*radius*Math.sin(Math.PI/(4*N)),leg=(freeBridgeLengthMm-2*(below+e)+first.cut+last.cut-first.extra-last.extra-(distance-2*radius)-arcLength)/2;
 if(radius<=clothMm/2||cornerRadius<=clothMm/2||leg<Math.max(first.cut,last.cut))throw Error('布桥切向过渡空间不足，须增加布桥自由长度或净隙');
 const quarter=(center,start)=>Array.from({length:N+1},(_,i)=>{const q=start+Math.PI*i/(2*N);return[center[0]+radius*(-u[0]*Math.cos(q)+normal[0]*Math.sin(q)),center[1]+radius*(-u[1]*Math.cos(q)+normal[1]*Math.sin(q))];});
 const c1=[a[0]+u[0]*radius+normal[0]*leg,a[1]+u[1]*radius+normal[1]*leg],c2=[b[0]-u[0]*radius+normal[0]*leg,b[1]-u[1]*radius+normal[1]*leg];
 const freeStart=[D-below,-g/2+e],freeEnd=rotate([D-below,g/2-e]);
 let free=[freeStart,...first.points,...quarter(c1,0),...quarter(c2,Math.PI/2),...last.points,freeEnd];
 free=free.filter((p,i,all)=>!i||Math.hypot(p[0]-all[i-1][0],p[1]-all[i-1][1])>1e-8);
 const points=[[D-below-turnInMm,-g/2+e],...free,rotate([D-below-turnInMm,g/2-e])];
 return{points,free,minRadiusMm:Math.min(radius,cornerRadius),lengthMm:length(free),anchorDistanceMm:Math.hypot(freeEnd[0]-freeStart[0],freeEnd[1]-freeStart[1]),totalLengthMm:length(points)};
}
export function buildMoonFanFinishing(folder,root,pieces){
 const f=pieces[0]?.moonFanFinishing;if(!f)return null;const T=folder.T,group=new T.Group();group.name='扇匣连续裱纸与柔性布桥';root.add(group);
 const source=new Map(pieces.map(p=>[p.tree.panelId,p.tree])),[sx,sy,ex,ey]=folder.sbb,iv=folder.innerUV,uv=(x,y)=>[(x-sx)/(ex-sx),1-(y-sy)/(ey-sy)],e=f.coverMm;
 const builder=()=>({p:[],u:[],tri(a,b,c,ua=iv,ub=iv,uc=iv){this.p.push(...a,...b,...c);this.u.push(...ua,...ub,...uc);},quad(a,b,c,d,ua=iv,ub=iv,uc=iv,ud=iv){this.tri(a,b,c,ua,ub,uc);this.tri(a,c,d,ua,uc,ud);}});

 const pivots=[], covers=[];
 const geometry=data=>{
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(data.p,3));
   g.setAttribute('uv',new T.Float32BufferAttribute(data.u,2));
   g.computeVertexNormals();
   return g;
 };
 const finish=(data,name,upper,ids)=>{
   const mesh=new T.Mesh(geometry(data),folder.faceMat);
   mesh.name=name;
   mesh.castShadow=mesh.receiveShadow=true;
   mesh.userData={accessory:'moon-fan-finishing',sourcePanelIds:ids,paperMm:f.paperMm,glueMm:f.glueMm,productionCut:false};
   if (!upper) group.add(mesh);
   else {
     const pivot=new T.Group();
     pivot.position.y=f.axisY;
     pivot.rotation.x=f.alpha;
     mesh.position.y=-f.axisY;
     pivot.add(mesh);
     group.add(pivot);
     pivots.push(pivot);
   }
   return mesh;
 };
 const at=(p,y)=>[p[0],y,p[1]];
 const surface=(data,poly,y,up,map,holes=[])=>{const shape=new T.Shape(poly.map(p=>new T.Vector2(...p)));for(const hole of holes)shape.holes.push(new T.Path(hole.map(p=>new T.Vector2(...p))));const geo=new T.ShapeGeometry(shape),pos=geo.attributes.position,index=geo.index;for(let i=0;i<index.count;i+=3){let ps=[0,1,2].map(j=>{const k=index.getX(i+j);return[pos.getX(k),pos.getY(k)];});const cr=(ps[1][0]-ps[0][0])*(ps[2][1]-ps[0][1])-(ps[1][1]-ps[0][1])*(ps[2][0]-ps[0][0]);if((cr<0)!==up)ps.reverse();data.tri(...ps.map(p=>at(p,y)),...ps.map(map));}geo.dispose();};
 const plateMap=(id,poly,down)=>{const p=source.get(id),x0=Math.min(...poly.map(p=>p[0])),z0=Math.min(...poly.map(p=>p[1]));return([x,z])=>uv(p.uv[0]+clamp(x-x0,0,p.lx),p.uv[1]+(down?p.ly-clamp(z-z0,0,p.ly):clamp(z-z0,0,p.ly)));};
 for(const shell of f.shells){
  const data=builder(),poly=shell.contour,outer=offsetContour(poly,e),inner=offsetContour(poly,-f.t-e),baseMap=plateMap(shell.baseId,poly,shell.baseDown),wallIds=[];
  for(let i=0;i<poly.length;i++){
   const j=(i+1)%poly.length,id=`${shell.id}-wall-${i}`,board=source.get(id),a=poly[i],b=poly[j],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),trim=Math.hypot(board.coverEdge[0][0]-a[0],board.coverEdge[0][1]-a[1]);wallIds.push(id);
   // 原面板尺度不拉伸；包过板端的窄余量沿原边界延展颜色。生产裱纸稿须另做连续裁版。
   const map=(p,y)=>{
     const x=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dz)/len-trim,0,board.lx), h=clamp(y-(shell.floor+f.t),0,board.ly);
     return board.uvFrame?.rotation===180 ? uv(board.uv[0]+board.lx-x,board.uv[1]+h) : uv(board.uv[0]+x,board.uv[1]+board.ly-h);
   };
   const lo=shell.baseDown?shell.floor-e:shell.floor,hi=shell.top+e;
   data.quad(at(outer[i],lo),at(outer[j],lo),at(outer[j],hi),at(outer[i],hi),map(outer[i],lo),map(outer[j],lo),map(outer[j],hi),map(outer[i],hi));
   data.quad(at(outer[i],hi),at(outer[j],hi),at(inner[j],hi),at(inner[i],hi));
   data.quad(at(inner[j],shell.floor+f.t),at(inner[i],shell.floor+f.t),at(inner[i],hi),at(inner[j],hi));
  }
  // 底边面纸跨过底板/围板接缝，包到外底；食匣固定底的胶接面不另垫裱纸。
  if(shell.baseDown){surface(data,outer,shell.floor-e,false,baseMap);const holes=f.shells.filter(q=>!q.baseDown&&q.upper===shell.upper).map(q=>offsetContour(q.contour,e));surface(data,inner,shell.floor+f.t+e,true,()=>iv,holes);}
  else {const inside=offsetContour(poly,-f.t-e);surface(data,inside,shell.floor+f.t+e,true,()=>iv);}
  finish(data,shell.id+' · 连续外裱／包口／内里',shell.upper,[shell.baseId,...wallIds]);
 }
 for(const lid of f.lids){const data=builder(),poly=lid.contour,outer=offsetContour(poly,e),inset=offsetContour(poly,-.3),map=plateMap(lid.id,poly,false),hi=lid.level+f.t+e;surface(data,poly,hi,true,map);surface(data,outer,lid.level-e,false,()=>iv);for(let i=0;i<poly.length;i++){const j=(i+1)%poly.length,u=map(inset[i]),v=map(inset[j]);data.quad(at(outer[i],hi),at(outer[j],hi),at(poly[j],hi),at(poly[i],hi),u,v,map(poly[j]),map(poly[i]));data.quad(at(outer[i],lid.level-e),at(outer[j],lid.level-e),at(outer[j],hi),at(outer[i],hi),u,v,v,u);}
   const mesh=finish(data,lid.id+' · 四周包边',lid.upper,[lid.id]);
   covers.push({mesh,lid,builtAt:lid.level,origin:mesh.position.y});
 }
 // 布桥随两翼的夹角改变曲面。仅升降磁吸盖时沿用已有布桥。
 function clothAtAngle(){
   const section=bridgeSection(f),cloth=builder(),half=f.clothMm/2,points=section.points,side=sign=>points.map((p,i)=>{const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],dy=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dy,dz);return[p[0]+sign*half*dz/l,p[1]-sign*half*dy/l];}),sides=[side(1),side(-1)],width=f.R-6;
   const outQuad=(a,b,c,d,n)=>{const u=b.map((v,i)=>v-a[i]),v=c.map((v,i)=>v-a[i]),cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];if(cross.reduce((sum,x,i)=>sum+x*n[i],0)<0)cloth.quad(d,c,b,a);else cloth.quad(a,b,c,d);};
   for(let si=0;si<2;si++){const ps=sides[si],sign=si===0?1:-1;for(let i=0;i<ps.length-1;i++){const dy=points[i+1][0]-points[i][0],dz=points[i+1][1]-points[i][1];outQuad([-width,...ps[i]],[width,...ps[i]],[width,...ps[i+1]],[-width,...ps[i+1]],[0,sign*dz,-sign*dy]);}}
   for(const x of[-width,width])for(let i=0;i<points.length-1;i++)outQuad([x,...sides[0][i]],[x,...sides[1][i]],[x,...sides[1][i+1]],[x,...sides[0][i+1]],[Math.sign(x),0,0]);
   for(const i of[0,points.length-1]){const j=i===0?1:i-1;outQuad([-width,...sides[0][i]],[width,...sides[0][i]],[width,...sides[1][i]],[-width,...sides[1][i]],[0,points[i][0]-points[j][0],points[i][1]-points[j][1]]);}
   return {cloth,section};
 }
 const first=clothAtAngle();
 const bridge=finish(first.cloth,'直径布铰链 · 双侧粘接与等长自由段',false,['upper-wall-18','lower-wall-18']);
 const measure=({lengthMm,anchorDistanceMm})=>{
   Object.assign(bridge.userData,{clothMm:f.clothMm,freeLengthMm:lengthMm,anchorDistanceMm});
 };
 measure(first.section);
 let builtAngle=f.alpha;
 group.userData.finishingSpecification={
   coverMm:e,clothMm:f.clothMm,clothGlueMm:f.clothGlueMm,freeBridgeLengthMm:f.freeBridgeLengthMm,straightBoardCuts:true
 };
 group.visible=false;
 return {
   group,
   get enabled(){return f.enabled;},
   update(){
     for (const {mesh,lid,origin,builtAt} of covers) mesh.position.y=origin+(lid.level-builtAt);
     if (builtAngle===f.alpha)return;
     const {cloth,section}=clothAtAngle();
     const previous=bridge.geometry;
     bridge.geometry=geometry(cloth);
     previous.dispose();
     measure(section);
     for (const pivot of pivots) pivot.rotation.x=f.alpha;
     builtAngle=f.alpha;
   }
 };
}
export function applyMoonFanFinishing(finishing,k){if(finishing)finishing.group.visible=finishing.enabled&&k>=.999;}
