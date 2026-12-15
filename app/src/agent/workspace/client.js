export async function workspaceRequest(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(30_000) });
  const body = await response.json();
  if (!response.ok || !body.ok) throw Error(body.error || '工作台连接失败');
  return body;
}
export const postWorkspace = (url, body) => workspaceRequest(url, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
});
