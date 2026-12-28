import {projectLinks} from './agent/project-links.mjs';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs/promises';
import path from 'node:path';
import { patternSchema, renderPattern } from './creative/pattern.mjs';
import { inspectImageAsset } from './creative/image-inspection.mjs';
import { imageGuide } from './creative/image-guide.mjs';
import { importMask } from './creative/mask.mjs';
import { DATA_DIR,libraryIdentity } from './paths.mjs';
import { inspectMaterialProject } from './materials/inspect.mjs';
import { capabilities } from '../src/agent/capabilities.js';
import {sceneOptions} from './agent/lighting.mjs';
import { requireSelectable } from '../src/catalog/boxCatalog.js';
import { catalog, createDesign, editDesign, inspectProject } from '../src/agent/design.js';
import { AGENT_VERSION } from '../src/agent/version.js';
export { AGENT_VERSION };
export async function connectAgent({ directory = DATA_DIR, pluginVersion } = {}) {
  const descriptor = JSON.parse(await fs.readFile(path.join(directory, '.service.json'), 'utf8').catch(error => {
    if (error.code === 'ENOENT') throw Error('当前数据目录没有服务。先运行 npm start，再重试；独立数据目录需设置 OPENBOX3D_DATA_DIR。');
    throw error;
  }));
  const expected=libraryIdentity(directory);
  if (Object.entries(expected).some(([key,value])=>descriptor[key]!==value))
    throw Error('工作台、版本或工程库不匹配。请检查 OpenBox3D 启动目录。');
  const url = new URL(descriptor.origin);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.username || url.password || !url.port || url.origin !== descriptor.origin) throw Error('服务地址必须是本机回环 origin');
  const origin = url.origin;
  async function request(route, options = {}) {
    const {timeoutMs=30000,...fetchOptions}=options;
    const response = await fetch(origin + route, { ...fetchOptions,
      headers: { Origin: origin, ...options.headers }, redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
    const body = await response.json();
    if (!response.ok || !body.ok) throw Object.assign(Error(body.error || `HTTP ${response.status}`), { status: response.status });
    return body;
  }
  const identity = await request('/api/agent');
  const fields = [...Object.keys(expected),'instanceId','pid'];
  if (!descriptor.instanceId || fields.some(key=>identity[key]!==descriptor[key]))
    throw Error('服务身份不匹配，请重启当前项目服务后重试');
  return createAgentClient({ directory, origin, request, pluginVersion, identity });
}

export function createAgentClient({ directory, origin, request, pluginVersion, identity = libraryIdentity(directory) }) {
  const read = id => request('/api/projects/' + encodeURIComponent(id));
  async function patternAsset(input) {
    const pattern={version:1,seed:0,phase:0,domain:[0,1],dpi:450,...patternSchema.parse(input)};
    const result=await importImageBytes({request},renderPattern(pattern));
    return {...result,layerImage:{...result.layerImage,maskMode:'alpha',pattern},w:pattern.w,h:pattern.h};
  }

  // New recipes always generate their own content-addressed fallback, before
  // the immutable plan is built. Reopening a file only needs the stored PNG.
  async function prepareArtwork(input,source) {
    if(input.lighting!==undefined || input.background!==undefined)sceneOptions.parse(input);
    const layers=input.layers||[],updates=input.updates||[];
    if(!layers.some(l=>l.pattern) && !updates.some(u=>u.patch.pattern)) return input;
    const next=structuredClone(input);
    for(const item of [...next.layers||[],...next.updates||[]]){
      const patch=item.patch||item;
      if(!patch.pattern)continue;
      const target=item.patch?source?.design.layers.find(l=>l.id===item.id):patch;
      if(target?.kind!=='image' || item.patch && target.locked)throw Error('只可对未锁定的图片图层写入图案');
      const {layerImage,w,h}=await patternAsset(patch.pattern);
      if(patch.imgSrc && patch.imgSrc!==layerImage.imgSrc)throw Error('图案与回退 PNG 不匹配，请仅提交 pattern');
      if(!item.patch){patch.w??=w;patch.h??=h;}
      Object.assign(patch,layerImage);
    }
    return next;
  }
  async function save(project, revision) {
    const result = await request('/api/projects/' + encodeURIComponent(project.meta.id), {
      method: 'PUT', headers: { 'Content-Type': 'application/json', ...(revision ? { 'If-Match': revision } : {}) }, body: JSON.stringify(project)
    });
    const reopened = await read(project.meta.id);
    if (reopened.revision !== result.revision) throw Error('保存后工程又被更新，请重新读取；本次写入已经完成');
    return { ...reopened, ...projectLinks(origin, project.meta.id) };
  }
  return {
    origin, directory, request,
    read,
    save,
    async run(command, input = {}) {
      switch (command) {
        case 'image-guide': return {ok:true,...imageGuide};
        case 'status': return { ok: true, ...identity, origin, client: { version: AGENT_VERSION, pluginVersion, workspace: fileURLToPath(new URL('../../', import.meta.url)), dataDirectory: directory } };
        case 'preview': return request('/api/agent/preview', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
        case 'render-material': {
          if (input.operation === 'get') return request('/api/material-inspections/' + encodeURIComponent(input.commandId));
          if (input.operation !== 'start') throw Error('operation: 需要 start / get');
          return request('/api/material-inspections', { method: 'POST', headers: { 'Content-Type':'application/json' }, body: JSON.stringify(input) });
        }
        case 'inspect': return inspectMaterialProject({ read, directory }, input);
        case 'capabilities': return { ok: true, ...capabilities(input) };
        case 'materials': {
          const { operation = 'list', id, revision, definition, provider, digest } = input;
          if (operation === 'list') return request('/api/materials');
          if (!id) throw Error('材质操作需要 id');
          const route = '/api/materials/' + encodeURIComponent(id);
          if (operation === 'get') {
            const query = new URLSearchParams();
            for (const [key, value] of Object.entries({ revision, provider, digest })) if (value != null) query.set(key, String(value));
            return request(route + (query.size ? '?' + query : ''));
          }
          if (!['save','delete'].includes(operation)) throw Error('未知材质库操作');
          return request(route, { method: operation === 'save' ? 'PUT' : 'DELETE', headers: { 'Content-Type':'application/json', ...(revision ? { 'If-Match': String(revision) } : {}) }, ...(operation === 'save' ? { body: JSON.stringify(definition) } : {}) });
        }
        case 'pattern': return patternAsset(input);
        case 'catalog': return { ok:true, ...catalog(input) };
        case 'list': return request('/api/projects');
        case 'context': return input.bindingId ? request('/api/agent/binding?id=' + encodeURIComponent(input.bindingId)) : request('/api/agent/sessions');
        case 'bind': return request('/api/agent/bind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({...input,clientVersion:AGENT_VERSION,pluginVersion,instanceId:identity.instanceId}) });
        case 'check': return request('/api/agent/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
        case 'delete': return request('/api/projects/' + encodeURIComponent(input.id), { method: 'DELETE', headers: { 'If-Match': input.revision } });
        case 'exports': return request('/api/exports' + (input.id ? '?projectId=' + encodeURIComponent(input.id) : ''));
        case 'get': {
          const result = await read(input.id);
          return { ...result, ...inspectProject(result.project), ...projectLinks(origin, input.id) };
        }
        case 'create': {
          requireSelectable(input.tpl);
          const project = createDesign(await prepareArtwork(input));
          return input.dryRun === true ? { ok: true, dryRun: true, ...inspectProject(project) } : save(project);
        }
        case 'copy':
        case 'edit': {
          input = { ...input, overwrite: command === 'copy' ? false : input.overwrite !== false };
          if (input.overwrite !== undefined && typeof input.overwrite !== 'boolean') throw Error('overwrite 必须是布尔值');
          if (!input.revision) throw Error('先 get 工程并提供 revision，再修改');
          const source = await read(input.id);
          if (source.revision !== input.revision) throw Object.assign(Error('工程修订已变化，请重新核对目标；未写入任何工程'), { status: 409 });
          const project = editDesign(source.project,await prepareArtwork(input,source.project));
          return input.dryRun === true ? { ok: true, dryRun: true, ...inspectProject(project) } : save(project, input.overwrite ? input.revision : undefined);
        }
        case 'asset': return importImageBytes({request}, await fs.readFile(input.path), input);
        default: throw Error(`未知命令：${command}`);
      }
    }
  };
}

export async function importImageBytes(agent, bytes, input = {}) {
  if (bytes.length > 12 * 1024 * 1024) throw Error('图片超过 12MB');
  if (input.mode && !['image','white-on-black-mask'].includes(input.mode)) throw Error('未知图片导入模式');
  const sourceEvidence = await inspectImageAsset(bytes,{requireAlpha:input.mode==='white-on-black-mask'?false:input.requireAlpha===true});
  if (input.mode === 'white-on-black-mask') bytes = await importMask(bytes,input.color);
  const evidence = input.mode==='white-on-black-mask' ? {...await inspectImageAsset(bytes,{requireAlpha:true}),sourceSha256:sourceEvidence.sha256} : sourceEvidence;
  const result = await agent.request('/api/project/assets', { method: 'POST', headers: { 'Content-Type': evidence.mime }, body: bytes });
  const alpha = input.requireAlpha === true || input.mode === 'white-on-black-mask';
  return { ...result, evidence, layerImage: { imgSrc: result.asset.url, imgW: evidence.width, imgH: evidence.height, pxw: evidence.width, ...(alpha ? { maskMode: 'alpha' } : {}) } };
}
