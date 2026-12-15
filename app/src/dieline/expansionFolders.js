// FEFCO 12 版 p45–47、126–128：包裹与内衬，尺寸为压线中心基准。
const n = (key,label,meaning,min,max,value) => ({key,label,meaning,unit:'mm',role:'manufacturing',minimum:min,maximum:max,step:1,default:value});
const dims = () => [n('L','基准长 L','底面长向压线中心距；不是保证的净内长',80,1000,240),n('W','基准宽 W','底面宽向压线中心距；不是保证的净内宽',60,800,160),n('H','围边高 H','底面至顶盖压线中心距',15,300,50)];
const rows = [
 ['0401','短端襟十字包裹箱',45,'folder','长边两盖按 W/2 对口，短端墙带独立可调短襟；胶带封合。'],
 ['0402','四向对口包裹箱',45,'folder','长墙盖深 W/2，短墙盖深 L/2，四向封盖。'],
 ['0404','双片交叉包裹箱',46,'folder','两张五段坯交叉套合，内外底面叠层；外片按纸厚及配合余量放大。'],
 ['0407','全叠盖十字包裹箱',47,'folder','两片长墙盖深 W 全搭接，短端墙有短内襟。'],
 ['0901','水平层间垫板',126,'pad','单片 L×W 平垫板，无折线；不带无效盒高参数。'],
 ['0904','四面围衬',127,'liner','W-L-W-L 四片围合，两端开放，无糊口。'],
 ['0907','五段对口内衬',128,'liner','L/2-H-L-H-L/2 五段围合，顶面两片对口，轴向两端开放。']
];
export const entries = rows.map(([code,name,sourcePage,familyId,summary]) => ({id:`fefco-${code}`,code,name,sourcePage,standardCode:code,productClass:code.startsWith('09')?'fitment-accessory':'corrugated-case',familyId,materialSystemIds:['corrugated-board'],defaultMatId:'fluteE',summary,
 parameters:{title:`${name}制造基准 · mm`,convention:'manufacturing',dimensions:code==='0901'?dims().slice(0,2):dims(),construction:[]},
 featureSpecs:['0401','0407'].includes(code)?[n('endFlap','短端襟深','短端墙向内折的襟片深度；最终封箱方式须核定',5,80,20)]:code==='0404'?[n('fitGap','外片配合余量','外片跨度除两层纸厚外增加的总装配余量',0,12,2)]:[]
}));
const entryOf=s=>entries.find(e=>e.id===s.tpl);
const values=s=>({...Object.fromEntries((entryOf(s)?.featureSpecs||[]).map(p=>[p.key,p.default])),...s.parameterValues});
export function validate(s) {const p=values(s);if(['fefco-0401','fefco-0407'].includes(s.tpl)&&p.endFlap>=s.L/2)return '短端襟深须小于基准长的一半';return '';}
const meta=(panelId,role='design',up='top')=>({panelId,role,surface:'outside',up});
function crossNet(s, prefix, ox, axes, flapLong, flapShort) {
 const {L,W,H}=s, x=ox+H+Math.max(0,flapShort), y=H+Math.max(0,flapLong);
 const root={lx:L,ly:W,uv:[x,y,L,W],...meta(`${prefix}-bottom`,prefix==='outer'?'design':'hero'),kids:[]};
 const wall=(edge,id,uv,out,attach,capUV,capDepth)=>({edge,out,uv,...meta(`${prefix}-${id}`, 'design',edge==='xmin'?'right':edge==='xmax'?'left':'top'),attach,kids:capDepth>0?[{edge:'far',out:capDepth,uv:capUV,...meta(`${prefix}-${id}-cover`,'structural',edge==='xmin'?'right':edge==='xmax'?'left':'top'),attach}]:[]});
 if(axes.includes('long')) root.kids.push(wall('near','front',[x,y-H,L,H],H,'t',[x,y-H-flapLong,L,flapLong],flapLong),wall('far','back',[x,y+W,L,H],H,'b',[x,y+W+H,L,flapLong],flapLong));
 if(axes.includes('short')) root.kids.push(wall('xmin','left',[x-H,y,H,W],H,'l',[x-H-flapShort,y,flapShort,W],flapShort),wall('xmax','right',[x+L,y,H,W],H,'r',[x+L+H,y,flapShort,W],flapShort));
 return root;
}
function layout(s,t) {
 const {L,W,H}=s,p=values(s),code=s.tpl.slice(-4);
 if(code==='0901')return [{tree:{lx:L,ly:W,uv:[0,0,L,W],...meta('pad','hero'),kids:[]},sign:1,off:[0,0]}];
 if(code==='0904') {
  const a={edge:'xmax',out:L,uv:[W,0,L,H],...meta('liner-long-a'),attach:'r',kids:[]};
  const b={edge:'far',out:W,uv:[W+L,0,W,H],...meta('liner-short-b'),attach:'r',kids:[]};
  b.kids.push({edge:'far',out:L,uv:[2*W+L,0,L,H],...meta('liner-long-b'),attach:'r'});a.kids.push(b);
  return [{tree:{lx:W,ly:H,uv:[0,0,W,H],...meta('liner-short-a','hero'),kids:[a]},sign:1,off:[0,0],stand:true}];
 }
 if(code==='0907')return [{tree:crossNet(s,'liner',0,['short'],0,L/2),sign:-1,lift:H,off:[0,0],flip:1}];
 if(code==='0404') {
  const D=L+2*H+2*W+50,outer={L,W:W+2*t+p.fitGap,H:H+2*t};
  return [{tree:crossNet(s,'inner',0,['short'],0,L/2),sign:-1,lift:H,off:[0,0],flip:1}, {tree:crossNet(outer,'outer',D,['long'],outer.W/2,0),sign:-1,lift:outer.H,off:[D,0],flip:1,pose:{x:0,y:-t,z:-(W+outer.W)/2}}];
 }
 const long=code==='0407'?W:W/2,short=code==='0402'?L/2:p.endFlap,tree=crossNet(s,'wrap',0,['long','short'],long,short);
 // 短端襟在内层；对口长盖在其外一纸厚；全叠盖再分上下两层。
 // 这是实体纸层显示偏移，实际压溃/折线制造补偿仍须工厂核定。
 tree.kids[0].kids[0].sheetOffset=t;
 tree.kids[1].kids[0].sheetOffset=code==='0407'?2*t:t;
 return [{tree,sign:-1,lift:H,off:[0,0],flip:1}];
}
export const pieces=(s,t)=>layout(s,t);
const flatten=node=>[node,...(node.kids||[]).flatMap(flatten)];
const panelLabel=id=>({'pad':'层间垫板','liner-short-a':'围衬短面一','liner-short-b':'围衬短面二','liner-long-a':'围衬长面一','liner-long-b':'围衬长面二'}[id]||id.replace(/^wrap-/,'包裹·').replace(/^inner-/,'内片·').replace(/^outer-/,'外片·').replace(/^liner-/,'内衬·').replace('bottom','底板').replace('front','前墙').replace('back','后墙').replace('left','左墙').replace('right','右墙').replace('-cover','封盖'));
// 对每块矩形边按所有共线端点分段，共边只输出一条压线，避免拼板线误作切断线。
export function generate(ctx,s,t) {
 const nodes=layout(s,t).flatMap(p=>flatten(p.tree)), edges=[];
 for(const node of nodes){const [x,y,w,h]=node.uv,pts=ctx.rect(x,y,w,h);ctx.panel(pts,meta(node.panelId,node.role,node.up));ctx.safeR(x,y,w,h);ctx.label(x+w/2,y+h/2,panelLabel(node.panelId));for(let k=0;k<4;k++)edges.push([pts[k],pts[(k+1)%4]]);}
 const lines=new Map();
 for(const [a,b] of edges){const horiz=a[1]===b[1],axis=horiz?0:1,other=1-axis,start=Math.min(a[axis],b[axis]),end=Math.max(a[axis],b[axis]);const points=[...new Set(edges.flat().filter(p=>p[other]===a[other]&&p[axis]>=start&&p[axis]<=end).map(p=>p[axis]))].sort((a,b)=>a-b);
  for(let j=1;j<points.length;j++){const p1=[...a],p2=[...a];p1[axis]=points[j-1];p2[axis]=points[j];const key=JSON.stringify([p1,p2]);const found=lines.get(key);if(found)found.count++;else lines.set(key,{pts:[p1,p2],count:1});}
 }
 for(const line of lines.values())(line.count>1?ctx.crease:ctx.cut)(line.pts);
 const xs=nodes.flatMap(n=>[n.uv[0],n.uv[0]+n.uv[2]]),ys=nodes.flatMap(n=>[n.uv[1],n.uv[1]+n.uv[3]]);
 ctx.dimH(Math.min(...xs),Math.max(...xs),Math.max(...ys)+10,`展开 ${ctx.fmt(Math.max(...xs)-Math.min(...xs))}`);ctx.dimV(Math.min(...ys),Math.max(...ys),Math.max(...xs)+10,`展开 ${ctx.fmt(Math.max(...ys)-Math.min(...ys))}`);
}
