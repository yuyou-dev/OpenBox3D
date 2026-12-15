// 报告当前实际生成的预览曲面，不把目录登记、树节点或普通压痕数量当成制造验证。
export function foldSurfaceCoverageOf(folder,pieces){
  const source=pieces[0]?.creaseSource,kind=pieces[0]?.kind,body=folder.bodyBends?.joins.length||0,lids=folder.autoLid?.lids.length||0,straight=folder.sharedCreases?.joins.length||0;
  const trayFolds=folder.sharedCreases?.trayFolds.length||0;
  const reasons={'large-return-angle':'大角度回折','partial-root-or-narrow-panel':'局部根边或窄厚片','spatial-frame-mismatch':'连接坐标不匹配','degenerate-source-edge':'源边长度不足','source-edge-mismatch':'二维边映射不匹配','partial-or-no-authoritative-crease':'未对应完整二维压痕','intersecting-hinge-root':'与其他连接根边相交','incomplete-root-cap':'根边轮廓不完整','intersecting-bend-band':'弯曲带相交'};
  Object.assign(reasons,{'assembly-envelope-unverified':'多件装配的曲带间隙待验证','layered-closure-unverified':'分层盖片的曲带间隙待验证','body-bend-intersection-unverified':'箱身纵折交角保留原铰链'});
  // 按原始代码统计，避免报告数字依赖本地化文案。
  let bodyIntersections=0;
  const skipped=[];
  for(const item of folder.sharedCreases?.skipped||[]){
    if(item.reason==='body-bend-intersection-unverified')bodyIntersections++;
    skipped.push({...item,reason:reasons[item.reason]||'需专项适配'});
  }
  const result={tpl:source?.tpl||'',body,lids,straight,trayFolds,mode:'partial',skipped,summary:'尚未启用连续折边，保持原有装配预览。',limitations:['当前结果只用于三维预览，不代表生产核型、纸张弹性或全程无碰撞。']};
  if(kind==='paper-bag')Object.assign(result,{mode:'specialized',summary:'纸袋沿用专用纵折曲面；胶接缝和提手孔保留。',limitations:[...result.limitations,'袋口横折、袋底斜折及底糊机构尚未全部实体化。']});
  else if(kind==='round-tube'||kind==='conical-sleeve')Object.assign(result,{mode:'specialized',summary:kind==='round-tube'?'圆筒沿用连续卷曲纸面，端件独立装配。':'杯套沿用连续锥面卷曲，搭接头不焊成折痕。'});
  else if(kind==='pillow')Object.assign(result,{mode:'specialized',summary:'枕头盒沿用专用鼓面与弧形盖片，不套用直线圆角。',limitations:[...result.limitations,'弧线压痕的弹性翻盖和局部连接仍为近似。']});
  else if(kind==='planned-fitment'&&!pieces[0].fitment.displayOnly)Object.assign(result,{summary:'特殊内件保留专用装配；内部折条曲带仍待专项接入。'});
  else if(trayFolds)Object.assign(result,{summary:`已启用 ${trayFolds} 条托盘外折圆弧。`,limitations:[...result.limitations,'内角保留原铰链，角耳保留分片。圆弧半径按纸厚预览，折痕压溃需用实样核对。']});
  else if(body+lids+straight>0)Object.assign(result,{summary:`已启用：${body} 条箱身纵折、${lids} 组插口盖、${straight} 条通用直线折边。`,limitations:[...result.limitations,'相交折角、未登记的内部斜折、大角度回折或局部锁缝不因本次接入自动变成真实机构。']});
  else if(!source?.segs.some(s=>s.t==='crease'))Object.assign(result,{mode:'not-applicable',summary:kind==='planned-fitment'?'模塑形面没有纸张折痕，不添加伪造刀线。':'独立裁片或灰板拼装保持真实接缝，不焊成一张纸。'});
  result.bodyIntersections=bodyIntersections;
  if (bodyIntersections>0) {
    result.summary+=' 箱身交角保留 '+bodyIntersections+' 处刚性连接。';
    result.limitations.push('摇盖、糊口与纵折交界处可能有缝隙，请单独核对。');
  }
  result.layerOffsets=[];
  let maxOffset=0;
  for(const {mesh,spec} of folder.nodes||[]) {
    const record=mesh.userData.layerPlacement;
    if(record?.kind!=='legacy-preview-offset')continue;
    result.layerOffsets.push({panelId:spec.panelId??null,...record});
    maxOffset=Math.max(maxOffset,Math.abs(record.offsetMm));
  }
  if(maxOffset)result.limitations.push(`预览中有 ${result.layerOffsets.length} 片按层序移开，最大偏移 ${+maxOffset.toFixed(3)} mm。实际贴合及装配间隙需用样件测量。`);
  return result;
}
