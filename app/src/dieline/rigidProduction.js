// 精装盒的裱纸、内贴与三格内托。数字为名义尺寸，纸/胶厚不折算成已验证公差。
import {CASES,caseOf,caseFit,caseError,addCasePaper,caseFaces,trayFace} from './rigidCase.js';
import {resolveTemplateParameters} from '../parametric/runtime.js';
import {hasWrapTabs,wrapShape,wrapDesignError,polygonLength} from './rigidWrapDesign.js';
import {lidSeatOffset} from './trayFit.js';
export const rigidProductionEnabled = s => (s.tpl === 'rigid-lid-base' || !!caseOf(s)) && s.parameterValues?.rigidProduction === 1;
const spec = (key,label,meaning,minimum,maximum,value,step=.1,unit='mm') => ({key,label,meaning,minimum,maximum,default:value,step,unit,role:'feature'});
export const RIGID_PRODUCTION_SPECS = [
  spec('rigidProduction','整张外裱纸','上盖与底盒各用一张连续面纸，旧分面工程仅在副本中转换',0,1,0,1,'count'),
  // 历史整纸工程始终有两张内贴和三格内托。仅新转换的副本显式关闭。
  spec('lidLiner','上盖内贴','单独增加盖内贴纸，尺寸待打样核实',0,1,1,1,'count'),
  spec('baseLiner','底盒内贴','单独增加底盒内贴纸，尺寸待打样核实',0,1,1,1,'count'),
  spec('rigidInsert','三格内托','增加七块内托板件，粘接与装配待打样核实',0,1,1,1,'count'),
  spec('lidClearance','套合总间隙','盖内口减底盒灰板外尺寸，未计裱纸和胶层',.8,3,.8),
  spec('cornerTab','角搭口宽','整纸设计使用 12.7 mm，旧稿为 0',0,12.7,0),
  spec('wrapTurnIn','面纸包边','从侧面外缘向内包入的展开长度；含越过板厚的部分',5,40,20),
  spec('linerInset','内贴收进（推定）','内贴相对底板四边收进；上下内贴同值',0,10,1),
  spec('insertClearance','内托单侧间隙（推定）','内托外壁与底盒内壁之间的名义间隙',.2,10,1),
  spec('insertThickness','内托板厚（推定）','内托底板和隔板的独立结构厚度，未由外盒板厚推定为实测值',.5,5,2.5),
  spec('insertHeight','内托总高（推定）','包括底板厚度，须低于底盒口',8,150,35),
  spec('insertLeftPercent','左格净宽占比（推定 %）','扣除侧墙和中隔板后，左格占可用净宽的百分比',20,80,58,1,'count'),
  spec('insertTopPercent','右上格净深占比（推定 %）','扣除侧墙和横隔板后，右上格占可用净深的百分比',20,80,55,1,'count'),
  spec('lidOpen','移盖展示（%）','可拆上盖的翻放展示姿态；不改变开料，不代表铰链',0,100,0,1,'count')
];
export const wrapTurnInOf = s => s.parameterValues?.wrapTurnIn ?? RIGID_PRODUCTION_SPECS.find(p=>p.key==='wrapTurnIn').default;

// 仅供标准天地盖校对。展开量含跨板厚的部分，内翻示意止于各自内壁末端。
export function rigidReturnOf(s,t) {
  const allowance=wrapTurnInOf(s),depth=Math.max(0,allowance-t);
  return {allowance,board:t,lid:Math.min(s.glue,depth),base:Math.min(s.H,depth),limited:depth>Math.min(s.glue,s.H)};
}

export function rigidProductionOf(s,t) {
  if(!rigidProductionEnabled(s))return null;
  const v={...Object.fromEntries(RIGID_PRODUCTION_SPECS.map(p=>[p.key,p.default])),...s.parameterValues};
  const profile=caseOf(s);
  if(profile)v.lidLiner=0;
  const {L,W,H,lidInnerWidth:L2,lidInnerDepth:W2,clearance}=profile?s:resolveTemplateParameters(s,t).values;
  const shaped=hasWrapTabs(s),parts=[];
  const add=(id,name,w,h,kind,extra={})=>{const p={id,name,w,h,kind,...extra};parts.push(p);return p;};
  const shell=profile&&caseFit(s,t);
  if(shell)addCasePaper(add,shell,v);
  const trays=[['base',L,W,H]];
  if(!shell)trays.unshift(['lid',L2,W2,s.glue]);
  for(const [prefix,l,w,h] of trays) {
    const faceW=l+2*t,faceH=w+2*t,side=h+t,margin=side+v.wrapTurnIn;
    const name=shell?(profile.kind==='sleeve'?'内抽':'底托'):prefix==='lid'?'上盖':'底盒';
    const paper=add(`${prefix}-wrap`,`${name}裱纸`,faceW+2*margin,faceH+2*margin,'wrap',{faceW,faceH,side,turn:v.wrapTurnIn,margin,thicknessSource:'unknown'});
    if(shaped)Object.assign(paper,wrapShape(paper,t,v.cornerTab));
    if(shell?.kind==='book')paper.registration=shell.magnets.map(m=>[margin+m.trayXmm,margin-m.fromFreeEdgeMm,m.diameterMm/2]);
    const [lw,lh]=profile?.kind==='sleeve'?[w,l]:[l,w];
    if(v[`${prefix}Liner`])add(`${prefix}-liner`,`${name}内贴（尺寸推定）`,lw-2*v.linerInset,lh-2*v.linerInset,'liner',{inset:v.linerInset,dimensionSource:'assumed'});
  }
  let insert=null;
  if(v.rigidInsert){
    const c=v.insertClearance,q=v.insertThickness,iw=L-2*c,id=W-2*c,ih=v.insertHeight, wallH=ih-q;
    const left=(iw-3*q)*v.insertLeftPercent/100,right=iw-3*q-left,top=(id-3*q)*v.insertTopPercent/100,bottom=id-3*q-top;
    insert={x:c,y:c,w:iw,d:id,h:ih,t:q,left,right,top,bottom,dimensionSource:'assumed',construction:'粘接式直板三格内托；材料、接合方式和全部尺寸推定，未核验缓冲性能'};
    add('insert-floor','内托底板（推定）',iw,id,'insert',{thickness:q});
    for(const side of ['front','back'])add(`insert-${side}`,`内托${side==='front'?'前':'后'}墙（推定）`,iw,wallH,'insert',{thickness:q});
    for(const side of ['left','right'])add(`insert-${side}`,`内托${side==='left'?'左':'右'}墙（推定）`,id-2*q,wallH,'insert',{thickness:q});
    add('insert-divider','内托纵隔板（推定）',id-2*q,wallH,'insert',{thickness:q});
    add('insert-cross','内托右横隔板（推定）',right,wallH,'insert',{thickness:q});
  }
  const fit=shell??{totalGapMm:clearance,perSideGapMm:clearance/2,baseOutsideMm:[L+2*t,W+2*t,H+t],lidInsideMm:[L2,W2,s.glue],
    exposedWallMm:Math.max(0,H+t-s.glue),boardMm:t,stackMeasured:false};
  return {schemaVersion:1,...(shaped?{designProfile:(profile?.code??'RLB')+'-L1',proofOnly:true,productionAllowed:false,fit}:{}),turnIn:v.wrapTurnIn,linerInset:v.lidLiner||v.baseLiner?v.linerInset:null,insert,parts,assumptions:[
    shell?.kind==='book'?'书壳三处铰缝 4 mm，前襟与底托磁位仅供对位。胶位、磁力、极性、埋深及开合待打样':
    shell?.kind==='sleeve'?'套筒长度齐口，宽高各放 1.6 mm 总间隙，包纸后的滑动阻力待打样':
    `底盒尺寸、套合总间隙 ${clearance} mm 待实测`,
    ...(v.lidLiner||v.baseLiner?['内贴尺寸待实测']:[]),
    ...(insert?['三格内托材料、尺寸、接合待实测']:[]),
    shell?'内盒五片直拼。先包通长墙，端墙纸覆盖搭口。套筒或书壳的板件与包边另计，胶位及修角待试装。':
    shaped?'分件直拼，前后墙先包，短边覆盖角搭口。轮廓与 45° 让角供审稿，未核准刀模和胶位':'裱纸为原稿矩形毛坯；角部修切及搭口做法尚无原始刀模，不把定位参考线作为刀线','纸张克重不推算纸厚；胶层、伸缩补偿、纹向及烫金机公差待工厂核定']};
}
export function rigidProductionError(s,t) {
  if(s.tpl!=='rigid-lid-base'&&!CASES[s.tpl]&&(s.parameterValues?.cornerTab||s.parameterValues?.rigidProduction))
    return '该款暂无通过审查的独立面纸，请勿套用其他款的整纸参数';
  if(s.tpl==='rigid-lid-base'||CASES[s.tpl]){
    const issue=CASES[s.tpl]?caseError(s,t):wrapDesignError(s,t);
    if(issue)return issue;
    for(const spec of RIGID_PRODUCTION_SPECS.filter(p=>p.maximum===1)){
      if(![0,1].includes(s.parameterValues?.[spec.key]??spec.default))return spec.label+'只接受 0（关）或 1（开）';
    }
    if((s.parameterValues?.lidOpen??0)>0&&!rigidProductionEnabled(s))return '移盖展示须先使用整纸副本';
  }
  const p=rigidProductionOf(s,t);if(!p)return '';
  const i=p.insert;
  if(p.parts.some(p=>p.w<=0||p.h<=0))return '纸张和内件的尺寸须大于 0 mm';
  if(i&&Math.min(i.left,i.right,i.top,i.bottom)<5)return '内托各格净尺寸至少 5 mm；请调整间隙、板厚和分格比例';
  if(i&&i.h>s.H-1)return '内托总高须比底盒墙高至少低 1 mm';
  if(p.turnIn<=t)return '包边长度须大于板厚，以保留内翻粘接区';
  if(Object.keys(s.ovr||{}).length||Object.keys(s.typeOvr||{}).length)return '裱纸与内件模式请使用参数编辑，不支持手动刀线覆盖';
  return '';
}
export function appendRigidProduction(ctx,o,s,t) {
  const p=rigidProductionOf(s,t);if(!p)return;
  // 灰板与面纸分区排布。旧工程的十块板不移动。
  let x=0,y=o.sbb[3]+28,rowH=0;
  for(const part of p.parts){
    if(x&&x+part.w>780){x=0;y+=rowH+18;rowH=0;}
    Object.assign(part,{x,y});
    const onSheet=([u,v])=>[x+u,y+v];
    const pts=part.outline?part.outline.map(onSheet):ctx.rect(x,y,part.w,part.h);
    ctx.panel(pts,{panelId:part.id,label:part.name,role:'design',surface:part.kind==='liner'?'inside':'outside',productionKind:part.kind});ctx.cut([...pts,pts[0]]);
    if(!part.outline)ctx.safeR(x,y,part.w,part.h);
    ctx.label(x+part.w/2,y+part.h/2,part.name,3);
    if(part.guides)for(const segment of part.guides)ctx.reference(segment.map(onSheet));
    else if(part.kind==='wrap'){
      for(const d of [part.turn,part.margin,part.w-part.margin,part.w-part.turn])ctx.reference([[x+d,y],[x+d,y+part.h]]);
      for(const d of [part.turn,part.margin,part.h-part.margin,part.h-part.turn])ctx.reference([[x,y+d],[x+part.w,y+d]]);
    }
    x+=part.w+18;rowH=Math.max(rowH,part.h);
  }
  // 同一张纸上的定位区，永不登记为独立裁片或压痕。坐标与 rigidWrapPoint 同源。
  p.bleed=s.bleed??0;
  p.faces=p.parts.flatMap(part=>{
    if(part.zones)return caseFaces(part);
    if(part.kind!=='wrap')return [];
    const faces=wrapFaces(part,t,s.glue);
    return p.fit?.kind?faces.map(f=>trayFace(f,p.fit.kind)):faces;
  });
  if(p.fit)p.boards=o.panels.filter(b=>!b.productionKind).map(b=>({
    id:b.panelId,w:b.pts[2][0]-b.pts[0][0],h:b.pts[2][1]-b.pts[0][1],thickness:t
  }));
  o.rigidProduction=p;
}
function wrapFaces(part,t,lidHeight) {
  const {id:panelId,faceW:w,faceH:h,side:d,margin,turn}=part;
  const lid=panelId==='lid-wrap',prefix=lid?'lid':'base',x=part.x+margin,y=part.y+margin;
  const face=(side,up,left,top,width,height)=>({
    id:prefix+'-'+side,panelId,up,turn,pts:[[left,top],[left+width,top],[left+width,top+height],[left,top+height]],
    coveredFromTopMm:lid||side==='bottom'?0:Math.min(d,Math.max(0,lidHeight-(part.outline?0:lidSeatOffset(t))))
  });
  return [
    face(lid?'top':'bottom','top',x,y,w,h),
    face('front','top',x,lid?y+h:y-d,w,d),
    face('back','bottom',x,lid?y-d:y+h,w,d),
    face('left',lid?'right':'left',x-d,y,d,h),
    face('right',lid?'left':'right',x+w,y,d,h)
  ];
}
// 独立生产页仍来自 geomOf 的同一个部件。全局坐标不变，避免重新缩放/移动画稿。
export function rigidPartGeometry(g,part) {
  const panel=g.panels.find(p=>p.panelId===part.id),pts=panel.pts,path='M'+pts.map(p=>p.join(' ')).join('L')+'Z';
  return {...g,rigidProduction:undefined,rigidPaperProof:['wrap','liner'].includes(part.kind),shapedWrap:!!part.outline,proofHeader:!!g.rigidProduction.fit?.kind,referenceLines:[],panels:[panel],fills:[pts],holes:[],segs:[{t:'cut',pts:[...pts,pts[0]]}],sbb:[part.x,part.y,part.x+part.w,part.y+part.h],vbb:[part.x,part.y,part.x+part.w,part.y+part.h],cutPath:path,fillPath:path,holePath:'',creasePath:'',referencePath:'',safePath:'',labels:[],dims:[],safes:[],arcRuns:[],cutN:1,creaseN:0,cutLen:polygonLength(pts),creaseLen:0};
}
// 折成盒时，纸张的正面朝向。base 与 lid 共用局部坐标，翻盒由装配树负责。
export function rigidWrapPoint(part,t,point,edge='top') {
  const [x,y,z]=point,u=x+t,v=part.faceH-(y+t),drop=t-z;
  let px=u,py=v;
  if(edge==='near')py=part.faceH+drop;
  if(edge==='far')py=-drop;
  if(edge==='xmin')px=-drop;
  if(edge==='xmax')px=part.faceW+drop;
  return [part.x+part.margin+px,part.y+part.margin+py];
}

export function rigidManufacturingView(g,kind) {
  if(!g.rigidProduction)return g;
  const paperIds=new Set(g.rigidProduction.parts.filter(p=>p.kind!=='insert').map(p=>p.id)),panels=g.panels.filter(p=>paperIds.has(p.panelId)===(kind==='paper'));
  const pts=panels.flatMap(p=>p.pts),sbb=[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))];
  const labels=panels.filter(p=>!g.rigidProduction.parts.some(part=>part.id===p.panelId&&part.zones)).map(p=>{
    const part=g.rigidProduction.parts.find(q=>q.id===p.panelId);
    const [x,y]=p.pts[0],[X,Y]=p.pts[2];
    return {x:part?part.x+part.w/2:(x+X)/2,y:part?part.y+part.h/2:(y+Y)/2,name:p.label||p.panelId,fs:3};
  });
  const path=panels.map(p=>'M'+p.pts.map(q=>q.join(' ')).join('L')+'Z').join(' ');
  return {...g,productionView:kind,panels,fills:panels.map(p=>p.pts),segs:panels.map(p=>({t:'cut',pts:[...p.pts,p.pts[0]]})),sbb,vbb:[sbb[0]-10,sbb[1]-10,sbb[2]+10,sbb[3]+10],cutPath:path,fillPath:path,creasePath:'',safePath:'',safes:[],dims:[],labels,referencePath:kind==='paper'?g.referencePath:'',cutN:panels.length,creaseN:0,cutLen:panels.reduce((n,p)=>n+polygonLength(p.pts),0),creaseLen:0};
}
