import {OBB} from 'three/addons/math/OBB.js';

function solids(objects,eps=.001){
 const boxes=[];
 for(const [id,m] of objects){
   if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();
   const b=new OBB().fromBox3(m.geometry.boundingBox);
   if(b.halfSize.toArray().some(x=>x<eps))continue;
   b.halfSize.addScalar(-eps);
   b.center.applyMatrix4(m.matrixWorld);
   b.rotation.setFromMatrix4(m.matrixWorld);
   boxes.push([id,b]);
 }
 return boxes;
}
export function intersections(objects){
 const boxes=solids(objects),pairs=[];
 for(let j=1;j<boxes.length;j++)for(let i=0;i<j;i++){
  const [a,q]=boxes[i],[b,r]=boxes[j];
  if(q.intersectsOBB(r,1e-9))pairs.push(a+'|'+b);
 }
 return pairs;
}
export function inside(poly,[u,v]){
 let yes=false;
 for(let i=0;i<poly.length;i++){
 const [a,b]=poly[i],[c,d]=poly[(i+1)%poly.length],p=Math.max(0,Math.min(1,((u-a)*(c-a)+(v-b)*(d-b))/((c-a)**2+(d-b)**2)));
 if(Math.hypot(u-a-(c-a)*p,v-b-(d-b)*p)<.001)return true;
 if((b>v)!=(d>v)&&u<(c-a)*(v-b)/(d-b)+a)yes=!yes;
 }
 return yes;
}
