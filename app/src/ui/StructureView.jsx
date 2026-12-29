import {rigidReviewNote} from '../catalog/rigidReview.js';
import {dielineAuditOf} from '../manufacturing/dielineAudit.js';
import { SheetDisplayPanel } from './SheetDisplayPanel.jsx';
// 结构视图：盒型库 / 内尺寸 / 材质 / 工艺参数 / 线型编辑 + 中央刀版画布 + 右栏规格与校验
import React, { useMemo, useState } from 'react';
import { store, useStore } from '../state/store.js';
import { MATS } from '../dieline/templates.js';
import { geomOf } from '../dieline/geom.js';
import { PaperCopyButton, RigidReturn } from './RigidPaper.jsx';
import { rigidManufacturingView } from '../dieline/rigidProduction.js';
import { rigidWrapGeomOf } from '../dieline/rigidWrap.js';
import { roundTubeOverviewGeomOf } from '../dieline/roundTubeOverview.js';
import {CASES,caseOf} from '../dieline/rigidCase.js';
import { hasWrapTabs, wrapReviewSpec } from '../dieline/rigidWrapDesign.js';
import { parameterSpecOf } from '../dieline/parameterSpecs.js';
import { featureSpecsOf, featureValuesOf, cartonDetailEditsActive } from '../dieline/featureParameters.js';
import { canEditLineTypes } from './lineEditing.js';
import { structuralSpecRowsOf } from '../dieline/structuralSpecRows.js';
import { expansionEntryOf } from '../dieline/expansionRegistry.js';
import { specialtyEntryOf, specialtyLimitOf } from '../dieline/specialtyRegistry.js';
import {designOverviewOf,mapPoint} from '../design/overview.js';
import { structureParameterPatch, substratePatch } from '../dieline/parameterChanges.js';
import { BLEED_SPEC, boxCatalogEntryOf, materialSystemOf, productClassOf, standardLabelOf, stocksOf, structuralFamilyOf } from '../catalog/boxCatalog.js';
import { SheetCanvas } from './SheetCanvas.jsx';
import { ManufacturingPanel } from './ManufacturingPanel.jsx';
import {manufacturingConnectionsOf} from '../manufacturing/connections.js';
import { ruleReviewOf, RULE_REVIEW_LABELS } from '../manufacturing/ruleReview.js';
import {manufacturingZonesOf} from '../manufacturing/overlays.js';
import {ManufacturingEngineeringPanel} from './ManufacturingEngineeringPanel.jsx';
import { BoxTypeChooserDialog, fitMessage } from './BoxTypeChooser.jsx';
import { ST, Block, Toggle, NumField, Note, KV, selectSt, btnSt } from './widgets.jsx';
import { commitDimension, dimensionNotes, dimensionText } from './BoxDimensions.jsx';
import {stockLabel, t as tr, templateLabel} from './language.js';

const descriptions = {
  '折叠彩盒':'Folding carton', '管式盒':'Tuck box', '抽拉与套筒':'Drawers and sleeves', '套合盒':'Lid and base',
  '单片管式盒，顶底插口方向一致。':'One-piece carton with top and bottom flaps that tuck in on the same side.',
  '单片管式盒，顶底插口方向相反。':'One-piece carton with top and bottom flaps that tuck in on opposite sides.',
  '管式彩盒主展示面增加可调贯穿圆窗；保留母型开合结构，未包含窗膜粘接边或机械贴窗参数。':'Adjustable round window in the front panel. Film and its bonding area are excluded.',
  '板边和相邻孔之间至少保留 5 mm 料桥，这是当前模板保守限制，不是行业通用公差或承重认证；须按材料、产品及设备打样核定。':'This template requires 5 mm of board around the window. Confirm the fit, crease positions and board allowance with a physical sample.',
  '两端开口的四面套筒，可配内托或作为产品腰封。':'A four-sided sleeve with open ends. Use it with a tray or as a band.',
  '折叠内托与卡纸套筒组合，不等同精装抽屉礼盒。':'A folding tray slides into a paperboard sleeve.',
  '两片卡纸折叠托盘套合，不等同灰板精装天地盖。':'Two folded paperboard trays fit together as a lid and base.',
  'ECMA A 类 · 结构待核对':'ECMA class A · Verification pending',
  'ECMA A01.01.00.00 · 结构待核对':'ECMA A01.01.00.00 · Verification pending',
  '功能变体 · 非独立标准编号':'Variant without a separate standard code',
  '自定义结构 · 尚未映射标准':'Custom structure · Standard unassigned',
  '卡纸':'Paperboard', '药品':'Pharmaceuticals', '电子':'Electronics', '日化':'Personal care', '美妆':'Cosmetics',
  '食品':'Food', '礼赠':'Gifts', '零售包装':'Retail', '文创':'Stationery', '组合包装':'Sets',
  '饰品':'Accessories', '小礼品':'Small gifts', '轻礼盒':'Light gifts', '服饰':'Apparel',
  '轻薄彩盒/裱纸':'Light cartons and wraps', '折叠纸盒':'Folding cartons', '裱糊/卡盒':'Wraps and cartons', '素面环保':'Natural finish',
  '展开尺寸':'Flat size', '含出血':'With bleed', '纸厚 t':'Stock thickness t', '板宽序列':'Panel widths', '盖深 / 插舌':'Flap / tab depth',
  '套筒深度':'Sleeve depth', '端部':'Ends', '两端开口':'Both open', '套筒放量':'Sleeve allowance', '筒深':'Sleeve depth',
  '盖内放量':'Lid allowance', '+1.0 mm/边':'+1.0 mm per side', '盖高':'Lid height',
  '结构类型':'Structure', '母型功能变体 · 非新增标准编号':'Variant of the base carton', '贯穿孔 / 槽':'Cutouts',
  '正面开窗直径':'Window diameter', '孔组横向偏移':'Horizontal offset', '孔组纵向偏移':'Vertical offset',
  '理论核型通过':'Passed', '理论核型通过（有提示）':'Passed with warnings', '仅通用规则核对':'General rules only', '理论核型未通过':'Failed'
};
const describe = text => tr(text, descriptions[text] || text);

const sizeBasis = [
  {id: 1, name: '成品尺寸（含纸和胶）'},
  {id: 0, name: '灰板尺寸（旧工程）'}
];

function FeatureEditor({spec, value}) {
  const {key, label, unit, step} = spec;
  function change(next) {
    store.set(current => {
      const values = { ...featureValuesOf(current), [key]: next };
      if (key==='rigidInsert' && next && values.insertHeight>=current.H) values.insertHeight=Math.max(8, current.H-1);
      if (key === 'tuckRootCut') values.tuckRootCutMode = 'manual';
      return structureParameterPatch(current, {parameterValues: values}, store.mat().t);
    });
  }
  if(key==='lidClearance')return <label className="control-field">{label} · mm
    <select aria-label={label} style={selectSt} value={value} onChange={e=>change(Number(e.target.value))}>
      <option value={3}>3.0 · {tr('单侧 1.5','1.5 per side')}</option>
      <option value={1.6}>1.6 · {tr('单侧 0.8','0.8 per side')}</option>
    </select>
  </label>;
  if(['lidLiner','baseLiner','rigidInsert'].includes(key))return <label style={{fontSize:13}}>
    <input type="checkbox" checked={!!value} onChange={e=>change(Number(e.target.checked))}/> {label}
  </label>;
  if (key === 'moonFanDimensionMode') {
    return <label style={{fontSize: 12}}>{label}
      <select style={selectSt} aria-label={label} onChange={e => change(Number(e.target.value))} value={value}>
        {sizeBasis.map(choice => <option key={choice.id} value={choice.id}>{choice.name}</option>)}
      </select>
    </label>;
  }
  return <NumField label={`${describe(label)} ${unit === 'deg' ? '°' : unit==='count'&&['lidOpen','insertLeftPercent','insertTopPercent'].includes(key)?'':unit || ''}`.trim()} step={step} value={value}
    commitSame={key === 'tuckRootCut'} onCommit={change} />;
}

export function StructureView({onPaperCopy}) {
  const s = useStore();
  const [parameterTab, setParameterTab] = useState('size');
  const [inspectionTab, setInspectionTab] = useState('overview');
  const [chooserOpen, setChooserOpen] = useState(false);
  const [moonMode,setMoonMode]=useState('overview');
  const rigidLayer = s.rigidSheetMode || 'wrap';
  const m = store.mat();
  const currentEntry = boxCatalogEntryOf(s.tpl);
  const specialty = specialtyEntryOf(s.tpl), expansionEntry = expansionEntryOf(s.tpl);
  const l1=hasWrapTabs(s);
  const parameterSpec = l1?wrapReviewSpec(parameterSpecOf(s.tpl),s.tpl):parameterSpecOf(s.tpl);
  const featureValues = featureValuesOf(s), ropeBox = s.tpl === 'rigid-rope-handle';
  const featureSpecs = featureSpecsOf(s.tpl).filter(({key})=>{
    if(CASES[s.tpl]){
      if(!caseOf(s)||key==='wrapTurnIn')return false;
    }else if(s.tpl!=='rigid-lid-base'||key==='wrapTurnIn')return true;
    if(!featureValues.rigidProduction||key==='rigidProduction'||key==='cornerTab'||(key==='lidClearance'&&!l1))return false;
    if(key==='linerInset')return featureValues.lidLiner||featureValues.baseLiner;
    return !key.startsWith('insert')||featureValues.rigidInsert;
  });
  const hasTuckRoot = featureSpecs.some(p => p.key === 'tuckRootCut'), rootCutActive = cartonDetailEditsActive(s);
  const currentClass = currentEntry ? productClassOf(currentEntry.productClass) : null;
  const currentFamily = currentEntry ? structuralFamilyOf(currentEntry.familyId) : null;
  const isRigid = currentEntry?.productClass === 'rigid-set-up-box';
  const isFitment = currentEntry?.productClass === 'fitment-accessory';
  const isTube = currentEntry?.productClass === 'paper-tube';
  const tubeMode = s.tubeSheetMode || 'overview', tubeOverview = isTube && tubeMode === 'overview';
  const boardG = geomOf(s, m.t);
  const reviewNote=rigidReviewNote(s.tpl,boardG.rigidProduction);
  const moonLayout=useMemo(()=>s.tpl==='custom-moon-fan'?designOverviewOf(s,m.t,boardG):null,[s.tpl,boardG,m.t]);
  const moonOverview=!!moonLayout&&moonMode==='overview',assemblyOverview=tubeOverview||moonOverview;
  const moonG=useMemo(()=>moonLayout?{...moonLayout.g,labels:moonLayout.groupLabels,geometryKind:'assembly-overview',boundaryPath:moonLayout.g.cutPath,cutPath:'',connectionPath:moonLayout.connectionPath,overviewPartCount:moonLayout.maps.size}:null,[moonLayout]);
  const manufacturingGraph=useMemo(()=>manufacturingConnectionsOf(s,m.t,boardG),[boardG,s.tpl]);
  const manufacturingZones=useMemo(()=>manufacturingZonesOf(manufacturingGraph,null,manufacturingGraph.joints.some(j=>j.id===s.manufacturingJointId)?s.manufacturingJointId:''),[manufacturingGraph,s.manufacturingJointId]);
  const wrapSupported = isRigid && !specialty;
  const wrapG = useMemo(() => boardG.rigidProduction?rigidManufacturingView(boardG,'paper'):wrapSupported ? rigidWrapGeomOf(s, m.t) : null, [boardG, wrapSupported, s.tpl, s.L, s.W, s.H, s.glue, s.parameterValues, m.t]);
  const g = moonOverview?moonG:tubeOverview ? roundTubeOverviewGeomOf(s, m.t) : wrapSupported && rigidLayer === 'wrap' ? wrapG : rigidManufacturingView(boardG,'board');
  const visibleManufacturingZones = g===boardG ? manufacturingZones : moonOverview?manufacturingZones.map(z=>({...z,pts:z.pts.map(p=>mapPoint(moonLayout.maps.get(z.panelId),p))})):(g.overviewParts ? manufacturingZones.flatMap(z=>{const p=g.overviewParts.find(p=>p.panelId===z.panelId);return p?[{...z,pts:z.pts.map(([x,y])=>[x+p.dx,y+p.dy])}]:[];}) : []);
  const fmt = v => Math.round(v * 10) / 10;
  const t = m.t;
  const sw = g.sbb[2] - g.sbb[0], sh = g.sbb[3] - g.sbb[1];
  const compatibleMats = currentEntry ? stocksOf(s.tpl,!l1) : MATS;
  const materialCompatible = !currentEntry || currentEntry.materialSystems.includes(m.materialSystemId);
  const materialOptions = materialCompatible ? compatibleMats : [m, ...compatibleMats.filter(x => x.id !== m.id)];
  const wrapSizes=l1&&g.productionView==='paper'?g.rigidProduction.parts.filter(p=>p.kind==='wrap'||p.id==='case-liner').map(p=>({
    k:p.name+' mm',v:fmt(p.w)+' × '+fmt(p.h)
  })):null;
  const specRows = [
    ...(wrapSizes||[{ k: assemblyOverview ? '整体示意占位' : g.geometryKind==='projection' ? '投影幅面' : g.displayOnly ? '面纸幅面' : '展开尺寸', v: fmt(sw) + ' × ' + fmt(sh) }]),
    ...(l1 || assemblyOverview || g.geometryKind==='projection' || (g.displayOnly && boardG.rigidReturn) ? [] : [{ k: g.displayOnly ? '自动参考包边' : '含出血', v: g.displayOnly ? fmt(g.wrapTurnIn) + ' mm' : fmt(sw + 2 * s.bleed) + ' × ' + fmt(sh + 2 * s.bleed) }]),
    { k: isRigid ? '灰板芯厚 t' : isFitment ? '内件材料厚度 t' : '纸厚 t', v: t + ' mm' }
  ].concat(structuralSpecRowsOf(s,t), expansionEntry ? [
    { k: '结构类型', v: expansionEntry.standardCode ? `FEFCO ${expansionEntry.standardCode}` : '母型功能变体 · 非新增标准编号' },
    ...featureSpecs.map(p => ({ k: p.label, v: `${fmt(featureValues[p.key])} ${p.unit}` })),
    ...(boardG.holes.length ? [{ k: '贯穿孔 / 槽', v: tr(`${boardG.holes.length} 处 · 圆弧或多边形轮廓`,`${boardG.holes.length} · Curves or polygons`) }] : [])
  ] : []);
  const review = useMemo(() => ruleReviewOf(s, boardG, t), [s, boardG, t]);
  const dieAudit = useMemo(() => dielineAuditOf(boardG), [boardG]);
  const clearanceIssues = dieAudit.issues.filter(i => ['DIE_SELF_INTERSECTION','DIE_MIN_CLEARANCE'].includes(i.code));
  const checks = [
    ...(isRigid?[{label:l1?'L1 设计审稿 · 禁止投产':'旧稿校对 · 禁止投产',status:'pending',note:'图稿读向、套合与印刷须按当前稿件复核。缺少工厂签样。'}]:[]),
    { label: tr('参数化几何已生成','Dieline generated'), status: 'passed', note: g.productionView?`当前视图 ${g.panels.length} 件 · 全部 ${boardG.panels.length} 件`:tr(`${boardG.cutN} 组切线 · ${boardG.creaseN} 组压痕`,`${boardG.cutN} cuts · ${boardG.creaseN} creases`) },
    { label: tr('模板面板 ID 配对','Template panel IDs'), status: currentEntry?.validationSummary.softwareContract === 'passed' ? 'passed' : 'pending', note: currentEntry?.validationSummary.softwareContract === 'passed' ? tr('登记检查通过，不含图稿方向与装配','Registry only. Artwork and assembly unchecked.') : tr('尚未检查','Unchecked') },
    { label: tr('软件规则初筛','Software rule checks'), status: ['passed', 'passed-with-warnings'].includes(review.status) ? 'passed' : review.status === 'failed' ? 'failed' : 'pending', note: `${isRigid&&review.status.startsWith('passed')?tr('仅几何规则','Geometry only'):describe(RULE_REVIEW_LABELS[review.status])} · ${review.counts.pass}${tr(' 项通过',' passed')}${review.counts.warn ? ` · ${review.counts.warn}${tr(' 项提示',' warnings')}` : ''}${review.counts.fail ? ` · ${review.counts.fail}${tr(' 项不合格',' failed')}` : ''}` },
    { label: tr('裁切自交与刀距筛查','Cut intersections and spacing'), status: !dieAudit.checked ? 'pending' : clearanceIssues.some(i=>i.severity==='error') ? 'failed' : clearanceIssues.length ? 'pending' : 'passed', note: !dieAudit.checked ? '展示参考，不作刀模检查' : clearanceIssues.length ? clearanceIssues.map(i=>tr(i.message,i.code==='DIE_MIN_CLEARANCE'
      ? `Closest cut lines are ${i.distanceMm.toFixed(3)} mm apart, below ${i.minimumMm} mm. Check with your die maker.`
      : `Cut intersections · ${i.count}. Correct the dieline before export.`)).join(tr('；',' ')) : tr('未发现内部自交或小于1 mm刀距；设备规则仍待核验','No self-intersections or gaps below 1 mm found. Check equipment limits separately.') },
    ...(isRigid?[{label:'当前稿件浏览器校对',status:'pending',note:'请逐面核对文字、接缝、遮挡和工艺套准'}]:[]),
    { label: tr('专家几何审核','Expert review'), status: 'pending', note: tr('未审核','Pending') },
    { label: tr('实物打样','Physical sample'), status: 'pending', note: tr('未打样','Pending') }
  ];
  const fitmentNote = {
    'fitment-divider': `当前固定为两片半深开槽、互插成四格；槽宽=t+装配余量，未扩展为可变井字格`,
    'fitment-folded-insert': '当前是一片式无开孔围边内托；不自动生成产品孔位、卡槽或吸塑型腔',
    'fitment-cushion': '当前为两件相同瓦楞 U 型端撑的几何结构；不根据外形推定缓冲或跌落性能'
  }[s.tpl];
  const expansionNote = expansionEntry ? `${expansionEntry.summary} ${expansionEntry.baseTpl ? `尺寸与装配沿用母型 ${expansionEntry.baseTpl} 的参数口径，开孔为本地工程变体，不声称获得新的 FEFCO 编号。` : '采用本款压线/开料基准制造尺寸，不等于保证的成品内尺寸；纸厚、压溃和配合补偿仅按当前款式明确公式处理，最终须核型。'} ${isRigid ? rigidLayer === 'wrap' ? '灰板分件只作裱糊定位示意，不进入生产导出。' : '当前为独立灰板开料参考，未包含面纸、里纸、包边和附件 BOM。' : ''} ${expansionEntry.manufacturingLimit || '当前参数范围仅是模板工程限制，不是行业统一公差；仍须按材料、刀模设备及实物装配打样核定。'}` : '';
  const compNote = caseOf(s)?boardG.rigidProduction.assumptions[0]:l1?'分件灰板直拼，前后墙先包，端墙盖住搭口。盖、底各一张面纸，胶厚和包纸厚度待实测。':(boardG.rigidProduction?`上盖、底盒各一张面纸，展开包边含板厚。内贴、内托可选，尺寸推定。矩形为原稿毛坯，蓝色定位线不作压痕或角部修切。`:null) || specialtyLimitOf(s.tpl) || expansionNote || (isRigid ? rigidLayer === 'wrap' ? `当前为灰板分件裱糊示意：灰板间参考留缝 ${fmt(g.hingeGap)} mm，展开包边 ${fmt(g.wrapTurnIn)} mm。面纸生产尺寸仍需工厂核定` : '当前为独立灰板开料与装配参考；t 仅表示灰板芯厚，不包含面纸、里纸、包边、V 槽、磁件和胶水生产层' : fitmentNote || (s.tpl === 'rte' || s.tpl === 'ste' || s.tpl === 'auto-bottom' || s.tpl === 'lock-bottom' ? tr('当前：W+t · L+t · W+t · L+2t，高度 H+t','Panels · W+t · L+t · W+t · L+2t, height H+t') : s.tpl.startsWith('fefco-02') ? '当前：四片箱身按 W+t · L+t · W+t · L+2t 展开；摇盖深度按盒型独立计算' : s.tpl === 'fefco-0409' ? '当前：H-W-H-W-H 五片纵向板包裹截面，轴向两端封口翼深独立可调' : s.tpl === 'fefco-0427' ? '当前：侧墙与内滚边均为 H+t，盖面深 W+t，前盖锁舌深度独立可调' : s.tpl === 'corrugated-retail-display' ? '当前为带四枚粘接耳的开放展示托盘；不含运输罩与撕裂转换' : s.tpl === 'open-sleeve' ? tr('当前：L 为套筒深度，W/H 为截面内尺寸','L is the sleeve depth. W and H are the inner opening dimensions.') : s.tpl === 'pillow' ? '当前：两片 L+t 曲面围合，成型鼓高取 W' : s.tpl === 'mailer' ? '当前：楞厚 t=' + t + '，侧墙 H+t，盖宽 W+3t' : s.tpl === 'cyl' ? '当前：直径 D=L，筒身 24 段卷合，盖为 24 边形' : s.tpl === 'hex' ? '当前：边长 W，六棱筒，盖为正六边形' : tr('当前：盖/套筒按 +1mm/边 放量','Lid or sleeve allowance · 1 mm per side')));
  const editable = canEditLineTypes(s, g), editOn = s.editMode && editable;
  const typeOvrCount = Object.keys(s.typeOvr).length;
  const selSegOk = editOn && s.selSeg != null && g.segs[s.selSeg];
  const curSegT = selSegOk ? g.segs[s.selSeg].t : '';
  const changeTemplate = (tpl, name, {change}) => {
    if (change) {
      const entry = boxCatalogEntryOf(tpl);
      store.set({ ...change.box, layers:change.layers, parameterError:'', editMode:false, selSeg:null, fitNonce:s.fitNonce+1,
        rigidSheetMode:entry.productClass==='rigid-set-up-box'?'wrap':s.rigidSheetMode,
        tubeSheetMode:entry.productClass==='paper-tube'?'overview':s.tubeSheetMode });
    }
    setChooserOpen(false);
  };
  return (<>
    <div className="structure-sidebar" style={{ width: 246, flex: 'none', background: "var(--surface)", borderRight: "1px solid var(--hairline)", overflowY: 'auto' }}>
      <Block>
        <ST>{tr('当前包装结构','Current structure')}</ST>
        <div style={{ border: "1px solid var(--hairline)", background: "var(--pink-soft)", borderRadius: 7, padding: '10px 11px' }}>
          <div style={{ fontSize: 12, color: "var(--pink)", fontWeight: 700 }}>{describe(currentClass?.name) || tr('未知产品体系','Unknown category')} / {describe(currentFamily?.name) || tr('未知结构家族','Unknown family')}</div>
          <div style={{ marginTop: 4, fontSize: 13, fontWeight: 700 }}>{templateLabel(currentEntry?.name) || tr('未知盒型 · ','Unknown box type · ') + s.tpl}</div>
          {currentEntry && <div style={{ marginTop: 5, fontSize: 12, color: "var(--muted)", lineHeight: 1.55 }}>{reviewNote||describe(currentEntry.summary)}</div>}
          <div style={{ marginTop: 4, fontSize: 12, color: "var(--muted)", lineHeight: 1.5 }}>{describe(standardLabelOf(currentEntry))}</div>
          {currentEntry && <div style={{ marginTop: 5, fontSize: 12, color: "var(--muted)" }}>{tr('材料体系：','Material · ')}{currentEntry.materialSystems.map(id => describe(materialSystemOf(id)?.name) || id).join(tr('、',', '))}</div>}
          {currentEntry && <div style={{ marginTop: 5, fontSize: 12, color: "var(--muted)" }}>{tr('适用：','Uses · ')}{currentEntry.useCases.map(describe).join(tr('、',', '))}</div>}
        </div>
        <button onClick={() => setChooserOpen(true)} style={{ ...btnSt, width: '100%', marginTop: 8, padding: '8px 0', borderColor: "var(--pink)", color: "var(--pink)", fontWeight: 700 }}>{tr('更换包装结构','Change box type')}</button>
        <div style={{display:'flex',marginTop:6,gap:6}}>
          <button style={btnSt} disabled={!store.histDepth()[0]} onClick={store.undo}>{tr('撤销','Undo')}</button>
          <button style={btnSt} disabled={!store.histDepth()[1]} onClick={store.redo}>{tr('重做','Redo')}</button>
        </div>
        <div style={{ marginTop: 7, fontSize: 12, color: "var(--muted)", lineHeight: 1.5 }}>{currentEntry ? tr('参数化可用 · 专家审核未完成 · 实物打样未完成','Editable dimensions · Expert review and physical sample pending') : tr('未知结构 · 可用性与验证状态无法确认','Unknown structure · Availability and checks unconfirmed')}</div>
      </Block>
      <div className="inspector-tabs segmented"><button aria-pressed={parameterTab === 'size'} onClick={() => setParameterTab('size')}>{tr('尺寸与基材','Size & stock')}</button><button aria-pressed={parameterTab === 'details'} onClick={() => setParameterTab('details')}>{tr('结构细节','Details')}</button></div>
      {parameterTab === 'size' && <Block>
        {moonLayout&&<div style={{marginBottom:14}}>
          <ST>扇匣装配展示</ST>
          <div role="group" aria-label="扇匣装配展示" style={{display:'flex',gap:6}}>{[['overview','装配整体示意'],['parts','真实分件开料']].map(([id,label])=><button key={id} data-testid={`moon-mode-${id}`} aria-pressed={moonMode===id} onClick={()=>{setMoonMode(id);store.set(st=>({editMode:false,selSeg:null,fitNonce:st.fitNonce+1}));}} style={{...btnSt,flex:1,padding:'8px 3px',background:moonMode===id?"var(--accent-bg)":"var(--surface)",color:moonMode===id?'#fff':"var(--muted)"}}>{label}</button>)}</div>
          <Note>{moonOverview?'两瓣分别成组，底板、围板与三枚食匣清楚关联。蓝色虚线及显示间隙不印刷；106片灰板仍分别制造。':'真实106片灰板开料；图稿、3D贴图及输出始终使用这些原始坐标。'}</Note>
        </div>}
        {isTube && <div style={{ marginBottom: 14 }}>
          <ST>圆筒结构展示</ST>
          <div role="group" aria-label="圆筒结构展示" style={{ display: 'flex', gap: 6 }}>
            {[['overview', '整体展开示意'], ['parts', '分件开料']].map(([id, label]) => <button key={id} data-testid={`tube-mode-${id}`} aria-pressed={tubeMode === id} onClick={() => store.set(st => ({ tubeSheetMode: id, editMode: false, selSeg: null, fitNonce: st.fitNonce + 1 }))} style={{ ...btnSt, flex: 1, padding: '8px 3px', background: tubeMode === id ? "var(--accent-bg)" : "var(--surface)", color: tubeMode === id ? '#fff' : "var(--muted)" }}>{label}</button>)}
          </div>
          <Note>{tubeOverview ? '按整盒装配关系展开。蓝色虚线只表示关联，不是切线或压痕；各件仍分别制造。' : '真实筒壁开料、圆盘及附件分别排布；设计、3D 贴图和导出始终采用此分件几何。'}</Note>
        </div>}
        <ST>{dimensionText(parameterSpec.title)}</ST>
        {s.sleeveFit && <Note>{tr('支撑物 ','Product ')}{s.sleeveFit.supportMm.join(' × ')} mm · {tr('宽高余量 ','W/H clearance ')}{+(s.W-s.sleeveFit.supportMm[1]).toFixed(2)} / {+(s.H-s.sleeveFit.supportMm[2]).toFixed(2)} mm{tr('，试滑后定稿。','. Test the fit before finalizing.')}</Note>}
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(3, parameterSpec.dimensions.length)}, minmax(0, 1fr))`, alignItems: 'end', gap: 7 }}>
          {parameterSpec.dimensions.map(p => <NumField key={p.key} label={`${dimensionText(p.label)} ${p.unit}`} step={p.step} value={s[p.key]} onCommit={commitDimension(p)} />)}
        </div>
        <div style={{ marginTop: 8, fontSize: 12, color: "var(--muted)", lineHeight: 1.55 }}>{dimensionNotes(parameterSpec.dimensions)}</div>
        {expansionEntry && <Note>{describe(expansionEntry.summary)}<br />{describe(expansionEntry.manufacturingLimit) || '参数范围为当前模板草案限制；纸厚补偿、设备最小刀距及装配配合须核型打样。'}</Note>}
      </Block>}
      {parameterTab === 'details' && !!featureSpecs.length && <Block>
        <ST>{ropeBox ? '穿绳孔与提绳' : hasTuckRoot ? '插舌与根部裁切' : '盒型专属参数'}</ST>
        {caseOf(s)&&<p className="control-help">L1 审稿 · 2 mm 灰板，18 mm 展开包边。底托内贴与三格内托为可选推定件。未经工厂签样，禁止投产。</p>}
        {s.tpl==='rigid-lid-base'&&<p className="control-help">{l1?tr('L1 审稿。内贴与三格内托为可选推定件，请先核对灰板、裱纸与套合间隙。','L1 proof. Liners and divider tray are optional estimates.'):boardG.rigidProduction?'上盖和底盒各一张面纸。仅按实际构造选用内贴或内托，以下均为打样前推定值。':tr('调整包边只改变定位示意和三维内翻，保留原灰板分件。','Adjusting the allowance changes the guide and 3D return only. Board parts stay unchanged.')}</p>}
        <div style={{ display: 'grid', gap: 9 }}>{featureSpecs.map(p => <div key={p.key} data-feature-key={p.key}>
          <FeatureEditor spec={p} value={featureValues[p.key]} />
          <div style={{ marginTop: 4, color: "var(--muted)", fontSize: 12, lineHeight: 1.5 }}>{p.meaning}</div>
        </div>)}</div>
        {hasTuckRoot && <Note>
          <div data-testid="tuck-root-mode">{featureValues.tuckRootCutMode==='auto'?`自动随盒宽：左右各 ${featureValues.tuckRootCut} mm`:'手动固定：改盒宽不改变切长'}</div>
          <button style={{...btnSt,display:'block',marginTop:7,width:'100%'}} disabled={featureValues.tuckRootCutMode==='auto'} onClick={() => store.set(st => ({...structureParameterPatch(st,{parameterValues:{...featureValuesOf(st),tuckRootCutMode:'auto'}},store.mat().t),dielineDisplay:'all'}))}>恢复按盒宽自动计算</button>
          <div style={{marginTop:5}}>建议按盒宽 L 的 4%，取整至 0.5 mm，限制在 1–6 mm；中段至少保留 8 mm。手动输入即固定，0 关闭短切。仅为模板建议，非通用制造标准。</div>
          <div style={{marginTop:5}}>旧工程保留原值；可主动恢复自动计算。</div>
          <button style={{...btnSt,display:'block',marginTop:7,width:'100%'}} onClick={() => store.set(st => ({...structureParameterPatch(st,{parameterValues:initialFeatureValuesOf(st.tpl)},store.mat().t),dielineDisplay:'all'}))}>采用小退让参考值</button>
          <div style={{marginTop:5}}>参考：单侧收进 1、肩高 0.5、端角 2、竖切 0.5 mm；横切按盒宽自动。仅作草案，须核型。</div>
        </Note>}
        {ropeBox && <Note>前后长侧墙各 2 孔。孔边黄色虚线为 3 mm 图稿避让参考；8 mm 料桥与 5 mm 盖下间距为本模板草案下限。提绳仅示意，不含绳结、鸡眼、加固片和承重验证。</Note>}
      </Block>}
      {s.parameterError && <div role="alert" style={{ padding: '10px 14px', color: "var(--danger)", background: "var(--pink-soft)", fontSize: 12, lineHeight: 1.5 }}>{tr('未应用：','Change not applied. ')}{fitMessage(s.parameterError)}</div>}
      {parameterTab === 'size' && <Block>
        <ST>{tr('材料规格','Stock')}</ST>
        <select aria-label={tr('材料规格','Stock')} value={s.matId} onChange={e => {
          const matId = e.target.value;
          store.set(st => substratePatch(st, matId));
        }} style={selectSt}>
          {materialOptions.map(mm => <option key={mm.id} value={mm.id}>{stockLabel(mm.name)}{currentEntry && !currentEntry.materialSystems.includes(mm.materialSystemId) ? tr('（当前不兼容）',' (incompatible)') : ''}</option>)}
        </select>
        <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 7 }}>{isRigid ? tr('灰板芯厚','Core thickness') : isFitment ? tr('内件材料厚度','Insert thickness') : tr('厚度','Thickness')} t = <b style={{ color: "var(--pink)", fontFamily: "var(--mono)" }}>{t} mm</b> · {describe(m.note)}</div>
        {!g.displayOnly && !isFitment && s.bleed !== m.bleed &&
          <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{tr(`当前出血 ${s.bleed} mm，材料建议 ${m.bleed} mm。请按印厂要求核对。`, `Bleed is ${s.bleed} mm. This stock suggests ${m.bleed} mm. Check with your printer.`)}</div>}
        {!materialCompatible && <div style={{ marginTop: 6, fontSize: 12, color: "var(--danger)", lineHeight: 1.5 }}>{tr('当前旧工程材料与该盒型的材料体系不一致，请改选兼容材料后再输出。','This stock is incompatible. Choose a compatible stock before exporting.')}</div>}
      </Block>}
      {wrapSupported && <Block>
        <ST>精装结构层</ST>
        {s.tpl==='rigid-lid-base'&&!boardG.rigidProduction&&<PaperCopyButton onCopy={onPaperCopy}/>}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          {[['wrap', boardG.rigidProduction?'外裱纸校对':'裱糊定位示意'], ['board', boardG.rigidProduction?.insert?'灰板及内托':'灰板开料']].map(([id, label]) => <button key={id} data-testid={`rigid-layer-${id}`} onClick={() => store.set(st => ({ rigidSheetMode: id, selSeg: null, fitNonce: st.fitNonce + 1 }))} style={{ ...btnSt, padding: '7px 4px', borderColor: rigidLayer === id ? "var(--pink)" : "var(--hairline)", background: rigidLayer === id ? "var(--accent-bg)" : "var(--surface)", color: rigidLayer === id ? '#fff' : "var(--muted)", fontWeight: rigidLayer === id ? 700 : 400 }}>{label}</button>)}
        </div>
        <div style={{ marginTop: 7, fontSize: 12, color: "var(--muted)", lineHeight: 1.55 }}>{caseOf(s)?tr('内尺寸为内盒的灰板净空。展开包边固定 18 mm，跨 2 mm 板厚后名义内翻 16 mm。','Inside tray dimensions. Fixed 18 mm allowance, including 2 mm for the rim and a nominal 16 mm return.'):l1?tr('内尺寸为灰板净空。面纸含 12.7 mm 搭口与 45° 让角，展开包边限 15–20 mm。','Inside board dimensions. 12.7 mm tabs, 45° relief and 15–20 mm flat allowance.'):boardG.rigidProduction ? '独立面纸毛坯，未核定修角、搭口与胶位。' : rigidLayer === 'wrap' ? '灰板分件仅示意裱糊位置，不提供连续印刷稿。' : '显示裁切后的独立灰板芯板，是当前 DXF/PDF 草案所依据的结构层。'}</div>
      </Block>}
      <Block>
        <ST>{tr('工艺参数','Dieline settings')}</ST>
        <div style={{ display: 'grid', gridTemplateColumns: parameterSpec.construction.length ? '1fr 1fr' : '1fr', gap: 7 }}>
          <NumField label={tr('出血 mm','Bleed mm')} step={0.1} value={s.bleed} onCommit={commitDimension(BLEED_SPEC)} />
          {parameterSpec.construction.map(p => <NumField key={p.key} label={`${dimensionText(p.label)} mm`} step={p.step} value={s[p.key]} onCommit={commitDimension(p)} />)}
        </div>
        {!!parameterSpec.construction.length && <div style={{ marginTop: 7, fontSize: 12, color: "var(--muted)", lineHeight: 1.5 }}>{dimensionNotes(parameterSpec.construction)}</div>}
      </Block>
      {parameterTab === 'details' && <Block>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <ST style={{ marginBottom: 0 }}>{tr('线型编辑','Edit line types')}</ST>
          <Toggle label={tr('线型编辑','Edit line types')} disabled={!editable} on={editOn} onClick={() => store.set(st => ({ editMode: !st.editMode, selSeg: null }))} />
        </div>
        {g.displayOnly && <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 8, lineHeight: 1.55 }}>{assemblyOverview ? '整体图仅作装配示意，不编辑或导出参考连接线。请通过参数调整真实部件。' : g.geometryKind==='projection'?'模塑形面仅提供尺寸投影，不存在可展平的切线与压痕。':'面纸层为自动排布示意，灰板定位线不是压痕，不能在线型编辑中改为切线。'}</div>}
        {ropeBox && <Note>穿绳孔保持为贯穿 CUT；请用参数调整，当前不开放节点和线型覆盖。</Note>}
        {rootCutActive && <Note>插舌细节启用时仅支持参数调整，暂不兼容手动刀线覆盖。原有覆盖不会被自动清除。</Note>}
        {(expansionEntry || specialty) && <Note>本款结构与开孔由参数统一生成；当前不开放手动节点与线型覆盖，以保持刀版、3D 和导出同步。</Note>}
        {(editOn || typeOvrCount>0 || Object.keys(s.ovr||{}).length>0) && <Note>手动修改会进入刀版输出，成盒预览仍按模板折叠。请另核连接与装配。</Note>}
        {editOn && (<>
          <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 8, lineHeight: 1.6 }}>点击线段后可切换为切线或压痕。已修改线型 <b style={{ color: "var(--pink)" }}>{typeOvrCount}</b> 处。</div>
          {selSegOk && (
            <div style={{ marginTop: 9, background: "var(--subtle)", border: "1px solid var(--hairline)", borderRadius: 6, padding: '9px 11px' }}>
              <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 7 }}>选中线段 · 当前：{curSegT === 'cut' ? tr('切线','Cut') : tr('压痕','Crease')}</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => store.set(st => ({ typeOvr: { ...st.typeOvr, [st.selSeg]: 'cut' } }))} style={{ ...btnSt, flex: 1, background: curSegT === 'cut' ? '#C8102E' : "var(--surface)", color: curSegT === 'cut' ? '#fff' : "var(--muted)" }}>切线</button>
                <button onClick={() => store.set(st => ({ typeOvr: { ...st.typeOvr, [st.selSeg]: 'crease' } }))} style={{ ...btnSt, flex: 1, background: curSegT === 'crease' ? '#2E7D46' : "var(--surface)", color: curSegT === 'crease' ? '#fff' : "var(--muted)" }}>压痕</button>
              </div>
            </div>
          )}
          <button onClick={() => store.set({ typeOvr: {}, selSeg: null })} style={{ ...btnSt, marginTop: 9, width: '100%', padding: '7px 0', color: "var(--muted)" }}>重置线型编辑</button>
        </>)}
      </Block>}
      <div style={{ padding: 14 }}>
        <Note><b style={{ color: "var(--ink)" }}>{tr('尺寸约定','Dimensions')}</b>　{dimensionText(parameterSpec.title)}<br />{compNote}</Note>
      </div>
    </div>

    <SheetCanvas view="structure" g={g} manufacturingZones={visibleManufacturingZones} />

    <div className="structure-properties" style={{ width: 258, flex: 'none', background: "var(--surface)", borderLeft: "1px solid var(--hairline)", overflowY: 'auto' }}>
      <div className="inspector-tabs segmented"><button aria-pressed={inspectionTab === 'overview'} onClick={() => setInspectionTab('overview')}>{tr('规格概览','Overview')}</button><button aria-pressed={inspectionTab === 'manufacturing'} onClick={() => setInspectionTab('manufacturing')}>{tr('制造校核','Production')}</button></div>
      {inspectionTab === 'overview' && <Block><ST>{assemblyOverview ? '整体展开 · 非生产排版' : g.geometryKind==='projection'?'模塑形面投影尺寸':g.displayOnly ? '面纸裱糊示意尺寸' : tr('制造参考尺寸 · 补偿待核型','Reference sizes · Verify allowances')}</ST>{specRows.map(r => <KV key={r.k} k={describe(r.k)} v={typeof r.v === 'string' ? describe(r.v) : r.v} />)}{boardG.rigidReturn&&<RigidReturn geometry={boardG}/>}</Block>}
      {inspectionTab === 'manufacturing' && <><ManufacturingPanel s={s} g={boardG}/>
      <ManufacturingEngineeringPanel s={s} g={boardG} t={m.t} graph={manufacturingGraph}/></>}
      <Block>
        <ST>{assemblyOverview ? '整盒装配参考' : g.geometryKind==='projection'?'模塑参考':g.displayOnly ? '裱糊参考' : tr('刀模统计','Dieline totals')}</ST>
        {assemblyOverview ? <><KV k="真实部件" v={`${g.overviewPartCount} 件`} /><Note>部件尺寸与分件图一致，仅改变展示位置。整图占位不是一张纸的开料尺寸。</Note></> : g.geometryKind==='projection'?<Note>一体模塑凹腔 · 不生成 DXF 刀模<br/>模具分型、收缩和抽滤孔须另行设计。</Note>:<><KV k={g.displayOnly ? '连续面纸' : tr('切线','Cut')} v={g.displayOnly ? `${g.wrapSheetCount} 张 · 非生产示意` : fmt(g.cutLen / 1000) + ' m · ' + g.cutN + tr(' 段',' segments')} /><KV k={g.displayOnly ? '灰板定位' : tr('压痕','Crease')} v={g.displayOnly ? `${g.boardCount} 块` : fmt(g.creaseLen / 1000) + ' m · ' + g.creaseN + tr(' 段',' segments')} /></>}
      </Block>
      <SheetDisplayPanel s={s} g={g} view="structure" />
      <div style={{ padding: 14 }}>
        <ST>{tr('验证状态','Checks')}</ST>
        {checks.map(c => (
          <div key={c.label} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '5px 0', fontSize: 12, color: "var(--ink)" }}>
            <div style={{ width: 6, height: 6, marginTop: 5, borderRadius: 99, background: c.status === 'passed' ? "var(--create)" : c.status === 'failed' ? "var(--danger)" : "var(--muted)", flex: 'none' }} />
            <div style={{ minWidth: 0 }}><div>{c.label}</div><div style={{ marginTop: 1, color: c.status === 'passed' ? "var(--create)" : c.status === 'failed' ? "var(--danger)" : "var(--muted)", fontSize: 12 }}>{c.note}</div></div>
          </div>
        ))}
      </div>
    </div>
    {chooserOpen && <BoxTypeChooserDialog current={s} selectedTpl={s.tpl} onConfirm={changeTemplate} onClose={() => setChooserOpen(false)} />}
  </>);
}
