import test from 'node:test';
import assert from 'node:assert/strict';
import { createDesign, geometryOf, thicknessOf } from '../src/agent/design.js';
import { ruleReviewOf } from '../src/manufacturing/ruleReview.js';
import { TPLS } from '../src/dieline/templates.js';

const review = (tpl, box = {}) => { const p = createDesign({ name: '核型', tpl, box }); return ruleReviewOf({ ...p.box, ...p.design }, geometryOf(p), thicknessOf(p)); };
const LAUNCH = ['rte', 'ste', 'auto-bottom', 'lock-bottom', 'mailer', 'fefco-0427', 'fefco-0201', 'lidbase', 'drawer', 'rigid-lid-base', 'rigid-drawer'];

test('launch box types pass every family rule at their default size', () => {
  for (const tpl of LAUNCH) {
    const r = review(tpl);
    assert.equal(r.status, 'passed', `${tpl}: ${r.rules.filter(x => x.status !== 'pass').map(x => x.id).join(',')}`);
    assert.ok(r.familyRules, tpl);
  }
});

test('no catalog template fails the theoretical review at its default size', () => {
  const failed = [];
  for (const tp of TPLS) {
    let r; try { r = review(tp.id); } catch { continue; }
    if (r.status === 'failed') failed.push(tp.id);
  }
  assert.deepEqual(failed, []);
});

test('rules catch real structural mistakes', () => {
  const thinGlue = review('rte', { glue: 10 });
  assert.equal(thinGlue.rules.find(x => x.id === 'G-07').status, 'warn');
  assert.equal(thinGlue.status, 'passed-with-warnings');
  const p = createDesign({ name: 'x', tpl: 'lidbase' }), g = geometryOf(p), s = { ...p.box, ...p.design };
  // 盖与底盒同尺寸（不留板厚余隙）应判为不合格
  const lid = g.panels.find(x => x.panelId === 'lid-top'), base = g.panels.find(x => x.panelId === 'base-bottom');
  const shrunk = { ...g, panels: g.panels.map(x => x === lid ? { ...x, pts: base.pts } : x) };
  assert.equal(ruleReviewOf(s, shrunk, thicknessOf(p)).rules.find(x => x.id === 'L-长').status, 'fail');
});

test('feature parameters that do not scale with the body are flagged', () => {
  const big = review('paper-bag-sos', { L: 275, W: 100, H: 350 });
  assert.notEqual(big.rules.find(x => x.id === 'B-02').status, 'pass');
});

test('display-only geometry is not reviewed as a die line', () => {
  assert.equal(review('fitment-molded-pulp').rules[0].status, 'na');
});

test('浅邮寄盒可用侧墙长度容纳两道耳角，常规侧耳不变', () => {
  for (const matId of ['art200', 'sbs350', 'fluteB']) for (const H of [10, 10.5, 11, 32]) {
    const project = createDesign({name:'浅邮寄盒',tpl:'mailer',box:{L:132,W:82,H}});
    // 旧工程可能存有目录外的薄卡，重开后仍须生成同一结构。
    project.box.matId = matId;
    const {segs} = geometryOf(project);
    for (const [index, direction] of [[26,1],[33,-1]]) {
      const {pts} = segs[index];
      assert.equal(pts.length,14);
      assert.ok(direction * (pts[7][0]-pts[6][0]) > 0, matId+' · '+H);
      if (H === 32) assert.equal(direction * (pts[6][0]-pts[1][0]), 6);
    }
  }
});
