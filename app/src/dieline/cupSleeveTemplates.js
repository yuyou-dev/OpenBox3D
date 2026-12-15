// 圆台中性层等距展开。尺寸默认只是设计起点，不代表某品牌/盎司杯型通配。
import { resolveTemplateParameters } from '../parametric/runtime.js';
const mm=(key,label,meaning,min,max,value,step=1,role='manufacturing')=>({key,label,meaning,minimum:min,maximum:max,default:value,step,unit:'mm',role});
export const entries=[{
 id:'fitment-cup-sleeve',code:'CUP-S',name:'瓦楞圆台隔热杯套',summary:'环形扇区展开 · 上下开放圆台 · 侧边搭接粘合',
 aliases:['咖啡杯套','防烫杯套','扇形杯套','Coffee cup sleeve'],useCases:['咖啡','外带饮料'],productClass:'fitment-accessory',familyId:'conical-sleeve',materialSystemIds:['corrugated-board'],defaultMatId:'singleFlute',standardCode:null,constructionPieceCount:1,
 manufacturingProcess:'die-cut-wrap',closureTypes:['open-ended','lap-glue'],jointMethods:['glue'],
 manufacturingLimit:'杯套边缘处的杯身外径，不是杯口/杯底直径。按圆台中性层展平；纸厚按法向加入，楞压溃、胶接、隔热及防滑承重须实样核定。圆滑卷合是几何预览，不是瓦楞纤维仿真。',
 parameters:{title:'杯套配合位置尺寸 · mm',convention:'mixed',dimensions:[
  mm('L','上缘杯身外径 D₁','杯套上边缘所在高度的杯身外径，非杯口直径',45,140,85,1,'outside-dimension'),
  mm('W','下缘杯身外径 D₂','杯套下边缘所在高度的杯身外径，非杯底直径',35,130,75,1,'outside-dimension'),
  mm('H','杯套垂直高 H','杯套上下边缘的轴向距离，不是斜边展开宽度',25,100,55)
 ],construction:[mm('glue','中线搭接宽 G','糊口沿展开中半径的弧长；上下边缘实际搭接宽随半径变化',6,25,12)]},
 featureSpecs:[mm('fitClearance','单边径向余量 C','杯身与杯套内表面的径向参考间隙，不是纸厚或直径总放量',0,2,.3,.1)]
}];
const e=entries[0];
export function validate(s){
 if(s.tpl!==e.id)return '';const values={...s,fitClearance:s.parameterValues?.fitClearance??.3};
 for(const p of [...e.parameters.dimensions,...e.parameters.construction,...e.featureSpecs])if(!Number.isFinite(values[p.key])||values[p.key]<p.minimum||values[p.key]>p.maximum)return `${p.label}须在 ${p.minimum}–${p.maximum} mm`;
 if(s.L-s.W<1)return '上缘直径须至少比下缘大 1 mm；直筒围套应使用独立圆柱规则';
 if(s.L-s.W>s.H)return '上下直径差不可超过垂直高度，避免采用不适合杯套的陡锥面';return '';
}
export function layout(s,t){
 const err=validate(s);if(err)throw new Error(err);if(!Number.isFinite(t)||t<=0||t>3)throw new Error('杯套纸厚须在 0–3 mm 之间且大于 0');
 // JSON 派生规则同源驱动刀版与卷合，角度为 rad，长度为 mm。
 const {dr,slant,rt,rb,outer,inner,theta,lap,start}=resolveTemplateParameters(s,t).values;
 const d={rt,rb,H:s.H,t,dr,slant,outer,inner,theta,lap,start};
 d.point=(r,a)=>[r*Math.sin(a),outer-r*Math.cos(a)];
 d.parts=[{panelId:'cup-sleeve-body',label:'圆台杯套主面',role:'hero',a0:start,a1:start+theta},{panelId:'cup-sleeve-joint',label:'搭接糊口',role:'structural',a0:start+theta,a1:start+theta+lap}].map(p=>{
  const pts=outline(d,p.a0,p.a1),xs=pts.map(q=>q[0]),ys=pts.map(q=>q[1]),uv=[Math.min(...xs),Math.min(...ys),Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)];
  return {...p,surface:'outside',up:'top',pts,uv,lx:uv[2],ly:uv[3],kids:[]};
 });
 return d;
}
const outline=(d,a0,a1)=>[...Array.from({length:97},(_,i)=>d.point(d.outer,a0+(a1-a0)*i/96)),...Array.from({length:97},(_,i)=>d.point(d.inner,a1-(a1-a0)*i/96))];
export function generate(c,s,t){
 const d=layout(s,t),a=d.start,b=a+d.theta+d.lap;
 const outer=c.arc(d.point(d.outer,a),d.point(d.outer,(a+b)/2),d.point(d.outer,b),true,192),inner=c.arc(d.point(d.inner,b),d.point(d.inner,(a+b)/2),d.point(d.inner,a),true,192);
 const contour=[...outer,...inner,outer[0]];c.cut(contour);c.fill(contour);
 for(const p of d.parts){c.region(p.pts,p);const q=d.point((d.inner+d.outer)/2,(p.a0+p.a1)/2);c.label(...q,p.label,p.role==='hero'?4:2.5);}
 const w=d.point(d.outer,b)[0]-d.point(d.outer,a)[0];
 c.dimH(d.point(d.outer,a)[0],d.point(d.outer,b)[0],d.slant+28,`上缘配合 Ø${s.L} / 下缘配合 Ø${s.W} · 垂直高 ${s.H}`);
 c.label(w*.03,d.slant+13,`扇环角 ${(d.theta*180/Math.PI).toFixed(2)}° · 斜高 ${d.slant.toFixed(2)} · 中线搭接 ${s.glue} mm`,3);
}
export const pieces=(s,t)=>{const d=layout(s,t);return [{kind:'conical-sleeve',tree:{...d.parts[0],kids:[d.parts[1]]},parts:d.parts,cone:d,off:[0,0],sign:-1}];};
