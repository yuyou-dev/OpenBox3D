import test from 'node:test';
import assert from 'node:assert/strict';
import {createDesign, geometryOf, inspectProject, thicknessOf} from '../src/agent/design.js';
import {projectFieldsOf} from '../src/projects/projects.js';
import {deliveryReportOf} from '../src/export/deliveryReport.js';
import {dxfDocument} from '../src/export/dxf.js';
import {exportPDF, pageBoxes} from '../src/export/pdf.js';
import {preflightSavedProject} from '../server/print/preflight.mjs';

function sample(tpl, box) {
  const doc = createDesign({tpl, name:tpl, box}), g=geometryOf(doc);
  const state=projectFieldsOf(doc), t=thicknessOf(doc);
  const result=inspectProject(doc), report=deliveryReportOf(state,t);
  assert.deepEqual(report.outputPolicy,result.delivery.outputPolicy);
  return {doc,state,t,g,report,...result};
}

test('模塑托使用投影评审页边，不产生平面刀模、压痕、分版或出血修复建议', async () => {
  const {doc, state, t, g, delivery, print, report}=sample('fitment-molded-pulp');
  assert.equal(delivery.outputPolicy.projection, true);
  assert.equal(delivery.outputPolicy.dxf, false);
  assert.deepEqual(delivery.outputPolicy.pdfModes, ['rgb']);
  assert.equal(delivery.outputPolicy.separations, false);
  assert.equal(print.dieLines, null);
  assert.equal(report.print.dieLines, null);
  const {Wmm,Hmm}=pageBoxes(state,g);
  assert.deepEqual(delivery.outputPolicy.pageMm,[Wmm,Hmm]);
  assert.equal(Wmm,state.L+24);
  assert.equal(Hmm,state.W+24);
  const saved=await preflightSavedProject(doc, '.');
  for (const x of [print,report.preflight,saved]) {
    assert.ok(![...x.warnings,...x.errors].some(issue=>issue.code.startsWith('BLEED_')));
  }
  assert.equal(saved.bleedCoverage.checked,false);
  assert.throws(()=>dxfDocument(state,{t}), /模塑/);
  await assert.rejects(exportPDF(state,{t},'cmyk'), /RGB/);
});

test('专用内件及花冠沿用目录的 RGB 评审权限，禁止将工艺标记解释为分版', () => {
  for (const tpl of ['fitment-cup-sleeve','fitment-bottle-collar','fitment-interlocking-lattice','paper-bag-floral-panels']) {
    const {report,delivery}=sample(tpl);
    assert.deepEqual(report.outputPolicy.pdfModes,['rgb'], tpl);
    assert.equal(report.outputPolicy.dxf,true);
    assert.equal(report.outputPolicy.separations,false);
    assert.equal(delivery.pressEligible,false);
    assert.equal(report.productionStatus,'unverified');
  }
});

test('折叠彩盒正常检查出血，内件和精装裱纸的特殊输出独立说明', () => {
  const {report}=sample('ste',{bleed:0});
  assert.equal(report.outputPolicy.separations,true);
  assert.equal(report.print.dieLines.cut,'CutContour');
  assert.equal(report.exportAllowed,false);
  assert.ok(report.preflight.errors.some(e=>e.code==='BLEED_TOO_SMALL'));
  assert.deepEqual(sample('fitment-divider').delivery.outputPolicy.pdfModes,[]);
  assert.deepEqual(sample('fitment-folded-insert').delivery.outputPolicy.pdfModes,['rgb']);
  const rigid=sample('rigid-lid-base',{parameterValues:{rigidProduction:1}});
  assert.equal(rigid.report.outputPolicy.rigidParts,true);
  assert.equal(rigid.report.outputPolicy.separations,false);
});
