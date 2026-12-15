// Evidence completeness only. Visual judgments are supplied by a human or multimodal agent.
const own = (value, key) => value != null && Object.prototype.hasOwnProperty.call(value, key);
const at = (value, path) => path.split('.').reduce((v, key) => own(v, key) ? v[key] : undefined, value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const categories = ['element', 'material', 'structure'];
const methods = ['human', 'agent-multimodal'];

export function assessFidelity(checklist, project, review, { checklistSha256, projectSha256, evidenceHashes = new Map() } = {}) {
  if (checklist?.schema !== 'box3d-fidelity-checklist' || checklist.version !== 1 || !checklist.items?.length) throw Error('需要非空的 v1 视觉核对清单');
  if (review?.schema !== 'box3d-fidelity-review' || review.version !== 1 || !Array.isArray(review.items)) throw Error('需要 v1 视觉复核记录');
  const ids = new Set();
  for (const item of checklist.items) {
    if (!item.id || ids.has(item.id) || !categories.includes(item.category) || !item.label?.trim()) throw Error('核对项须有唯一 ID、类别和名称');
    ids.add(item.id);
    const t = item.target;
    if (!['layer', 'project'].includes(t?.kind)) throw Error(`核对项 ${item.id} 缺少定位目标`);
    if (t.kind === 'layer' && !['string', 'number'].includes(typeof t.id)) throw Error(`核对项 ${item.id} 缺少图层 ID`);
    if (t.kind === 'project' && !Object.keys(t.expected || {}).length) throw Error(`核对项 ${item.id} 缺少期望字段`);
  }
  const reviews = new Map();
  for (const r of review.items) {
    if (!ids.has(r.id) || reviews.has(r.id) || !['verified', 'failed', 'unreviewed'].includes(r.status)) throw Error('复核记录存在未知/重复 ID 或无效状态');
    reviews.set(r.id, r);
  }
  const integrityIssues = [];
  const issue = (code, message, itemId) => integrityIssues.push({ code, message, ...(itemId ? { itemId } : {}) });
  if (!sha(checklistSha256) || review.checklistSha256 !== checklistSha256) issue('STALE_CHECKLIST', '清单摘要不匹配，目标变更后须重新复核');
  if (!sha(projectSha256) || review.projectSha256 !== projectSha256) issue('STALE_PROJECT', '工程摘要不匹配，旧复核已失效');
  if (!checklist.projectId || checklist.projectId !== project.meta?.id) issue('WRONG_PROJECT', '工程身份与清单不一致');
  if (!methods.includes(review.method)) issue('UNKNOWN_REVIEW_METHOD', '必须声明 human 或 agent-multimodal 显式判断');
  const bound = integrityIssues.length === 0;
  const items = checklist.items.map(item => {
    const t = item.target, matches = t.kind === 'layer' ? (project.design?.layers || []).filter(l => l.id === t.id) : [project];
    const problems = [];
    if (matches.length !== 1) {
      issue('MISSING_TARGET', '目标不存在或身份不唯一', item.id);
      return { id: item.id, category: item.category, label: item.label, status: 'missing', problems: ['目标不存在或身份不唯一'] };
    }
    for (const [path, expected] of Object.entries(t.expected || {})) {
      const actual = at(matches[0], path);
      if (!same(actual, expected)) problems.push({ path, expected, actual: actual === undefined ? null : actual });
    }
    if (problems.length) {
      issue('TARGET_MISMATCH', '工程字段与冻结目标不一致', item.id);
      return { id: item.id, category: item.category, label: item.label, status: 'failed', problems };
    }
    const r = reviews.get(item.id);
    let status = !bound || !r ? 'unreviewed' : r.status;
    if (status === 'verified') {
      if (!r.reason?.trim() || !r.evidence?.length) {
        status = 'unreviewed'; problems.push('缺少具体判断理由或证据');
        issue('MISSING_REVIEW_EVIDENCE', '不能凭 verified 字段放行', item.id);
      } else {
        for (const e of r.evidence) if (!e.path || !sha(e.sha256) || evidenceHashes.get(e.path) !== e.sha256) {
          problems.push(`证据缺失或摘要不符：${e.path || '(无路径)'}`);
          issue('EVIDENCE_MISMATCH', '证据缺失或已变化', item.id);
        }
        if (problems.length) status = 'unreviewed';
      }
    }
    return { id: item.id, category: item.category, label: item.label, status, reason: r?.reason || '', evidence: r?.evidence || [], problems };
  });
  const visualStatus = !bound ? 'unreviewed' : items.some(i => ['missing', 'failed'].includes(i.status)) ? 'failed' : items.every(i => i.status === 'verified') ? 'verified' : 'unreviewed';
  const softwareStatus = integrityIssues.length ? 'failed' : 'verified';
  return {
    schema: 'box3d-fidelity-assessment', version: 1, projectId: checklist.projectId, checklistSha256, projectSha256,
    status: softwareStatus === 'failed' || visualStatus === 'failed' ? 'failed' : visualStatus,
    softwareIntegrity: { status: softwareStatus, issues: integrityIssues },
    visualAssessment: { status: visualStatus, method: review.method, origin: 'explicitly-supplied-review', automatedJudgment: false },
    scope: 'Verifies frozen targets and evidence integrity; does not compute aesthetic similarity, validate reviewer truthfulness, or approve manufacturing.',
    items
  };
}
