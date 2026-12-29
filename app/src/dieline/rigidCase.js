// 名义外形取自 TruePack 抽屉及书壳各四份样例。内盒改用五片直拼，
// 不复用厂商的 V 槽刀模。下列常量只在 L1 校样使用，来源及误差见审查记录。
export const CASES={
  'rigid-drawer':{code:'RDR',kind:'sleeve',min:[101.6,101.6,50.8],max:[254,177.8,76.2]},
  'rigid-book-magnetic':{code:'RBM',kind:'book',min:[152.4,101.6,50.8],max:[304.8,228.6,101.6]}
};
export const CASE_DESIGN=Object.freeze({cornerTab:12.7,wrapTurnIn:18,rigidProduction:1,baseLiner:0,rigidInsert:0,lidOpen:0});
export const caseOf=s=>s.parameterValues?.cornerTab>0?CASES[s.tpl]:undefined;

export function caseSpec(spec,tpl) {
  const {min,max}=CASES[tpl];
  return {...spec,dimensions:spec.dimensions.map((p,i)=>({...p,minimum:min[i],maximum:max[i],step:.1})),
    // 旧工程以 glue 保存前襟或配合放量。新书壳前襟从 H+t 求得，抽屉截面放量固定。
    construction:[]};
}

export function caseError(s,t){
  const v=s.parameterValues??{},c=caseOf(s);
  if(!c)return v.rigidProduction||v.lidOpen?'旧版分件保留原坐标，请另建整纸工程':'';
  if(t!==2)return '该款整纸校样只核对了 2 mm 灰板';
  if(v.rigidProduction!==1||v.cornerTab!==12.7||v.wrapTurnIn!==18)
    return '本款须保留连续裱纸、12.7 mm 角搭口和 18 mm 展开包边';
  if(c.kind==='sleeve'&&s.glue!==1.6)return '抽屉套筒的截面总间隙固定为 1.6 mm';
  for(const [i,key] of ['L','W','H'].entries())
    if(!(s[key]>=c.min[i]&&s[key]<=c.max[i]))return key+' 超出该款校样范围 '+c.min[i]+'–'+c.max[i]+' mm';
  return '';
}

export function caseFit(s,t){
  const {kind}=caseOf(s),x=s.L+2*t,y=s.W+2*t,z=s.H+t;
  const fit={kind,baseOutsideMm:[x,y,z],boardMm:t,stackMeasured:false};
  if(kind==='sleeve'){
    const g=s.glue;
    return {...fit,totalGapMm:g,perSideGapMm:g/2,sleeveInsideMm:[y+g,z+g,x],sleeveOutsideMm:[y+g+2*t,z+g+2*t,x]};
  }
  const overhang=25.4/16,width=x+2*overhang,depth=y+overhang,spine=z+t,flap=z,hinge=2*t;
  const magnets=[.25,.75].map(f=>({diameterMm:12.7,flapXmm:f*width,trayXmm:f*width-overhang,fromFreeEdgeMm:10.16}));
  return {...fit,caseWidthMm:width,caseDepthMm:depth,overhangMm:overhang,spineMm:spine,flapMm:flap,
    hingeGapMm:hinge,linerInsetMm:3.175,magnets,magnetPositionsOnly:true};
}

export function addCaseBoards(add,fit){
  if(fit.kind==='sleeve'){
    const [a,b,x]=fit.sleeveOutsideMm;
    add(a,x,'rigid-sleeve-top','套筒顶板','hero');
    add(b-2*fit.boardMm,x,'rigid-sleeve-left','套筒左板');
    add(a,x,'rigid-sleeve-bottom','套筒底板');
    add(b-2*fit.boardMm,x,'rigid-sleeve-right','套筒右板');
  }else{
    const {caseWidthMm:a,caseDepthMm:d,flapMm:f,spineMm:s}=fit;
    add(a,d,'book-case-bottom','书壳底板');
    add(a,s,'book-spine','独立书脊');
    add(a,d,'book-lid','翻盖','hero');
    add(a,f,'book-magnetic-flap','磁吸前襟');
  }
}

const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const around=pts=>pts.map((v,i)=>[v,pts[(i+1)%pts.length]]);
function sleevePaper(add,fit,turn,tab){
  const [a,b,x]=fit.sleeveOutsideMm,p=2*(a+b),h=x+2*turn,w=p+tab,r=turn-fit.boardMm;
  const seams=[b,b+a,b+a+b,p],top=[[0,0]];
  for(const u of seams.slice(0,3))top.push([u-3,0],[u,r],[u+3,0]);
  // 样例搭接舌端比横向定位线多出约万分之一英寸，不作为机械公差。
  const lap=turn-.00254;
  top.push([p-3,0],[p,r],[p,lap],[w,lap]);
  const outline=[...top,...top.map(([u,v])=>[u,h-v]).reverse()];
  const guides=[...seams.map(u=>[[u,0],[u,h]]),...[r,turn,h-r,h-turn].map(v=>[[0,v],[p,v]])];
  const zones=[
    ['left','左侧','right',0,turn,b,x],['top','顶面','top',b,turn,a,x],
    ['right','右侧','left',b+a,turn,b,x],['bottom','底面','bottom',b+a+b,turn,a,x]
  ];
  add('sleeve-wrap','套筒裱纸',w,h,'wrap',{turn,outline,guides,zones,seams,tabMm:tab,innerReturnMm:r,
    tabs:[rect(p,lap,tab,h-2*lap)],rims:[r,h-turn].map(y=>rect(0,y,p,fit.boardMm))});
}

function bookPaper(add,fit,turn){
  const {boardMm:t,caseWidthMm:a,caseDepthMm:d,flapMm:f,spineMm:s,hingeGapMm:j,linerInsetMm:i}=fit;
  const k=2*d+f+s+3*j,w=a+2*turn,h=k+2*turn,r=turn-t,cut=2*turn-1.5*t*Math.SQRT2;
  const outline=[[cut,0],[w-cut,0],[w,cut],[w,h-cut],[w-cut,h],[cut,h],[0,h-cut],[0,cut]];
  const guides=[turn,r].flatMap(m=>around(rect(m,m,w-2*m,h-2*m)));
  const boards=[['flap','前襟',0,f],['top','翻盖',f+j,d],['spine','书脊',f+d+2*j,s],['bottom','外底',k-d,d]];
  const hinges=boards.slice(1).map(b=>b[2]-j);
  const zones=boards.map(([id,name,y,b],n)=>[id,name,n===2?'top':'bottom',turn,turn+y,a,b]);
  add('case-wrap','书壳裱纸',w,h,'wrap',{turn,outline,guides,zones,hinges,innerReturnMm:r,mitreMm:cut,
    registration:fit.magnets.map(m=>[turn+m.flapXmm,turn+m.fromFreeEdgeMm,m.diameterMm/2]),
    tabs:[],rims:[rect(turn,r,a,t),rect(turn,h-turn,a,t),rect(r,turn,t,k),rect(w-turn,turn,t,k)]});
  // 里纸为独立印张，从印面看左右翻页。底板粘托区不可放关键信息。
  const liner=boards.map(([id,name,y,b],n)=>[id,n===3?'粘托区':name,'top',0,Math.max(0,y-i),a-2*i,b-(n===0||n===3?i:0)]);
  add('case-liner','书壳整张里纸',a-2*i,k-2*i,'liner',{inset:i,zones:liner,
    guides:hinges.flatMap(y=>[y-i,y+j-i].map(v=>[[0,v],[a-2*i,v]]))});
}

export function addCasePaper(add,fit,v){
  if(fit.kind==='sleeve')sleevePaper(add,fit,v.wrapTurnIn,v.cornerTab);
  else bookPaper(add,fit,v.wrapTurnIn);
}

export function caseFaces(p){
  const inside=p.id==='case-liner',prefix=inside?'inside':p.id.split('-')[0];
  return p.zones.map(([id,side,up,x,y,w,h])=>({
    id:prefix+'-'+id,name:(inside?'里纸':prefix==='sleeve'?'套筒':'书壳')+' · '+side,panelId:p.id,up,turn:p.turn??0,
    pts:rect(p.x+x,p.y+y,w,h),coveredFromTopMm:inside&&id==='bottom'?h:0
  }));
}

export function trayFace(f,kind){
  const side=f.id.slice(5);
  if(kind==='sleeve'){
    const dir={bottom:'底面',front:'左侧',back:'右侧',left:'背面',right:'正面'};
    return {...f,name:'内抽 · '+dir[side],up:side==='bottom'?'right':f.up,
      coveredFromTopMm:0,hiddenWhenClosed:['bottom','front','back'].includes(side)};
  }
  return {...f,name:'底托 · '+({bottom:'外底',front:'正面',back:'背面',left:'左侧',right:'右侧'})[side],hiddenWhenClosed:side==='front',coveredFromTopMm:side==='back'||side==='bottom'?f.pts[2][1]-f.pts[0][1]:0};
}
