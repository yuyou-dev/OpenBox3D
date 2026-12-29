import {t as tr, faceLabel, stockLabel, studioLabel, templateLabel} from './language.js';
import { layerDomId } from '../design/identity.js';
import {ReviewControls, initialReview} from './ReviewControls.jsx';
import {assortmentOf} from '../catalog/assortment.js';
import {HOSTED_MODE, LOCAL_BLENDER} from '../config/runtime.js';
import {CyclesButton} from './CyclesButton.jsx';
import { pickArtwork } from '../render3d/pickArtwork.js';
import { layerNameOf } from '../design/layers.js';
import { panelName } from '../design/panelSpace.js';
import { PREVIEW_EFFECTS } from '../materials/previewEffects.js';
import { MaterialInspector } from './MaterialInspector.jsx';
// 共用一个 3D 场景：左侧材质工艺，右侧折叠与观察。
import React, { useEffect, useRef, useState } from 'react';
import { store, useStore } from '../state/store.js';
import { TPLS } from '../dieline/templates.js';
import { parameterSummaryOf } from '../dieline/parameterSpecs.js';
import { featureValuesOf } from '../dieline/featureParameters.js';
import { expansionEntryOf } from '../dieline/expansionRegistry.js';
import { specialtyEntryOf, specialtyLimitOf } from '../dieline/specialtyRegistry.js';
import { boxCatalogEntryOf } from '../catalog/boxCatalog.js';
import { embDirOf } from '../design/emboss.js';
import { BoxPreview, boxPreviewContextOf } from '../render3d/BoxPreview.jsx';
import { STAGES } from '../render3d/studioPresets.js';
import { SCENE_PRESETS, scenePreset, rigToStorePatch } from '../render3d/rig.js';
import { SceneLights } from './SceneLights.jsx';
import { ST, Block, ToggleRow, selectSt, btnSt } from './widgets.jsx';
import { RigidReturn } from './RigidPaper.jsx';
import { captureThumb } from './materialControls.jsx';


export function ThreeView({previewSlot,present}) {
  const s = useStore();
  const reviewing=s.view==='review';
  const [shot,setShot]=useState(initialReview);
  const m = store.mat();
  const t = m.t;
  const pf = useRef(null);
  const press=useRef(null);
  function startPick(e) {
    press.current=e.button===0 && e.target===engRef.current?.renderer?.domElement ? [e.clientX,e.clientY] : null;
  }
  function finishPick(e) {
    const start=press.current;
    press.current=null;
    if (!start || Math.hypot(e.clientX-start[0],e.clientY-start[1])>=4 || !engRef.current?.ready) return;
    const picked=pickArtwork(engRef.current,e,preview.g,s.layers);
    store.set({picked,sel:picked?.layerIds[0]??null});
  }
  const engRef = useRef(null);
  const [foldPlaying, setFoldPlaying] = useState(false);
  const motion = !HOSTED_MODE && assortmentOf(s.tpl)?.opening;
  const [opening, setOpening] = useState();
  useEffect(()=>setOpening(undefined),[s.projectId,s.tpl]);
  useEffect(()=>{ if(s.fold<100 && opening!=null) setOpening(undefined); },[s.fold,opening]);
  const [foldSurface, setFoldSurface] = useState(null);
  const [shootingPose, setShootingPose] = useState(false);
  useEffect(()=>{
    if (!reviewing) setShootingPose(!!engRef.current?.lyingDown);
  },[reviewing,s.tpl]);
  const isCounterTuck = ['custom-diamond-counter-square-tuck', 'custom-diamond-counter-round-tuck'].includes(s.tpl);
  const isCounterDrawer = s.tpl === 'custom-diamond-counter-drawer';
  const tplName = (TPLS.find(x => x.id === s.tpl) || TPLS[0]).name;
  const catalogEntry = boxCatalogEntryOf(s.tpl), expansionEntry = expansionEntryOf(s.tpl);
  const isRigid = catalogEntry?.productClass === 'rigid-set-up-box';
  const isFitment = catalogEntry?.productClass === 'fitment-accessory';
  const isTube = catalogEntry?.productClass === 'paper-tube';
  const specialty = specialtyEntryOf(s.tpl);
  const isAssembly = !!motion || specialty?.productClass === 'paper-bag' || specialty?.productClass === 'paper-tube' || specialty?.outputPolicy.dxf===false || isRigid || s.tpl === 'fitment-divider' || catalogEntry?.familyId === 'telescope';
  const finCount = f => s.layers.filter(l => l.finish === f).length;
  const embCount = dir => s.layers.filter(l => l.finish === 'emboss' && embDirOf(l, s.embDir) === dir).length;
  const finSummary = '工艺图层：烫金×' + (finCount('foil') + finCount('silver')) + ' · UV×' + finCount('uv') + ' · 亮面×' + finCount('gloss') + ' · 镭射×' + finCount('holo') + ' · 凸×' + embCount('up') + ' · 凹×' + embCount('down') + '（来自设计页）';
  // 烘焙输入：整版包围盒 + 全部图层（图集覆盖所有面板，图层放在哪 3D 就显示在哪）
  const preview = boxPreviewContextOf(s, m);
  const shell=preview.g.rigidProduction?.fit?.kind;
  const pickedName=s.picked && (s.picked.faceId
    ? preview.g.rigidProduction?.faces.find(f=>f.id===s.picked.faceId)?.name
    : preview.g.rigidProduction?.parts.find(p=>p.id===s.picked.panelId)?.name);
  const poseLabel=shell==='sleeve'?'抽出展示':shell==='book'?'开盖展示':'移盖展示';
  const poses=shell==='sleeve'?[[0,'合拢'],[50,'半抽'],[100,'抽出']]:shell==='book'?[[0,'合盖'],[50,'半开'],[100,'展开书壳']]:[[0,'合盖'],[100,'移开上盖']];
  const fitWarning=preview.g.trayFit?.warnings[0];
  const lidFit=preview.g.trayFit?.lidFit;
  const coverKey = JSON.stringify({
    scene: [s.environment3d, s.stage3d, s.expo3d, s.lightsSpec3d, s.backgroundMode3d, s.backgroundColor3d, s.domeSpec3d, s.envRotation3d, s.envIntensity3d, s.shadowSoftness3d, s.shadowOpacity3d, s.toneMapping3d, s.showEnvironmentBackground, s.backgroundBlur3d],
    material: [s.paper3d, s.film3d, s.surfaceRoughness, s.grainStrength, s.grainScale, s.foilColor3d, s.silverColor3d, s.iridescence3d, s.holoStrength3d, s.holoSpan3d, s.holoRainbow3d, s.glossRoughness3d],
    camera: [s.cameraProjection3d, s.fov3d]
  });
  const clearFold = () => { clearInterval(pf.current); pf.current = null; };
  const stopFold = () => { clearFold(); setFoldPlaying(false); };
  const showOpening = value => {
    stopFold();
    store.set({fold:100,spin:false});
    setOpening(value);
  };
  const playFold = () => {
    engRef.current?.setDisplayRotationX(null); setShootingPose(false);
    clearFold(); setFoldPlaying(true); store.set({ fold: 0 });
    let v = 0;
    pf.current = setInterval(() => { v += isTube ? .47 : 1.4; if (v >= 100) { v = 100; stopFold(); } store.set({ fold: v }); }, 28);
  };
  useEffect(() => clearFold, []);
  // 正式 3D 闭合态作为工程封面：复用当前 renderer，不创建隐藏的第二套 3D 场景
  useEffect(() => {
    if (reviewing || opening != null || s.fold < 99.5 || s.check !== 'art') return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const eng = engRef.current;
      if (!eng || !eng.ready || eng._disposed) return;
      if(eng._pendingSheet)try{await eng._pendingSheet;}catch{return;}
      if (eng.studio && eng.studio.environmentReady) await eng.studio.environmentReady;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (cancelled) return;
      const thumbnail = captureThumb(engRef, 420);
      if (thumbnail && thumbnail !== store.get().projectThumbnail) store.set({ projectThumbnail: thumbnail });
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [s.fold, s.check, preview.bakeKey, coverKey, opening, reviewing]);
  const applyScenePreset = id => { store.set(rigToStorePatch(scenePreset(id))); };

  useEffect(()=>{ if(reviewing)stopFold(); },[reviewing]);
  const display = reviewing ? {...s, check:shot.check, fold:shot.view==='展开'?0:100,
    spin:false,naturalMotion:false,
    ...(preview.g.rigidProduction?.fit?{parameterValues:{...s.parameterValues,lidOpen:shot.view==='内侧'?100:0}}:{}),
    ...(shot.gray&&preview.g.rigidProduction?.fit&&shot.view==='底面'?{
      lightsSpec3d:JSON.stringify([{id:'proof-bottom',name:'底面校对',type:'directional',color:'#ffffff',on:true,position:[0,-400,0],target:[0,0,0],intensity:2.45,shadow:false}])
    }:{}),
    ...(shot.gray&&preview.g.rigidProduction?.fit&&['内侧','底面','展开'].includes(shot.view)?{shadowOpacity3d:0}:{}),
    ...(shot.gray?{backgroundMode3d:'color',backgroundColor3d:'#b6b8ba',showEnvironmentBackground:false,stage3d:'none'}:{})}
    : motion?{...s,opening}:s;
  return (<div className={'preview-workspace'+(reviewing?' reviewing':'')}>
    {reviewing ? <ReviewControls s={s} shot={shot} update={setShot}/> : <MaterialInspector />}
    <main className="preview-canvas" aria-label={tr('盒子三维预览','3D box preview')} onPointerDownCapture={startPick} onPointerUpCapture={finishPick} onPointerCancel={()=>{press.current=null;}}><BoxPreview onPresented={(layers,phase)=>present?.(layers,s.view,phase)} previewSlot={HOSTED_MODE?null:previewSlot} interactive reviewShot={reviewing?shot:null} s={display} m={m} context={preview} fitFold={foldPlaying} engineRef={engRef} onFoldSurfaceReady={setFoldSurface} />
      {s.picked ? <div className="canvas-caption pick-caption">
        <span>{faceLabel(pickedName||panelName(s.picked.faceId||s.picked.panelId))} {s.picked.localMm?.map(n=>n.toFixed(1)).join(' × ')} mm</span>
        <select aria-label={tr('点选的面或图层','Picked face or layer')} value={s.picked.layerIds.indexOf(s.sel)}
          onChange={e=>store.set({sel:s.picked.layerIds[Number(e.target.value)]??null})}>
          <option value={-1}>{tr('仅选择此面','Face only')}</option>
          {s.picked.layerIds.map((id,i)=><option key={i} value={i}>{layerNameOf(s.layers.find(l=>l.id===id))} · #{layerDomId(id)}</option>)}
        </select>
        <button className="button" aria-label={tr('取消点选','Clear selection')} onClick={()=>store.set({picked:null,sel:null})}>×</button>
      </div>:<div className="canvas-caption">{tr('单击选面或图层 · 滚轮缩放 · 双击适配','Select a face or layer · Scroll to zoom · Double-click to fit')}</div>}
    </main>
    {!reviewing && <aside className="preview-inspector" aria-label={tr('折叠与观察','Fold and inspect')}><Block><h2 className="inspector-heading">{tr('折叠与观察','Fold and inspect')}</h2><strong>{templateLabel(tplName)}</strong><p className="muted">{stockLabel(m.name)} · {t} mm</p><details className="preview-help"><summary>{tr('尺寸与结构说明','Size and structure')}</summary><p>{parameterSummaryOf(s.tpl, s)}</p>{specialty && <p>{specialtyLimitOf(s.tpl)}</p>}<p>{finSummary}</p><button className="button" onClick={() => store.set({view:'structure'})}>{tr('编辑结构参数','Edit structure')}</button>
      {s.tpl === 'custom-moon-fan' && featureValuesOf(s).moonFanDimensionMode === 0 &&
        <p>外径和深度按灰板计算。若要把裱纸计入外尺寸，请先保存工程副本，改完逐面检查图稿位置。</p>}
    </details></Block>      <Block>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
          <ST style={{ marginBottom: 0 }}>{isTube ? tr('卷曲成型与装配','Roll and assemble') : isAssembly ? tr('装配进度','Assembly') : tr('折叠进度','Fold')}</ST>
          <div style={{ fontFamily: "var(--mono)", fontSize: 12, color: "var(--pink)" }}>{Math.round(s.fold)}%</div>
        </div>
        <input aria-label={isTube ? tr('圆筒成型进度','Tube assembly') : tr('折叠装配进度','Fold progress')} type="range" min="0" max="100" value={s.fold} onPointerDown={stopFold} onKeyDown={stopFold} onChange={e => { const v = parseFloat(e.target.value); if (!isNaN(v)) { stopFold(); store.set({ fold: v }); } }} style={{ width: '100%', accentColor: "var(--pink)", margin: '0 0 10px' }} />
        {motion && <div style={{marginBottom:12,fontSize:12}}>
          <label htmlFor="carton-open">{tr(motion.label+'展示', motion.label==='抽出'?'Open drawer':'Lift lid')} · {opening??motion.initial}%</label>
          <input id="carton-open" aria-label={tr(motion.label+'展示', motion.label==='抽出'?'Open drawer':'Lift lid')} type="range" min="0" max="100" value={opening??motion.initial} onChange={e=>showOpening(Number(e.target.value))} style={{width:'100%',accentColor:'var(--pink)'}}/>
          <div style={{display:'flex',gap:6}}>{['合拢','半开','分离'].map((label,i)=><button key={label} className="button" style={{flex:1}} onClick={()=>showOpening(i*50)}>{tr(label,['Close','Half','Open'][i])}</button>)}</div>
          {fitWarning?<p role="note" style={{color:'var(--pink)',lineHeight:1.6}}>{fitWarning.message}</p>
            :lidFit?<p className="muted">单边名义余隙 · 左右 {lidFit.sideGapMm.toFixed(2)}，前后 {lidFit.endGapMm.toFixed(2)}，角耳处 {lidFit.cornerGapMm.toFixed(2)} mm。未计胶层，请做白样试套。</p>
            :<p className="muted">{tr('仅用于成型后观察，不改刀版和印刷稿。','Preview only. Dieline and print files stay unchanged.')}</p>}
        </div>}
        {preview.g.rigidReturn&&<RigidReturn geometry={preview.g}/>}
        {preview.g.rigidProduction&&<div style={{marginBottom:12,fontSize:12}}>
          {s.fold<68&&<p className="control-help">正在展示灰板装配。四壁立起后显示整张外裱纸。</p>}
          <label htmlFor="rigid-lid-open">{poseLabel} · {s.parameterValues.lidOpen||0}%</label>
          <input id="rigid-lid-open" aria-label={poseLabel} type="range" min="0" max="100" value={s.parameterValues.lidOpen||0} onChange={e=>{stopFold();store.set(st=>({fold:100,parameterValues:{...st.parameterValues,lidOpen:Number(e.target.value)}}));}} style={{width:'100%',accentColor:'var(--pink)'}}/>
          <div style={{display:'flex',gap:6}}>{poses.map(([value,label])=><button key={value} className="button" onClick={()=>{stopFold();store.set(st=>({fold:100,parameterValues:{...st.parameterValues,lidOpen:value}}));}}>{label}</button>)}</div>
          <p className="muted">{shell==='book'?'前襟先打开，再沿书脊翻盖。磁位仅示意。':shell==='sleeve'?'沿长轴抽拉。纸胶厚度与阻力须打样。':'可拆上盖翻放。内贴、内托尺寸推定。'}</p>
        </div>}
        <div style={{ display: 'flex', gap: 7 }}>
          <button onClick={foldPlaying ? stopFold : playFold} style={{ ...btnSt, flex: 1, padding: '7px 0', border: 'none', fontWeight: 700, background: "var(--accent-bg)", color: '#fff' }}>{foldPlaying ? tr('暂停','Pause ') : tr('播放','Play ')}{isTube ? tr('成型','form') : isAssembly ? tr('装配','assembly') : tr('折叠','fold')}</button>
          <button onClick={() => { stopFold(); engRef.current?.setDisplayRotationX(null); setShootingPose(false); store.set({ fold: 0 }); }} style={{ ...btnSt, flex: 1, padding: '7px 0', color: "var(--muted)" }}>{isTube ? tr('平面展开','Flat') : isAssembly ? tr('分件','Parts') : tr('展开','Unfold')}</button>
          <button className="button" onClick={() => { stopFold(); store.set({fold:100}); }}>{tr('成型','Fold')}</button>
        </div>
        {s.tpl==='custom-moon-fan' && <div style={{marginTop:10}}>
          <button style={{...btnSt,width:'100%'}} onClick={()=>{stopFold();store.set(st=>({fold:100,spin:false,parameterValues:{...st.parameterValues,fanOpen:featureValuesOf(st).fanOpen>0?0:100,caddyOpen:0}}));}}>{featureValuesOf(s).fanOpen>0?'合拢 · 半月':'扇开 · 见满月'}</button>
          <input aria-label="扇匣展开程度" type="range" min="0" max="100" step="5" value={featureValuesOf(s).fanOpen} onChange={e=>{stopFold();store.set(st=>({fold:100,parameterValues:{...st.parameterValues,fanOpen:+e.target.value,caddyOpen:0}}));}} style={{width:'100%',accentColor:"var(--pink)",marginTop:8}}/>
          <button style={{...btnSt,width:'100%',margin:'5px 0'}} onClick={()=>store.set(st=>({parameterValues:{...st.parameterValues,wrapFinish:featureValuesOf(st).wrapFinish===0?1:0}}))}>{featureValuesOf(s).wrapFinish===0?'显示裱纸包边':'查看灰板接缝'}</button>
          <button disabled={featureValuesOf(s).fanOpen<100} style={{...btnSt,width:'100%',opacity:featureValuesOf(s).fanOpen<100?.45:1}} onClick={()=>store.set(st=>({parameterValues:{...st.parameterValues,caddyOpen:featureValuesOf(st).caddyOpen>0?0:100}}))}>{featureValuesOf(s).caddyOpen>0?'放回六枚匣盖':'揭盖 · 查看食匣'}</button>
          <div style={{marginTop:7}}><details className="preview-help"><summary>{tr('查看说明与限制','Notes and limits')}</summary><div>先卸环抱提带，再沿直径布铰链翻开。六个食匣固定在托盘，独立揭盖取食。外裱跨过板缝，口沿与盖边翻包。窄侧板图稿会沿包边延展，不能按此对版。布桥保留弯曲松量。此款铰链灰板直切留缝，周向转角按角度退让；纸布胶层仍需打样。</div></details></div>
        </div>}
        {isCounterDrawer && <div style={{marginTop:10}}>
          <button style={{...btnSt,width:'100%'}} onClick={()=>{stopFold();store.set(st=>({fold:100,spin:false,parameterValues:{...st.parameterValues,drawerOpen:featureValuesOf(st).drawerOpen>0?0:100}}));}}>{featureValuesOf(s).drawerOpen>0?'推回抽屉 · 拍摄位置':'拉出抽屉 · 取放钻石'}</button>
          <div style={{marginTop:7}}><details className="preview-help"><summary>{tr('查看说明与限制','Notes and limits')}</summary><div>手机放在固定外套顶部，镜头向下穿过方孔；钻石放在抽屉底部。取放后推回抽屉再拍摄，手机无需移开。抽拉预览不代表已有防脱限位。</div></details></div>
        </div>}
        {isCounterTuck && <div style={{marginTop:10}}>
          <div style={{display:'flex',gap:6}}>
            <button style={{...btnSt,flex:1}} onClick={()=>{stopFold();store.set({fold:100,spin:false});engRef.current?.setDisplayRotationX(shootingPose?null:-Math.PI/2);setShootingPose(!shootingPose);}}>{shootingPose?'立放结构':'放倒拍摄'}</button>
            <button style={{...btnSt,flex:1}} onClick={()=>{stopFold();store.set(st=>({fold:100,parameterValues:{...st.parameterValues,openEnd:featureValuesOf(st).openEnd>0?0:100}}));}}>{featureValuesOf(s).openEnd>0?'合上侧盖':'打开侧盖'}</button>
          </div>
          <div style={{marginTop:7}}><details className="preview-help"><summary>{tr('查看说明与限制','Notes and limits')}</summary><div>先放倒盒子，再放钻石和手机。前板孔朝上，背板承接钻石；两端插盖供侧面取放。孔给镜头让位，由前板承托手机，孔位与承载待实机打样。</div></details></div>
        </div>}
        {isTube && <div style={{ marginTop: 9 }}><details className="preview-help"><summary>{tr('查看说明与限制','Notes and limits')}</summary><div>长方形筒壁 → 连续卷曲 → 圆柱 → 端件装配。可拖动进度逐步检查；这是贴面几何成型示意，不是多层螺旋绕管工艺或材料力学模拟。</div></details></div>}
        {foldSurface?.tpl===s.tpl&&<div style={{marginTop:9}} data-testid="fold-surface-coverage"><details className="preview-help"><summary>{tr('折边适配说明','Fold limits')}</summary><div>{foldSurface.summary}<details style={{marginTop:6}}><summary style={{cursor:'pointer'}}>折边适配范围</summary>{foldSurface.limitations.map((line,i)=><div key={i} style={{marginTop:5}}>{line}</div>)}{foldSurface.skipped.length>0&&<div style={{marginTop:5}}>本实例保留原预览的连接：{foldSurface.skipped.length} 处。原因：{[...new Set(foldSurface.skipped.map(item=>item.reason))].join('；')}。</div>}</details></div></details></div>}
        {(expansionEntry?.baseTpl||s.tpl)==='auto-bottom'&&<div style={{marginTop:9}}><details className="preview-help"><summary>{tr('查看说明与限制','Notes and limits')}</summary><div>底片外轮廓已与二维共用；内部斜压痕尚未拆成活动片，预粘撑开仍为近似。厚片检查会排除这些未建模区域。</div></details></div>}
        {s.tpl==='lock-bottom'&&<div style={{marginTop:9}}><details className="preview-help"><summary>{tr('查看说明与限制','Notes and limits')}</summary><div>底片与锁舌外轮廓已与二维共用；内部零宽锁缝尚未拆成三维自由边，当前不能验证穿锁。结构页的红色锁缝仍保留在刀模中。</div></details></div>}
        {featureValuesOf(s).tuckRootCut>0&&<div style={{marginTop:9}}><details className="preview-help"><summary>{tr('查看说明与限制','Notes and limits')}</summary><div>插口盖 L 形短切已按刀模拆分三维网格；仅横切时保留独立断面。曲面成型是视觉近似，不证明插锁、承载或全程无碰撞。</div></details></div>}
      </Block>
<Block><ST>{tr('观察模式','View')}</ST>        <ToggleRow label={tr('自动旋转','Auto rotate')} on={s.spin} onClick={() => store.set(st => ({ spin: !st.spin }))} />
        <ToggleRow label={tr('自然晃动','Natural motion')} on={s.naturalMotion} onClick={() => store.set(st => ({ naturalMotion: !st.naturalMotion }))} />
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 3 }}>{tr('检查模式','Inspect')}</div>
          <select aria-label={tr('检查模式','Inspect')} value={s.check} onChange={e => store.set({ check: e.target.value })} style={selectSt}>
            <option value="art">{tr('彩稿（完整效果）','Full artwork')}</option>
            <option value="foil">{tr('金银箔覆盖','Foil')}</option>
            <option value="suv">{tr('局部 UV 覆盖','Spot UV')}</option>
            <option value="gloss">{tr('亮面反光通道','Gloss')}</option>
            <option value="holo">{tr('镭射覆盖','Holographic')}</option>
            <option value="emb">{tr('压纹高度 · 白凸 / 黑凹','Relief · White raised, black recessed')}</option>
            <option value="checker">{tr('UV 棋盘 · 20mm/格','UV grid · 20 mm')}</option>
          </select>
        </div>
      </Block>
<details className="preview-details"><summary>{tr('工艺显示 · ','Finishes · ')}{PREVIEW_EFFECTS.every(([key]) => s.fx[key] !== false) ? tr('全部开启','All on') : tr('部分关闭','Some off')}</summary><Block>
        <p className="muted">仅控制预览显隐，不删除图层工艺。</p>
        {PREVIEW_EFFECTS.map(([key, label]) => <ToggleRow key={key} label={label} on={s.fx[key] !== false} onClick={() => store.set(st => ({ fx: { ...st.fx, [key]: st.fx[key] === false } }))} />)
      }</Block></details>
<details className="preview-details"><summary>{tr('影棚与镜头','Studio and camera')}</summary>      <Block>
        <ST>{tr('影棚与地面','Studio and ground')}</ST>
        <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 3 }}>{tr('影棚效果','Studio preset')}</div>
        <select aria-label={tr('影棚效果','Studio preset')} value={s.studio3d} onChange={e => applyScenePreset(e.target.value)} style={{ ...selectSt, marginBottom: 8 }}>
          {!s.studio3d && <option value="">{tr('已保存的自定义场景','Saved custom scene')}</option>}
          {SCENE_PRESETS.map(x => <option key={x.id} value={x.id}>{studioLabel(x.name)}</option>)}
        </select>
        <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 3 }}>镜头投影</div>
        <select aria-label="镜头投影" value={s.cameraProjection3d || 'perspective'} onChange={e => store.set({ cameraProjection3d: e.target.value })} style={{ ...selectSt, marginBottom: 8 }}>
          <option value="perspective">透视镜头</option>
          <option value="orthographic">正交 · 等轴距</option>
        </select>
        <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 3 }}>地面场景</div>
        <select aria-label="地面场景" value={s.stage3d} onChange={e => store.set({ stage3d: e.target.value })} style={{ ...selectSt, marginBottom: 8 }}>
          {STAGES.map(st => <option key={st.id} value={st.id}>{st.name}</option>)}
        </select>
        <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.6 }}>影棚效果用于快速校样；地面场景可独立切换。</div>
        {LOCAL_BLENDER && <CyclesButton engineRef={engRef} disabled={foldPlaying} artwork={preview.bakeKey} scene={coverKey+(opening??'')} fold={s.fold} />}
        {!LOCAL_BLENDER && !HOSTED_MODE && <p className="muted">下载工程后，可在本机工作台用 Cycles 拍摄。</p>}
        <SceneLights s={s} />
      </Block>
</details><details className="preview-help preview-mapping"><summary>贴图映射说明</summary><p>展开图与 3D 一比一映射；棋盘格为20mm，用于检查密度与拉伸。工艺按图层位置烘焙。</p></details></aside>}
  </div>);
}
