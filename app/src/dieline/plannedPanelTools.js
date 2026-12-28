import {panelBoundaryLines} from './panelBoundaryLines.js';
// 后续结构家族共用的面板契约工具；保持毫米几何与 UV 同源，不包含具体盒型判断。
export const mm=(key,label,meaning,min,max,value,step=1)=>({key,label,meaning,minimum:min,maximum:max,default:value,step,unit:'mm',role:'manufacturing'});
export const meta=(panelId,role='design')=>({panelId,role,surface:'outside',up:'top'});
export const rect=(w,h)=>[[0,0],[w,0],[w,h],[0,h]];
export const flatten=n=>[n,...(n.kids||[]).flatMap(flatten)];
export const features=(s,e)=>({...Object.fromEntries(e.featureSpecs.map(p=>[p.key,p.default])),...s.parameterValues});
export function validParams(s,e){const v={...s,...features(s,e)};for(const p of [...e.parameters.dimensions,...e.parameters.construction,...e.featureSpecs])if(!Number.isFinite(v[p.key])||v[p.key]<p.minimum||v[p.key]>p.maximum)return `${p.label}须在 ${p.minimum}–${p.maximum} ${p.unit} 范围内`;return '';}
const ROT={far:0,near:180,xmin:90,xmax:270},OUT={0:'+v',90:'-u',180:'-v',270:'+u'};
// 从真实 Folder 局部轮廓还原刀版多边形，避免多层旋转时只有包围矩形相同而异形轮廓不同。
export function annotateTree(root){
 const visit=(n,parent,rotation=0)=>{const r=parent?(rotation+ROT[n.edge])%360:(n.uvRot||0),len=parent?(n.len??(['far','near'].includes(n.edge)?parent.lx:parent.ly)):n.lx,out=parent?n.out:n.ly;
  const d=OUT[r],flip=n.uvFrame?.flip??(((d==='+v'&&n.attach==='b')||(d==='-v'&&n.attach==='t')?'v':'')+((d==='+u'&&n.attach==='l')||(d==='-u'&&n.attach==='r')?'u':'')),rotationUV=n.uvFrame?.rotation??r;
  const toFlat=([x,y])=>{const u=x/len,v=y/out;let [a,b]=rotationUV===0?[u,v]:rotationUV===90?[1-v,u]:rotationUV===180?[1-u,1-v]:[v,1-u];if(flip.includes('u'))a=1-a;if(flip.includes('v'))b=1-b;return[n.uv[0]+a*n.uv[2],n.uv[1]+(1-b)*n.uv[3]];};
  n.flatPts=(n.outline||rect(len,out)).map(toFlat);n.flatCreases=(n.localCreases||[]).map(line=>line.map(toFlat));
  for(const kid of n.kids||[])visit(kid,{lx:len,ly:out},r);
 };visit(root);return root;
}
// 连片模板：按同一组端点分段；树中铰接共边为压痕，其余接触边裁开。
export function drawPanels(c,nodes){
 for(const n of nodes){const p=n.flatPts; c.fill(p);c.region(p,{...meta(n.panelId,n.role),up:n.up||'top'});c.label(n.uv[0]+n.uv[2]/2,n.uv[1]+n.uv[3]/2,n.name||n.panelId,2.8);for(const h of n.holes||[])c.hole({...h,panelId:n.panelId,cx:n.uv[0]+h.cx,cy:n.uv[1]+h.cy});for(const h of n.cutouts||[])c.cutout({...h,panelId:n.panelId,pts:h.pts.map(([x,y])=>[x+n.uv[0],y+n.uv[1]])});for(const line of n.flatCreases||[])c.crease(line);}
 for(const l of panelBoundaryLines(nodes.map(node=>({node,pts:node.flatPts}))))c[l.t](l.pts);
 const xs=nodes.flatMap(n=>n.flatPts.map(p=>p[0])),ys=nodes.flatMap(n=>n.flatPts.map(p=>p[1]));c.dimH(Math.min(...xs),Math.max(...xs),Math.max(...ys)+12,`开料跨度 ${c.fmt(Math.max(...xs)-Math.min(...xs))}`);
}
