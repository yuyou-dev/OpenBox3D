import { randomUUID } from 'node:crypto';
import { check } from './config.mjs';

const validSession = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const lifetime = 15_000;

// Sessions live in this process only. A refresh, changed project or lost heartbeat
// requires a fresh handshake. An active tab alone never selects an edit target.
export function createWorkspace(clock = Date.now) {
  const pages = new Map();
  const streams = new Map();

  function disconnect(sessionId) {
    pages.delete(sessionId);
    streams.get(sessionId)?.end();
    streams.delete(sessionId);
  }

  function expire() {
    const now = clock();
    for (const page of pages.values()) if (now - page.seen >= lifetime) disconnect(page.sessionId);
  }

  function signal(sessionId) {
    streams.get(sessionId)?.write('data: refresh\n\n');
  }

  function subscribe(sessionId, response) {
    check(validSession(sessionId), 'SESSION_ID', 'Invalid session');
    streams.get(sessionId)?.end();
    streams.set(sessionId, response);
    response.writeHead(200, {'Content-Type':'text/event-stream', 'Cache-Control':'no-store'});
    response.write('retry: 2000\n\n');
    response.on('close', () => {
      if (streams.get(sessionId) === response) streams.delete(sessionId);
    });
  }

  function heartbeat(input) {
    expire();
    const {sessionId, projectId = null, revision = null, seq, visible, dirty, saving, view,
      selectedLayerId = null, lastAppliedPlanId = null, lastAppliedRevision = null} = input;
    check(validSession(sessionId), 'SESSION_ID', 'Invalid session');
    const old = pages.get(sessionId);
    if (Number.isSafeInteger(seq) && old?.seq >= seq) {
      return {ignored:true, bindingId:old.binding?.bindingId ?? null, update:null};
    }
    const binding = old?.projectId === projectId ? old?.binding : null;
    const page = {
      sessionId, projectId, revision, seq, view, selectedLayerId,
      visible:visible === true, dirty:dirty !== false, saving:saving !== false,
      lastAppliedPlanId, lastAppliedRevision, seen:clock(), binding
    };
    pages.set(sessionId, page);
    const pending = binding?.pending;
    if (pending && revision === pending.revision && lastAppliedPlanId === pending.planId &&
        lastAppliedRevision === pending.revision && page.visible && !page.dirty && !page.saving) {
      binding.ack = {planId:pending.planId, revision, receivedAt:new Date().toISOString()};
      binding.pending = null;
    }
    const job = binding?.job;
    if (job?.state === 'pending' && (job.revision !== revision || page.dirty || page.saving ||
      !page.visible || job.deadline < clock())) job.state = 'expired';
    return {
      bindingId:binding?.bindingId ?? null,
      exportRequest:job?.state === 'pending' ? job : null,
      update:binding?.pending ?? null,
      conflict:Boolean(binding?.pending && (page.dirty || page.saving))
    };
  }

  function unbind(sessionId) {
    const page = pages.get(sessionId);
    if (page) page.binding = null;
    signal(sessionId);
    return {unbound:true};
  }

  function bind({sessionId, projectId, taskId}, client) {
    expire();
    const page = pages.get(sessionId);
    check(page && page.projectId === projectId && projectId, 'WRONG_PAGE', 'Open the saved project and verify the full sessionId / 请核对标签和工程', 409);
    const existing = page.binding;
    check(!existing || (existing.taskId === taskId && existing.client.id === client.id),
      'IN_USE', 'This tab is already bound. Release it in the workbench. / 页面已有绑定，请在工作台解除', 409);
    if (!existing) {
      for (const other of pages.values()) {
        if (other.binding?.client.id === client.id && other.binding.taskId === taskId) unbind(other.sessionId);
      }
      page.binding = {bindingId:randomUUID(), taskId, client};
      signal(sessionId);
    }
    return {bindingId:page.binding.bindingId, sessionId, projectId, revision:page.revision};
  }

  function bound(bindingId, client) {
    expire();
    const page = [...pages.values()].find(p => p.binding?.bindingId === bindingId && p.binding?.client.id === client.id);
    check(page?.binding, 'UNBOUND', 'Binding expired. Recheck the tab and bind again. / 绑定已失效，请重新核对页面', 409);
    return page;
  }

  function writable(target, client) {
    const page = bound(target.bindingId, client);
    check(page.projectId === target.id, 'WRONG_PROJECT', 'Wrong project / 请重新核对工程', 409);
    check(page.visible, 'BACKGROUND', 'Bring the bound workbench to the foreground / 请切回绑定页面', 409);
    check(!page.dirty && !page.saving, 'DIRTY', 'Keep local changes first / 请先处理未保存内容', 409);
    check(!page.binding.pending, 'PENDING', 'Previous revision unacknowledged / 等待工作台接收', 409);
    check(page.revision === target.revision, 'STALE', 'Read the current page revision / 请重读页面修订', 409);
    return page;
  }

  function notify(page, receipt) {
    const {planId, projectId, revision, change} = receipt;
    page.binding.pending = {planId, projectId, revision, change};
    signal(page.sessionId);
  }

  function requestExport(target, client) {
    const page = writable(target, client);
    const current = page.binding.job;
    if (current?.state === 'pending' && current.deadline >= clock()) return current;
    const job = {requestId:randomUUID(), state:'pending', projectId:page.projectId,
      revision:page.revision, deadline:clock() + 120_000};
    page.binding.job = job;
    signal(page.sessionId);
    return job;
  }

  function exportJob(requestId, {sessionId, projectId, revision}) {
    expire();
    const page = [...pages.values()].find(p => p.binding?.job?.requestId === requestId);
    const job = page?.binding.job;
    check(job?.state === 'pending' && job.deadline >= clock() &&
      (sessionId ? page.sessionId === sessionId : page.projectId === projectId && page.revision === revision),
      'EXPIRED_EXPORT', 'Export is no longer active / 请重新发起导出', 409);
    return job;
  }

  function describe(page) {
    const {binding, seen, ...info} = page;
    return {...info, bound:Boolean(binding), lastSeen:new Date(seen).toISOString(),
      clientVersion:binding?.client.version, pluginVersion:binding?.client.pluginVersion};
  }

  function context(bindingId, client) {
    expire();
    if (!bindingId) return {sessions:[...pages.values()].map(describe)};
    const page = bound(bindingId, client);
    const {ack, pending} = page.binding;
    const state = pending ? (page.dirty || page.saving ? 'conflict' : 'pending') :
      !ack ? 'idle' : page.revision !== ack.revision ? 'synced-then-updated' :
      (page.dirty || page.saving) ? 'editing' : !page.visible ? 'background' : 'synced';
    return {
      session:describe(page), bindingId, exportRequest:page.binding.job,
      acknowledgement:{state, ...(pending || ack)}
    };
  }

  return {subscribe, heartbeat, disconnect, unbind, bind, writable, notify, context, requestExport, exportJob,
    close() { for (const stream of streams.values()) stream.end(); streams.clear(); pages.clear(); }};
}
