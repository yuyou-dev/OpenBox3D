// 五金只作为采购装配示意附着在灰板上；没有纸件panelId，不进入刀版、DXF或物料裁件数。
export function attachCaseHardware(folder,mesh,spec){
 if(!spec.caseHardware?.length)return;const T=folder.T,t=folder._t,H=spec.uv[3];
 const material=new T.MeshStandardMaterial({color:'#aaa69b',metalness:.8,roughness:.35}),make=(geometry,position)=>{const m=new T.Mesh(geometry,material);m.position.set(...position);m.userData.accessory='rope-preview';m.userData.purchasedHardware=true;m.castShadow=true;mesh.add(m);return m;};
 for(const p of spec.caseHardware){const x=p.cx,y=H-p.cy;
  if(p.type==='handle'){const a=new T.Vector3(x-p.pitch/2,y,t+2),b=new T.Vector3(x+p.pitch/2,y,t+2),curve=new T.CubicBezierCurve3(a,new T.Vector3(a.x,y,t+p.rise),new T.Vector3(b.x,y,t+p.rise),b);make(new T.TubeGeometry(curve,28,3,8,false),[0,0,0]);for(const xx of[a.x,b.x])make(new T.BoxGeometry(14,10,3),[xx,y,t+2]);}
  else{const span=p.span;make(new T.BoxGeometry(p.type==='hinge'?20:15,span,2),[x,y+span/2-2,t+2]);if(p.type==='hinge'){const m=make(new T.CylinderGeometry(2.5,2.5,23,12),[x,y+span/2,t+4]);m.rotation.z=Math.PI/2;}else make(new T.BoxGeometry(10,10,4),[x,y+span/2,t+5]);}
 }
}
