// 解码远端素材时仍允许用户操作；应用前再次检查会话、保存状态与修订。
export async function syncRemoteProject({ id, session, read, decode, revisionOf, accept, conflict, isCurrent = () => true }) {
  const baseRevision = revisionOf(id);
  const result = await read(id);
  if (!isCurrent() || revisionOf(id) !== baseRevision) return 'stale';
  if (result.revision === revisionOf(id)) return 'unchanged';
  if (!session.canSync()) { if (session.dirty()) { conflict(); return 'conflict'; } return 'stale'; }
  const loaded = await decode(result.project);
  if (!isCurrent() || revisionOf(id) !== baseRevision) return 'stale';
  if (!session.canSync()) { if (session.dirty()) { conflict(); return 'conflict'; } return 'stale'; }
  return session.acceptRemote(result.project, () => accept(result, loaded)) ? 'synced' : 'stale';
}
