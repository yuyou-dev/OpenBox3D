import {projectLinks} from './agent/project-links.mjs';
import {changeSummary} from '../src/agent/workspace/change.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { inspectProject } from '../src/agent/design.js';

const digest = plan => createHash('sha256').update(JSON.stringify({ action:plan.action, creative:plan.creative, source:plan.source, change:plan.change, bindingId:plan.bindingId, project:plan.project })).digest('hex');
const fileOf = (directory, id) => {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('无效设计计划 ID');
  return path.join(directory, 'agent', 'plans', `${id}.json`);
};

export async function preparePlan(agent, { action, ...input }) {
  if (!['create', 'edit', 'copy', 'delete'].includes(action)) throw Error('action 必须为 create、edit、copy 或 delete');
  if (action === 'create' && input.id) throw Error('新建不接受已有工程 id；修改当前工程请用 edit');
  if (action === 'create' && (input.updates?.length || input.remove?.length || input.unlinkFinishLayerIds?.length || Object.keys(input.preserve || {}).length)) {
    throw Error('新建请用 layers 定义完整图稿。修改、移除、解除关联或保护已有图层请用 edit 或 copy');
  }
  if (action === 'delete' && Object.keys(input).some(key => !['bindingId','id','revision'].includes(key))) {
    throw Error('删除图层请用 edit/remove。delete 仅接受 bindingId、id、revision，将整个工程移入回收站');
  }
  if (action !== 'create') await agent.run('check', { bindingId: input.bindingId, id: input.id, revision: input.revision });
  if (action === 'edit' && input.overwrite === false) throw Error('edit 始终修改当前工程，另存请使用 action:copy');
  if (input.materials) input.materials = await Promise.all(input.materials.map(async operation => {
    if (!operation.presetId) return operation;
    const { material } = await agent.run('materials', { operation: 'get', id: operation.presetId, revision: operation.presetRevision, provider: operation.presetProvider, digest: operation.presetDigest });
    const { presetId, presetRevision, presetProvider, presetDigest, ...rest } = operation;
    return { ...rest, definition: material };
  }));
  const before = action === 'create' ? null : (await agent.run('get', { id: input.id })).project;
  const overwrite = action === 'edit';
  const preview = action === 'delete' ? await agent.run('get', { id: input.id }) : await agent.run(action, { ...input, overwrite, dryRun: true });
  if (action === 'delete' && preview.revision !== input.revision) throw Error('工程修订已变化，请重新读取');
  if (action === 'edit' && !input.creative && JSON.stringify(before) === JSON.stringify(preview.project))
    throw Error('本次修改与当前工程相同，无需生成计划或保存新修订。');
  const planId = randomUUID();
  const plan = { schema: 'box3d-agent-plan', version: 2, action, creative:!!input.creative, bindingId: input.bindingId, planId, createdAt: new Date().toISOString(),
    source: action !== 'create' ? { id: input.id, revision: input.revision, overwrite } : null,
    project: preview.project };
  if (action !== 'delete') plan.project.meta.agentPlanId = planId;
  if (input.creative) plan.project.meta.creativeDesign = input.creative;
  const diff = designDiff(before, action === 'delete' ? null : plan.project);
  plan.change = changeSummary(diff, before, plan.project, input.preserve);
  plan.digest = digest(plan);
  const file = fileOf(agent.planDirectory || agent.directory, planId);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(plan, null, 2), { flag: 'wx' });
  return { ok: true, planId, digest: plan.digest, source: plan.source,
    summary: { name: plan.project.meta.name, tpl: plan.project.box.tpl, layerCount: plan.project.design.layers.length,
      ...diff, change:plan.change, materials: input.materials || [], box: input.box || {}, mode: action === 'delete' ? 'delete-to-trash' : plan.source?.overwrite ? 'edit-current' : action === 'create' ? 'new-project' : 'copy' },
    ...inspectProject(plan.project), applied: false };
}

export async function readPlan(agent, { planId, digest: expectedDigest }) {
  const plan = JSON.parse(await fs.readFile(fileOf(agent.planDirectory || agent.directory, planId), 'utf8'));
  if (plan.version !== 2) throw Error('旧版本计划已失效，请用新版操作语义重新预检');
  if (plan.digest !== expectedDigest || digest(plan) !== expectedDigest) throw Error('计划内容不匹配，请重新预检');
  return plan;
}

export async function applyPlan(agent, {planId,digest}) {
  const plan=await readPlan(agent,{planId,digest});
  async function deliver(receipt) {
    if (!receipt.deleted) Object.assign(receipt, projectLinks(agent.origin, receipt.projectId));
    if (plan.change) receipt.change = plan.change;
    if (plan.bindingId) await agent.request('/api/agent/applied', { method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({bindingId:plan.bindingId,result:receipt}) }).catch(error => { receipt.workspaceNoticeError=error.message; });
    return receipt;
  }
  // 相同计划只写一次；覆盖后再被人工修改，也不能将旧计划重新覆盖回去。
  const receiptFile = fileOf(agent.planDirectory || agent.directory, planId).replace(/\.json$/, '.applied.json');
  try { return await deliver({ ...JSON.parse(await fs.readFile(receiptFile, 'utf8')), alreadyApplied: true }); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  let existing;
  try { existing = await agent.read(plan.project.meta.id); } catch (error) { if (error.status !== 404) throw error; }
  if (plan.action !== 'delete' && existing?.project.meta.agentPlanId === planId) return deliver({ ok:true,planId,projectId:plan.project.meta.id,revision:existing.revision,bindingId:plan.bindingId,alreadyApplied: true,appliedAt:existing.project.meta.updatedAt });
  if (plan.action === 'delete' && !existing) {
    const trash = await agent.request('/api/projects/trash');
    const entry = trash.projects.find(p => p.meta.id === plan.source.id && p.revision === plan.source.revision);
    if (entry) return deliver({ ok: true, planId, projectId: plan.source.id, trashId: entry.trashId, alreadyApplied: true, deleted: true,appliedAt:plan.createdAt });
  }
  if (plan.source) {
    await agent.run('check', { bindingId: plan.bindingId, id: plan.source.id, revision: plan.source.revision });
    const source = await agent.read(plan.source.id);
    if (source.revision !== plan.source.revision) throw Object.assign(Error('源工程已变化，计划未应用；重新读取并预检'), { status: 409 });
  }
  if (plan.project.meta.creativeDesign && plan.source) {
    const {runId,conceptId}=plan.project.meta.creativeDesign;
    // Only composition plans carry this marker; ordinary later edits retain the design provenance.
    if (plan.creative) {
      const {run}=await agent.request('/api/creative/runs/'+encodeURIComponent(runId));
      if (run.approvedConceptId!==conceptId) throw Error('整体概念已改变，请重新预检素材');
    }
  }
  let result;
  try { result = plan.action === 'delete' ? await agent.run('delete', plan.source) : await agent.save(plan.project, plan.source?.overwrite ? plan.source.revision : undefined); }
  catch (error) {
    // 两个 MCP 连接同时应用同一个计划：正式工程 API 的身份/修订保证只写一次。
    if (![409, 428].includes(error.status)) throw error;
    const current = await agent.read(plan.project.meta.id);
    if (current.project.meta.agentPlanId !== planId) throw error;
    result = current;
  }
  const receipt = { ok: true, planId, projectId: plan.project.meta.id, revision: result.revision, bindingId: plan.bindingId, deleted: plan.action === 'delete', trashId: result.trashId,
    openUrl: result.openUrl, appliedAt: new Date().toISOString(), alreadyApplied: false };
  const temporary = `${receiptFile}.${randomUUID()}.tmp`;
  try { await fs.writeFile(temporary, JSON.stringify(receipt)); await fs.rename(temporary, receiptFile); }
  finally { await fs.rm(temporary, { force: true }); }
  return deliver(receipt);
}

export function designDiff(before, after) {
  const oldLayers = before?.design.layers || [], newLayers = after?.design.layers || [];
  const old = new Map(oldLayers.map(l => [l.id,l])), next = new Map(newLayers.map(l => [l.id,l]));
  const changed = (a,b) => JSON.stringify(a) !== JSON.stringify(b);
  const changedKeys=(a={},b={})=>[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>changed(a[k],b[k]));
  const actualAddedLayerIds = newLayers.filter(l => !old.has(l.id)).map(l => l.id);
  return { addedLayers: actualAddedLayerIds.length, actualAddedLayerIds,
    removedLayers: oldLayers.filter(l => !next.has(l.id)).map(l => l.id),
    updatedLayers: newLayers.filter(l => old.has(l.id) && changed(old.get(l.id), l)).map(l => l.id),
    ...(before && after && {
      boxChanges:changedKeys(before.box,after.box),sceneChanges:changedKeys(before.scene,after.scene),
      appearanceChanges:changedKeys(before.appearance,after.appearance),
      layerChanges:newLayers.filter(l=>old.has(l.id) && changed(old.get(l.id),l)).map(l=>({id:l.id,fields:changedKeys(old.get(l.id),l)}))
    }),
    processChanges: [...new Set([...old.keys(), ...next.keys()])].flatMap(id => {
      const from = old.get(id)?.finish || 'none', to = next.get(id)?.finish || 'none';
      return from === to ? [] : [{ id, from, to }];
    }),
    materialChanges: newLayers.filter(l => changed(old.get(l.id)?.finishMaterial,l.finishMaterial)).map(l => ({ id:l.id, parameters:l.finishMaterial?.parameters || null })),
    previewEffects: changed(before?.appearance?.fx,after?.appearance?.fx) ? { before:before?.appearance?.fx || null, after:after?.appearance?.fx || null } : null
  };
}
