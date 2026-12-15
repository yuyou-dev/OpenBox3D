// FEFCO 03 套合箱：制造压线距的名义几何；纸厚与套合放量需经所用材料纸样核定。
// 每个构件的矩形面板记录同时派生刀版、设计区域和折叠树，禁止下游另算尺寸。
const n = (key, label, meaning, minimum, maximum, value, step = 1) => ({ key, label, meaning, role: 'manufacturing', unit: 'mm', minimum, maximum, default: value, step });
const codes = [
  ['0300', '同向粘角套合箱', 32, '上下盘同向角襟 · 两件'],
  ['0301', '交向粘角套合箱', 32, '上下盘交向角襟 · 两件'],
  ['0302', '胶带拼角套合箱', 32, '无角襟十字坯 · 两件'],
  ['0306', '深底浅盖套合箱', 33, '深底与独立浅盖 · 两件'],
  ['0310', '围套双帽箱', 35, '开口围套与上下帽 · 三件'],
  ['0312', '半开槽箱配帽盖', 35, '对口底摇盖与独立帽盖 · 两件'],
  ['0313', '开槽箱配双帽', 35, '双端摇盖箱身与上下帽 · 三件']
];
export const entries = codes.map(([code, name, sourcePage, summary]) => ({
  id: `fefco-${code}`, code, name, summary, sourcePage, standardCode: code,
  productClass: 'corrugated-case', familyId: 'telescope', defaultMatId: 'fluteB', materialSystemIds: ['corrugated-board'],
  parameters: { title: '套合箱制造压线基准 · mm', convention: 'manufacturing', dimensions: [
    n('L', '底件压线长 L', '底盘长边压线间距；围套款为长壁两竖压线间距，并非成品内尺寸', 100, 1200, 260),
    n('W', '底件压线宽 W', '底盘短边压线间距；围套款为短壁两竖压线间距，并非成品内尺寸', 80, 900, 180),
    n('H', '底件墙高 H', '底盘墙板或围套上下边之间的制造名义高度', 20, 350, ['0300','0301','0302'].includes(code) ? 60 : code==='0306' ? 80 : 140)
  ], construction: ['0310','0312','0313'].includes(code) ? [n('glue', '箱身制造接头', '箱身四壁首尾连接片的展开宽度', 15, 80, 30)] : [] },
  featureSpecs: [
    n('capHeight', '外盖/帽墙高 v', '独立外盖侧墙的压线高度；双帽款上下帽相同，不改变箱身高度', 15, 350, ['0300','0301','0302'].includes(code) ? 60 : 35),
    n('capClearance', '套合总放量 C', '外帽两方向压线距均为底件对应压线距 + 2t + C；C 是单轴总放量，不是单侧间隙，需纸样校准', 0.5, 10, 2, 0.1)
  ]
}));
const entryOf = s => entries.find(e => e.id === s.tpl);
const values = s => Object.fromEntries(entryOf(s).featureSpecs.map(p => [p.key, s.parameterValues?.[p.key] ?? p.default]));
export function validate(s) {
  const e = entryOf(s); if (!e) return '';
  for (const p of [...e.parameters.dimensions, ...e.parameters.construction]) if (!Number.isFinite(s[p.key]) || s[p.key] < p.minimum || s[p.key] > p.maximum) return `${p.label}需在 ${p.minimum}–${p.maximum} mm`;
  const f = values(s);
  for (const p of e.featureSpecs) if (!Number.isFinite(f[p.key]) || f[p.key] < p.minimum || f[p.key] > p.maximum) return `${p.label}需在 ${p.minimum}–${p.maximum} mm`;
  if (s.H * 2 > Math.min(s.L, s.W) && ['0300','0301','0306'].includes(e.code)) return '粘角盘的墙高需不大于底件较短压线距的一半；深箱请使用围套配帽结构';
  if (e.code !== '0302' && f.capHeight * 2 > Math.min(s.L, s.W)) return '外盖墙高需不大于底件较短压线距的一半，避免对向角襟交叠';
  if (f.capHeight > s.H) return '外盖墙高不可超过底件墙高，避免盖裙越过盒底';
  if (['0310','0313'].includes(e.code) && f.capHeight * 2 > s.H) return '双帽各自墙高须不大于箱身高度的一半，避免上下帽相交';
  if (e.code === '0306' && f.capHeight >= s.H) return '0306 浅盖高度需小于底件墙高';
  return '';
}
const rect = (x,y,w,h) => [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const meta = (id, role = 'design') => ({ panelId: id, role, surface: 'outside', up: 'top' });

// 将二维父子压线登记为唯一连接权威；同一刀边去重，压线不再重复输出为 CUT。
function component(id, name) {
  return { id, name, panels: [], hinges: [], add(panelId, label, uv, role = 'design') {
    const p = { ...meta(panelId, role), label, uv }; this.panels.push(p); return p;
  }, hinge(x1,y1,x2,y2) { this.hinges.push([[x1,y1],[x2,y2]]); } };
}
function tray(id, name, L, W, h, ox, oy, ears = 'long', hero = false) {
  const c = component(id, name), x = ox+h, y = oy+h;
  const bottom = c.add(`${id}-bottom`, id === 'lid' ? '盖面' : '底面', [x,y,L,W], hero ? 'hero' : 'design');
  const top = c.add(`${id}-back`, '后墙', [x,oy,L,h]), front = c.add(`${id}-front`, '前墙', [x,y+W,L,h]);
  const left = c.add(`${id}-left`, '左墙', [ox,y,h,W]), right = c.add(`${id}-right`, '右墙', [x+L,y,h,W]);
  c.hinge(x,y,x+L,y); c.hinge(x,y+W,x+L,y+W); c.hinge(x,y,x,y+W); c.hinge(x+L,y,x+L,y+W);
  const node = (p, edge, attach, out) => ({ ...p, edge, attach, out, kids: [] });
  const a = node(top, 'near', 't', h), b = node(front,'far','b',h), l = node(left,'xmin','l',h), r = node(right,'xmax','r',h);
  const addEar = (parent, edge, attach, uv, num) => {
    const p = c.add(`${id}-corner-${num}`, '角襟', uv, 'structural'); parent.kids.push({ ...p, edge, attach, out: h, shape: 'slotted-inner' });
    if (attach === 'l') c.hinge(uv[0]+h,uv[1],uv[0]+h,uv[1]+h);
    else if (attach === 'r') c.hinge(uv[0],uv[1],uv[0],uv[1]+h);
    else if (attach === 't') c.hinge(uv[0],uv[1]+h,uv[0]+h,uv[1]+h);
    else c.hinge(uv[0],uv[1],uv[0]+h,uv[1]);
  };
  if (ears === 'long') {
    addEar(a,'xmin','l',[ox,oy,h,h],1); addEar(a,'xmax','r',[x+L,oy,h,h],2);
    addEar(b,'xmin','l',[ox,y+W,h,h],3); addEar(b,'xmax','r',[x+L,y+W,h,h],4);
  } else if (ears === 'short') {
    addEar(l,'xmax','t',[ox,oy,h,h],1); addEar(r,'xmin','t',[x+L,oy,h,h],2);
    addEar(l,'xmin','b',[ox,y+W,h,h],3); addEar(r,'xmax','b',[x+L,y+W,h,h],4);
  }
  c.tree = { ...bottom, lx:L, ly:W, kids:[a,b,l,r] }; c.width=L+2*h; c.height=W+2*h;
  return c;
}

function caseBody(s, ox, oy, ends) {
  const {L,W,H,glue:g} = s, c = component('body','箱身'), widths=[W,L,W,L], xs=[ox+g]; widths.forEach(w=>xs.push(xs.at(-1)+w));
  const depth=W/2, y=oy+(ends==='both'?depth:0), ps=widths.map((w,i)=>c.add(['body-left','body-front','body-right','body-back'][i],['左墙','正面','右墙','背面'][i],[xs[i],y,w,H],i===1?'hero':'design'));
  const gp=c.add('body-joint','制造接头',[ox,y,g,H],'structural');
  c.hinge(xs[0],y,xs[0],y+H); for(let i=1;i<4;i++) c.hinge(xs[i],y,xs[i],y+H);
  const flapSets = ps.map(()=>[]);
  if (ends !== 'none') for(let i=0;i<4;i++) {
    const p=c.add(`body-bottom-${i}`,'底摇盖',[xs[i],y+H,widths[i],depth],'structural'); c.hinge(xs[i],y+H,xs[i+1],y+H); flapSets[i].push({p,end:'bottom'});
    if(ends==='both') { const q=c.add(`body-top-${i}`,'顶摇盖',[xs[i],y-depth,widths[i],depth],'structural'); c.hinge(xs[i],y,xs[i+1],y); flapSets[i].push({p:q,end:'top'}); }
  }
  const flapKids=(i,topEdge,bottomEdge)=>flapSets[i].map(({p,end})=>({...p,edge:end==='top'?topEdge:bottomEdge,out:depth,attach:end==='top'?'t':'b',shape:'slotted-inner'}));
  const left={...ps[0],edge:'xmin',out:W,attach:'l',kids:[...flapKids(0,'xmin','xmax'),{...gp,edge:'far',out:g,attach:'l',shape:'slotted-inner'}]};
  const back={...ps[3],edge:'far',out:L,attach:'r',kids:flapKids(3,'xmin','xmax')};
  const right={...ps[2],edge:'xmax',out:W,attach:'r',kids:[...flapKids(2,'xmax','xmin'),back]};
  c.tree={...ps[1],lx:L,ly:H,kids:[left,right,...flapKids(1,'far','near')]}; c.width=2*(L+W)+g; c.height=H+(ends==='none'?0:depth)+(ends==='both'?depth:0);
  return c;
}

export function layout(s,t) {
  const error=validate(s); if(error) throw new Error(error);
  const e=entryOf(s), f=values(s), {L,W,H}=s, L2=L+2*t+f.capClearance, W2=W+2*t+f.capClearance, h=f.capHeight, gap=28;
  const boxed=['0310','0312','0313'].includes(e.code), out=[];
  if(!boxed) {
    const base=tray('base','底件',L,W,H,0,0,e.code==='0302'?'none':'long'); out.push(base);
    const lid=tray('lid','外盖',L2,W2,h,base.width+gap,0,e.code==='0302'?'none':e.code==='0300'?'long':'short',true); out.push(lid);
    base.piece={tree:base.tree,sign:-1,lift:H,off:[0,0],flip:1};
    lid.piece={tree:lid.tree,sign:-1,lift:h,off:[base.width+gap,0],asm:{type:'lid',hh:h,lx:L2,ly:W2,baseH:H}};
  } else {
    const body=caseBody(s,0,0,e.code==='0310'?'none':e.code==='0312'?'bottom':'both'); out.push(body);
    // stand 后箱身足迹朝 +z，独立帽盖约定朝 -z；装配时显式对中，含 pg 的 0.5 mm 显示偏置。
    body.piece={tree:body.tree,sign:-1,lift:W,off:[0,0],stand:true,pose:{x:0,y:e.code==='0312'?0:t,z:-W-0.5}};
    const lid=tray('lid','上帽',L2,W2,h,0,body.height+gap,'long',true); out.push(lid);
    lid.piece={tree:lid.tree,sign:-1,lift:h,off:[L2+2*h+gap,0],asm:{type:'lid',hh:h,lx:L2,ly:W2,baseH:H+(e.code==='0312'?0:t)}};
    if(e.code!=='0312') {
      const cap=tray('lower-cap','下帽',L2,W2,h,lid.width+gap,body.height+gap,'long'); out.push(cap);
      // pose 枢轴独立于 flip 足迹补偿，翻起下帽后以自身 W2 明确对准箱身。
      cap.piece={tree:cap.tree,sign:-1,lift:h,off:[2*(L2+2*h+gap),0],flip:1,pose:{x:-(L2-L)/2,y:0,z:-(W2+W)/2}};
    }
  }
  return {components:out,L2,W2,capHeight:h,capClearance:f.capClearance};
}

const edgeKey = ([a,b]) => a[0]===b[0] ? `v:${a[0]}:${Math.min(a[1],b[1])}:${Math.max(a[1],b[1])}` : `h:${a[1]}:${Math.min(a[0],b[0])}:${Math.max(a[0],b[0])}`;
export function generate(c,s,t) {
  const d=layout(s,t), all=[];
  for(const part of d.components) {
    const cuts=new Map(), hinges=new Set(part.hinges.map(edgeKey));
    for(const p of part.panels) {
      const [x,y,w,h]=p.uv, pts=rect(x,y,w,h); all.push(...pts); c.fill(pts); c.region(pts,meta(p.panelId,p.role)); c.label(x+w/2,y+h/2,p.label,Math.min(3.6,h*.18));
      if(p.role!=='structural') c.safeR(x,y,w,h);
      for(let i=0;i<4;i++) {const edge=[pts[i],pts[(i+1)%4]],key=edgeKey(edge); if(!hinges.has(key)) cuts.set(key,edge);}
    }
    for(const edge of cuts.values()) c.cut(edge);
    for(const edge of part.hinges) c.crease(edge);
    const xs=part.panels.flatMap(p=>[p.uv[0],p.uv[0]+p.uv[2]]),ys=part.panels.flatMap(p=>[p.uv[1],p.uv[1]+p.uv[3]]);
    c.label((Math.min(...xs)+Math.max(...xs))/2,Math.min(...ys)-8,part.name,4.5);
  }
  const xs=all.map(p=>p[0]),ys=all.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  c.dimH(x0,x1,y1+10,c.fmt(x1-x0)); c.dimV(y0,y1,x1+10,c.fmt(y1-y0));
}
export function pieces(s,t) { return layout(s,t).components.map(c=>c.piece); }
