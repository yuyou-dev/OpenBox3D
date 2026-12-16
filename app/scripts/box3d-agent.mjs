#!/usr/bin/env node
// CLI 是 MCP 同一执行客户端的排障入口。
import fs from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { domains } from '../src/agent/capabilities.js';
import { prepareInput } from '../server/agent-mcp.mjs';
import { preparePlan, applyPlan } from '../server/agent-plans.mjs';
import { creativeOperation } from '../server/creative/client.mjs';
import { connectAgent } from '../server/agent-client.mjs';
export { connectAgent };

async function main() {
  const [command = 'help', file] = process.argv.slice(2);
  if (command === 'help' || command === '--help') {
    console.log(JSON.stringify({ ok: true, usage: 'node app/scripts/box3d-agent.mjs <command> [request.json | -]',
      commands: { 'image-guide':{}, preview: {operation:'set|get',bindingId:'工作台绑定',projectId:'工程 ID',revision:'当前修订',settings:'naturalMotion/spin 布尔值',commandId:'get 需要'}, 'render-material': { operation: 'start|get', bindingId: '工作台绑定', projectId: '工程 ID', revision: '当前修订', commandId: 'get 需要' }, inspect: { id: '工程 ID', layerIds: '可选目标 ID 数组' }, capabilities: { domain: domains.join('|'), category: '可选材质类别' }, materials: { operation: 'list|get|save|delete', id: '定义 ID', revision: '更新必填' }, status: {}, catalog: { tpl: '可选盒型 ID', box:'传 {} 或尺寸以查询真实面板' }, pattern: { w:'毫米', h:'毫米', paths:'见 capabilities(pattern)' }, list: {}, get: { id: '工程 ID' },
        create: { name: '名称', tpl: 'rte', box: {}, layers: [] },
        edit: { id: '工程 ID', revision: 'get 返回值', name: '可选', box: {}, updates: [{ id: 1, patch: { color: '#123456' } }], remove: [], layers: [], overwrite: true },
        bind: { sessionId: 'context 的标签页 ID', taskId: '当前 Codex 任务 ID', projectId: '准确工程 ID' }, context: { bindingId: '可选' }, prepare: { action: 'create|edit|copy|delete', bindingId: '现有工程必填', id: '工程 ID', revision: '当前修订' }, apply: { planId: '预检计划 ID', digest: '预检摘要' }, creative: { operation: 'start|get|resume|concept|approve|asset|compose', runId: '设计任务 ID' }, asset: { path: '本机图片绝对路径', requireAlpha: '可选布尔值，要求真实透明素材' } }, documentation: 'docs/agent/zh-CN.md' }, null, 2));
    return;
  }
  let input = {};
  if (file === '-') { let text = ''; for await (const chunk of process.stdin) text += chunk; input = JSON.parse(text); }
  else if (file) input = JSON.parse(await fs.readFile(file, 'utf8'));
  if (command === 'prepare') input = prepareInput.parse(input);
  const agent = await connectAgent();
  const result = command === 'prepare' ? await preparePlan(agent,input) : command === 'apply' ? await applyPlan(agent,input) : command === 'creative' ? await creativeOperation(agent,input) : await agent.run(command,input);
  console.log(JSON.stringify(result, null, 2));
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch(error => { console.log(JSON.stringify({ ok: false, error: error.message, ...(error.status ? { status: error.status } : {}) })); process.exitCode = 1; });
}
