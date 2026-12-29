import React,{useState} from 'react';
import {paperCopy} from '../design/rigidPaper.js';
import {frameOf, panelName} from '../design/panelSpace.js';
import {Dialog} from './Dialog.jsx';
import {selectSt} from './widgets.jsx';
import {store} from '../state/store.js';
import {t as tr} from './language.js';

async function reviewCopy(undoHalfTurns=false) {
  const state=store.get(),t=store.mat().t;
  const read=()=>paperCopy(state,t,{undoHalfTurns});
  const result=read();
  if(store.get().projectId!==state.projectId||store.get().layers!==state.layers)throw Error('工程已变更，请重新校对');
  return result;
}

export function PaperCopyButton({onCopy}) {
  const [review,setReview]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [reset,setReset]=useState(false);
  if(!onCopy)return null;
  async function inspect(){
    setError('');setReset(false);setBusy(true);
    try{setReview(await reviewCopy());}
    catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  async function save(){
    setBusy(true);
    try{
      const {patch}=await reviewCopy(reset);
      await onCopy(patch);
      setReview(null);
    }catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  return <>
    <button className="button full-width" disabled={busy} onClick={inspect}>转为整纸校对副本</button>
    {!review&&error&&<p className="error" role="alert">{error}</p>}
    {review&&<Dialog title="转为整纸校对副本" onClose={()=>{if(!busy)setReview(null);}}
      footer={<><button className="button" disabled={busy} onClick={()=>setReview(null)}>取消</button>
        <button className="button primary" disabled={busy} onClick={save}>{busy?'正在保存…':'保存并打开副本'}</button></>}>
      <p>原工程保持不变。上盖、底盒各一张外裱纸，内贴与内托可在副本的结构页单独添加。</p>
      <p>保留 {review.patch.layers.length} 个图层及工艺关联，按成盒读向放置。满版纯色延伸到翻边，其余图案保持毫米尺寸。请在立体视图复核四侧、接缝和文字方向。</p>
      {!!review.covered.length&&<p>合盖可能遮挡的图层编号　{review.covered.join('、')}</p>}
      {!!review.edgeChecks.length&&<p>移除灰板分面裁切后，以下图层可能越过棱线　{review.edgeChecks.join('、')}</p>}
      {!!review.halfTurns.length&&<label><input type="checkbox" checked={reset} onChange={e=>setReset(e.target.checked)}/> 取消旧稿手动旋转的 180°（图层 {review.halfTurns.join('、')}）。仅在曾为倒字补偿时勾选。</label>}
      <p className="muted">毛坯未核定修角、搭口和公差，禁止投产。</p>
      {error&&<p className="error" role="alert">{error}</p>}
    </Dialog>}
  </>;
}

export function PaperTools({onProof,targets,target,onTarget,paper,otherCount}) {
  const switchMode=()=>store.set(s=>({designSheetMode:paper?'parts':'overview',sel:null,fitNonce:s.fitNonce+1}));
  return <div className="control-stack">
    {paper&&<label className="control-field">新增图稿落位
      <select style={selectSt} aria-label="新增图稿落位" value={target.key} onChange={e=>onTarget(e.target.value)}>
        {targets.map(a=><option key={a.key} value={a.key} disabled={a.hidden}>{a.label}</option>)}
      </select>
    </label>}
    <div className="control-help">{paper?'蓝虚线为定位参考，斜线区合盖后被遮挡。图案可跨棱线，按整张纸裁切。':'全件对照含灰板及内件。灰板上的旧图层不会印到面纸上。'}</div>
    {onProof&&<button className="button full-width" onClick={onProof}>{tr('插入跨边读向校样','Add orientation proof')}</button>}
    {!!otherCount&&<div role="alert" className="error">有 {otherCount} 层未绑定到面纸或内贴，请查看全件对照。</div>}
    <button className="button full-width" onClick={switchMode}>{paper?'查看全件对照':'返回整纸编辑'}</button>
  </div>;
}

export function PaperGuides({g,k,showLabels,showLines,active}) {
  return <g pointerEvents="none" data-testid="paper-guides">
    {showLines&&<><defs><pattern id="lid-overlap" width={8/k} height={8/k} patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
      <rect width={2/k} height={8/k} fill="#db9039" opacity=".48"/>
    </pattern></defs>
      {g.rigidProduction.parts.filter(p=>p.tabs).map(p=><g key={p.id} transform={`translate(${p.x} ${p.y})`}>
        {p.hinges?.map(y=><rect key={y} x={p.turn} y={p.turn+y} width={p.w-2*p.turn} height={g.rigidProduction.fit.hingeGapMm} fill="#196db5" opacity=".25"/>)}
        {p.registration?.map(([cx,cy,r])=><circle key={cx} cx={cx} cy={cy} r={r} fill="none" stroke="#b43ead" strokeWidth={1.6/k} strokeDasharray="3 2"/>)}
        {p.tabs.map((points,i)=><polygon key={i} points={points.join(' ')} fill="#0aab9b" opacity=".36"/>)}
        {p.rims.map((points,i)=><polygon key={i} points={points.join(' ')} fill="#4478ba" opacity=".28"/>)}
      </g>)}
      <path d={g.referencePath} fill="none" stroke="white" strokeWidth={2.6/k} strokeOpacity=".72"/>
      <path d={g.referencePath} fill="none" stroke="#196db5" strokeDasharray="5 3" strokeWidth={1.3/k} vectorEffect="non-scaling-stroke"/>
    </>}
    {g.rigidProduction.faces.map(f=>{
      const frame=frameOf(f),{origin,width:w,height:h,angle}=frame,hidden=f.coveredFromTopMm;
      const isMain=f.id==='lid-top'||f.id==='base-bottom'||!!f.name,label=(f.name||panelName(f.id))+' ↑';
      // 侧墙标识放在翻边，避免压住合盖后的正读文字。
      const outside=f.panelId==='lid-wrap'?h+f.turn/2:-f.turn/2;
      const y=isMain?10/k:outside;
      const bigEnough=w*k>label.length*11&& (isMain?h*k>40:f.turn*k>12);
      return <g key={f.id} data-paper-face={f.id} transform={`translate(${origin.join(' ')}) rotate(${angle})`}>
        {showLines&&!!hidden&&<rect width={w} height={hidden} fill="url(#lid-overlap)"/>}
        {showLines&&g.rigidProduction.fit&&w>10&&h-hidden>10&&<rect x={5} y={hidden+5} width={w-10} height={h-hidden-10} fill="none" stroke="#27855f" strokeWidth={.9/k} strokeDasharray={`${2/k} ${3/k}`}/>}
        {showLines&&active===f.id&&<rect y={hidden} width={w} height={h-hidden} fill="none" stroke="#00abc7" strokeDasharray="6 3" strokeWidth={2/k}/>}
        {showLabels&&bigEnough&&<text x={w/2} y={y} textAnchor="middle" dominantBaseline="central" fontSize={11/k} fill="#203e67" stroke="#faf7f0" strokeWidth={3/k} paintOrder="stroke">{label}</text>}
      </g>;
    })}
  </g>;
}

export function RigidReturn({geometry}) {
  const {allowance,board,lid,base,limited}=geometry.rigidReturn;
  const fit=geometry.rigidProduction?.fit;
  const mm=n=>Number(n.toFixed(2))+' mm';
  return <div style={{fontSize:12,lineHeight:1.6,margin:'9px 0'}} data-testid="rigid-return">
    {fit&&<>
      <b>{tr('L1 · 灰板名义尺寸','L1 · Nominal board size')}</b>
      <div>{tr('底盒外径','Base outside')} {fit.baseOutsideMm.map(n=>+n.toFixed(2)).join(' × ')} mm</div>
      {fit.kind==='sleeve'?<>
        <div>{tr('套筒净空（宽 × 高 × 长）','Sleeve inside (W × H × L)')} {fit.sleeveInsideMm.map(n=>+n.toFixed(2)).join(' × ')} mm</div>
        <div>{tr('截面单侧间隙','Side gap')} {mm(fit.perSideGapMm)} · {tr('两端齐口','Flush ends')}</div>
      </>:fit.kind==='book'?<>
        <div>{tr('壳板长 × 宽','Cover board L × W')} {+fit.caseWidthMm.toFixed(5)} × {+fit.caseDepthMm.toFixed(5)} mm</div>
        <div>{tr('书脊','Spine')} {mm(fit.spineMm)} · {tr('前襟','Flap')} {mm(fit.flapMm)}</div>
        <div>{tr('三道铰缝','Hinge gaps')} {mm(fit.hingeGapMm)}</div>
        <div>{tr('紫色虚圈为磁位示意，不开孔','Purple marks show magnet positions only, no cuts')} · Ø {mm(fit.magnets[0].diameterMm)}</div>
      </>:<>
      <div>{tr('盖内净空','Lid inside')} {fit.lidInsideMm.map(n=>+n.toFixed(2)).join(' × ')} mm</div>
      <div>{tr('单侧间隙','Side gap')} {mm(fit.perSideGapMm)} · {tr('露底','Exposed wall')} {mm(fit.exposedWallMm)}</div></>}
    </>}
    <div>{tr('展开包边（含板厚）','Flat allowance incl. board')} <b>{mm(allowance)}</b></div>
    <div>{tr('预计内翻深度','Estimated inner return')}</div>
    <div><b>{fit?.kind?mm(base):<>{tr('上盖','Lid')} {mm(lid)} · {tr('底盒','Base')} {mm(base)}</>}</b></div>
    <div className="muted">{tr(`已扣板厚 ${mm(board)}，未计纸厚、胶层与折弯。仅供校对。`,`Subtracts ${mm(board)} of board. Paper, glue and bends excluded. Proof only.`)}</div>
    {limited&&<div role="note" style={{color:'var(--pink)'}}>{tr('余量超出内深，预览止于内壁末端。请核对收边。','Excess wrap stops at the end of the inner wall in preview. Check the return.')}</div>}
    {!geometry.rigidProduction&&<div className="muted">{tr('旧分面稿仅延展边色，跨边图案须在整纸副本中检查。','Legacy panels extend edge colours only. Check artwork across folds in a wrap copy.')}</div>}
  </div>;
}
