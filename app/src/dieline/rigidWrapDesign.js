// L1 只定义可复核的名义装配和印面。工厂还需补偿包纸、胶厚和刀模。
// 公开尺寸及采用范围见 docs 的 RLB 校对基准。旧文件缺少 cornerTab，仍走原来的分件或矩形毛坯。
import {CASES,caseOf,caseSpec} from './rigidCase.js';
export const RLB_DESIGN = Object.freeze({
  rigidProduction:1, lidLiner:0, baseLiner:0, rigidInsert:0, lidOpen:0,
  lidClearance:3, wrapTurnIn:18, cornerTab:12.7
});
export const RLB_LIMITS = {L:305,W:254,H:102};
export function wrapReviewSpec(spec,tpl) {
  if(CASES[tpl])return caseSpec(spec,tpl);
  return {...spec,dimensions:spec.dimensions.map(p=>({...p,maximum:RLB_LIMITS[p.key],step:.1})),
    construction:spec.construction.map(p=>({...p,step:.1}))};
}
export const hasWrapTabs = s => !!caseOf(s) || (s.tpl==='rigid-lid-base' && s.parameterValues?.cornerTab>0);

export function wrapDesignError(s,t) {
  const v=s.parameterValues||{};
  if(!hasWrapTabs(s))return (v.lidClearance??.8)===.8?'':'旧版分件和矩形面纸沿用总间隙 0.8 mm';
  if(v.rigidProduction!==1 || v.cornerTab!==RLB_DESIGN.cornerTab)return '整纸设计须保留两张外裱纸和 12.7 mm 角搭口';
  if(![1.6,3].includes(v.lidClearance))return '套合总间隙请选择 1.6 或 3 mm 样例值';
  if(Object.entries(RLB_LIMITS).some(([k,max])=>s[k]>max))return '当前整纸设计范围为内宽 60–305、内深 50–254、内高 20–102 mm';
  if(t<1.5||t>3)return '当前整纸设计按 1.5–3 mm 灰板校对';
  if(s.glue>s.H+t+1e-7)return '盖墙高超过底盒外高，合盖后会碰到台面';
  const turn=v.wrapTurnIn??20;
  if(turn<15||turn>20)return '当前整纸设计的展开包边范围为 15–20 mm，含板厚';
  if(turn-t>Math.min(s.H,s.glue))return '内翻超过内壁，请减小包边或加高侧墙';
  return '';
}

// 两个壳体各有一张面纸。坐标以该张纸最外包围框左上角为原点。
// 前后长墙先包，角搭口沿 45° 退让，左右端墙后压住搭口；返口两端各退一个板厚。
export function wrapShape({w,h,side,turn,margin:m,faceW,faceH},t,tab) {
  const corner=[[0,m+t],[turn,m+t],[turn,m],[m,m],[m-tab,m-tab],
    [m-tab,turn],[m,turn],[m+t,turn],[m+t,0]];
  const outline=[],tabs=[],rims=[],guides=[];
  for(const [sx,sy] of [[1,1],[-1,1],[-1,-1],[1,-1]]){
    const reflect=([x,y])=>[sx===1?x:w-x,sy===1?y:h-y];
    const q=corner.map(reflect);
    tabs.push(q.slice(3,7));
    outline.push(...(sx===sy?q:q.reverse()));
  }
  const line=(a,b,c,d)=>guides.push([[a,b],[c,d]]);
  for(const sign of [1,-1]){
    const x=v=>sign===1?v:w-v, y=v=>sign===1?v:h-v;
    for(const [a,b] of [[turn,m],[m,h-m],[h-m,h-turn]])line(x(m),a,x(m),b);
    line(m,y(m),w-m,y(m));
    for(const p of [turn,turn-t]){
      line(x(p),m+t,x(p),h-m-t);
      line(m+t,y(p),w-m-t,y(p));
    }
    rims.push([[x(turn),m+t],[x(turn-t),m+t],[x(turn-t),h-m-t],[x(turn),h-m-t]],
      [[m+t,y(turn)],[w-m-t,y(turn)],[w-m-t,y(turn-t)],[m+t,y(turn-t)]]);
  }
  return {outline,tabs,rims,guides,tabMm:tab,innerReturnMm:turn-t,
    shellMm:[faceW,faceH,side],netEnvelopeMm:[faceW+2*side,faceH+2*side]};
}
export const polygonLength=pts=>pts.reduce((sum,[x,y],i)=>{
  const [a,b]=pts[(i+1)%pts.length];
  return sum+Math.hypot(x-a,y-b);
},0);
