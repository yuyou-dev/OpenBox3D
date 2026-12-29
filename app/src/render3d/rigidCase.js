// 独立硬板不作压痕弯曲。面纸按实际纸件毫米坐标采样，跨铰缝的软连接只表示方向。
// e 与 clearance 用于避免预览共面闪烁，均不回写到面纸或灰板。
const e=.05, clearance=.28;
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
const frame=(u,v,w,h)=>[[u,v],[u+w,v],[u+w,v+h],[u,v+h]];

export function buildRigidCase(folder,root,pc){
  const T=folder.T,[x0,y0,x1,y1]=folder.sbb;
  const group=pc.pg=new T.Group();
  pc.pivot=group;
  root.add(group);
  function board(parent,id,dims,center){
    const mesh=new T.Mesh(new T.BoxGeometry(...dims),folder.coreMat);
    const uv=mesh.geometry.attributes.uv;
    for(let n=0;n<uv.count;n++)uv.setXY(n,...folder.innerUV);
    mesh.position.set(...center);
    mesh.name=id;
    mesh.userData={panelId:id,accessory:'case-board'};
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  }
  function skin(parent,part,points,coords){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(coords.flatMap(([x,y])=>
      [(part.x+x-x0)/(x1-x0),1-(part.y+y-y0)/(y1-y0)]),2));
    geo.setIndex([0,2,1,0,3,2]);
    geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,folder.faceMat);
    mesh.userData={sourcePanelId:part.id,accessory:'case-paper'};
    mesh.name=part.name;
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  }
  function child(){const g=new T.Group();group.add(g);return g;}
  const {fit,parts}=pc.caseProduction;
  const tools={T,group,board,skin,child,fit};
  pc.poseShell=fit.kind==='sleeve'?buildSleeve(tools,parts[0]):buildBook(tools,parts[0],parts[1]);
}

// 左、顶、右、底连续裱糊。正后两个开口各跨板厚一次，再沿内表面返回。
// 末端搭口被首面覆盖，不给外表面重复贴一层纹理。
function buildSleeve({board,skin,child,fit},p){
  const [a,b,x]=fit.sleeveOutsideMm,t=fit.boardMm,u=a/2,h=x/2,r=p.innerReturnMm;
  const panels=['left','top','right','bottom'].map((name,i)=>{
    const side=i%2===0,depth=side?b-2*t:a;
    return board(child(),'rigid-sleeve-'+name,[depth,t,x],[0,0,0]);
  });
  const wrap=child();
  const outside=[[-u-e,-e],[-u-e,b+e],[u+e,b+e],[u+e,-e]];
  const inside=[[-u+t+e,t+e],[-u+t+e,b-t-e],[u-t-e,b-t-e],[u-t-e,t+e]];
  const edge=(i,pair,z)=>[...pair[i%4],z];
  p.zones.forEach((zone,i)=>{
    const [,,,start,v,w]=zone,end=start+w;
    const row=(pair,z,l=0,m=l)=>({
      points:[edge(i,pair,z),edge(i+1,pair,z)],uv:[[start+l,0],[end-m,0]]
    });
    const join=(a,b,y,Y)=>skin(wrap,p,[...a.points,...b.points.slice().reverse()],
      [...a.uv.map(([u])=>[u,y]),...b.uv.slice().reverse().map(([u])=>[u,Y])]);
    join(row(outside,-h-e),row(outside,h+e),v,v+x);
    for(const sign of [-1,1]){
      const rim=row(outside,sign*(h+e)),lip=row(inside,sign*(h+e),t);
      const back=row(inside,sign*(h-r),i===0?t:3,3);
      if(sign>0){join(rim,lip,v+x,v+x+t);join(lip,back,v+x+t,p.h);}
      else{join(back,lip,0,r);join(lip,rim,r,v);}
    }
  });
  return k=>{
    const turn=smooth(k/.4),seat=smooth((k-.4)/.24);
    const [left,top,right,bottom]=panels;
    top.position.y=b-t/2;
    for(const m of [left,right]){
      const sign=m===left?-1:1,angle=-sign*turn*Math.PI/2;
      m.rotation.z=angle;
      m.position.set(sign*(u+6+(b/2-t)*Math.cos(angle)-(6+t/2)*seat),b-t/2-(b-t)/2*turn,0);
    }
    bottom.rotation.z=-Math.PI*turn;
    bottom.position.set((1-seat)*(a+b+12),t/2+(b-t)*(1-turn),0);
    wrap.visible=k>=.64;
  };
}

// 每片以朝向底板的一边为轴，本地 -Z 沿纸面向上，-Y 为外表面。
// 裱纸从外侧读，里纸从内侧读，坐标沿长边翻面，避免文字镜像。
function buildBook({T,group,board,skin,child,fit},outer,liner){
  const {boardMm:t,caseWidthMm:a,caseDepthMm:d,hingeGapMm:j,linerInsetMm:i,spineMm:s}=fit;
  const turn=outer.turn,r=turn-t,u=a/2;
  const ids=['book-magnetic-flap','book-lid','book-spine','book-case-bottom'];
  const leaves=outer.zones.map(([,,,x,y,w,h],n)=>{
    const g=child();
    board(g,ids[n],[a,t,h],[0,-t/2,-h/2]);
    const xz=(w,z,Z,Y,sign)=>[[-sign*w,Y,z],[sign*w,Y,z],[sign*w,Y,Z],[-sign*w,Y,Z]];
    // 前襟与底板的自由端沿 Z 也要错开硬板，否则包边与板厚端面共面闪烁。
    const freeTop=n===0?-h-e:-h,freeBottom=n===3?e:0;
    skin(g,outer,xz(u+e,freeTop,freeBottom,-t-e,-1),frame(x,y,w,h));
    const [,,,ix,iy,iw,ih]=liner.zones[n];
    const z=-h+(n===0?i:0),Z=z+ih;
    skin(g,liner,xz(u-i,z,Z,2*e,1),frame(ix,iy,iw,ih));
    // 两侧全长包边，首尾两片另包自由边。里纸盖住内翻区。
    for(const sign of [1,-1]){
      const line=(x,y)=>[[x,y,freeTop],[x,y,freeBottom]];
      const X=sign*(u+e),v=sign===1?turn:outer.w-turn;
      const side=(l,L,v,V)=>skin(g,outer,[l[0],L[0],L[1],l[1]],frame(v,y,V-v,h));
      const A=line(X,-t-e),B=line(X,e),C=line(sign*(u-r),e);
      // 两个自由端的内翻以 45° 拼角，不能把已裁掉的纸角采到成品上。
      const skip0=n===0?r:0,skip1=n===3?r:0;
      C[0][2]+=skip0;C[1][2]-=skip1;
      if(sign===1){
        skin(g,outer,[C[0],B[0],B[1],C[1]],[[0,y+skip0],[v-t,y],[v-t,y+h],[0,y+h-skip1]]);
        side(B,A,v-t,v);
      }else{
        side(A,B,v,v+t);
        skin(g,outer,[B[0],C[0],C[1],B[1]],[[v+t,y],[outer.w,y+skip0],[outer.w,y+h-skip1],[v+t,y+h]]);
      }
    }
    if(n===0||n===3){
      const first=n===0,z=first?freeTop:freeBottom,v=first?y:y+h;
      const strip=(Y,Z)=>[[u+e,Y,Z],[-u-e,Y,Z]];
      const edge=(A,B,y,Y)=>skin(g,outer,[...A,B[1],B[0]],frame(turn,y,a,Y-y));
      const A=strip(-t-e,z),B=strip(e,z),C=strip(e,z+(first?r:-r));
      C[0][0]=u-r;C[1][0]=-u+r;
      const l=turn+r,R=outer.w-l;
      if(first){
        skin(g,outer,[...C,B[1],B[0]],[[l,0],[R,0],[turn+a,v-t],[turn,v-t]]);
        edge(B,A,v-t,v);
      }else{
        edge(A,B,v,v+t);
        skin(g,outer,[...B,C[1],C[0]],[[turn,v+t],[turn+a,v+t],[R,outer.h],[l,outer.h]]);
      }
    }
    return {g,h};
  });
  // 纸张在三道铰缝的两面都有连续纹理。开合时只变换连接两块硬板的软带。
  const bridges=[];
  // 横向按外裱、里纸、板厚边和两条返口分开取样。返口跨过铰缝，露出里纸两侧的窄边。
  for(let n=0;n<3;n++)for(const [p,l,rgt,start,width,yl,yr=yl] of [
    [outer,u+e,-u-e,turn,a,-t-e],[liner,-u+i,u-i,0,liner.w,2*e],
    [outer,u+e,u+e,r,t,e,-t-e],[outer,-u-e,-u-e,outer.w-turn,t,-t-e,e],
    [outer,-u-e,-u+i,outer.w-r,i,e],[outer,u-i,u+e,r-i,i,e]
  ]){
    const v=outer.hinges[n]+(p===liner?-i:turn);
    const m=skin(group,p,Array(4).fill([0,0,0]),frame(start,v,width,j));
    bridges.push(()=>{
      const points=[];
      function point(k,x,z,y){
        const g=leaves[k].g;
        points.push(new T.Vector3(x,y,z).applyQuaternion(g.quaternion).add(g.position));
      }
      point(n,l,0,yl);point(n,rgt,0,yr);
      point(n+1,rgt,-leaves[n+1].h,yr);point(n+1,l,-leaves[n+1].h,yl);
      const geo=m.geometry;
      points.forEach(({x,y,z},index)=>geo.attributes.position.setXYZ(index,x,y,z));
      geo.attributes.position.needsUpdate=true;
      geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere();
    });
  }
  const [flap,lid,spine,base]=leaves.map(l=>l.g);
  base.position.z=d;
  return (k,openness)=>{
    const mount=smooth(k/.68),closed=smooth((k-.92)/.08)*(1-openness);
    const back=mount*Math.PI/2;
    const theta=mount*(Math.PI*.10+Math.PI*.90*smooth(closed/.9));
    // 前襟先脱开。抬盖中途留一道自然折角，完全展开时与盖板共面。
    const bend=smooth((closed-.9)/.1),loose=.56*Math.sin(Math.PI*smooth(closed/.9));
    const phi=theta+Math.PI/2*(bend+loose);
    const delta=theta-back,fold=smooth(delta/(Math.PI/2));
    spine.rotation.x=back;
    spine.position.set(0,(-t+2*clearance)*mount,-j*(1-mount)-clearance*mount);
    lid.rotation.x=theta;
    lid.position.copy(spine.position).add(new T.Vector3(0,0,-s).applyQuaternion(spine.quaternion));
    if(delta<0){
      lid.position.y+=t*(Math.cos(theta)-Math.cos(back));
      lid.position.z+=t*(Math.sin(theta)-Math.sin(back));
    }
    lid.position.add(new T.Vector3(0,0,-j*(1-smooth(Math.abs(delta)/(Math.PI/2)))).applyQuaternion(spine.quaternion));
    lid.position.z+=clearance*fold;
    flap.rotation.x=phi;
    flap.position.copy(lid.position).add(new T.Vector3(0,0,-d-j*(1-bend-loose)).applyQuaternion(lid.quaternion));
    bridges.forEach(update=>update());
  };
}

export function applyRigidCase(shell,tray,k,flip){
  const g=shell.pg,fit=shell.caseProduction.fit,{lx:L,ly:W}=tray.tree,t=fit.boardMm;
  const open=(shell.lidOpen??0)/100;
  shell.poseShell(k,open);
  if(fit.kind==='sleeve'){
    const x=fit.sleeveOutsideMm[2],rise=t+fit.perSideGapMm;
    const pos=1-smooth((k-.85)/.15)*(1-open);
    const offset=(x+Math.max(20,tray.lift+14))*pos;
    tray.pivot.rotation.y=-Math.PI/2;
    tray.pivot.position.set(W*(flip-.5),t-.5+rise*(1-smooth((offset-x)/12)),-L/2+offset);
  }else{
    const slide=smooth((k-.85)/.07);
    g.position.set(L/2-(L+tray.lift+28)*(1-slide),.5-t-clearance,-W-t);
  }
}
