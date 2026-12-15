// 同一工程、同一计划的首次接收修订不随之后的保存变化。
export function rememberAppliedRevision(previous, { projectId, planId, revision }) {
  if (!planId || !revision) return null;
  if (previous?.projectId === projectId && previous.planId === planId) return previous;
  return { projectId, planId, revision };
}
