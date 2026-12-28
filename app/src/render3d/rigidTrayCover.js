// 天地盖成品包覆：跨过灰板搭接台阶的连续外表面，保留开口与原板件。
// 厚度/圆角仅为预览参考；不生成生产面纸裁片或修改灰板开料。
// 仅为避免外表面与灰板共面闪烁，不能作为面纸或胶层厚度。
export const RIGID_COVER_OFFSET=.12;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
import { rigidWrapPoint } from '../dieline/rigidProduction.js';

export function buildRigidTrayCovers(folder,pieces){
  const T=folder.T,covers=[];
  for(const pc of pieces){
    if(!pc.trayCover)continue;
    const {lx:L,ly:W}=pc.tree,H=pc.trayCover.height,t=folder._t,e=RIGID_COVER_OFFSET;
    // L1 的直角板芯必须完全留在圆角内，三面相交处需要 √3 × (r − e) < r。
    const r=pc.rigidProduction?.fit ? 2*e : Math.min(.6,t/2);
    const a=-t-e,b=L+t+e,c=-t-e,d=W+t+e,top=t+e,bottom=-H-e,z=top-r;
    const group=new T.Group();group.name='天地盖 · 连续裱纸包覆';group.visible=false;
    const rootMesh=pc.pg.children.find(n=>n.isMesh),walls=folder.nodes.filter(n=>n.piece===pc);
    // 在各板件完全立起的坐标系中建立图稿映射，随后恢复展开姿态。
    for(const n of walls)n.fg.rotation.x=n.sign*n.angle;
    pc.pg.updateMatrixWorld(true);
    // 分件旧稿没有跨边图案。仅沿板边延展邻近可见色，平面内保持原始毫米坐标。
    const inset=.4;
    const sourceMap=mesh=>{
      const inverse=new T.Matrix4().multiplyMatrices(mesh.matrixWorld.clone().invert(),pc.pg.matrixWorld);
      return p=>{
        const q=new T.Vector3(...p).applyMatrix4(inverse),[w,h]=mesh._previewSize;
        const [x,y]=mesh._previewMap(clamp(q.x,inset,w-inset),clamp(q.y,inset,h-inset)),[sx,sy,ex,ey]=folder.sbb;
        return [(x-sx)/(ex-sx),1-(y-sy)/(ey-sy)];
      };
    };
    const wrap=pc.rigidProduction?.parts.find(p=>p.id===`${pc.asm?'lid':'base'}-wrap`);
    const mapWrap=edge=>p=>{const [x,y]=rigidWrapPoint(wrap,t,p,edge),[sx,sy,ex,ey]=folder.sbb;return [(x-sx)/(ex-sx),1-(y-sy)/(ey-sy)];};
    const topMap=wrap?mapWrap('top'):sourceMap(rootMesh),wallMap=Object.fromEntries(walls.map(n=>[n.spec.edge,wrap?mapWrap(n.spec.edge):sourceMap(n.mesh)]));
    for(const n of walls)n.fg.rotation.x=0;
    pc.pg.updateMatrixWorld(true);
    const panelId=key=>wrap?.id || walls.find(n=>n.spec.edge===key).spec.panelId;
    // Keep the 0.12 mm display offset out of the printed area. Only the lip
    // and return may sample beyond the wall height. A hidden tab has no outer UV.
    const exterior=map=>wrap?.outline?([x,y,h])=>map([
      clamp(x,-t+e,L+t-e),clamp(y,-t+e,W+t-e),clamp(h,-H,t)
    ]):map;
    const segments=length=>folder.hasEmb?Math.max(40,Math.min(240,Math.round(length*2.2))):1;
    // 在灰板边缘插入采样节点，避免把边缘延展量均摊到整张贴图。
    const grid=(lo,hi,first,last)=>{
      const count=segments(hi-lo),values=Array.from({length:count+1},(_,i)=>i/count);
      if(wrap?.outline)for(const n of [first,last])if(n>lo&&n<hi)values.push((n-lo)/(hi-lo));
      if(!wrap)for(const n of [first+inset,last-inset])if(n>lo&&n<hi)values.push((n-lo)/(hi-lo));
      return [...new Set(values)].sort((a,b)=>a-b);
    };
    const patch=(name,us,vs,point,map,sourcePanelId)=>{
      const nu=us.length ? us.length-1 : us, nv=vs.length ? vs.length-1 : vs;
      const positions=[],normals=[],uvs=[],indices=[];
      for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
        const u=us[i]??i/nu, v=vs[j]??j/nv, {p,n}=point(u,v);positions.push(...p);normals.push(...n);uvs.push(...map(p,u,v));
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
    patch('包覆顶面',grid(a+r,b-r,0,L),grid(c+r,d-r,0,W),(u,v)=>({p:[a+r+(b-a-2*r)*u,c+r+(d-c-2*r)*v,top],n:[0,0,1]}),topMap,wrap?.id||pc.tree.panelId);
    for(const [axis,lo,hi,start,end,negative,positive] of [[0,a,b,c,d,'xmin','xmax'],[1,c,d,a,b,'near','far']]){
      for(const sign of [-1,1]){
        const key=sign<0?negative:positive,edge=sign<0?lo:hi,center=edge-sign*r,map=wallMap[key];
        const point=(along,across,height)=>axis===0?[across,along,height]:[along,across,height];
        const normal=(across,height)=>axis===0?[across,0,height]:[0,across,height];
        const length=axis===0?W:L, alongGrid=wrap?.outline?grid(start+r,end-r,e,length-e):grid(start+r,end-r,0,length);
        const along=u=>start+r+(end-start-2*r)*u;
        patch('连续侧面',alongGrid,grid(bottom,z,-H,0),(u,v)=>({
          p:point(along(u),edge,bottom+(z-bottom)*v),n:normal(sign,0)
        }),exterior(map),panelId(key));
        // 弧面与平面共享端点。整张裱纸沿弧连续过渡，分件时使用相邻墙板的边色。
        const arcMap=(p,u,v)=>{
          if(!wrap)return map(p);
          const from=topMap(point(along(u),center,top)),to=map(point(along(u),edge,z));
          return from.map((x,i)=>x+(to[i]-x)*v);
        };
        patch('盖沿圆弧',alongGrid,12,(u,v)=>{
          const theta=v*Math.PI/2;
          return {p:point(along(u),center+sign*r*Math.sin(theta),z+r*Math.cos(theta)),n:normal(sign*Math.sin(theta),Math.cos(theta))};
        },arcMap,panelId(key));
        // 盒口逐边展开，板厚 t 占用包边，余量沿内壁向下返折。仍保留中间开口。
        const inside=sign<0?e:(axis===0?L:W)-e;
        const rimMap=(p,u,v)=>{
          const q=[p[0],p[1],-H-t*v];
          // 修角后返口比外墙短两个板厚。边角从实际返口的末端延色，不能采到白色废边。
          if(wrap?.outline)q[1-axis]=clamp(q[1-axis],e,length-e);
          return map(q);
        };
        patch('连续包口',alongGrid,1,(u,v)=>({
          p:point(along(u)*(1-v)+(e+(length-2*e)*u)*v,edge+(inside-edge)*v,bottom),n:[0,0,-1]
        }),rimMap,panelId(key));
        // 预览用的返折不可超过实际内深。
        const turn=pc.trayCover.innerReturnMm;
        patch('盒口内翻边',grid(e,length-e,0,length),1,(u,v)=>({
          p:point(e+(length-2*e)*u,inside,bottom+turn*v),n:normal(-sign,0)
        }),(p,u,v)=>map([p[0],p[1],-H-t-turn*v]),panelId(key));
      }
    }
    for(const sx of [-1,1])for(const sy of [-1,1]){
      const x=sx<0?a+r:b-r,y=sy<0?c+r:d-r;
      // 先贴的角搭口在端墙下不可见。圆角只从相邻正面延色，不能把搭口图文贴在成品外面。
      const key=sy<0?'near':'far',map=wallMap[key],source=panelId(key);
      const corner=(u,height)=>{
        const angle=u*Math.PI/2,n=[sx*Math.cos(angle),sy*Math.sin(angle),0];
        return {p:[x+r*n[0],y+r*n[1],height],n};
      };
      patch('竖向圆角',12,grid(bottom,z,-H,0),(u,v)=>corner(u,bottom+(z-bottom)*v),exterior(map),source);
      patch('三面圆角',12,12,(u,v)=>{
        const theta=u*Math.PI/2,phi=v*Math.PI/2,n=[sx*Math.sin(theta)*Math.cos(phi),sy*Math.sin(theta)*Math.sin(phi),Math.cos(theta)];
        return {p:[x+r*n[0],y+r*n[1],z+r*n[2]],n};
      },exterior(map),source);
      patch('包口圆角',12,1,(u,v)=>({
        p:v?[sx<0?e:L-e,sy<0?e:W-e,bottom]:corner(u,bottom).p,n:[0,0,-1]
      }),(p,u,v)=>map([wrap?.outline?clamp(p[0],e,L-e):p[0],p[1],-H-t*v]),source);
    }
    group.userData={accessory:'rigid-tray-cover',previewOffsetMm:e,previewRadiusMm:r,productionCut:false,turnInMm:pc.trayCover.turnInMm,innerReturnMm:pc.trayCover.innerReturnMm,...(wrap?{sourcePanelId:wrap.id}: {})};
    pc.pg.add(group);covers.push(group);
  }
  return covers;
}

export function applyRigidTrayCovers(covers,fold){for(const cover of covers)cover.visible=fold>=68;}
