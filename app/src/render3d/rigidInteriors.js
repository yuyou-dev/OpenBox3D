// 内贴与粘接式三格内托，从生产部件清单取尺寸；不添加照片中的商品。
export const LINER_OFFSET=.06; // 避免与底板闪烁，仅为显示偏移
export function buildRigidInteriors(folder,pieces) {
  const T=folder.T,groups=[],[sx,sy,ex,ey]=folder.sbb;
  const uv=(part,u,v)=>[(part.x+u*part.w-sx)/(ex-sx),1-(part.y+v*part.h-sy)/(ey-sy)];
  for(const pc of pieces){
    const production=pc.rigidProduction;if(!production)continue;
    const prefix=pc.asm?'lid':'base',parts=new Map(production.parts.map(p=>[p.id,p])),group=new T.Group();group.name=`${prefix} · 内贴与内托（推定尺寸）`;
    const liner=parts.get(`${prefix}-liner`);
    if(liner){
      const drawer=production.fit?.kind==='sleeve';
      const geo=drawer?new T.PlaneGeometry(liner.h,liner.w):new T.PlaneGeometry(liner.w,liner.h);
      geo.rotateX(Math.PI);geo.translate(pc.tree.lx/2,pc.tree.ly/2,-LINER_OFFSET);
      const pos=geo.attributes.position,tex=geo.attributes.uv;
      for(let j=0;j<pos.count;j++){
        const x=pos.getX(j)-liner.inset,y=pos.getY(j)-liner.inset;
        tex.setXY(j,...uv(liner,drawer?1-y/liner.w:x/liner.w,drawer?x/liner.h:y/liner.h));
      }
      const mesh=new T.Mesh(geo,folder.faceMat);mesh.name=liner.name;mesh.receiveShadow=true;mesh.castShadow=true;mesh.userData={sourcePanelId:liner.id,accessory:'rigid-liner',previewOffsetMm:LINER_OFFSET};group.add(mesh);
    }
    if(prefix==='base'&&production.insert){
      const i=production.insert,{x,y,w,d,h,t:q,left,right,top}=i;
      const board=(id,cx,cy,cz,lx,ly,lz)=>{
        const part=parts.get(id),g=new T.BoxGeometry(lx,ly,lz),tex=g.attributes.uv;
        for(let j=0;j<tex.count;j++)tex.setXY(j,...uv(part,tex.getX(j),tex.getY(j)));
        // Use the board core on cut edges. White on white can hide the divider in a top view.
        const normal=id==='insert-floor'?2:['insert-left','insert-right','insert-divider'].includes(id)?0:1;
        if(production.fit)g.groups.forEach((side,index)=>{side.materialIndex=Math.floor(index/2)===normal?0:1;});
        const m=new T.Mesh(g,production.fit?[folder.faceMat,folder.coreMat]:folder.faceMat);m.position.set(cx,cy,cz);m.castShadow=true;m.receiveShadow=true;m.name=part.name;m.userData={accessory:'rigid-insert',sourcePanelId:id,thicknessMm:q,dimensionSource:'assumed'};group.add(m);
      };
      board('insert-floor',x+w/2,y+d/2,-q/2-.1,w,d,q);
      const z=-(h+q)/2-.1,wall=h-q;
      board('insert-back',x+w/2,y+q/2,z,w,q,wall);board('insert-front',x+w/2,y+d-q/2,z,w,q,wall);
      board('insert-left',x+q/2,y+d/2,z,q,d-2*q,wall);board('insert-right',x+w-q/2,y+d/2,z,q,d-2*q,wall);
      board('insert-divider',x+q+left+q/2,y+d/2,z,q,d-2*q,wall);
      board('insert-cross',x+2*q+left+right/2,y+q+top+q/2,z,right,q,wall);
    }
    if(group.children.length){pc.pg.add(group);groups.push(group);}
  }
  return groups;
}

// Box3.setFromObject 包含隐藏网格；落地须只计算当前可见实体。
export function groundVisibleObject(T,root,groundY=0) {
  root.position.y=0;root.updateWorldMatrix(true,true);
  const bounds=new T.Box3();
  root.traverseVisible(o=>{if(o.isMesh&&o.geometry){if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();bounds.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));}});
  if(!bounds.isEmpty())root.position.y=groundY-bounds.min.y;
  root.updateWorldMatrix(true,true);return bounds;
}
