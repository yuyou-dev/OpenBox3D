import {t as tr, finishLabel} from './language.js';
import { layerDomId } from '../design/identity.js';
import {printPlanOf} from '../export/printPlan.js';
import {BATCH_LABELS} from '../export/batch.js';
import {artworkStatusOf,hasCoverage} from '../design/artworkStatus.js';
import {deliveryOf,draftOutputOf} from '../export/delivery.js';
import {preflightOf} from '../export/preflight.js';
import {DEMO_MODE} from '../config/runtime.js';
import {useDeliveryBatch} from './useDeliveryBatch.js';
import {DeliveryHistory} from './DeliveryHistory.jsx';
import './delivery.css';
import {inspectMaterials} from '../materials/library.js';
import {layoutDiagnostics} from '../layout/model.js';
// 输出视图：项目摘要 / 导出前校验 / 工艺分版清单 / 生产文件
import React from 'react';
import { PressPack } from './PressPack.jsx';
import { store, useStore } from '../state/store.js';
import { geomOf, creaseSegsOf } from '../dieline/geom.js';
import { TPLS } from '../dieline/templates.js';
import { boxCatalogEntryOf } from '../catalog/boxCatalog.js';
import { parameterSummaryOf } from '../dieline/parameterSpecs.js';
import { expansionEntryOf } from '../dieline/expansionRegistry.js';
import { specialtyEntryOf, specialtyLimitOf } from '../dieline/specialtyRegistry.js';
import { warnsOf, layerNameOf } from '../design/layers.js';
import { exportDXF } from '../export/dxf.js';
import { dielineAuditOf } from '../manufacturing/dielineAudit.js';
import { exportPDF } from '../export/pdf.js';
import { exportSeparations } from '../export/separations.js';
import { BlenderOutput } from './BlenderOutput.jsx';
import { exportRigidProduction } from '../export/rigidProduction.js';
import { rigidPaperIssue, rigidBleedNotes } from '../design/rigidPaper.js';

export function OutputView({dirty=false}) {
  const s=useStore();
  return <DeliveryWorkspace key={s.projectId} s={s} dirty={dirty}/>;
}

function DraftIssues({s,g,t}) {
  const {errors}=preflightOf(s,g,t);
  if (!errors.length) return null;
  return <details open={errors.length<=3}>
    <summary className="delivery-block">草案检查 · {errors.length} 项阻断，文件仅供核对</summary>
    {errors.map((issue,i)=>{
      const layer=s.layers.find(l=>l.id===issue.layerId);
      return <div key={i} className="delivery-row">
        {layer&&<button className="button" onClick={()=>store.set({sel:layer.id,view:'design',picked:null})}>
          选中 #{layerDomId(layer.id)} · {layerNameOf(layer)}
        </button>}
        <span>{issue.message}。{issue.repair}</span>
      </div>;
    })}
  </details>;
}

function DeliveryWorkspace({s,dirty}) {
  const artwork=artworkStatusOf(s.layers);
  const m = store.mat();
  const {run,busy,latest,exportError,revision,canBatch}=useDeliveryBatch(s,m.t,dirty);
  const g = geomOf(s, m.t);
  const fmt = v => g.rigidProduction?.fit?.kind ? Number(v.toFixed(5)) : Math.round(v * 10) / 10;
  const sw = g.sbb[2] - g.sbb[0], sh = g.sbb[3] - g.sbb[1];
  const tplName = (TPLS.find(x => x.id === s.tpl) || TPLS[0]).name;
  const catalogEntry = boxCatalogEntryOf(s.tpl);
  const expansionEntry = expansionEntryOf(s.tpl);
  const specialty = specialtyEntryOf(s.tpl);
  const policy = draftOutputOf(s,g);
  const dxfAllowed = policy.dxf;
  const reviewNote = policy.rigidReviewNote;
  const rigidOutput = catalogEntry?.productClass === 'rigid-set-up-box';
  const referenceOnly = rigidOutput || !!specialty;
  const fitmentOutput = catalogEntry?.productClass === 'fitment-accessory';
  const allowsRGB = policy.pdfModes.includes('rgb');
  const materialCompatible = !catalogEntry || catalogEntry.materialSystems.includes(m.materialSystemId);
  const draftOutput = !!expansionEntry || !catalogEntry || catalogEntry.validationSummary.expertGeometryReview !== 'passed' || catalogEntry.validationSummary.physicalSample !== 'passed';
  const typeOvrCount = Object.keys(s.typeOvr).length;
  const die = dielineAuditOf(g);
  const creaseSegs = creaseSegsOf(g);
  const missingImages = s.layers.filter(l => hasCoverage(l) && l.kind === 'image' && !l.img);
  const materialReport=inspectMaterials(s).report, layoutReports=s.layers.filter(l=>l.kind==='layout').map(layoutDiagnostics);
  const checksArr = [
    ...materialReport.warnings.map(w=>({label:w.message||String(w),dot:'var(--muted)'})),
    ...layoutReports.flatMap(r=>r.warnings.map(w=>({label:`排版图层 ${layerDomId(r.layerId)}：${w}`,dot:'var(--muted)'}))),
    ...(specialty ? [{ label: specialtyLimitOf(s.tpl), dot: "var(--danger)" }] : []),
    ...(g.holes.length ? [{ label: `当前几何共 ${g.holes.length} 处贯穿孔/槽；按真实圆弧或多边形轮廓输出，孔边料桥和装配承重须实样核定`, dot: "var(--muted)" }] : []),
    ...(expansionEntry ? [{ label: `${expansionEntry.summary} ${expansionEntry.baseTpl ? '功能变体沿用母型尺寸与输出边界，不是新增官方编号。' : '制造基准不是保证的成品内尺寸；纸厚、压线与装配配合须核型。'}`, dot: "var(--muted)" }] : []),
    ...(draftOutput ? [{ label: '当前盒型尚未完成专家核型与实物打样；所有文件将标记 DRAFT_UNVERIFIED，不得直接作为量产放行依据', dot: "var(--danger)" }] : []),
    ...(reviewNote ? [{label:reviewNote,dot:"var(--danger)"}] : []),
    ...(rigidOutput ? [{ label: g.rigidProduction ? `精装盒整纸校对，包边 ${g.rigidProduction.turnIn} mm。内贴、内托以部件清单为准。裱纸修角和搭口待核。` : '精装盒当前仅输出分件灰板开料与外表面设计参考；不含面纸、里纸、包边、V 槽、磁件、胶水和 BOM 生产文件', dot: "var(--danger)" }] : []),
    ...(fitmentOutput ? [{ label: '当前是独立内件结构工程，不含与外盒的装配定位、配合间隙、碰撞检查或组合 BOM', dot: "var(--danger)" }] : []),
    ...(!materialCompatible ? [{ label: '当前材料与盒型体系不兼容，已阻止导出；请回结构页选择兼容材料', dot: "var(--danger)" }] : []),
    ...(referenceOnly
      ? [
          { label: dxfAllowed ? '结构 DXF 按毫米 1:1 生成，为分件/开孔尺寸参考' : '模塑形面仅提供投影评审参考，不生成平面刀模', dot: dxfAllowed ? "var(--create)" : "var(--muted)" },
          { label: 'RGB PDF 仅供画面评审，不含生产专色或制造工艺文件', dot: "var(--muted)" }
        ]
      : fitmentOutput
        ? [
            { label: '内件 DXF 按毫米 1:1 生成，所有结果均为 DRAFT_UNVERIFIED 结构草案', dot: "var(--muted)" },
            { label: allowsRGB ? 'RGB PDF 仅用于卡纸内托画面评审，不作为印刷生产稿' : '该内件不开放印刷 PDF、专色或工艺分版', dot: "var(--muted)" }
          ]
        : [
          { label: '页面按毫米 1:1 生成，并写入 TrimBox / BleedBox', dot: "var(--create)" },
          { label: 'RGB 评审稿以红线标裁切、绿线标压痕。兼容稿和专业净稿使用 CutContour / Crease 专色叠印。', dot: "var(--create)" }
        ]),
    policy.projection ? { label: '模塑投影四周预留 ' + policy.pageMarginMm + ' mm 说明页边。印刷出血不适用。', dot:"var(--muted)" }
      : { label: '出血 ' + s.bleed + ' mm ' + (s.bleed >= m.bleed ? '≥' : '<') + ' 材质建议 ' + m.bleed + ' mm（' + m.note + '）', dot: s.bleed >= m.bleed ? "var(--create)" : "var(--danger)" },
    { label: missingImages.length ? '有 ' + missingImages.length + ' 个可见图片图层未加载，依赖这些图片的净稿或工艺版无法导出' : '可见图片图层未发现缺图', dot: missingImages.length ? "var(--danger)" : "var(--create)" },
    ...(die.checked ? (die.issues.length ? die.issues.map(i => ({ label: i.message, dot: i.severity === 'error' ? "var(--danger)" : "var(--muted)" })) : [{ label: '刀版外轮廓闭合，无零长度线段或重叠刀线', dot: "var(--create)" }]) : []),
    { label: die.checked ? '已筛查裁切线内部自交及非相邻刀线间距（1 mm 警告值）；共端点、T 形连接及压痕相交不作自交，曲线按折线近似；设备刀距仍须印厂确认' : '展示参考，不作刀模自交与刀距检查', dot: "var(--muted)" }
  ];
  const designWarnRows = s.layers.filter(l=>l.visible!==false).flatMap(l => warnsOf(l, creaseSegs, g.sbb).map(w => ({ label: '图层「' + layerNameOf(l) + '」：' + w, dot: "var(--danger)" })));
  const outChecks = [...new Map(checksArr.concat(designWarnRows).map(row=>[row.label,row])).values()];
  const outSummary = [
    { k: '盒型', v: tplName }, { k: '盒型参数', v: parameterSummaryOf(s.tpl, s) },
    { k: '材质', v: m.name + ' · t=' + m.t },
    policy.projection ? { k: '说明页边', v: policy.pageMarginMm + ' mm' } : { k: '出血', v: s.bleed + ' mm' },
    { k: '展开尺寸', v: fmt(sw) + ' × ' + fmt(sh) + ' mm' },
    { k: '刀线', v: g.cutN + ' 切 · ' + g.creaseN + ' 压 · 线型调整 ' + typeOvrCount },
    { k: '设计图层', v: s.layers.length + ' 层' },
    ...(g.holes.length ? [{ k: '贯穿孔 / 槽', v: `${g.holes.length} 处` }] : [])
  ];
  const plates=printPlanOf(s).plates;
  const eligible=!referenceOnly&&!fitmentOutput&&materialCompatible&&!!s.projectId&&!DEMO_MODE;
  const disabled=!!busy||!materialCompatible;
  const review=['RGB 评审稿',opts=>exportPDF(s,m,'rgb',opts)];
  const dieDraft=[rigidOutput?'灰板尺寸参考':'DXF 刀模',opts=>exportDXF(s,m,opts)];
  const separations=['工艺分版 PDF',opts=>exportSeparations(s,m,opts)];
  const customer=allowsRGB&&<section className="delivery-purpose">
    <h3>{tr('客户审阅','Review proof')}</h3>
    <p>{specialty?tr('投影或结构画面参考。','Structure reference.'):artwork.kind==='empty'?tr('空白结构，供核对尺寸与折线。','Blank structure for checking size and folds.'):tr('查看图稿、配色与位置。','Check artwork, color and layout.')}{tr('RGB 草案不作印刷色样。',' RGB drafts are for review only.')}</p>
    {!!missingImages.length&&<strong className="delivery-block">{missingImages.length}{tr(' 个图片图层未加载，评审稿将使用占位框。',' images missing. The proof will show placeholders.')}</strong>}
    <button className="button primary" disabled={disabled} onClick={run('review',review)}>{tr('导出 RGB 评审稿','Export RGB proof')}</button>
  </section>;
  const tools=dxfAllowed&&<section className="delivery-purpose">
    <h3>{referenceOnly||fitmentOutput?tr('结构尺寸','Dimensions'):tr('刀模与分版','Dieline and plates')}</h3>
    <p>{referenceOnly||fitmentOutput?tr('分件与尺寸参考，须按实物核对。','Check part sizes against a physical sample.'):plates.length?tr(`1∶1 刀模，${plates.length} 份独立工艺版。黑色为工艺覆盖。`,`1∶1 dieline · Separate plates · ${plates.length}. Black marks the finish area.`):tr('可导纯结构刀模。添加可见工艺层后可导分版。','Export a dieline. Add visible finishes for plates.')}</p>
    <div className="delivery-row">
      <button className="button" disabled={disabled} onClick={run(rigidOutput?'board':'die',dieDraft)}>{rigidOutput?tr('灰板尺寸参考 DXF','Board reference DXF'):fitmentOutput?tr('内件 DXF','Insert DXF'):tr('刀模 DXF','Dieline DXF')}</button>
      {policy.separations&&<button className="button" disabled={disabled||!plates.length} onClick={run('plates',separations)}>{tr('工艺分版 PDF','Finish plates PDF')}</button>}
    </div>
  </section>;
  const history=<>
    {!referenceOnly&&!fitmentOutput&&<div className="delivery-row delivery-combine">
      <button disabled={disabled} className="button" onClick={run('complete',review,dieDraft,...(plates.length?[separations]:[]))}>{tr('整批生成 · 审阅稿、刀模','Export batch · Proof, dieline')}{plates.length?tr('与工艺分版',' and plates'):''}</button>
      <span role="status">{busy?tr('正在生成 '+BATCH_LABELS[busy]+'…','Preparing files…'):canBatch?tr('每批附交付诊断，可重新打开下载。','Each batch includes diagnostics. Download again from the list below.'):tr('当前仅可单独下载文件。','Download individual files for this draft.')}</span>
    </div>}
    {exportError&&<p role="alert" className="delivery-block">{exportError}</p>}
    {canBatch&&<DeliveryHistory boardOnly={rigidOutput} projectId={s.projectId} revision={dirty?null:revision} latest={latest}/>}
  </>;
  return <div className="delivery-page">
    <div className="delivery">
      {eligible
        ?<PressPack s={s} g={g} t={m.t} dirty={dirty} customer={customer} tools={tools} history={history} restrictions={deliveryOf(s,g).reasons}/>
        :<>
          <header className="delivery-overview">
            <h2>{tplName} · {dirty?'未保存草稿':revision?.slice(0,8)||'草稿'}</h2>
            <p>{artwork.label} · {reviewNote|| (specialty?specialtyLimitOf(s.tpl):!materialCompatible?'材料体系不兼容，请到结构页更换。':'当前仅支持草案核对，请先确认材料和结构。')}</p>
          </header>
          <DraftIssues s={s} g={g} t={m.t}/>
          <section className="delivery-purposes">{customer}{tools}</section>
          {history}
        </>}

      <section className="delivery-box">
        <h3>{(referenceOnly&&!g.rigidProduction)||fitmentOutput?'设计工艺标记（当前不导出）':tr('工艺版与图层','Plates and layers')}</h3>
        {plates.map(p=><div key={p.key} className="delivery-pair">
          <span>{finishLabel(p.label)} · {p.name}</span>
          <span>{p.layerIds.map(id=>'#'+layerDomId(id)+' '+layerNameOf(s.layers.find(l=>l.id===id))).join('、')}</span>
        </div>)}
        <div className="delivery-pair"><span>{tr('四色印刷','Process color')}</span><span>{s.layers.filter(l=>hasCoverage(l)&&(!l.finish||l.finish==='none')).length} 层</span></div>
      </section>

      {g.rigidProduction&&<section className="delivery-box">
        <h3>{g.rigidProduction.fit?.kind?'精装盒':'天地盖'} · 校对部件清单</h3>
        {rigidPaperIssue(s,g)&&<p className="error" role="alert">{rigidPaperIssue(s,g)}</p>}
        {rigidBleedNotes(s,g).some(p=>p.status==='check-artwork')&&<p role="note">请核对实际出血。页面留边不会自动补齐图案，满版背景须延伸至出血边界。</p>}
        {g.rigidProduction.parts.map(p=><div key={p.id}>{p.name} · {fmt(p.w)} × {fmt(p.h)} mm{p.thickness?` · 厚 ${p.thickness} mm`:''}</div>)}
        <p>每张裱纸及选用的内贴单独导出 1∶1 CMYK PDF（300 ppi、无 ICC、无刀线），各工艺按配方分开输出 DeviceGray PDF，纯转曲烫金另附矢量 SVG。四色与工艺版同原点、同出血。{g.rigidProduction.fit?.kind&&'PDF 出血框上方另有 6 mm 审稿提示区，量取纸件尺寸请使用 TrimBox。'}{g.rigidProduction.fit?'L1 修角和搭口仅供审稿，蓝线只作定位，禁止制刀或印刷。':'矩形裱纸毛坯的角部修切尚待核定，蓝色定位线不作压痕刀线。'}</p>
        <div className="delivery-row">
          <button className="button" disabled={disabled||!!rigidPaperIssue(s,g)} onClick={run('rigid',['裱纸与内贴',opts=>exportRigidProduction(s,m,'print',opts)])}>导出裱纸校对稿（未签样，禁止投产）</button>
          <button className="button" disabled={disabled||!plates.length||!!rigidPaperIssue(s,g)} onClick={run('foil',['裱纸工艺分版',opts=>exportRigidProduction(s,m,'foil',opts)])}>{plates.length?'导出工艺校对稿（禁止投产）':'暂无可导出的工艺版'}</button>
        </div>
      </section>}

      <details className="delivery-box">
        <summary>{tr('高级导出与文件规格','Advanced export and specs · 中文')}</summary>
        {!referenceOnly&&!fitmentOutput&&<div className="delivery-row">
          {[['cmyk','兼容稿 · 无 ICC CMYK + 专色'],['professional','专业净稿 · 无 ICC CMYK'],['rgb','评审稿 · RGB']].map(([value,label])=><label key={value}>
            <input type="radio" name="pdfmode" checked={s.pdfMode===value} onChange={()=>store.set({pdfMode:value})}/> {tr(label, {cmyk:'CMYK + spots · no ICC',professional:'Clean CMYK · no ICC',rgb:'RGB proof'}[value])}
          </label>)}
          <button className="button" disabled={disabled} onClick={run(s.pdfMode==='rgb'?'review':s.pdfMode||'cmyk',['印刷 PDF',opts=>exportPDF(s,m,s.pdfMode,opts)])}>{tr('导出印刷 PDF','Export print PDF')}</button>
        </div>}
        <p>{specialty ? specialtyLimitOf(s.tpl) + ' 当前不开放印刷生产稿与工艺分版，须按实际材料和设备核型打样。' : g.rigidProduction ? '灰板和已选内托的参考 DXF 不含裱纸。裱纸的轮廓与定位线另附 SVG。清单中的工艺假设须向工厂核实，禁止按此稿投产。' : rigidOutput ? '精装盒仅开放灰板芯板 CUT 草案。RGB PDF 仅用于当前灰板外表面设计校对，结构页是裱糊定位示意。面纸、里纸、包边、V 槽、磁件和 BOM 不进入导出。' : fitmentOutput ? '内件仅作独立结构工程保存。十字隔板与瓦楞端撑只开放 DXF 草案，围边卡纸内托另开放 RGB 画面评审。须按外盒内腔、材料方向、设备刀缝及实物装配核定。' : 'DXF R12 使用真 ARC 实体，CUT / CREASE 分层，单位 mm，比例 1∶1，含线型调整。专业净稿只保留普通四色图层和专色刀线，未设计区域为纯白，无页内说明。兼容稿保留工艺预览与可视说明。两种 CMYK 都用 300 DPI 数值转换，无 ICC，未声明 PDF/X。各工艺请另导 300 DPI DeviceGray 无损 PDF，黑色为工艺覆盖区，不含刀线或标注。'}</p>
      </details>
      <details className="delivery-box">
        <summary>{tr('项目参数与导出检查 · ','Project checks · ')}{draftOutput?tr('结构待核型','Fit unverified'):'结构参数'}</summary>
        {outSummary.map(r=><div key={r.k} className="delivery-pair"><span>{r.k}</span><span>{r.v}</span></div>)}
        <ul>{outChecks.map(c=><li key={c.label} className={c.dot==='var(--danger)'?'delivery-block':''}>
          {c.dot==='var(--danger)'?'请核对 · ':''}{c.label}
        </li>)}</ul>
      </details>
      <details className="delivery-box">
        <summary>{tr('Blender 与 3D 文件','Blender and 3D files · 中文')}</summary>
        <BlenderOutput s={s} m={m}/>
      </details>
    </div>
  </div>;
}
