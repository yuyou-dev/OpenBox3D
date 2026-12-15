// 管式彩盒上下盖：刀线驱动的局部裂缝与连续纸面，仅用于成型预览。
// 不求解纸张弹性、预糊底机构或插锁承载；不改变源刀模与用户参数。
export function bindAutoLidDetails(parts,t) {
  for(const pc of parts){
  const front=pc.tree,right=front.kids?.find(n=>n.edge==='xmax'),back=right?.kids?.find(n=>n.edge==='far');
  if(!back)continue;
  const visit=(parent)=>{for(const lid of parent.kids||[]){
  const tuck=lid.shape==='lid'&&lid.kids?.find(n=>n.shape==='tuck'&&n.edge==='far');
  if(!tuck){visit(lid);continue;}
  // 只接受这组已声明的四面管式上下盖；不按空间相邻猜接收面。
  const receiver=parent===back?front:parent===front?back:null;if(!receiver)continue;
  const L=parent===front?front.lx:back.out;
  const feature=tuck.tuckRootFeature,a=feature?.local.crease[0][0]??0,b=feature?.local.crease[1][0]??L;
  // 返回切 source 属于刀版坐标；盖片与插舌的纵向 UV 补偿不同，必须分别换算。
  const returnDepth=(feature?.returnLengthMm??0)*lid.out/lid.uv[3];
  const halfWidth=Math.min(t*.75,lid.out/8,tuck.out/8,returnDepth>0?returnDepth*.8:Infinity);
  const widths=Object.values(parent.bodyBendEdges||{}),corners=Object.values(receiver.bodyBendEdges||{});
  const detail={a,b,returnDepth,halfWidth,backHalfWidth:Math.max(0,...widths),rearWidth:Math.min(t*2,lid.out/8),closureSetback:t,cornerHalfWidth:Math.max(0,...corners),
    closure:{receiverPanelId:receiver.panelId||(receiver===front?'front':'back'),surface:'inside',stackLayers:1,basis:'nominal-one-layer-preview',manufacturingVerified:false}};
  lid.autoLidDetail={...detail,kind:'lid'};tuck.autoLidDetail={...detail,kind:'tuck'};
  if(feature)Object.assign(feature,{topology:'split-lid-return-cuts-web-preview',limitation:'网页预览沿短切拆出自由边、保留中央曲面连接；未求解纸张弹性、插锁承载及生产闭合公差，AR仍使用旧刚片协议'});
  }};visit(front);
  }
}

export function prepareAutoLid(T,nodes,bodyBends,t) {
  const lids=nodes.filter(n=>n.spec.autoLidDetail?.kind==='lid').map(lidNode=>{
  const tuckNode=nodes.find(n=>n.parentMesh===lidNode.mesh&&n.spec.autoLidDetail?.kind==='tuck');
  const back=bodyBends?.meshes.find(r=>r.mesh===lidNode.parentMesh)||{mesh:lidNode.parentMesh,base:Float32Array.from(lidNode.parentMesh.geometry.attributes.position.array),normals:Float32Array.from(lidNode.parentMesh.geometry.attributes.normal.array)};
  const f=lidNode.frame,c=Math.cos(f.rz),s=Math.sin(f.rz),local=(i)=>{const x=back.base[3*i]-f.px,y=back.base[3*i+1]-f.py;return [c*x+s*y,-s*x+c*y];};
  // 只删除真实盖根边的纸芯封口；兼容上/下盖、旋转父面及带孔父面。
  const bg=back.mesh.geometry,ids=[],groups=[];
  for(const g of bg.groups){
    const start=ids.length;for(let k=g.start;k<g.start+g.count;k+=3){
      const tri=[0,1,2].map(j=>bg.index?bg.index.getX(k+j):k+j);
      if(tri.every(i=>Math.abs(local(i)[1])<1e-5&&Math.abs(back.normals[3*i+2])<.1))continue;
      ids.push(...tri);
    }
    groups.push({start,count:ids.length-start,materialIndex:g.materialIndex});
  }
  bg.setIndex(ids);bg.clearGroups();for(const g of groups)bg.addGroup(g.start,g.count,g.materialIndex);
  const roots=[0,t].map(z=>{
    const samples=[];
    for(let i=0;i<back.base.length/3;i++)if(Math.abs(local(i)[1])<1e-5&&Math.abs(back.base[3*i+2]-z)<1e-5&&Math.abs(back.normals[3*i+2])>.9)samples.push({axis:local(i)[0],i});
    return [...new Map(samples.map(p=>[p.axis.toFixed(6),p])).values()].sort((a,b)=>a.axis-b.axis);
  });
  const records=[lidNode,tuckNode].map(node=>{
    const geo=node.mesh.geometry,base=Float32Array.from(geo.attributes.position.array),normals=Float32Array.from(geo.attributes.normal.array),unique=new Map(),eps=Math.min(1e-4,t*1e-3);
    for(let i=0;i<base.length/3;i++){
      const source=Array.from(base.slice(3*i,3*i+3)),original=Array.from(normals.slice(3*i,3*i+3)),zone=geo.attributes.lidZone.getX(i);
      const key=[...source,...original,zone].join('/');if(unique.has(key)){unique.get(key).indices.push(i);continue;}
      const normal=new T.Vector3(...original),u=new T.Vector3(),v=new T.Vector3();
      if(Math.abs(original[2])>.9){u.set(1,0,0);v.set(0,Math.sign(original[2]),0);}else{u.set(0,0,1);v.crossVectors(normal,u).normalize();}
      const queries=[u,v].flatMap(dir=>[1,-1].map(sign=>source.map((q,j)=>q+sign*dir.getComponent(j)*eps)));
      unique.set(key,{source,zone,original,queries,indices:[i]});
    }
    return {node,mesh:node.mesh,base,normals,samples:[...unique.values()]};
  });
  return {T,t,lidNode,tuckNode,back,roots,records,detail:lidNode.spec.autoLidDetail};
  });
  return lids.length?{...lids[0],lids}:null;
}

export function applyAutoLid(detail) {
  if(!detail)return;
  if(detail.lids){for(const lid of detail.lids)applyAutoLid(lid);return;}
  const {t,lidNode,tuckNode,back,roots,records}=detail,{halfWidth:h0,returnDepth,rearWidth:d}=detail.detail;
  const angle=tuckNode.fg.rotation.x,theta=lidNode.fg.rotation.x,ct=Math.cos(theta),st=Math.sin(theta);
  const f=lidNode.frame,c=Math.cos(f.rz),s=Math.sin(f.rz),W=lidNode.spec.out;
  const backPoint=(axis,z)=>{
    const layers=roots.map(samples=>{
      let k=0;while(k<samples.length-2&&samples[k+1].axis<axis)k++;
      const u=samples[k],v=samples[k+1],q=(axis-u.axis)/(v.axis-u.axis),p=back.mesh.geometry.attributes.position;
      const x=p.getX(u.i)+(p.getX(v.i)-p.getX(u.i))*q-f.px,y=p.getY(u.i)+(p.getY(v.i)-p.getY(u.i))*q-f.py;
      return [c*x+s*y,-s*x+c*y,p.getZ(u.i)+(p.getZ(v.i)-p.getZ(u.i))*q];
    });
    return layers[0].map((v,i)=>v+(layers[1][i]-v)*z/t);
  };
  for(const record of records){
    const {mesh,node}=record,geo=mesh.geometry,p=geo.attributes.position,n=geo.attributes.normal;
    const isLid=node===lidNode;
    const rawMap=(x,y,z,zone)=>{
      // 后盖根从已弯曲的真实后墙边取点，单一连接曲面兼顾交会角；不叠独立圆帽。
      if(isLid&&y<d){
        const q=y/d,q2=q*q,q3=q2*q,A=backPoint(x,z),B=[x,d*ct-z*st,d*st+z*ct];
        const h00=2*q3-3*q2+1,h10=q3-2*q2+q,h01=-2*q3+3*q2,h11=q3-q2;
        const g=A.map((v,i)=>h00*v+h01*B[i]+h10*[0,d,0][i]+h11*[0,d*ct,d*st][i]);
        return [g[0],ct*g[1]+st*g[2],-st*g[1]+ct*g[2]];
      }
      if(isLid&&returnDepth>0&&zone<.5)return [x,y,z];
      // 插舌自身并没有竖切，整个根带连续形变，不能在 a/b 处凭空撕开插舌。
      // 仅横切时盖片根带也连续弯曲，两岸仍是独立自由边；不通过把带宽压到零撕开纸厚层。
      const h=h0;
      const u=isLid?y-W:y;
      if(h<1e-7||(isLid?u < -h:u>h))return [x,y,z];
      const q=Math.max(0,Math.min(1,(u+h)/(2*h))),relief=z*.06*Math.sin(Math.PI*q)**2*Math.min(1,Math.abs(angle));
      const flat=Math.abs(angle)<1e-5,cz=flat?0:h/Math.tan(angle/2),v=z-relief-cz;
      const yy=flat?u:-h-v*Math.sin(angle*q),zz=flat?z-relief:z-relief-v*2*Math.sin(angle*q/2)**2;
      if(isLid)return [x,W+yy,zz];
      return [x,Math.cos(angle)*yy+Math.sin(angle)*zz,-Math.sin(angle)*yy+Math.cos(angle)*zz];
    };
    const map=(x,y,z,zone)=>{
      const point=rawMap(x,y,z,zone);
      // 插舌位于接收前墙的内侧：闭合根边退让一层纸厚，盖片连续分配这段补偿。
      // 不移动独立网格或恢复 zoff；此名义纸厚关系仍须厂家用样件校准。
      // 两侧 90° 箱身内弧占用角部净空：沿同一圆截面求矢高，不能把 45° 接点当最大值。
      const ch=detail.detail.cornerHalfWidth,qx=ch>0?Math.min(1,Math.max(0,1-Math.min(x,lidNode.frame.len-x)/ch)):0;
      const corner=ch*(1-Math.sqrt(Math.max(0,1-qx*qx))),setback=(detail.detail.closureSetback+corner)*Math.sin(theta)**2;
      if(isLid){const q=Math.min(1,Math.max(0,(y-d)/(W-Math.max(h0,returnDepth)-d)));point[1]-=setback*q*q*(3-2*q);}
      else {point[1]-=setback*Math.cos(angle);point[2]+=setback*Math.sin(angle);}
      return point;
    };
    // 对局部曲面求数值切向，兼容角区双向过渡与真正 CUT 两岸独立法线。
    for(const {source,zone,queries,indices}of record.samples){
      const point=map(...source,zone),[a,b,c,d]=queries.map(q=>map(...q,zone));
      const ux=a[0]-b[0],uy=a[1]-b[1],uz=a[2]-b[2],vx=c[0]-d[0],vy=c[1]-d[1],vz=c[2]-d[2];
      const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,length=Math.hypot(nx,ny,nz);
      for(const i of indices){p.setXYZ(i,...point);n.setXYZ(i,nx/length,ny/length,nz/length);}
    }
    p.needsUpdate=true;n.needsUpdate=true;geo.computeBoundingBox();geo.computeBoundingSphere();
  }
}
