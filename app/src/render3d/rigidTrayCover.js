// 天地盖成品包覆：跨过灰板搭接台阶的连续外表面，保留开口与原板件。
// 厚度/圆角仅为预览参考；不生成生产面纸裁片或修改灰板开料。
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
import { rigidWrapPoint } from '../dieline/rigidProduction.js';

export function buildRigidTrayCovers(folder,pieces){
  const T=folder.T,covers=[];
  for(const pc of pieces){
    if(!pc.trayCover)continue;
    const {lx:L,ly:W}=pc.tree,H=pc.trayCover.height,t=folder._t,e=.12,r=Math.min(.6,t/2);
    const a=-t-e,b=L+t+e,c=-t-e,d=W+t+e,top=t+e,bottom=-H-e,z=top-r;
    const group=new T.Group();group.name='天地盖 · 连续裱纸包覆';group.visible=false;
    const rootMesh=pc.pg.children.find(n=>n.isMesh),walls=folder.nodes.filter(n=>n.piece===pc);
    // 在各板件完全立起的坐标系中建立图稿映射，随后恢复展开姿态。
    for(const n of walls)n.fg.rotation.x=n.sign*n.angle;
    pc.pg.updateMatrixWorld(true);
    const sourceMap=mesh=>{
      const inverse=new T.Matrix4().multiplyMatrices(mesh.matrixWorld.clone().invert(),pc.pg.matrixWorld);
      return p=>{
        const q=new T.Vector3(...p).applyMatrix4(inverse),[w,h]=mesh._previewSize;
        const [x,y]=mesh._previewMap(clamp(q.x,0,w),clamp(q.y,0,h)),[sx,sy,ex,ey]=folder.sbb;
        return [(x-sx)/(ex-sx),1-(y-sy)/(ey-sy)];
      };
    };
    const wrap=pc.rigidProduction?.parts.find(p=>p.id===`${pc.asm?'lid':'base'}-wrap`);
    const mapWrap=edge=>p=>{const [x,y]=rigidWrapPoint(wrap,t,p,edge),[sx,sy,ex,ey]=folder.sbb;return [(x-sx)/(ex-sx),1-(y-sy)/(ey-sy)];};
    const topMap=wrap?mapWrap('top'):sourceMap(rootMesh),wallMap=Object.fromEntries(walls.map(n=>[n.spec.edge,wrap?mapWrap(n.spec.edge):sourceMap(n.mesh)]));
    for(const n of walls)n.fg.rotation.x=0;
    pc.pg.updateMatrixWorld(true);
    const paper=()=>folder.innerUV;
    const segments=length=>folder.hasEmb?Math.max(40,Math.min(240,Math.round(length*2.2))):1;
    const patch=(name,nu,nv,point,map,sourcePanelId)=>{
      const positions=[],normals=[],uvs=[],indices=[];
      for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
        const {p,n}=point(i/nu,j/nv);positions.push(...p);normals.push(...n);uvs.push(...map(p));
      }
      const triangle=(i,j,k)=>{
        const p=new T.Vector3().fromArray(positions,i*3),u=new T.Vector3().fromArray(positions,j*3).sub(p),v=new T.Vector3().fromArray(positions,k*3).sub(p),cross=u.cross(v);
        if(cross.lengthSq()<1e-14)return;
        const n=new T.Vector3().fromArray(normals,i*3);
        indices.push(...(cross.dot(n)>0?[i,j,k]:[i,k,j]));
      };
      for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const q=j*(nu+1)+i;triangle(q,q+1,q+nu+2);triangle(q,q+nu+2,q+nu+1);}
      const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);
      const mesh=new T.Mesh(geometry,folder.faceMat);mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;
      mesh.userData={accessory:'rigid-tray-cover',sourcePanelIds:wrap?[wrap.id]:[pc.tree.panelId,...pc.tree.kids.map(n=>n.panelId)],...(sourcePanelId?{sourcePanelId}:{}),productionCut:false};group.add(mesh);
    };
    patch('包覆顶面',segments(L),segments(W),(u,v)=>({p:[a+r+(b-a-2*r)*u,c+r+(d-c-2*r)*v,top],n:[0,0,1]}),topMap,wrap?.id||pc.tree.panelId);
    for(const [axis,lo,hi,start,end,negative,positive] of [[0,a,b,c,d,'xmin','xmax'],[1,c,d,a,b,'near','far']]){
      for(const sign of [-1,1]){
        const key=sign<0?negative:positive,edge=sign<0?lo:hi,center=edge-sign*r,map=wallMap[key];
        const point=(along,across,height)=>axis===0?[across,along,height]:[along,across,height];
        const normal=(across,height)=>axis===0?[across,0,height]:[0,across,height];
        patch('连续侧面',segments(end-start),segments(H),(u,v)=>({p:point(start+r+(end-start-2*r)*u,edge,bottom+(z-bottom)*v),n:normal(sign,0)}),map,wrap?.id||walls.find(n=>n.spec.edge===key).spec.panelId);
        patch('盖沿圆弧',segments(end-start),12,(u,v)=>{const theta=v*Math.PI/2;return {p:point(start+r+(end-start-2*r)*u,center+sign*r*Math.sin(theta),z+r*Math.cos(theta)),n:normal(sign*Math.sin(theta),Math.cos(theta))};},wrap?map:paper);
      }
    }
    for(const sx of [-1,1])for(const sy of [-1,1]){
      const x=sx<0?a+r:b-r,y=sy<0?c+r:d-r;
      patch('竖向圆角',12,segments(H),(u,v)=>{const angle=u*Math.PI/2,n=[sx*Math.cos(angle),sy*Math.sin(angle),0];return {p:[x+r*n[0],y+r*n[1],bottom+(z-bottom)*v],n};},paper);
      patch('三面圆角',12,12,(u,v)=>{const theta=u*Math.PI/2,phi=v*Math.PI/2,n=[sx*Math.sin(theta)*Math.cos(phi),sy*Math.sin(theta)*Math.sin(phi),Math.cos(theta)];return {p:[x+r*n[0],y+r*n[1],z+r*n[2]],n};},paper);
    }
    // 盒口环面跨过四块墙板端部缺角，中间保持开口，并翻入内壁一小段。
    const rim=new T.Shape();rim.moveTo(a+r,c);rim.lineTo(b-r,c);rim.absarc(b-r,c+r,r,-Math.PI/2,0,false);rim.lineTo(b,d-r);rim.absarc(b-r,d-r,r,0,Math.PI/2,false);rim.lineTo(a+r,d);rim.absarc(a+r,d-r,r,Math.PI/2,Math.PI,false);rim.lineTo(a,c+r);rim.absarc(a+r,c+r,r,Math.PI,Math.PI*1.5,false);
    const hole=new T.Path();hole.moveTo(e,e);hole.lineTo(e,W-e);hole.lineTo(L-e,W-e);hole.lineTo(L-e,e);hole.closePath();rim.holes.push(hole);
    const rimGeometry=new T.ShapeGeometry(rim,12),rp=rimGeometry.attributes.position,rn=rimGeometry.attributes.normal,ru=rimGeometry.attributes.uv,ri=rimGeometry.index;
    for(let i=0;i<rp.count;i++){rp.setZ(i,bottom);rn.setXYZ(i,0,0,-1);ru.setXY(i,...folder.innerUV);}
    for(let i=0;i<ri.count;i+=3){const j=ri.getX(i+1);ri.setX(i+1,ri.getX(i+2));ri.setX(i+2,j);}
    const rimMesh=new T.Mesh(rimGeometry,folder.faceMat);rimMesh.name='连续包口';rimMesh.userData={accessory:'rigid-tray-cover',productionCut:false};rimMesh.castShadow=true;rimMesh.receiveShadow=true;group.add(rimMesh);
    for(const [axis,length,across] of [[0,W,L],[1,L,W]])for(const sign of [-1,1]){
      patch('盒口内翻边',1,1,(u,v)=>{const along=e+(length-2*e)*u,edge=sign<0?e:across-e,height=bottom+(wrap?Math.max(0,wrap.turn-t):1.5)*v;return {p:axis===0?[edge,along,height]:[along,edge,height],n:axis===0?[-sign,0,0]:[0,-sign,0]};},wrap?p=>{const key=axis===0?(sign<0?'xmin':'xmax'):(sign<0?'near':'far');return mapWrap(key)([p[0],p[1],bottom-(p[2]-bottom)-t]);}:paper);
    }
    group.userData={accessory:'rigid-tray-cover',previewOffsetMm:e,previewRadiusMm:r,productionCut:false,...(wrap?{sourcePanelId:wrap.id,turnInMm:wrap.turn}: {})};
    pc.pg.add(group);covers.push(group);
  }
  return covers;
}

export function applyRigidTrayCovers(covers,fold){for(const cover of covers)cover.visible=fold>=68;}
