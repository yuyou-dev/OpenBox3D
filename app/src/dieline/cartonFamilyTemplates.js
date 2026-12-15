import {tubeBody,addEnd,tubePanels,drawTube,tubePieces} from './cartonTubeFamily.js';
const mm=(key,label,meaning,min,max,value,step=1)=>({key,label,meaning,minimum:min,maximum:max,default:value,step,unit:'mm',role:'manufacturing'});
const parameters=title=>({title:`${title}压线制造尺寸 · mm`,convention:'manufacturing',dimensions:[mm('L','主面压线宽 L','主面两条纵向压线中心距；非成品净内宽',35,500,90),mm('W','侧面压线宽 W','侧面两条纵向压线中心距；作为封口跨距',20,300,45),mm('H','管身压线高 H','上下盒口基准间距，不包含封口翼或挂板',40,600,140)],construction:[mm('glue','纵向糊口 G','管身接头纸片展开宽度，不等同胶水涂布宽',8,35,14)]});
const common={productClass:'folding-carton',familyId:'tube',materialSystemIds:['paperboard'],defaultMatId:'art300',standardCode:null,
 limitations:['压线制造尺寸不是成品净内尺寸；纸厚补偿须核型','3D 为装配参考，未校准压线回弹、糊盒机和胶区','仅 RGB / DXF 草案；不开放 AR、工艺分版或手动刀线覆盖']};
export const entries=[
 {...common,id:'carton-seal-end',code:'CSE',name:'双端粘封管式彩盒',summary:'四面管身，上下均由两片搭接主翼与两片防尘翼胶封；端部没有插舌。',parameters:parameters('双端粘封彩盒'),featureSpecs:[mm('sealOverlap','端翼搭接量','上下两片主翼在跨距方向的名义搭接长度，主翼深=(W+搭接量)/2；不是胶区宽度',4,30,12),mm('dustDepth','防尘翼深度','短侧内翼从盒口根部朝内的展开深度',5,100,18)]},
 {...common,id:'carton-hanging-panel',code:'CHP',name:'连体挂板插口彩盒',summary:'背壁连续延伸直立挂板并开真圆挂孔；前侧顶插盖、背侧底插盖和防尘翼。挂板承重待核。',parameters:parameters('连体挂板彩盒'),featureSpecs:[mm('hangerHeight','挂板露出高','背壁在顶盒口以上连续延伸的高度；不是顶盖跨距',20,120,40),mm('hangerHoleTopInset','挂孔中心距上缘','直立挂板最上切边向下至孔中心的距离',6,60,14),mm('hangerHoleDiameter','挂孔直径','单个真圆贯穿挂孔的直径，不是半径；未核挂钩和承重',3,16,6,.5),mm('tuckDepth','顶底插舌深度','顶盖及底盖末端插入对侧壁内的舌片深度',6,40,14),mm('dustDepth','防尘翼深度','上下短侧防尘翼由盒口向内的展开深度',5,100,18)]}
];
const entryOf=tpl=>entries.find(e=>e.id===tpl);
export const valuesOf=s=>({...Object.fromEntries((entryOf(s.tpl)?.featureSpecs||[]).map(p=>[p.key,p.default])),...s.parameterValues});
export function validate(s){
 const e=entryOf(s.tpl);if(!e)return '';const values={...s,...valuesOf(s)};
 for(const p of [...e.parameters.dimensions,...e.parameters.construction,...e.featureSpecs])if(!Number.isFinite(values[p.key])||values[p.key]<p.minimum||values[p.key]>p.maximum)return `${p.label}须在 ${p.minimum}–${p.maximum} mm 范围内`;
 if(s.L<s.W)return '本家族要求主面压线宽 L 不小于侧面压线宽 W';
 if(s.glue>=s.W-4)return '纵向糊口须比侧面压线宽至少小 4 mm';
 if(values.dustDepth>=Math.min(s.W,s.L/2-1))return '防尘翼深度须小于 W 与 L/2−1 mm，防止内翼相互穿过';
 if(s.tpl==='carton-seal-end'&&values.sealOverlap>=s.W-4)return '端翼搭接量须小于 W−4 mm，保留折入余量';
 if(s.tpl==='carton-hanging-panel'){
  if(values.tuckDepth>=Math.min(s.H/2,s.W-3))return '插舌深度须小于 H/2 与 W−3 mm';
  const r=values.hangerHoleDiameter/2,edge=values.hangerHoleTopInset;
  if(Math.min(edge-r,values.hangerHeight-edge-r,s.L/2-r)<5)return '挂孔到挂板各边和盒口基准至少保留 5 mm 料桥；这不是承重认证';
 }
 return '';
}
export function layout(s,t=.35){
 const err=validate(s);if(err)throw new Error(err);if(!entryOf(s.tpl))throw new Error(`未知管式彩盒：${s.tpl}`);
 if(!Number.isFinite(t)||t<=0||t>1)throw new Error('本薄卡纸家族仅支持大于 0 且不超过 1 mm 的纸厚');
 const b=tubeBody(s),v=valuesOf(s);b.features=v;
 for(const top of [true,false]){
  for(const column of [0,2]){const w=b.widths[column],h=v.dustDepth,r=Math.min(2,w/12,h/5);addEnd(b,{column,top,depth:h,kind:'dust',layer:-2.1,outline:[[0,0],[r,h],[w-r,h],[w,0]]});}
  if(s.tpl==='carton-seal-end')for(const column of [1,3])addEnd(b,{column,top,depth:(s.W+v.sealOverlap)/2,layer:column===1?0:-1.05});
  else{
   addEnd(b,{column:top?1:3,top,depth:s.W,kind:'cover',tongueDepth:v.tuckDepth});
   if(top)addEnd(b,{column:3,top:true,depth:v.hangerHeight,kind:'hanger',angle:0,holes:[{id:'hanger-round-hole',cx:s.L/2,cy:v.hangerHoleTopInset,r:v.hangerHoleDiameter/2}]});
  }
 }
 b.panels=tubePanels(b);return b;
}
export const generate=(ctx,s,t)=>drawTube(ctx,layout(s,t));
export const pieces=(s,t)=>tubePieces(layout(s,t),t);
