import { createServer } from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, statSync, mkdirSync, readdirSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sirv from 'sirv';
import { check, checkPrivatePath, dataDir, LocalError, protocol, readJSON, root, service, sha, version, writeJSON } from './config.mjs';
import { openLibrary } from './library.mjs';
import { createWorkspace } from './workspace.mjs';

function respond(res, body, status = 200) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(body));
}

async function payload(req, mime = 'application/json', maxMiB = 64) {
  check(req.headers['content-type']?.split(';')[0] === mime, 'TYPE', 'Expected ' + mime, 415);
  const chunks = [];
  let length = 0;
  for await (const bytes of req) {
    length += bytes.length;
    check(length <= maxMiB * 1024 * 1024, 'SIZE', 'Maximum upload / 文件上限 ' + maxMiB + ' MiB', 413);
    chunks.push(bytes);
  }
  const data = Buffer.concat(chunks);
  if (mime !== 'application/json') return data;
  let value;
  try { value = JSON.parse(data); } catch { throw new LocalError('JSON', 'Invalid JSON'); }
  check(value && typeof value === 'object' && !Array.isArray(value), 'JSON', 'Expected an object');
  return value;
}

function lock(directory, dist) {
  checkPrivatePath(directory,dist);
  mkdirSync(directory, {recursive:true, mode:0o700});
  const entries = readdirSync(directory, {withFileTypes:true}).filter(e => e.name !== '.DS_Store');
  const marker = path.join(directory, '.openbox3d.json');
  if (!entries.length) {
    writeFileSync(marker, JSON.stringify({service, schema:1}) + '\n', {flag:'wx', mode:0o600});
  } else {
    const entry = name => entries.find(e => e.name === name);
    let identity;
    if (entry('.openbox3d.json')?.isFile()) {
      try { identity = readJSON(marker); } catch { /* require a matching library below */ }
    }
    check(identity?.service === service && identity.schema === 1 &&
      ['projects','exports'].every(name => !entry(name) || entry(name).isDirectory()),
    'DIRECTORY', 'Choose an empty folder or an OpenBox3D library / 请选择空目录或本应用的数据目录');
    check(!entry('.service.json'), 'LOCKED', 'Library already locked / 此目录已锁定。Check the existing service or set OPENBOX3D_DATA_DIR.');
  }
  const file = path.join(directory, '.openbox3d.lock');
  try { writeFileSync(file, JSON.stringify({pid:process.pid}), {flag:'wx', mode:0o600}); }
  catch (error) {
    if (error.code === 'EEXIST') throw new Error('Library already locked / 此目录已锁定。Check the existing service or set OPENBOX3D_DATA_DIR.');
    throw error;
  }
  return () => unlinkSync(file);
}

export async function startService({
  directory = dataDir, port = Number(process.env.OPENBOX3D_PORT || 0),
  dist = path.join(root, 'dist')
} = {}) {
  check(Number.isInteger(port) && port >= 0 && port <= 65535, 'PORT', 'Invalid OPENBOX3D_PORT');
  const entry = path.join(dist, 'index.html');
  const build = statSync(entry, {throwIfNoEntry:false});
  if (!build?.isFile()) throw Error('Run npm run build before npm start / 请先执行 npm run build');
  const unlock = lock(directory, dist);
  const descriptor = path.join(directory, '.service.json');
  const instanceId = randomUUID();
  const token = randomBytes(32).toString('hex');
  const workspace = createWorkspace();
  const server = createServer();
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
    workspace.close();
    server.close();
    server.closeAllConnections();
    try {
      if (existsSync(descriptor) && readJSON(descriptor).instanceId === instanceId) unlinkSync(descriptor);
    } finally { unlock(); }
  }

  try {
    const library = openLibrary(directory);
    const assets = sirv(dist, {
      setHeaders(res, name, indexed) {
        // sirv indexes the build at startup. A withdrawn image must not crash later requests.
        if (name !== '/' && name !== '/index.html') {
          const file = statSync(path.join(dist, name), {throwIfNoEntry:false});
          check(file?.isFile(), 'NOT_FOUND', 'Not found', 404);
          check(file.ino === indexed.ino && file.mtimeMs === indexed.mtimeMs && file.size === indexed.size,
            'REBUILD', 'Asset changed. Restart the workbench / 资源已更新，请重启工作台', 503);
        }
        // Removal between the stat and stream open only interrupts this response.
        res.once('pipe', stream => stream.once('error', () => res.destroy()));
      }
    });
    const status = {service, version, protocol, instanceId, workspaceId:sha(realpathSync(root)), libraryId:sha(realpathSync(directory))};
    const context = {library, workspace, status};
    let agent;

    async function route(req, res) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('Referrer-Policy', 'no-referrer');
      check(req.headers.host === status.url.slice(7) && (!req.headers.origin || req.headers.origin === status.url),
        'ORIGIN', 'Local workbench only', 403);
      const url = new URL(req.url, status.url);
      const {pathname, searchParams} = url;
      const {method} = req;
      if (!pathname.startsWith('/api/')) {
        check(method === 'GET' || method === 'HEAD', 'METHOD', 'Read only', 405);
        // A running server holds its original asset index. Keep existing projects
        // accessible through the API while the operator restarts after a rebuild.
        if (pathname === '/' || pathname === '/index.html') {
          const current = statSync(entry, {throwIfNoEntry:false});
          if (current?.mtimeMs !== build.mtimeMs || current.size !== build.size) {
            res.writeHead(503, {'Content-Type':'text/plain; charset=utf-8'});
            return res.end('OpenBox3D was rebuilt. Save open projects, stop the server (Ctrl+C) and run npm start again.\n构建已变化。保存已打开的工程，按 Ctrl+C 停止服务，然后重新运行 npm start。');
          }
        }
        return assets(req, res, () => respond(res, {error:'Not found'}, 404));
      }
      const site = req.headers['sec-fetch-site'];
      check(!site || site === 'same-origin' || site === 'none', 'ORIGIN', 'Local workbench only', 403);

      if (method === 'GET' && pathname === '/api/agent/status') return respond(res, status);
      if (method === 'POST' && pathname === '/api/agent/mcp') {
        check(!req.headers.origin && !site && req.headers.authorization === 'Bearer ' + token,
          'CLIENT', 'Select the matching installation', 403);
        const input = await payload(req, 'application/json', 16);
        if (!agent) agent = import('./mcp.mjs').then(module => module.createAgent(context));
        return (await agent).request(req, res, input);
      }
      if (method === 'POST' && pathname === '/api/agent/sessions') {
        return respond(res, workspace.heartbeat(await payload(req, 'application/json', 1)));
      }
      if (method === 'GET' && pathname === '/api/agent/events') {
        return workspace.subscribe(searchParams.get('sessionId'), res);
      }
      const session = pathname.match(/^\/api\/agent\/sessions\/([\w-]+)(\/binding)?$/);
      if (method === 'DELETE' && session) {
        if (session[2]) return respond(res, workspace.unbind(session[1]));
        workspace.disconnect(session[1]);
        return respond(res, {disconnected:true});
      }

      if (pathname === '/api/projects') {
        if (method === 'GET') return respond(res, {projects:library.list()});
        if (method === 'POST') return respond(res, library.save(await payload(req)), 201);
      }
      const project = pathname.match(/^\/api\/projects\/([^/]+)(\/previous)?$/);
      if (project) {
        if (method === 'GET') return respond(res, library.get(project[1], Boolean(project[2])));
        if (method === 'PUT' && !project[2]) return respond(res, library.save(await payload(req), project[1]));
      }
      const failed = pathname.match(/^\/api\/agent\/exports\/([\w-]+)\/fail$/);
      if (method === 'POST' && failed) {
        const {sessionId} = await payload(req);
        check(sessionId, 'SESSION_ID', 'Session required');
        const job = workspace.exportJob(failed[1], {sessionId});
        job.state = 'failed';
        return respond(res, job);
      }
      const archive = pathname.match(/^\/api\/exports\/([^/]+)(?:\/([^/]+))?$/);
      if (archive) {
        const [, id, key] = archive;
        if (method === 'GET' && !key) return respond(res, {exports:library.listExports(id)});
        if (method === 'GET') {
          const {entry, bytes} = library.readExport(id, key);
          res.writeHead(200, {'Content-Type':'application/zip',
            'Content-Disposition':"attachment; filename*=UTF-8''" + encodeURIComponent(entry.name)});
          return res.end(bytes);
        }
        if (method === 'POST' && !key) {
          const bytes = await payload(req, 'application/zip', 128);
          const requestId = searchParams.get('requestId');
          const revision = searchParams.get('revision');
          const job = requestId ? workspace.exportJob(requestId, {projectId:id, revision}) : null;
          const entry = library.saveExport(id, revision, searchParams.get('name'), bytes, requestId);
          if (job) Object.assign(job, {state:'archived', url:entry.url});
          return respond(res, entry, 201);
        }
      }
      throw new LocalError('NOT_FOUND', 'Unknown local operation', 404);
    }

    server.on('request', (req, res) => {
      route(req, res).catch(error => {
        if (res.headersSent) return res.destroy();
        const e = error instanceof LocalError ? error :
          new LocalError('LOCAL', 'Local operation failed. Check storage and the installed version. / 本机操作失败，请检查空间与版本', 500);
        respond(res, {error:e.message, code:e.code}, e.status);
      });
    });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', resolve);
    });
    status.url = 'http://127.0.0.1:' + server.address().port;
    writeJSON(descriptor, {...status, pid:process.pid, token});
    return {status, close};
  } catch (error) {
    close();
    throw error;
  }
}
