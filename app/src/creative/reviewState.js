// A displayed concept and its approval must refer to the same revision of the idea.
export function creativeReviewState(run) {
  const concept = run?.concepts.at(-1) || null;
  const approved = !!concept && run.approvedConceptId === concept.conceptId;
  return {
    concept, approved,
    pending: !!concept && !approved,
    token: concept ? `${run.runId}:${concept.conceptId}` : null,
    label: !run ? '暂无整体设计方案' : concept ? (approved ? (run.mode === 'automatic' ? '已自动采用' : '概念已确认') : '待对话确认') : run.references ? '白模已就绪' : '准备白模中',
    assetCount: run?.assets.filter(asset => asset.conceptId === concept?.conceptId).length || 0,
  };
}
