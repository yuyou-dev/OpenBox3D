// 历史天地盖以十块灰板为裁切容器。转换只用于新建校对副本，原图层不就地改写。
import { geomOf } from '../dieline/geom.js';
import { hasCoverage, isOrdinaryInk } from './artworkStatus.js';
import { synchronizeFinishLinks } from '../materials/links.js';
import { frameOf, localPoint, panelName, sheetPoint } from './panelSpace.js';
import { placeLayer, placementFrame, wrapFrame } from './panelPlacement.js';
import { bboxOf } from './layers.js';

export function paperTargets(g) {
  const {parts,faces}=g.rigidProduction;
  return parts.filter(p=>p.kind!=='insert').flatMap(part=>{
    const panel=g.panels.find(p=>p.panelId===part.id);
    const whole={key:part.id,label:part.name+(part.kind==='wrap'?' · 整张':''),placement:{panelId:part.id},frame:placementFrame(panel)};
    return [...faces.filter(f=>f.panelId===part.id).map(f=>{
      const hidden=f.coveredFromTopMm>=frameOf(f).height-1e-7;
      const area=f.coveredFromTopMm?'visible':'full';
      return {key:f.id,label:(f.name||panelName(f.id))+(f.hiddenWhenClosed?' · 开启可见':hidden?' · 合盖全遮挡':f.coveredFromTopMm?' · 外露区':''),
        placement:{panelId:part.id,faceId:f.id,area},hidden,frame:hidden?null:wrapFrame(g,part.id,f.id,area)};
    }),whole];
  });
}

// 新增文字、图形、上传图和排版容器共享成盒阅读坐标，避免给窄侧面按纸宽缩放。
export function paperTargetBox(target) {
  const {width:w,height:h}=target.frame;
  const m=Math.min(3,w/4,h/4);
  return {cx:w/2,cy:h/2,box:[0,0,w,h],safeBox:[m,m,w-m,h-m],panelId:target.placement.panelId};
}

export function addToPaper(layer,target,g) {
  const {width,height}=target.frame;
  const [,,w,h]=bboxOf(layer);
  if(layer.kind==='text'){
    const scale=Math.min(1,width*.95/w,height*.85/h);
    if(scale<1)layer={...layer,size:layer.size*scale};
  }
  return placeLayer({...layer,placement:target.placement},g);
}

// 对齐命令按用户面对成盒墙面的方向解释，包括旋转 ±90° 的两侧和 180° 的背面。
export function alignOnPaper(frame,[x,y,w,h],command) {
  const cx=x+w/2,cy=y+h/2;
  let [u,v]=localPoint(frame,cx,cy);
  const [pw,ph]=frame.right[0]?[w,h]:[h,w];
  const {width,height}=frame;
  const mx=Math.min(3,Math.max(0,(width-pw)/2)),my=Math.min(3,Math.max(0,(height-ph)/2));
  if(command==='l')u=mx+pw/2;
  if(command==='cx')u=width/2;
  if(command==='r')u=width-mx-pw/2;
  if(command==='t')v=my+ph/2;
  if(command==='cy')v=height/2;
  if(command==='b')v=height-my-ph/2;
  const [tx,ty]=sheetPoint(frame,u,v);
  return [tx-cx,ty-cy];
}

export const paperCopyDefaults = {rigidProduction:1,lidLiner:0,baseLiner:0,rigidInsert:0,lidOpen:0};
export function paperCopy(state,t,{undoHalfTurns=false}={}) {
  if(state.tpl!=='rigid-lid-base'||state.parameterValues?.rigidProduction===1)throw Error('仅支持旧分面的标准天地盖');
  const old=geomOf(state,t),parameterValues={...state.parameterValues,...paperCopyDefaults};
  const next=geomOf({...state,parameterValues},t);
  const halfTurns=[],covered=[],edgeChecks=[];
  const layers=state.layers.map(layer=>{
    if(layer.finishLink)return {...layer};
    const face=next.rigidProduction.faces.find(f=>f.id===layer.panelId);
    if(!face || layer.scope==='sheet')throw Error(`图层 ${layer.id} 缺少明确的灰板归属，不能自动分配到两张纸。请先在副本中按零件整理。`);
    const source=frameOf(old.panels.find(p=>p.panelId===layer.panelId));
    const [x,y,w,h]=bboxOf(layer),[cx,cy]=localPoint(source,x+w/2,y+h/2);
    const panelId=face.panelId,faceId=face.id;
    const halfTurn=Math.abs((layer.rot||0)%360)===180;
    if(halfTurn)halfTurns.push(layer.id);
    const angle=halfTurn&&undoHalfTurns?0:layer.rot||0;
    const same=(a,b)=>Math.abs(a-b)<.01;
    const solid=layer.kind==='shape'&&!layer.pattern&&angle%180===0&&same(w,source.width)&&same(h,source.height)&&same(cx,w/2)&&same(cy,h/2);
    const placement={panelId,faceId,angle};
    if(solid){
      // 纯色满版延伸到板厚和翻边。图片、文字及局部图案保留原稿毫米尺寸。
      Object.assign(placement,{area:'turn',widthRatio:1,heightRatio:1});
    }else{
      const wall=!['lid-top','base-bottom'].includes(faceId);
      placement.dxMm=cx-source.width/2;
      placement.dyMm=cy-source.height/2+(wall?(panelId==='lid-wrap'?t/2:-t/2):0);
      const a=angle*Math.PI/180,hw=(Math.abs(w*Math.cos(a))+Math.abs(h*Math.sin(a)))/2,
        hh=(Math.abs(w*Math.sin(a))+Math.abs(h*Math.cos(a)))/2;
      if(cx-hw<-.01||cx+hw>source.width+.01||cy-hh<-.01||cy+hh>source.height+.01)edgeChecks.push(layer.id);
      if(face.coveredFromTopMm>0&&cy-hh<face.coveredFromTopMm)covered.push(layer.id);
    }
    const {heroPreset,...rest}=layer;
    return placeLayer({...rest,placement},next);
  });
  // 五块的首层均为同色、不透明的普通满版时，可确定为同一底色。
  // 延展最底一层到纸张出血边界，保留其余面色的 ID、顺序和单独编辑能力。
  for(const panelId of ['lid-wrap','base-wrap']){
    const regionIds=next.rigidProduction.faces.filter(f=>f.panelId===panelId).map(f=>f.id);
    const fills=regionIds.map(id=>layers.find(l=>!l.finishLink&&l.placement?.faceId===id));
    if(!fills.every(l=>l?.placement?.area==='turn' && !l.locked && l.visible!==false && (l.opacity??1)===1
      && (!l.finish||l.finish==='none') && l.color===fills[0].color && /^#[0-9a-f]{6}$/i.test(l.color)
      && !state.layers.some(other=>other.finishLink?.sourceLayerId===l.id)))continue;
    const index=layers.findIndex(l=>fills.includes(l));
    layers[index]=placeLayer({...layers[index],placement:{panelId,area:'stock',widthRatio:1,heightRatio:1}},next);
  }
  const linked=synchronizeFinishLinks(layers,state);
  if(linked.length!==state.layers.length)throw Error('存在失效的关联工艺层，请先恢复原稿关联');
  return {patch:{parameterValues,layers:linked},halfTurns,covered,edgeChecks};
}

export function rigidPaperIssue(s,g) {
  const paperIds=g.rigidProduction.parts.filter(p=>p.kind!=='insert').map(p=>p.id);
  const omitted=s.layers.filter(l=>hasCoverage(l)&&(l.scope==='sheet'||!paperIds.includes(l.panelId)));
  if(omitted.length)return '以下可见图层不属于裱纸或内贴，分件输出会漏稿。请在全件对照中核对图层 '+omitted.map(l=>l.id).join('、');
  return '';
}
export function rigidPartState(s,part) {return {...s,layers:s.layers.filter(l=>l.scope!=='sheet'&&l.panelId===part.id)};}
// 仅报告能够由不透明实色色块直接证实的满版覆盖。图片透明度和叠色仍需印前目检。
export function rigidBleedNotes(s,g) {
  return g.rigidProduction.parts.filter(p=>p.kind!=='insert').map(p=>{
    const layers=rigidPartState(s,p).layers.filter(l=>hasCoverage(l)&&isOrdinaryInk(l)),b=s.bleed;
    const full=layers.some(l=>l.kind==='shape' && !l.pattern && !(l.rot%180) && (l.opacity??1)===1 && /^#[0-9a-f]{6}$/i.test(l.color)
      && l.x<=p.x-b+.001 && l.y<=p.y-b+.001 && l.x+l.w>=p.x+p.w+b-.001 && l.y+l.h>=p.y+p.h+b-.001);
    const status=!layers.length?'no-ink':b>0&&full?'solid-extends-to-bleed':'check-artwork';
    return {id:p.id,status,pageMarginMm:b};
  });
}
