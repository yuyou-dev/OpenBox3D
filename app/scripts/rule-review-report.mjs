// 理论核型目录报告：每个盒型按默认尺寸与默认材料运行 engineering-rules，结果写入 catalog/rule-review.json。
// 默认只读校验（规则或几何变化须重新生成并复核）；--write 重写报告。这不是实物打样结论。
import fs from 'node:fs';
import { TPLS } from '../src/dieline/templates.js';
import { createDesign, geometryOf, thicknessOf } from '../src/agent/design.js';
import { ruleReviewOf, ruleReviewSummary, RULE_REVIEW_PROFILE } from '../src/manufacturing/ruleReview.js';

const file = new URL('../catalog/rule-review.json', import.meta.url);
const templates = {};
for (const tp of TPLS) {
  const p = createDesign({ name: '核型', tpl: tp.id }), r = ruleReviewOf({ ...p.box, ...p.design }, geometryOf(p), thicknessOf(p));
  const { status, counts, findings } = ruleReviewSummary(r);
  templates[tp.id] = { status, size: r.size, counts, findings };
}
const report = { schema: 'box3d-rule-review', schemaVersion: 1, profile: RULE_REVIEW_PROFILE, basis: '默认尺寸 × 默认材料；行业规则推导，未经专家核型或实物打样', templates };
const text = JSON.stringify(report, null, 2) + '\n';
if (process.argv.includes('--write')) { fs.writeFileSync(file, text); console.log('已写入 catalog/rule-review.json'); }
else if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) { console.error('理论核型报告与当前规则/几何不一致：复核后运行 node scripts/rule-review-report.mjs --write'); process.exitCode = 1; }
const tally = Object.values(templates).reduce((n, t) => (n[t.status] = (n[t.status] || 0) + 1, n), {});
console.log('理论核型', JSON.stringify(tally));
if (tally.failed) { console.error('存在理论核型未通过的默认盒型'); process.exitCode = 1; }
