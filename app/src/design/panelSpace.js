// Sheet axes are +x right, +y down. A panel's up points toward the top of its artwork.
export const readingAngle = {top:0,right:90,bottom:180,left:-90};
const faceNames={front:'正面',back:'背面','side-right':'右侧','side-left':'左侧',top:'顶面',bottom:'底面',left:'左侧',right:'右侧'};
const partNames={sleeve:'外套',base:'底盒',lid:'盒盖',drawer:'内托'};
export function panelName(id) {
  if(!id) return '整版';
  if(faceNames[id]) return faceNames[id];
  const papers={'case-wrap':'书壳裱纸','case-liner':'书壳里纸','sleeve-wrap':'套筒裱纸','lid-wrap':'上盖裱纸','base-wrap':'底盒裱纸','lid-liner':'上盖内贴','base-liner':'底盒内贴'};
  if(papers[id])return papers[id];
  if(id.startsWith('rigid-sleeve-')){
    const side=id.slice('rigid-sleeve-'.length);
    return '外套'+({left:'背面',right:'正面'}[side]||faceNames[side]||side);
  }
  const [part,...rest]=id.split('-'),face=faceNames[rest.join('-')];
  return partNames[part] && face ? partNames[part]+face : id;
}

export const bboxOfPts = pts => pts.reduce((b, p) => [
  Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])
], [Infinity, Infinity, -Infinity, -Infinity]);

export function frameOf(panel) {
  const [x,y,X,Y]=bboxOfPts(panel.pts);
  const angle=readingAngle[panel.up];
  if (angle==null) throw Error(`面 ${panel.panelId} 没有阅读方向，需按刀版毫米坐标排版`);
  const a=Math.round(Math.cos(angle*Math.PI/180)),b=Math.round(Math.sin(angle*Math.PI/180));
  const width=a ? X-x : Y-y, height=a ? Y-y : X-x;
  return {origin:[(x+X-a*width+b*height)/2,(y+Y-b*width-a*height)/2],
    right:[a,b],down:[-b,a],width,height,angle};
}
export function sheetPoint({origin,right,down},u,v) {
  return [origin[0]+right[0]*u+down[0]*v,origin[1]+right[1]*u+down[1]*v];
}
export function localPoint({origin,right,down},x,y) {
  const dot=axis=>(x-origin[0])*axis[0]+(y-origin[1])*axis[1];
  return [dot(right),dot(down)];
}
