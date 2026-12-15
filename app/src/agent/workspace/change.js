import {panelName} from '../../design/panelSpace.js';

// Legacy IDs can contain paths. Only numeric IDs and per-revision layer
// numbers may enter the short receipt, never the original string keys.
const fields = {content:'文字',size:'字号',font:'字体',weight:'字重',color:'颜色',finish:'工艺',finishMaterial:'工艺参数',finishLink:'关联',embDir:'凹凸方向',opacity:'不透明度',visible:'显隐',locked:'锁定',x:'位置',y:'位置',w:'尺寸',h:'尺寸',rot:'角度',placement:'定位',panelId:'盒面',imgSrc:'图片',pattern:'图案',layout:'排版',crop:'裁剪',name:'图层名'};
export function panelTitle(id) {
  const title=typeof id==='string' && panelName(id);
  return typeof title==='string' && title!==id ? title : '展开图';
}
export const layerNumber = ({id,ordinal}) => Number.isSafeInteger(id) ? '#'+id : ordinal ? '第'+ordinal+'层' : '旧版图层';
export function changeSummary(diff, before, after, preserve = {}) {
  const layers = new Map();
  for (const doc of [before,after]) doc?.design.layers.forEach(({id,panelId},i)=>{
    layers.set(id,{face:panelTitle(panelId),ordinal:i+1});
  });
  const reference = id => Number.isSafeInteger(id) ? {id} : {ordinal:layers.get(id)?.ordinal};
  const changes = [
    ...diff.actualAddedLayerIds.map(id=>({id,fields:['新增']})),
    ...diff.removedLayers.map(id=>({id,fields:['移除']})),
    ...(diff.layerChanges||[]).map(c=>({id:c.id,fields:[...new Set(c.fields.map(k=>fields[k]||'其他属性'))]}))
  ];
  const other = [];
  if (diff.boxChanges?.length) other.push('结构尺寸');
  if (diff.sceneChanges?.length) other.push('影棚');
  if (diff.appearanceChanges?.some(k=>k!=='fx')) other.push('材质');
  if (diff.previewEffects) other.push('预览开关');
  if (before && after && before.meta.name!==after.meta.name) other.push('工程名称');
  const protectedItems = [
    ...['layerIds','logoLayerIds'].flatMap(k=>{
      const ids=[...new Set(preserve[k])], label=k==='logoLayerIds'?'标志内容':'图层';
      const items=ids.slice(0,12).map(id=>label+' '+layerNumber(reference(id)));
      if (ids.length>items.length) items.push(label+'共 '+ids.length+' 层');
      return items;
    }),
    ...(preserve.text?['原文字']:[]), ...(preserve.fonts?['字体字重']:[])
  ];
  return {count:changes.length, other, protectedItems,
    rows:changes.slice(0,12).map(({id,fields})=>({...reference(id),face:layers.get(id).face,fields}))};
}
export function changeText(summary) {
  if (!summary) return '外部保存版本';
  return [...summary.rows.map(r=>r.face+' '+layerNumber(r)+' '+r.fields.join('、')), ...summary.other,
    ...(summary.count>summary.rows.length?['共 '+summary.count+' 层']:[])].join(' · ') || '工程更新';
}
