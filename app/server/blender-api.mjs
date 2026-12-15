// 本地开发专用：自包含 GLB 与固定拓扑面板会话，只运行固定 Blender 脚本。
import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const SCRIPT = fileURLToPath(new URL('../scripts/blender/import_box.py', import.meta.url));
const RENDER = fileURLToPath(new URL('../scripts/blender/render_studio.py', import.meta.url));
const LIMIT = 100 * 1024 * 1024;
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const send = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
};
const failure = (message, status = 400) => Object.assign(new Error(message), { status });

async function blenderPath() {
  const candidates = process.env.BLENDER_PATH ? [process.env.BLENDER_PATH] : [
    '/opt/homebrew/bin/blender', '/Applications/Blender.app/Contents/MacOS/Blender', '/usr/local/bin/blender', '/usr/bin/blender',
  ];
  for (const candidate of candidates) {
    if (!path.isAbsolute(candidate)) continue;
    try { await fs.access(candidate, constants.X_OK); return candidate; } catch { /* 继续探测本机安装位置 */ }
  }
  return null;
}

function authorize(req, server) {
  if (!LOOPBACK.has(req.socket.remoteAddress)) throw failure('仅允许本机访问 Blender。', 403);
  let host;
  try { host = new URL('http://' + req.headers.host); } catch { throw failure('请求主机无效。', 403); }
  const port = server.httpServer?.address()?.port;
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(host.hostname) || Number(host.port || 80) !== port || host.username || host.password) {
    throw failure('仅允许本机开发服务访问 Blender。', 403);
  }
  if (req.headers.origin && req.headers.origin !== host.origin) throw failure('不允许跨站启动 Blender。', 403);
  if (req.method === 'POST' && req.headers.origin !== host.origin) throw failure('启动 Blender 需要同源页面请求。', 403);
}

async function readGlb(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/octet-stream') throw failure('请上传 GLB 二进制模型。', 415);
  if (Number(req.headers['content-length']) > LIMIT) throw failure('模型超过 100 MB，请减少贴图尺寸。', 413);
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > LIMIT) throw failure('模型超过 100 MB，请减少贴图尺寸。', 413);
    chunks.push(chunk);
  }
  const glb = Buffer.concat(chunks);
  if (glb.length < 20 || glb.toString('ascii', 0, 4) !== 'glTF' || glb.readUInt32LE(4) !== 2 || glb.readUInt32LE(8) !== glb.length || glb.readUInt32LE(16) !== 0x4e4f534a) {
    throw failure('模型不是有效的 GLB 2.0 文件。');
  }
  let doc;
  try {
    const end = 20 + glb.readUInt32LE(12);
    if (end > glb.length) throw new Error();
    doc = JSON.parse(glb.toString('utf8', 20, end));
  } catch { throw failure('GLB 模型描述损坏。'); }
  // 导入器不能借由外部贴图或缓冲区读取本机路径、网络资源。
  if ([...(doc.buffers || []), ...(doc.images || [])].some(item => item.uri && !item.uri.startsWith('data:'))) {
    throw failure('请使用内嵌贴图的 GLB，不能包含外部资源路径。');
  }
  return glb;
}

async function launch(executable, input, result) {
  const child = spawn(executable, ['--factory-startup', '--python', SCRIPT, '--', input, result], { shell: false, detached: true, stdio: 'ignore' });
  let processError = null; let exited = false;
  child.once('error', error => { processError = error; });
  child.once('exit', () => { exited = true; });
  child.unref();
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    try {
      const report = JSON.parse(await fs.readFile(result, 'utf8'));
      if (!report.ok) throw failure(report.error || 'Blender 导入失败。', 500);
      return { ...report, pid: child.pid };
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (processError) throw failure('Blender 启动失败：' + processError.message, 500);
    if (exited) throw failure('Blender 在完成导入前已退出。', 500);
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw failure('Blender 导入等待超时，请检查已打开的 Blender 窗口。', 504);
}

async function renderStudio(executable, glb, res) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'box3d-cycles-'));
  const input = path.join(dir, 'model.glb'), output = path.join(dir, 'studio.png');
  try {
    await fs.writeFile(input, glb);
    if (res.destroyed) return;
    const child = spawn(executable, ['--background', '--factory-startup', '--disable-autoexec',
      '--python-exit-code', '2', '--python', RENDER, '--', input, output], { stdio:'ignore' });
    const stop = () => child.kill('SIGKILL');
    res.once('close', stop);
    const timeout = setTimeout(stop, 240000);
    try {
      await new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', (code, signal) => {
          if (signal) reject(failure('Cycles 渲染超时或已停止。', 504));
          else if (code !== 0) reject(failure('Cycles 出图失败，请检查 Blender 与渲染设备。', 500));
          else resolve();
        });
      });
    } finally {
      clearTimeout(timeout);
      res.off('close', stop);
    }
    const png = await fs.readFile(output);
    const report = await fs.readFile(path.join(dir,'studio.json'),'utf8').catch(()=>null);
    if(report)res.setHeader('X-Box3D-Projection-Error',String(JSON.parse(report).maxErrorPx));
    res.writeHead(200, {'Content-Type':'image/png','Cache-Control':'no-store'});
    res.end(png);
  } finally {
    await fs.rm(dir, {recursive:true, force:true});
  }
}

export function registerBlenderApi(server) {
  let busy = false;
      server.middlewares.use(async (req, res, next) => {
        const route = req.url?.split('?')[0];
        if (!route?.startsWith('/api/blender/')) return next();
        let acquired = false;
        try {
          authorize(req, server);
          if (route === '/api/blender/status' && req.method === 'GET') {
            const executable = await blenderPath();
            return send(res, 200, { available: !!executable, busy, executable, message: executable ? '本机 Blender 已就绪。' : '未找到 Blender，请安装或设置 BLENDER_PATH 后重启开发服务。' });
          }
          if (!['/api/blender/open', '/api/blender/render'].includes(route) || req.method !== 'POST') return send(res, 405, { ok: false, error: '不支持的 Blender 请求。' });
          if (busy) throw failure('正在准备另一个 Blender 模型，请稍后再试。', 409);
          busy = true; acquired = true;
          const executable = await blenderPath();
          if (!executable) throw failure('未找到 Blender，请安装或设置 BLENDER_PATH 后重启开发服务。', 503);
          const glb = await readGlb(req);
          if (route === '/api/blender/render') return await renderStudio(executable, glb, res);
          const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'box3d-blender-'));
          const input = path.join(dir, 'current-box.glb');
          await fs.writeFile(input, glb);
          const report = await launch(executable, input, path.join(dir, 'result.json'));
          return send(res, 200, report);
        } catch (error) {
          if (res.destroyed || res.headersSent) return;
          return send(res, error.status || 500, { ok: false, error: error.status ? error.message : 'Blender 模型交接失败：' + error.message });
        } finally { if (acquired) busy = false; }
      });
}
