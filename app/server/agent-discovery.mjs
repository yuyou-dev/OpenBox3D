import { libraryIdentity } from './paths.mjs';
import { previewSettings } from '../src/render3d/cardObservation.js';
import { randomUUID } from 'node:crypto';
import { writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { createWorkspaceRegistry, acknowledgementOf } from './agent/workspace.mjs';

export function registerAgentDiscovery(server, directory) {
  const identity = { ...libraryIdentity(directory), instanceId: randomUUID(), pid: process.pid };
  const file = path.join(directory, '.service.json');
  const registry = createWorkspaceRegistry();
  const send = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
  server.middlewares.use(async (req, res, next) => {
    const url = new URL(req.url, 'http://box3d.local');
    if (url.pathname === '/api/agent' && req.method === 'GET') return send(res, 200, { ok: true, ...identity });
    if (!url.pathname.startsWith('/api/agent/')) return next();
    try {
      // A local foreground tab gets a wake-up only. The regular heartbeat
      // still checks the binding and fetches the current project revision.
      if (req.method==='GET' && url.pathname==='/api/agent/events') {
        const remove = registry.listen(url.searchParams.get('sessionId'),()=>res.write('data: refresh\n\n'));
        res.on('close',remove);
        res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});
        res.write(': connected\n\n');
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/agent/sessions') return send(res, 200, { ok: true, sessions: registry.list() });
      if (req.method === 'GET' && url.pathname === '/api/agent/binding') {
        const { binding, session } = registry.check(url.searchParams.get('id'), { clean: false });
        return send(res, 200, { ok: true, binding, session, acknowledgement: acknowledgementOf(binding, session) });
      }
      if (req.method !== 'POST') return next();
      let text = '';
      for await (const chunk of req) { text += chunk; if (text.length > 8192) throw Error('上下文过大'); }
      const body = JSON.parse(text); let result;
      switch (url.pathname) {
        case '/api/agent/sessions': {
          if (typeof body.sessionId !== 'string' || !/^[a-f0-9-]{36}$/.test(body.sessionId)) throw Error('无效会话 ID');
          const { sessionId, projectId = null, projectName, revision, selectedLayerId, selection, view, dirty, saving, focused, lastAppliedPlanId, lastAppliedRevision } = body;
          const presentation=['pending','background','visible','refining','ready','incomplete'].includes(body.presentation) ? body.presentation : undefined;
          result = registry.heartbeat({ presentation, sessionId, projectId, projectName, revision, selectedLayerId, selection, view,
            dirty: !!dirty, saving: !!saving, focused: !!focused, lastAppliedPlanId, lastAppliedRevision }); break;
        }
        case '/api/agent/bind':
          if (body.instanceId && body.instanceId !== identity.instanceId) throw Error('服务已更换，请重新连接并绑定当前标签页');
          result = registry.bind(body); break;
        case '/api/agent/release': registry.release(body.sessionId, body.bindingId); result = {}; break;
        case '/api/agent/check': result = registry.check(body.bindingId, body); break;
        case '/api/agent/applied': registry.applied(body); result = {}; break;
        case '/api/agent/preview': {
          const { binding, session } = registry.check(body.bindingId, { id:body.projectId, revision:body.revision, clean:body.operation!=='get' });
          if (body.operation === 'get') {
            const command = registry.command(body.commandId);
            if (!command || command.kind !== 'preview-settings' || command.bindingId !== binding.bindingId) throw Error('观察指令不存在');
            result = {command};
          } else if (body.operation === 'set') {
            if (!body.projectId || !body.revision) throw Error('观察控制需要工程 ID 和修订');
            result = {command:registry.enqueue({kind:'preview-settings',bindingId:binding.bindingId,projectId:session.projectId,revision:session.revision,settings:previewSettings(body.settings)})};
          } else throw Error('operation 需要 set / get');
          break;
        }
        case '/api/agent/ack': result = registry.acknowledge(body); break;
        default: return next();
      }
      send(res, 200, { ok: true, ...result });
    } catch (error) { send(res, error.status || 400, { ok: false, error: error.message }); }
  });
  return { registry, publish: origin => writeFile(file, JSON.stringify({ ...identity, origin }), { mode: 0o600 }), remove: () => unlink(file) };
}
