// 组合袋：承重内袋复用原生成器，装饰片是真实独立裁件。
import { entries as bagEntries, paperBagLayout, generate as generateBag, validate as validateBag } from './paperBagTemplates.js';
const base=bagEntries[0];
const mm=(key,label,meaning,minimum,maximum,value,step=1)=>({key,label,meaning,minimum,maximum,default:value,step,unit:'mm',role:'manufacturing'});
const common=[mm('overlayInset','饰片侧边退让','独立饰片距袋身两侧压线的距离，不跨侧褶',3,20,5),mm('overlayBottomInset','饰片底部退让','饰片下边距袋身底折线；须避开底糊斜折区',25,140,45),mm('overlayThickness','饰片纸厚','独立装饰片标称厚度；不改变内袋纸厚',.2,1.2,.5,.05)];
export const entries=[{...base,id:'paper-bag-floral-panels',code:'PBFP',name:'花冠异形组合手提袋',catalogCollection:'customer-custom',aliases:['花冠','异形装饰片纸袋'],summary:'矩形承重内袋＋前后独立三瓣花冠饰片；同轴穿绳孔，饰片不承担提手拉力。',featureSpecs:[...base.featureSpecs,...common,mm('crownRise','花冠高出袋口','中央花冠最高点高出内袋口的高度；侧瓣为其75%',10,60,30)],constructionPieceCount:3,manufacturingProcess:'paper-bag-converting',manufacturingLimit:'三件装配草案：一片承重内袋与前后独立异形饰片；饰片侧边胶接为提议，折底、纸纹、胶层、花冠抗折及提手承重须实样核定。提绳仅预览，不含下料。仅 RGB/DXF 参考。'}];
export const isCompositeBag=tpl=>entries.some(e=>e.id===tpl);
const entry=s=>entries.find(e=>e.id===s.tpl);
export const valuesOf=s=>({...Object.fromEntries(entry(s).featureSpecs.map(p=>[p.key,p.default])),...s.parameterValues});
export const innerState=s=>({...s,tpl:base.id,parameterValues:Object.fromEntries(base.featureSpecs.map(f=>[f.key,s.parameterValues?.[f.key]??f.default]))});
export function validate(s){
 const error=validateBag(innerState(s));if(error)return error;
 const p=valuesOf(s);
 for(const f of entry(s).featureSpecs)if(!Number.isFinite(p[f.key])||p[f.key]<f.minimum||p[f.key]>f.maximum)return `${f.label}须在 ${f.minimum}–${f.maximum} mm 范围内`;
 if(p.overlayBottomInset<s.W/2+5)return '饰片下缘须在底糊斜折区上方至少 5 mm';
 if(s.H-p.overlayBottomInset<Math.max(80,p.holeTopInset+p.holeDiameter/2+28))return '饰片有效袋身高度须至少80mm，且绳孔下方须容纳隔离带和胶条';
 if((s.L-p.holePitch)/2-p.overlayInset-p.holeDiameter/2<8)return '饰片孔到侧边须保留至少 8 mm 料桥';
 if(s.tpl==='paper-bag-floral-panels'&&p.crownRise+25>p.ropeRise)return '提绳最高点须高于花冠至少 25 mm；握持与穿绳路径仍须实样核定';
 return '';
}
export function crownOutline(w,h,rise){
 const top=Array.from({length:49},(_,i)=>{const u=i/48,lobe=Math.min(2,Math.floor(u*3)),peak=lobe===1?1:.75;return [w*u,rise*(1-peak*Math.sin(Math.PI*(u*3-lobe))**2)];});
 return [...top,[w,h],[0,h]];
}
export function layout(s){
 const error=validate(s);if(error)throw Error(error);
 const b=paperBagLayout(innerState(s)),p=valuesOf(s),rise=s.tpl==='paper-bag-floral-panels'?p.crownRise:0,w=s.L-2*p.overlayInset,h=s.H-p.overlayBottomInset+rise;
 b.p=p;b.variant=s.tpl;
 for(const n of b.panels)n.partId='bag-body';
 for(const [column,side] of [[0,'front'],[3,'back']]){
  const body=b.panels.find(n=>n.bagZone==='body'&&n.bagColumn===column),id=`${side}-${rise?'floral':'window'}-overlay`;
  b.panels.push({panelId:id,partId:id,label:`${side==='front'?'正面':'背面'}${rise?'花冠':'镂空'}饰片`,role:side==='front'?'hero':'design',surface:'outside',up:'top',lx:w,ly:h,uv:[body.uv[0]+p.overlayInset,b.bodyHeight+24,w,h],outline:rise?crownOutline(w,h,rise):[[0,0],[w,0],[w,h],[0,h]],holes:body.holes.map(q=>({...q,id:`${id}-${q.id}`,cx:q.cx-p.overlayInset,cy:q.cy+rise})),bagColumn:column,bagZone:'overlay',attachX:p.overlayInset,attachY:-rise,thickness:p.overlayThickness,clearance:p.linerClearance??.1,kids:[]});
 }
 // 主视觉明确归外饰片，袋身仍可设计；旧模板的 panelId/坐标不变。
 b.panels.find(n=>n.panelId==='bag-front-body').role='design';
 b.height=b.bodyHeight+24+h;
 return b;
}
export function generate(c,s,t){
 const b=layout(s),p=b.p;
 generateBag({...c,panel:(pts,meta)=>c.panel(pts,{...meta,partId:'bag-body',...(meta.panelId==='bag-front-body'?{role:'design'}:{})})},innerState(s),t);
 for(const n of b.panels.filter(n=>n.bagZone==='overlay')){
  const [x,y]=n.uv,pts=n.outline.map(q=>[x+q[0],y+q[1]]),holes=n.holes.map(q=>({...q,cx:x+q.cx,cy:y+q.cy,panelId:n.panelId}));
  holes.push(...(n.cutouts||[]).map(q=>({...q,panelId:n.panelId,pts:[...q.pts,q.pts[0]].map(v=>[x+v[0],y+v[1]])})));
  c.panel(pts,{panelId:n.panelId,partId:n.partId,label:n.label,role:n.role,surface:n.surface,up:n.up,holes,thicknessMm:n.thickness});
  c.cut([...pts,pts[0]]);for(const hole of holes)c.hole(hole);
  c.label(x+n.lx/2,y+n.ly*.65,n.label);
  // 双侧胶条示意避开袋口、提绳孔及底折，属于参考线，不进入 CUT/CREASE。
  for(const pts of glueZones(n,p))c.reference([...pts,pts[0]].map(q=>[x+q[0],y+q[1]]));
 }
}
export const pieces=(s,t)=>{const b=layout(s);return [{kind:'paper-bag',sign:1,off:[0,0],bag:b,tree:{...b.panels[0],kids:b.panels.slice(1)}}];};

export function glueZones(n,p){const w=p.glueBorder??4,start=Math.max(50,p.holeTopInset+p.holeDiameter/2+8)-n.attachY,height=n.ly-start-8;return [3,n.lx-3-w].map(x=>[[x,start],[x+w,start],[x+w,start+height],[x,start+height]]);}
