import {bboxOfPts, frameOf, sheetPoint, localPoint} from './panelSpace.js';
import {coveredIntervals} from './segmentCoverage.js';
import {bboxOf} from './layers.js';

const close=(a,b)=>Math.abs(a-b)<.001;
const sides=['top','right','bottom','left'];
const corners=([x,y,X,Y])=>[[x,y],[X,y],[X,Y],[x,Y]];
const edges=pts=>pts.map((a,i)=>[a,pts[(i+1)%pts.length]]);
const edgeLines=(g,type)=>g.segs.filter(s=>s.t===type).flatMap(s=>s.pts.slice(1).map((p,i)=>[s.pts[i],p]));
const anchors={
  'top-left':[0,0],top:[.5,0],'top-right':[1,0],left:[0,.5],center:[.5,.5],right:[1,.5],
  'bottom-left':[0,1],bottom:[.5,1],'bottom-right':[1,1]
};
export const anchorNames=Object.keys(anchors);

// 裱纸、内贴、内托是独立的平面毛坯。用各自的刀版坐标，不能推断成盒正读。
export function placementFrame(panel) {
  if (!panel.up && ['wrap', 'liner', 'insert'].includes(panel.productionKind)) {
    return { ...frameOf({ ...panel, up: 'top' }), basis: 'sheet' };
  }
  return frameOf(panel);
}

// Only actual shared straight creases are bridges. Overlapping bounding boxes
// and seams that meet only after gluing never make a continuous printing strip.
export function panelBridges(g) {
  const creases=edgeLines(g,'crease'),cuts=edgeLines(g,'cut'),result=[];
  const panels=g.panels.map(p=>({...p,bounds:bboxOfPts(p.pts),edges:edges(p.pts)}));
  for (const p of panels) for (const q of panels) {
    if (q===p) continue;
    const [x,y,X,Y]=p.bounds,[l,t,r,b]=q.bounds;
    const axis=close(X,l)?1:close(Y,t)?2:0;
    if (!axis) continue;
    const start=axis===1?Math.max(y,t):Math.max(x,l);
    const end=axis===1?Math.min(Y,b):Math.min(X,r);
    if (end-start<.05) continue;
    const pts=axis===1?[[X,start],[X,end]]:[[start,Y],[end,Y]];
    const full=lines=>{
      const {L,out}=coveredIntervals(...pts,lines);
      return out.length===1 && close(out[0][1]-out[0][0],L);
    };
    if (!full(creases)||!full(p.edges)||!full(q.edges)||coveredIntervals(...pts,cuts).out.length) continue;
    result.push({from:p.panelId,to:q.panelId,edge:sides[axis],opposite:sides[(axis+2)%4],pts});
  }
  return result;
}

function stripOf(g,ids) {
  const bridges=panelBridges(g);
  const panels=ids.map(id=>g.panels.find(p=>p.panelId===id));
  let direction;
  for(let i=1;i<ids.length;i++){
    const link=bridges.find(b=>b.from===ids[i-1]&&b.to===ids[i]);
    if(!link || direction && link.edge!==direction) throw Error(`${ids[i-1]} → ${ids[i]} 不是按刀版从左至右或从上至下的连续压线，请在切口、糊缝或独立件处分开图稿`);
    direction=link.edge;
  }
  const pts=corners(bboxOfPts(panels.flatMap(p=>p.pts)));
  const area=ps=>Math.abs(ps.reduce((sum,[x,y],i)=>sum+x*ps[(i+1)%ps.length][1]-y*ps[(i+1)%ps.length][0],0))/2;
  if(!close(panels.reduce((sum,p)=>sum+area(p.pts),0),area(pts))) throw Error('跨面区域不是连续矩形，请按实际面板拆分');
  return {up:'top',pts};
}

// 纸上区域只决定落位方向和坐标，裁切仍由整张纸承担，图案可连续越过棱线。
export function wrapFrame(g,panelId,faceId,area) {
  const face=g.rigidProduction?.faces.find(f=>f.id===faceId&&f.panelId===panelId);
  if(!face)throw Error(`面纸 ${panelId} 不含定位区 ${faceId}`);
  const frame=frameOf(face);
  if(area==='visible'&&face.coveredFromTopMm){
    if(face.coveredFromTopMm>=frame.height)throw Error('合盖后完全遮挡，请重新选择落位区域');
    frame.origin=sheetPoint(frame,0,face.coveredFromTopMm);
    frame.height-=face.coveredFromTopMm;
  }
  if(area==='turn'&&!['lid-top','base-bottom'].includes(face.id)){
    if(panelId==='base-wrap')frame.origin=sheetPoint(frame,0,-face.turn);
    frame.height+=face.turn;
  }
  return frame;
}

// 手调后保留整纸中的面位。以阅读坐标记录中心与角度，裁切仍由整张外裱纸控制。
export function movedPaperPlacement(layer,g) {
  const {faceId,area,panelId}=layer.placement;
  if(!g.rigidProduction||!faceId||layer.panelId!==panelId||layer.scope==='sheet')return undefined;
  const frame=wrapFrame(g,panelId,faceId,area);
  const [x,y,w,h]=bboxOf(layer),[cx,cy]=localPoint(frame,x+w/2,y+h/2);
  return {panelId,faceId,area,angle:(layer.rot||0)-frame.angle,dxMm:cx-frame.width/2,dyMm:cy-frame.height/2};
}

export function placeLayer(layer,g) {
  const {panelId,across=[],anchor='center',dxMm=0,dyMm=0,angle=0,widthRatio,heightRatio,sizeRatio}=layer.placement;
  const panel=g.panels.find(p=>p.panelId===panelId);
  if(!panel) throw Error(`排版面 ${panelId} 不存在，请查询 geometry.panels`);
  const {faceId,area}=layer.placement;
  if(faceId&&across.length)throw Error('面纸定位区不能跨不同裁片');
  const frame=faceId?wrapFrame(g,panelId,faceId,area):placementFrame(across.length?stripOf(g,[panelId,...across]):panel);
  if(area==='stock'){
    if(!['wrap','liner'].includes(panel.productionKind)||across.length||faceId)throw Error('整纸出血仅用于独立外裱纸和内贴');
    const b=g.rigidProduction.bleed;
    frame.origin=sheetPoint(frame,-b,-b);
    frame.width+=2*b;
    frame.height+=2*b;
  }
  const out={...layer,rot:frame.angle+angle};
  if (across.length) {out.scope='sheet';delete out.panelId;}
  else {out.panelId=panelId;delete out.scope;}
  if (layer.kind==='text') {
    if (widthRatio!=null || heightRatio!=null) throw Error('文字用 size 或 sizeRatio 指定字号');
    if(sizeRatio!=null) out.size=Math.min(frame.width,frame.height)*sizeRatio;
  } else {
    if (sizeRatio!=null) throw Error('图像与图形用 widthRatio / heightRatio');
    if (widthRatio!=null) out.w=frame.width*widthRatio;
    if (heightRatio!=null) out.h=frame.height*heightRatio;
  }
  const [ax,ay]=anchors[anchor]||[];
  const {u=ax,v=ay}=layer.placement;
  const [x,y]=sheetPoint(frame,u*frame.width+dxMm,v*frame.height+dyMm);
  const [,,w,h]=bboxOf(out),a=out.rot*Math.PI/180;
  if (!(w>0 && h>0 && Number.isFinite(x+y+ax+ay+a))) throw Error('需要有效的局部锚点和正尺寸');
  const cx=x+(.5-ax)*w*Math.cos(a)-(.5-ay)*h*Math.sin(a);
  const cy=y+(.5-ax)*w*Math.sin(a)+(.5-ay)*h*Math.cos(a);
  out.x=layer.kind==='text'?cx:cx-w/2;
  out.y=layer.kind==='text'?cy+out.size*.345:cy-h/2;
  return out;
}
