// 同一工程、同一计划的首次接收修订不随之后的保存变化。
export function rememberAppliedRevision(previous, { projectId, planId, revision }) {
  if (!planId || !revision) return null;
  if (previous?.projectId === projectId && previous.planId === planId) return previous;
  return { projectId, planId, revision };
}

// 首页不继承上一个编辑器的选区、文件名或回执。旧页面在服务端也按同样规则处理。
export function workspaceHeartbeat(body) {
  if (body.projectId != null) return body;
  const { sessionId, focused, dirty, saving, presentation } = body;
  return { sessionId, projectId: null, view: 'home', focused, dirty, saving,
    presentation: presentation === 'background' ? 'background' : 'pending' };
}
