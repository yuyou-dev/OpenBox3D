import { randomUUID } from 'node:crypto';
import { rememberAppliedRevision, workspaceHeartbeat } from '../../src/agent/workspace/receipt.js';
const fail = message => Object.assign(Error(message), { status: 409 });

export function acknowledgementOf(binding, session) {
  const result = binding.lastResult;
  if (!result) return null;
  const recorded = binding.receipt?.projectId === result.projectId && binding.receipt?.planId === result.planId && binding.receipt?.revision === result.revision;
  const copy = result.projectId !== session.projectId;
  const received = !copy && session.lastAppliedPlanId === result.planId &&
    (session.revision === result.revision || session.lastAppliedRevision === result.revision || recorded);
  const status = result.deleted ? 'deleted' : copy ? 'copied' : received ?
    (session.revision === result.revision ? 'synced' : 'synced-then-updated') : session.dirty ? 'conflict' : 'pending';
  return { planId:result.planId, status, received, currentRevision:session.revision, appliedRevision:result.revision, dirty:session.dirty };
}

// One binding pins a task to a tab AND the project displayed when it handshakes.
// Tab focus is informational only. It never chooses a mutation target.
export function createWorkspaceRegistry(now = Date.now) {
  const sessions = new Map(), bindings = new Map(), commands = new Map();
  const listeners = new Map();
  function live(id) {
    const session = sessions.get(id);
    if (!session || now() - session.seenAt > 15_000) throw fail('工作台已断开，请重新握手');
    return session;
  }
  function check(bindingId, { id, revision, clean = true } = {}) {
    const binding = bindings.get(bindingId);
    if (!binding) throw fail('先绑定内置浏览器工作台，再操作当前工程');
    const session = live(binding.sessionId);
    if (session.bindingId !== bindingId || session.projectId !== binding.projectId || session.generation !== binding.generation) throw fail('工作台已切换工程或解除绑定，请重新握手');
    if (id !== undefined && id !== binding.projectId) throw fail('目标工程与绑定工作台不一致');
    if (clean && (session.dirty || session.saving)) throw fail('工作台有未保存修改或正在保存，请先处理本地编辑');
    if (revision && revision !== session.revision) throw fail('工作台修订尚未同步，请重新读取上下文');
    return { binding, session };
  }
  return {
    listen(sessionId, notify) {
      live(sessionId);
      listeners.set(sessionId, notify);
      return () => {
        if (listeners.get(sessionId)===notify) listeners.delete(sessionId);
      };
    },
    list: () => [...sessions.values()].filter(s => now() - s.seenAt <= 15_000),
    heartbeat(input) {
      const body = workspaceHeartbeat(input);
      const prior = sessions.get(body.sessionId);
      const same = prior && now()-prior.seenAt <= 15_000 && prior.projectId === body.projectId;
      const session = { ...body, generation: same ? prior.generation : randomUUID(),
        bindingId: same ? prior.bindingId : null, seenAt: now() };
      sessions.set(body.sessionId, session);
      const binding = bindings.get(session.bindingId);
      const result = binding?.lastResult;
      // 只记下精确收到过的应用修订；普通保存或页面重建不能撤回同一绑定的回执。
      if (result && result.projectId === session.projectId && session.lastAppliedPlanId === result.planId &&
          (session.revision === result.revision || session.lastAppliedRevision === result.revision)) {
        binding.receipt = rememberAppliedRevision(binding.receipt, result);
      }
      return { session, binding: binding || null, commands: [...commands.values()].filter(c => c.bindingId === session.bindingId && c.status === 'pending') };
    },
    bind({ sessionId, taskId, projectId, clientVersion, pluginVersion }) {
      const session = live(sessionId);
      if (!taskId || session.projectId !== projectId) throw fail('请提供任务身份及工作台当前的准确工程 ID');
      const occupied = bindings.get(session.bindingId);
      if (occupied && occupied.taskId !== taskId) throw fail('工作台已绑定其他任务，请先在网页解除绑定');
      for (const s of sessions.values()) if (bindings.get(s.bindingId)?.taskId === taskId) s.bindingId = null;
      const binding = { bindingId: randomUUID(), sessionId, taskId, projectId, clientVersion, pluginVersion, generation: session.generation };
      bindings.set(binding.bindingId, binding); session.bindingId = binding.bindingId;
      listeners.get(sessionId)?.();
      return binding;
    },
    release(sessionId, bindingId) {
      const session=live(sessionId);
      if (bindingId && bindingId!==session.bindingId) throw fail('绑定已变化，请先核对当前任务');
      session.bindingId=null;
    },
    check,
    enqueue(input) {
      check(input.bindingId, { id: input.projectId, revision: input.revision });
      const command = { ...input, commandId: randomUUID(), status: 'pending' };
      commands.set(command.commandId, command);
      listeners.get(bindings.get(command.bindingId).sessionId)?.();
      return command;
    },
    acknowledge({ commandId, sessionId, status, error }) {
      const command = commands.get(commandId);
      if (!command || bindings.get(command.bindingId)?.sessionId !== sessionId) throw fail('不是此工作台的指令');
      if (!['done', 'failed'].includes(status)) throw fail('无效执行结果');
      Object.assign(command, { status, error }); return command;
    },
    applied({bindingId,result}) {
      const binding=bindings.get(bindingId);
      if (!binding || sessions.get(binding.sessionId)?.bindingId!==bindingId) return;
      if (binding.lastResult && String(result.appliedAt)<String(binding.lastResult.appliedAt)) return;
      binding.lastResult=result;
      listeners.get(binding.sessionId)?.();
    },
    command(id) { return commands.get(id); }
  };
}
