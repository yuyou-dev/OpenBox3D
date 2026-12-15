// 扇匣装配关联展示：只移动真实灰板，完整保留两半托和六食匣；不是连片刀模。
import {bboxOfPts} from './containers.js';
const center=b=>[(b[0]+b[2])/2,(b[1]+b[3])/2];
export function moonFanOverviewOf(s,t,sourceG,options={}){
 if(s.tpl!=='custom-moon-fan')return null;
 const gap=options.gap??Math.max(3,t+1);if(!Number.isFinite(gap)||gap<0)throw Error('整体示意间隙须为非负毫米数');
 const aisle=Math.max(24,3*gap),panels=new Map(sourceG.panels.map(p=>[p.panelId,p])),records=[],links=[],labels=[],assemblies=[];
 const shape=id=>{const p=panels.get(id);if(!p)throw Error(`扇匣整体示意缺少真实面板 ${id}`);const b=bboxOfPts(p.pts);return {panelId:id,w:b[2]-b[0],h:b[3]-b[1],angle:0};};
 const rectOf=p=>[p.target[0]-p.w/2,p.target[1]-p.h/2,p.target[0]+p.w/2,p.target[1]+p.h/2];
 const bounds=rs=>bboxOfPts(rs.flatMap(p=>{const b=rectOf(p);return[[b[0],b[1]],[b[2],b[3]]];}));
 const add=(list,id,x,y,group)=>{const p={...shape(id),target:[x,y],group};list.push(p);return p;};
 const join=(a,b)=>{const dx=b.target[0]-a.target[0],dy=b.target[1]-a.target[1],edge=(p,sign)=>{const k=Math.min(dx?p.w/2/Math.abs(dx):Infinity,dy?p.h/2/Math.abs(dy):Infinity);return[p.target[0]+sign*dx*k,p.target[1]+sign*dy*k];};links.push([edge(a,1),edge(b,-1)]);};
 const row=(list,ids,y,group)=>{const sizes=ids.map(shape),width=sizes.reduce((n,p)=>n+p.w,0)+gap*(ids.length-1),height=Math.max(...sizes.map(p=>p.h));let x=-width/2;const added=sizes.map(p=>{const q=add(list,p.panelId,x+p.w/2,y+height/2,group);x+=p.w+gap;return q;});for(let i=1;i<added.length;i++)join(added[i-1],added[i]);return{added,height};};
 const move=(list,dx,dy,startLinks,startLabels)=>{for(const p of list){p.target[0]+=dx;p.target[1]+=dy;}for(const line of links.slice(startLinks))for(const p of line){p[0]+=dx;p[1]+=dy;}for(const p of labels.slice(startLabels)){p.x+=dx;p.y+=dy;}};
 let nextX=0;
 for(const [prefix,title]of[['upper','上瓣 · 外封面与三枚食匣'],['lower','下瓣 · 外背面与三枚食匣']]){
  const groupRecords=[],linkStart=links.length,labelStart=labels.length,shellTitle=title.split(' · ')[0]+'托盘',base=shape(`${prefix}-base`),root=add(groupRecords,base.panelId,0,base.h/2,shellTitle);
  let y=base.h+gap;const spine=row(groupRecords,[`${prefix}-wall-18`],y,shellTitle);join(root,spine.added[0]);y+=spine.height+gap;
  for(let band=0;band<2;band++){const r=row(groupRecords,Array.from({length:9},(_,i)=>`${prefix}-wall-${band*9+i}`),y,shellTitle);join(spine.added[0],r.added[4]);y+=r.height+gap;}
  const shellBounds=bounds(groupRecords);labels.push({x:0,y:-12,name:shellTitle,fs:4});
  let caddyY=0;const shellRoot=root;
  for(let index=1;index<=3;index++){
   const id=`${prefix}-caddy-${index}`,name=`${prefix==='upper'?'上':'下'}${index}食匣 · 固定底／围板／可揭盖`,list=[],li=links.length,la=labels.length,bottom=shape(id+'-bottom'),lid=shape(id+'-lid');
   const a=add(list,bottom.panelId,-(gap+lid.w)/2,bottom.h/2,name),b=add(list,lid.panelId,(gap+bottom.w)/2,lid.h/2,name);join(a,b);
   let rowY=Math.max(bottom.h,lid.h)+gap;
   for(const ids of[Array.from({length:5},(_,i)=>id+'-wall-'+i),Array.from({length:4},(_,i)=>id+'-wall-'+(i+5))]){const r=row(list,ids,rowY,name);join(a,r.added[0]);rowY+=r.height+gap;}
   const bb=bounds(list),dx=shellBounds[2]+aisle-bb[0],dy=caddyY-bb[1];labels.push({x:(bb[0]+bb[2])/2,y:bb[1]-9,name:`${prefix==='upper'?'上':'下'}${index}食匣`,fs:4});move(list,dx,dy,li,la);groupRecords.push(...list);join(shellRoot,a);caddyY+=bb[3]-bb[1]+aisle;
  }
  const bb=bounds(groupRecords),dx=nextX-bb[0],dy=20-bb[1];move(groupRecords,dx,dy,linkStart,labelStart);records.push(...groupRecords);assemblies.push({id:prefix,title,bounds:[bb[0]+dx,bb[1]+dy,bb[2]+dx,bb[3]+dy],panelIds:groupRecords.map(p=>p.panelId)});nextX+=bb[2]-bb[0]+aisle*2;
 }
 if(records.length!==panels.size||new Set(records.map(p=>p.panelId)).size!==panels.size)throw Error('扇匣整体示意必须完整覆盖所有真实面板');
 return{records,labels,assemblies,displayGap:gap,connectionPath:links.map(line=>'M'+line.map(p=>p.join(' ')).join('L')).join(' ')};
}
