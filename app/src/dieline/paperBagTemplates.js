// 一片式折口穿绳纸袋：用户参数图参考工程草案，无 FEFCO/ECMA 编号。
import { resolveTemplateParameters } from '../parametric/runtime.js';
import { repeatItems } from '../parametric/evaluate.js';
const mm=(key,label,meaning,minimum,maximum,value,step=1)=>({key,label,meaning,minimum,maximum,default:value,step,unit:'mm',role:'manufacturing'});
export const entries=[{id:'paper-bag-rope',code:'PBR',name:'折口穿绳礼品手提袋',productClass:'paper-bag',familyId:'gusset-bag',materialSystemIds:['paperboard'],defaultMatId:'art300',standardCode:null,
 summary:'一片式纸袋，双侧褶、内折袋口、斜压线糊底；展开八孔折后四个功能孔。3D 是同源面板装配近似，不是纸袋物理折叠仿真。',
 parameters:{title:'手提纸袋压线基准 · mm',convention:'manufacturing',dimensions:[mm('L','主面宽 L','袋身主面两条纵向压线中心距，不保证净内宽',100,600,220),mm('W','侧褶展开宽 W','一侧两半侧褶的总展开宽；每半侧褶 W/2',40,240,80),mm('H','袋身高 H','袋口折线至下部主横折线之间的距离，不含 F/F1',100,650,280)],construction:[mm('glue','纵向糊口 G','展开左侧筒身接头宽；不是胶水涂布宽度',12,40,20)]},
 featureSpecs:[mm('topTurnInDepth','上折边 F','袋口向内翻折的加固边深度',20,100,40),mm('bottomFoldDepth','下折边 F1','下部主横折线以下的底糊区域；斜压线另向袋身延伸 W/2',25,180,60),mm('sideSeamTopChamfer','糊口端部退让','糊口游离边在上下端各退让的纵向距离，不是角度',0,20,5),mm('holePitch','双孔中心距','每个长主面两孔中心的横向距离',30,400,110),mm('holeTopInset','孔中心距袋口','袋口折线往袋身方向至孔中心；折口孔关于袋口折线镜像',8,70,20),mm('holeDiameter','穿绳孔直径','真圆贯穿孔直径，不沿用参考图含混的 R',3,14,6,0.5),mm('ropeDiameter','提绳直径','仅用于预览；未包含绳结、鸡眼和下料补偿',1,8,3,0.5),mm('ropeRise','提绳露出高','预览最高点高出袋口的高度，不是下料绳长',25,180,80)],
 limitations:['底糊顺序、纸纹、胶水、加固片、鸡眼、绳结和承重尚未核定','3D 装配插值不是可生产的物理折叠机构','只开放 RGB 评审稿和 DXF 结构参考，不开放 AR 或手动刀线覆盖']}];
// 家族共用袋身与底糊，连接策略决定真实孔/贴片及有效参数，不以改名复制盒型。
entries[0].handleConnection='through-hole';
const pastedSpecs=[mm('handlePitch','提手腿中心距','同一主面两条提手腿的横向中心距',30,400,110),mm('handleRise','提手露出高','装配参考中提手外形最高点高出袋口的距离，不是下料长度',30,180,85),mm('handleAttachInset','贴片上沿距袋口','补强贴片上沿在主面内侧距袋口折线的距离',5,100,45),mm('patchWidth','单块补强片宽','每条提手腿一块独立补强纸片的裁切宽度',16,80,35),mm('patchHeight','补强片高','内贴纸片的裁切高度；有效胶接面积与胶种、涂胶方式仍须打样',20,100,45)];
for(const [id,code,name,connection,specific] of [
 ['paper-bag-twisted','PBT','内贴扭纸绳手提袋','pasted-twisted',mm('ropeDiameter','扭纸绳外径','双股绞合外包络直径；仅装配示意，不是扭绳设备参数',2,8,4,.5)],
 ['paper-bag-flat-handle','PBF','内贴扁纸带手提袋','pasted-flat',mm('handleBandWidth','成型纸带宽','多折后纸带的可见宽度，不是原纸条展开宽度',8,30,15,.5)]
])entries.push({...entries[0],id,code,name,handleConnection:connection,summary:'共用方底侧褶袋身，内贴提手腿与四块独立补强片；无穿绳孔。提手是装配附件示意，未含提手下料与底糊生产机构。',manufacturingLimit:'无孔袋身与四块补强片为结构参考；内贴提手仅装配附件，不含扭绳长度/多折纸带下料和胶水涂布。底糊机构、纸纹、粘接和承重须实物打样，非 EN 13590 认证。',featureSpecs:[...entries[0].featureSpecs.slice(0,3),...pastedSpecs,specific],limitations:['袋身及四块补强片有同源结构参考；提手仅装配预览，未包含原纸带下料、绳长、折带压线或胶水涂布','纸纹、机加工、底糊顺序与承重尚未核定，不是 EN 13590 认证','只开放 RGB 评审稿和 DXF 结构参考，不开放 AR 或手动刀线覆盖']});
export const paperBagEntryOf=s=>entries.find(e=>e.id===s.tpl)||entries[0];
export const valuesOf=s=>({...Object.fromEntries(paperBagEntryOf(s).featureSpecs.map(p=>[p.key,p.default])),...s.parameterValues});
export function validate(s){
 const p=valuesOf(s),e=paperBagEntryOf(s);
 for(const f of [...e.parameters.dimensions,...e.parameters.construction,...e.featureSpecs]){const v=f.key in p?p[f.key]:s[f.key];if(!Number.isFinite(v)||v<f.minimum||v>f.maximum)return `${f.label}须在 ${f.minimum}–${f.maximum} mm 范围内`;}
 const r=p.holeDiameter/2;
 if(s.L<s.W+20)return '主面宽须至少比侧褶宽大 20 mm，以保留底糊斜折区';
 if(p.bottomFoldDepth<=s.W/2+5||p.bottomFoldDepth>s.W)return '下折边须大于 W/2 + 5 mm 且不大于 W，保证底糊搭接而不越过对侧';
 if(p.topTurnInDepth+s.W/2+10>=s.H)return '袋身高度不足以分开袋口加固区和底糊斜折区';
 if(e.handleConnection!=='through-hole'){
  const band=e.handleConnection==='pasted-flat'?p.handleBandWidth:p.ropeDiameter;
  if(p.handlePitch-p.patchWidth<8||(s.L-p.handlePitch-p.patchWidth)/2<8)return '补强片之间和到主面侧压线须各保留至少 8 mm';
  if(p.patchWidth<band+8)return '补强片宽须比提手腿宽至少大 8 mm';
  if(p.handleAttachInset<p.topTurnInDepth+2)return '贴片上沿须位于折口下方至少 2 mm，避免折口与贴片共面穿插';
  if(p.handleAttachInset+p.patchHeight>s.H-s.W/2-8)return '补强片不能进入底糊斜折区，须保留至少 8 mm';
  if(e.handleConnection==='pasted-flat'&&p.handlePitch<3*p.handleBandWidth)return '扁纸带中心距须至少为带宽的 3 倍，以保留提拿开口';
  return '';
 }
 if(Math.min(p.holeTopInset-r,p.topTurnInDepth-p.holeTopInset-r)<5)return '孔与袋口折线、折口切边须各保留至少 5 mm 料桥';
 if((s.L-p.holePitch)/2-r<8||p.holePitch-p.holeDiameter<8)return '孔到主面侧压线及孔间须至少保留 8 mm 料桥';
 if(p.holeDiameter<p.ropeDiameter+1)return '穿绳孔直径须比提绳预览直径至少大 1 mm';
 return '';
}
const meta=(panelId,role='structural')=>({panelId,role,surface:'outside',up:'top'});
export function paperBagLayout(s){
 const error=validate(s);if(error)throw new Error(error);
 const p=valuesOf(s),e=paperBagEntryOf(s),resolved=resolveTemplateParameters(s)?.values,{L,W,H,glue:G}=s,F=p.topTurnInDepth,F1=p.bottomFoldDepth,half=resolved?.halfGusset??W/2,cols=[L,half,half,L,half,half],names=['front','right-front','right-back','back','left-back','left-front'];
 let x=G;const panels=[];
 cols.forEach((width,i)=>{for(const [zone,y,height] of [['turn',0,F],['body',F,H],['bottom',F+H,F1]]){
  const id=`bag-${names[i]}-${zone}`,holes=[];
  if(e.handleConnection==='through-hole'&&(i===0||i===3)&&zone!=='bottom')holes.push(...repeatItems(2,`${id}-hole`,(j,holeId)=>({id:holeId,pairId:`bag-${names[i]}-functional-${j+1}`,cx:resolved?(j?resolved.rightHoleX:resolved.leftHoleX):(L+((j?1:-1)*p.holePitch))/2,cy:zone==='body'?p.holeTopInset:(resolved?.turnHoleY??F-p.holeTopInset),r:resolved?.holeRadius??p.holeDiameter/2})));
  panels.push({lx:width,ly:height,uv:[x,y,width,height],...meta(id,zone==='body'?(i===0?'hero':i===3?'design':'structural'):'structural'),holes,bagColumn:i,bagZone:zone,kids:[]});
 }x+=width;});
 panels.push({lx:G,ly:F+H+F1,uv:[0,0,G,F+H+F1],...meta('bag-side-seam','glue'),outline:[[0,p.sideSeamTopChamfer],[G,0],[G,F+H+F1],[0,F+H+F1-p.sideSeamTopChamfer]],bagColumn:5,bagZone:'seam',kids:[]});
 const bodyHeight=resolved?.bodyHeight??F+H+F1;
 if(e.handleConnection!=='through-hole')for(const [i,name] of [[0,'front'],[3,'back']])for(let j=0;j<2;j++){
  const attachX=(L+(j?1:-1)*p.handlePitch-p.patchWidth)/2;panels.push({lx:p.patchWidth,ly:p.patchHeight,uv:[G+(i===0?0:L+W)+attachX,bodyHeight+24,p.patchWidth,p.patchHeight],...meta(`bag-${name}-patch-${j+1}`),surface:'inside',holes:[],bagColumn:i,bagZone:'patch',attachX,attachY:p.handleAttachInset,kids:[]});
 }
 return {L,W,H,G,F,F1,p,cols,panels,handleConnection:e.handleConnection,width:resolved?.sheetWidth??x,bodyHeight,height:bodyHeight+(e.handleConnection==='through-hole'?0:24+p.patchHeight)};
}
export function pieces(s,t){const b=paperBagLayout(s);return [{kind:'paper-bag',sign:1,off:[0,0],bag:b,tree:{...b.panels[0],kids:b.panels.slice(1)}}];}
export function generate(ctx,s,t){
 const b=paperBagLayout(s),{G,F,H,F1,W,bodyHeight}=b;
 for(const n of b.panels){const [x,y,w,h]=n.uv,pts=n.outline?n.outline.map(q=>[x+q[0],y+q[1]]):ctx.rect(x,y,w,h),holes=n.holes?.map(q=>({...q,cx:x+q.cx,cy:y+q.cy,panelId:n.panelId}))||[];ctx.panel(pts,{...meta(n.panelId,n.role),surface:n.surface,holes});for(const hole of holes)ctx.hole(hole);if(n.bagZone==='body'){ctx.safeR(x,y,w,h);ctx.label(x+w/2,y+h/2,n.bagColumn===0?'袋身正面':n.bagColumn===3?'袋身背面':'半侧褶');}}
 const gt=b.p.sideSeamTopChamfer;
 ctx.cut([[0,gt],[G,0],[b.width,0],[b.width,bodyHeight],[G,bodyHeight],[0,bodyHeight-gt],[0,gt]]);
 for(const n of b.panels.filter(n=>n.bagZone==='patch')){const [x,y,w,h]=n.uv;ctx.cut([...ctx.rect(x,y,w,h),[x,y]]);ctx.label(x+w/2,y+h/2,'内贴补强片');ctx.label(x+w/2,F+n.attachY-4,`内贴定位 ↓ ${n.attachY} mm`);}
 ctx.crease([[G,0],[G,bodyHeight]]);let x=G;for(let i=0;i<b.cols.length-1;i++){x+=b.cols[i];ctx.crease([[x,0],[x,bodyHeight]]);}
 ctx.crease([[G,F],[b.width,F]]);ctx.crease([[G,F+H],[b.width,F+H]]);
 // 纸袋成底折线：在侧褶中线交会的菱形斜线，长主面角部斜向接到底横线。
 const by=F+H,dy=W/2;ctx.crease([[G,by-dy],[b.width,by-dy]]);
 for(const start of [G+s.L,G+2*s.L+W]){ctx.crease([[start,by],[start+W/2,by-dy],[start+W,by]]);ctx.crease([[start,by],[start+W/2,by+dy],[start+W,by]]);}
 for(const [a,z] of [[G,G+s.L],[G+s.L+W,G+2*s.L+W]]){ctx.crease([[a,by-dy],[a+dy,by]]);ctx.crease([[z-dy,by],[z,by-dy]]);}
 ctx.dimH(G,G+s.L,F+H/2,`主面 L ${s.L}`);ctx.dimV(F,F+H,b.width+10,`袋身 H ${H}`);ctx.dimH(0,b.width,b.height+12,`展开 ${ctx.fmt(b.width)}`);
 ctx.label(G+s.L/2,F/2,`折口 F ${F} · ${b.handleConnection==='through-hole'?'镜像孔':'无孔内贴提手'}`);ctx.label(G+s.L/2,F+H+F1/2,`底糊区 F1 ${F1} · 工艺待核`);
 if(b.handleConnection!=='through-hole')ctx.label(b.width*.68,bodyHeight+42,'提手仅装配预览 · 此刀版不含提手下料');
}
