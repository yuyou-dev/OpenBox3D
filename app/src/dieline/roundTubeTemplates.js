// 卷制纸管的贴面/芯管尺寸参考。不是 FEFCO/ECMA 折叠盒图式，也不是卷管生产工艺文件。
// 筒面矩形宽度使用外贴面周长 πDo；不以中性层周长冒充多层螺旋卷料宽度。
const n=(key,label,meaning,minimum,maximum,value,step=1)=>({key,label,meaning,role:'manufacturing',unit:'mm',minimum,maximum,default:value,step});
export const entries=['lid-base','shoulder'].map(kind=>({
  id:`paper-tube-${kind}`,code:kind==='shoulder'?'TUBE-SN':'TUBE-TC',name:kind==='shoulder'?'肩颈套盖圆筒盒':'上下套盖圆筒盒',
  summary:kind==='shoulder'?'连续正圆纸管 · 独立肩颈与套盖':'连续正圆纸管 · 筒身与上下帽盖',
  productClass:'paper-tube',familyId:'round-tube',materialSystemIds:['paper-tube-board'],defaultMatId:'tube20',standardCode:null,
  parameters:{title:'圆筒内径 / 管壁高基准 · mm',convention:'mixed',dimensions:[
    n('L','筒身内径 D','筒身纸管内径；肩颈款净开口为 D−2t；不是围卷中性层直径',40,300,100),
    n('H','筒身管壁高 H','上下端之间的筒身管壁高度，不含独立底圆盘厚度',40,500,160)
  ],construction:[n('glue','套盖管壁高','套盖圆筒侧墙高，不含盖圆盘厚度；不是糊口宽度',10,150,30)]},
  featureSpecs:[n('fitClearance','单边径向间隙 C','盖内半径相对配合纸管外半径的差，须实物样品确认；不是直径总放量',0.1,2,0.4,0.1),
    ...(kind==='shoulder'?[n('shoulderExposure','肩颈露出高','肩颈高于筒身上口的净露出长度；内嵌深度取套盖管壁高',5,100,20)]:[])]
}));
const entryOf=s=>entries.find(e=>e.id===s.tpl);
const features=s=>Object.fromEntries(entryOf(s).featureSpecs.map(p=>[p.key,s.parameterValues?.[p.key]??p.default]));
export function validate(s){
  const e=entryOf(s);if(!e)return '';
  for(const p of [...e.parameters.dimensions,...e.parameters.construction,...e.featureSpecs]){
    const v=e.featureSpecs.includes(p)?features(s)[p.key]:s[p.key];
    if(!Number.isFinite(v)||v<p.minimum||v>p.maximum)return `${p.label}须在 ${p.minimum}–${p.maximum} mm`;
  }
  if(s.tpl==='paper-tube-lid-base'&&s.glue*2>=s.H)return '上下套盖各自高度应小于筒身高度的一半，避免上下盖裙相交';
  if(s.tpl==='paper-tube-shoulder'){
    if(s.glue>=s.H)return '肩颈内嵌深度（套盖高）须小于筒身高度';
    if(features(s).shoulderExposure>=s.glue)return '肩颈露出高须小于套盖管壁高，避免顶住盖圆盘';
  }
  return '';
}
const meta=(id,label,role='design')=>({panelId:id,label,role,surface:'outside',up:'top'});
export function layout(s,t){
  const error=validate(s);if(error)throw new Error(error);
  if(!Number.isFinite(t)||t<=0||t>=s.L/6)throw new Error('圆筒壁厚须大于 0 且小于内径的六分之一');
  const f=features(s),ri=s.L/2,ro=ri+t,H=s.H,ch=s.glue,shoulder=s.tpl==='paper-tube-shoulder',parts=[];
  const addShell=(id,label,inner,height,y,assembly='body',role='design')=>parts.push({...meta(id,label,role),shape:'shell',innerRadius:inner,outerRadius:inner+t,height,y,assembly});
  const addDisc=(id,label,radius,y,assembly='body',face='bottom')=>parts.push({...meta(id,label),shape:'disc',radius,height:t,y,assembly,face});
  addShell('body-wall','筒身外贴面',ri,H,t,'body','hero');
  if(shoulder){
    addDisc('bottom-disc','筒底圆盘',ro,0);
    addShell('neck-wall','肩颈外贴面',ri-t,ch+f.shoulderExposure,t+H-ch,'body','structural');
    addShell('upper-wall','盖圈外贴面',ri+f.fitClearance,ch,t+H,'lid');
    addDisc('upper-disc','盖顶圆盘',ri+f.fitClearance+t,t+H+ch,'lid','top');
  }else{
    const capInner=ro+f.fitClearance,capOuter=capInner+t;
    addShell('lower-wall','底帽外贴面',capInner,ch,t);
    addDisc('bottom-disc','底帽圆盘',capOuter,0);
    addShell('upper-wall','顶帽外贴面',capInner,ch,t+H-ch,'lid');
    addDisc('upper-disc','顶帽圆盘',capOuter,t+H,'lid','top');
  }
  // 零件排版仅用于参考设计/库存，不声称是最省纸的机器拼版。
  let y=0;
  for(const p of parts){
    const w=p.shape==='shell'?Math.PI*2*p.outerRadius:p.radius*2,h=p.shape==='shell'?p.height:p.radius*2;
    p.uv=[0,y,w,h];p.lx=w;p.ly=h;p.kids=[];y+=h+24;
  }
  return {parts,shoulder,innerDiameter:s.L,mouthDiameter:shoulder?s.L-2*t:s.L,outerDiameter:2*ro,t,height:H,lidHeight:ch,fitClearance:f.fitClearance};
}
export function generate(c,s,t){
  const d=layout(s,t);
  for(const p of d.parts){
    const [x,y,w,h]=p.uv;let pts;
    if(p.shape==='disc'){
      const r=p.radius,cx=x+r,cy=y+r,a=c.arc([cx+r,cy],[cx,cy+r],[cx-r,cy],true,64),b=c.arc([cx-r,cy],[cx,cy-r],[cx+r,cy],true,64);
      // 只共享半圆连接点；闭合终点保留独立对象，避免 ARC first-wins 索引把末点归回前弧。
      b[0]=a.at(-1);pts=[...a,...b.slice(1)];c.cut(pts);
    }else{pts=c.rect(x,y,w,h);c.cut([...pts,pts[0]]);c.safeR(x,y,w,h);}
    c.fill(pts);c.region(pts,meta(p.panelId,p.label,p.role));c.label(x+w/2,y+h/2,p.label,4);
    c.dimH(x,x+w,y+h+7,p.shape==='shell'?`外贴面周长 ${c.fmt(w)}`:`圆盘直径 ${c.fmt(w)}`);
  }
}
export function pieces(s,t){
  const d=layout(s,t);
  // tree 保持标准面板库存入口；自定义渲染仅解释 parts 的连续曲面，不创建多棱折痕。
  return [{kind:'round-tube',tree:{...d.parts[0],kids:d.parts.slice(1)},parts:d.parts,off:[0,0],sign:-1,roundTube:d}];
}
