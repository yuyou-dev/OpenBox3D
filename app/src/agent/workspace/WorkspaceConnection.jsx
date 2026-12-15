import {product} from '../../config/product.js';
import {HOSTED_MODE} from '../../config/runtime.js';
import {FirstBrief} from './FirstBrief.jsx';
import {changeText, panelTitle, layerNumber} from './change.js';
import {store, useStore} from '../../state/store.js';
import {savedRevisionOf} from '../../projects/projects.js';
import { AGENT_VERSION } from '../version.js';
import React, { useEffect, useRef, useState } from 'react';
import { IconBrandOpenai } from '@tabler/icons-react';
import { Dialog } from '../../ui/Dialog.jsx';
import { CreativePanel } from '../../creative/CreativePanel.jsx';
import { useCreativeRun } from '../../creative/useCreativeRun.js';
import { creativeReviewState } from '../../creative/reviewState.js';

function presentationText(session,revision,view) {
  if (!session || session.revision!==revision || session.view!==view) return '等待当前视图更新';
  if (session.dirty || session.saving) return '正在编辑本地稿';
  if (session.presentation==='background') return '页面在后台，画面待核对';
  if (view!=='design' && !['three','material','review'].includes(view)) return '请打开图稿或审稿查看';
  return ({
    ready:view==='design'?'图稿已显示':'三维画面已显示，当前细化完成',
    visible:'三维画面已显示，局部细节按视角更新',
    refining:'三维画面已显示，正在细化',
    incomplete:'画面已显示，部分图片或字体未加载'
  })[session.presentation] || '等待画面显示';
}

export function WorkspaceConnection({ workspace: { message, messageTone, connection, sessionId, release, health, recent, lost, openRequest }, projectId }) {
  const [open, setOpen] = useState(false), [seen, setSeen] = useState(null), [releasing, setReleasing] = useState(false);
  const connectionSummary = useRef(null);
  const creative = useCreativeRun(projectId), review = creativeReviewState(creative.run);
  const s=useStore(), current=s.layers.find(l=>l.id===s.sel);
  const binding = connection?.binding;
  const result = binding?.projectId===projectId && binding?.lastResult;
  const revision=projectId && savedRevisionOf(projectId);
  const versions=binding && (HOSTED_MODE ? [binding.clientVersion] : [binding.clientVersion,binding.pluginVersion]);
  const mismatch=versions?.some(version=>version && version!==AGENT_VERSION);
  const unverified=versions?.some(version=>!version);
  const received=result && result.planId===recent?.planId;
  const requestSeen=useRef(openRequest);
  useEffect(()=>{
    if (openRequest!==requestSeen.current) setOpen(true);
    requestSeen.current=openRequest;
  },[openRequest]);
  const selection=current ? panelTitle(current.panelId)+' '+layerNumber({id:current.id,ordinal:s.layers.indexOf(current)+1})
    : s.picked ? panelTitle(s.picked.panelId)+' · 仅选面' : '未选图层';
  const offline = health === 'offline', needsAttention = offline || !!creative.error || messageTone === 'error';
  const status = offline ? '连接中断' : mismatch ? '版本不符' : unverified ? '版本待核对' : binding ? '已绑定' : lost ? '绑定已失效' : health === 'connected' ? '等待任务绑定' : '连接中';
  const unread = !!review.token && seen !== review.token;
  const badge = needsAttention ? '需处理' : unread ? '新方案' : review.pending ? '待确认' : '';
  useEffect(() => { if (open) setSeen(review.token); }, [open, review.token]);
  return <>
    <button className="button codex-status" data-testid="agent-sync-status" aria-label={`Codex · ${status}${badge ? ` · ${badge}` : ''}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} title={`Codex · ${status}`}>
      <IconBrandOpenai size={16} /><span>Codex</span><span className="connection-state">{status}</span><span aria-hidden="true" className={`codex-status-dot${offline ? ' is-offline' : binding ? ' is-connected' : ''}`} />
      {badge && <span className="codex-status-badge">{badge}</span>}
    </button>
    {open && <Dialog title="Codex 工作台" wide onClose={() => setOpen(false)} footer={<button className="button" onClick={() => setOpen(false)}>返回设计</button>}>
      <div className="codex-panel-status"><span className={`codex-status-dot${offline ? ' is-offline' : binding ? ' is-connected' : ''}`} aria-hidden="true" /><strong>{status}</strong><span className="muted">{offline ? '上次连接信息，当前绑定待核对' : binding ? '绑定当前标签页' : '在 Codex 中绑定此工作台后开始设计'}</span></div>
      <p>{offline?'正在重试。请检查工作台服务，重启服务后请打开新地址并重新绑定。':binding
        ? '服务在线 · 客户端 '+(binding.clientVersion||'版本未知')+(HOSTED_MODE?'':' · 伴侣 '+(binding.pluginVersion||'版本未知'))+(mismatch || unverified?'。更新插件后新开 Codex 任务再绑定。':'')
        : '服务'+(health==='connected'?'在线':'检查中')+' · 未检测到插件握手，安装状态未知。请在启用 '+(product.plugin)+' 的 Codex 任务里绑定此页。更新后请新开任务。'}</p>
      {!projectId && <FirstBrief/>}
      {projectId && <section className="change-summary">
        <strong>{connection?.session?.projectName} · {revision?.slice(0,8)} · {selection}</strong>
        {result && !received && !result.deleted && (result.projectId!==projectId
          ? <p role="status">已写入副本 {result.revision?.slice(0,8)}，原工程保持不变。<a href={'?project='+encodeURIComponent(result.projectId)+'&view=design'} target="_blank" rel="noreferrer">另开副本查看</a></p>
          : <p role="status">已写入 {result.revision?.slice(0,8)} · {connection.session.dirty?'当前有本地修改，请先保存副本':'等待页面接收'}</p>)}
        {recent && <><h3>最近对话修改 · {recent.revision.slice(0,8)}{revision!==recent.revision?'（历史）':''}</h3>
          <p>{changeText(recent.change)}</p>
          <p>保护项 · {recent.change.protectedItems.join('、')||'无额外指定'}</p>
          <p role="status">页面已接收 · {recent.revision===revision ? presentationText(connection?.session,revision,s.view) : '已由新版本替代'}</p>
          {recent.revision===revision && <div className="control-actions">{recent.change.rows.map(row=>{
            if (row.fields.includes('移除')) return null;
            const id=row.id ?? s.projectOriginal.design.layers[row.ordinal-1]?.id;
            if (!s.layers.some(l=>l.id===id)) return null;
            return <button key={layerNumber(row)} className="button" onClick={()=>{store.set({view:'design',sel:id});setOpen(false)}}>查看 {row.face} {layerNumber(row)}</button>;
          })}</div>}
        </>}
        {store.histDepth()[0]>0 ? <button className="button" onClick={()=>{store.undo();setOpen(false)}}>撤销上一步（含手动编辑）</button> : <p className="muted">当前没有可撤销操作。刷新不保留撤销历史。</p>}
      </section>}
      {message && <p role="status" className={needsAttention ? 'error' : 'muted'}>{message}</p>}
      {projectId && <CreativePanel {...creative} />}
      <details className="codex-connection-details"><summary ref={connectionSummary}>连接详情</summary>
        <dl>
          <dt>工作台</dt><dd>{sessionId}</dd>
          {projectId && <><dt>工程 ID</dt><dd>{projectId}</dd><dt>保存修订</dt><dd>{revision || '尚未保存'}</dd></>}
          {binding && <><dt>任务</dt><dd>{binding.taskId}</dd></>}
        </dl>
        {binding && <button className="button" disabled={releasing || offline} onClick={async () => { setReleasing(true); try { await release(); connectionSummary.current?.focus(); } finally { setReleasing(false); } }}>{releasing ? '正在解除…' : '解除绑定'}</button>}
      </details>
    </Dialog>}
  </>;
}
