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
import { t, faceLabel } from '../../ui/language.js';
import { CreativePanel } from '../../creative/CreativePanel.jsx';
import { useCreativeRun } from '../../creative/useCreativeRun.js';
import { creativeReviewState } from '../../creative/reviewState.js';

const changes = {
  新增:'added', 移除:'removed', 文字:'text', 字号:'font size', 字体:'font', 字重:'font weight', 颜色:'color',
  工艺:'finish', 工艺参数:'finish settings', 关联:'link', 凹凸方向:'relief direction', 不透明度:'opacity',
  显隐:'visibility', 锁定:'lock', 位置:'position', 尺寸:'size', 角度:'rotation', 定位:'placement', 盒面:'face',
  图片:'image', 图案:'pattern', 排版:'layout', 裁剪:'crop', 图层名:'layer name', 其他属性:'other properties',
  结构尺寸:'box dimensions', 影棚:'studio', 材质:'material', 预览开关:'preview effects', 工程名称:'project name'
};
const changeField = field => Object.hasOwn(changes, field) ? changes[field] : field;
const face = title => title === '展开图' ? t(title, 'Dieline') : faceLabel(title);
const layerLabel = row => Number.isSafeInteger(row.id) ? layerNumber(row)
  : t(layerNumber(row), row.ordinal ? 'Layer ' + row.ordinal : 'Legacy layer');

// Translate only the structured receipt. Keep the stored summary and any user text intact.
export function changeLabel(summary) {
  if (!summary) return t(changeText(summary), 'Saved elsewhere');
  const rows = summary.rows.map(row => face(row.face) + ' ' + layerLabel(row) + ' · ' + row.fields.map(changeField).join(', '));
  if (summary.count > rows.length) rows.push(summary.count + ' layers total');
  return t(changeText(summary), [...rows, ...summary.other.map(changeField)].join(' · ') || 'Project updated');
}
function protectedLabel(item) {
  if (item === '原文字') return 'original text';
  if (item === '字体字重') return 'font and weight';
  const match = /^(图层|标志内容)(?: (#-?\d+)| 第(\d+)层| 旧版图层|共 (\d+) 层)$/.exec(item);
  if (!match) return item;
  const [,kind,id,ordinal,count] = match, logo = kind === '标志内容' ? 'logo ' : '';
  if (count) return count + ' ' + logo + 'layers';
  return logo + (id || ordinal ? 'layer ' + (id || ordinal) : 'legacy layer');
}
function feedbackLabel(message) {
  if (message === '已解除绑定。重新指定此工作台后可继续对话修改。') return t(message, 'Unbound. Bind this tab again to keep editing with Codex.');
  if (message === '此工程已移至回收站；当前画面保留，可返回项目列表。') return t(message, 'Project moved to Trash. You can still see this view or return to Projects.');
  if (message === '绑定已变化，请先核对当前任务') return t(message, 'The binding changed. Check the current task first.');
  if (message === '工作台已断开，请重新握手') return t(message, 'Workbench disconnected. Bind this tab again.');
  for (const [prefix, label] of [['工作台渲染失败：','Render failed. '], ['工作台回执失败：','Could not send the receipt. '], ['对话连接暂不可用：','Codex connection unavailable. ']]) {
    if (message.startsWith(prefix)) return t(message, label + message.slice(prefix.length));
  }
  return message;
}
function presentationText(session,revision,view) {
  if (!session || session.revision!==revision || session.view!==view) return t('等待当前视图更新','Waiting for this view to update');
  if (session.dirty || session.saving) return t('正在编辑本地稿','Local edits in progress');
  if (session.presentation==='background') return t('页面在后台，画面待核对','Tab in background. Check the preview when you return.');
  if (view!=='design' && !['three','material','review'].includes(view)) return t('请打开图稿或审稿查看','Open Artwork or Review to check the result');
  return ({
    ready:view==='design'?t('图稿已显示','Artwork visible'):t('三维画面已显示，当前细化完成','3D view ready'),
    visible:t('三维画面已显示，局部细节按视角更新','3D view visible. Details update as you rotate.'),
    refining:t('三维画面已显示，正在细化','Refining the 3D view'),
    incomplete:t('画面已显示，部分图片或字体未加载','Preview visible. Some images or fonts failed to load.')
  })[session.presentation] || t('等待画面显示','Waiting for the preview');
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
  const selection=current ? face(panelTitle(current.panelId))+' '+layerLabel({id:current.id,ordinal:s.layers.indexOf(current)+1})
    : s.picked ? face(panelTitle(s.picked.panelId))+t(' · 仅选面',' · Face only') : t('未选图层','No layer selected');
  const offline = health === 'offline', needsAttention = offline || !!creative.error || messageTone === 'error';
  const status = offline ? t('连接中断','Offline') : mismatch ? t('版本不符','Version mismatch') : unverified ? t('版本待核对','Check version')
    : binding ? t('已绑定','Bound') : lost ? t('绑定已失效','Binding expired') : health === 'connected' ? t('等待任务绑定','Not bound') : t('连接中','Connecting');
  const unread = !!review.token && seen !== review.token;
  const badge = needsAttention ? t('需处理','Check') : unread ? t('新方案','New') : review.pending ? t('待确认','Pending') : '';
  useEffect(() => { if (open) setSeen(review.token); }, [open, review.token]);
  return <>
    <button className="button codex-status" data-testid="agent-sync-status" aria-label={`Codex · ${status}${badge ? ` · ${badge}` : ''}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} title={`Codex · ${status}`}>
      <IconBrandOpenai size={16} /><span>Codex</span><span className="connection-state">{status}</span><span aria-hidden="true" className={`codex-status-dot${offline ? ' is-offline' : binding ? ' is-connected' : ''}`} />
      {badge && <span className="codex-status-badge">{badge}</span>}
    </button>
    {open && <Dialog title={t('Codex 工作台','Codex workbench')} wide onClose={() => setOpen(false)} footer={<button className="button" onClick={() => setOpen(false)}>{t('返回设计','Back to design')}</button>}>
      <div className="codex-panel-status"><span className={`codex-status-dot${offline ? ' is-offline' : binding ? ' is-connected' : ''}`} aria-hidden="true" /><strong>{status}</strong><span className="muted">{offline ? t('上次连接信息，当前绑定待核对','Last known details. Binding unconfirmed.') : binding ? t('绑定当前标签页','Bound to this tab') : t('在 Codex 中绑定此工作台后开始设计','Ask Codex to bind this tab to start designing.')}</span></div>
      <p>{offline?t('正在重试。请检查工作台服务，重启服务后请打开新地址并重新绑定。','Retrying. Check the workbench service. After a restart, open the new URL and bind again.'):binding
        ? t('服务在线 · 客户端 ','Service online · Client ')+(binding.clientVersion||t('版本未知','version unknown'))+(HOSTED_MODE?'':t(' · 伴侣 ',' · Companion ')+(binding.pluginVersion||t('版本未知','version unknown')))+(mismatch || unverified?t('。更新插件后新开 Codex 任务再绑定。','. Update the plugin, start a new Codex task and bind again.'):'')
        : (health==='connected'?t('服务在线','Service online'):t('服务检查中','Checking service'))+t(' · 未检测到插件握手，安装状态未知。请在启用 '+product.plugin+' 的 Codex 任务里绑定此页。更新后请新开任务。',' · No handshake yet. Installation unconfirmed. Enable '+product.plugin+' in Codex and ask it to bind this tab. Start a new task after updating.')}</p>
      {!projectId && <FirstBrief/>}
      {projectId && <section className="change-summary">
        <strong>{connection?.session?.projectName} · {revision?.slice(0,8)} · {selection}</strong>
        {result && !received && !result.deleted && (result.projectId!==projectId
          ? <p role="status">{t('已写入副本','Saved copy')} {result.revision?.slice(0,8)}{t('，原工程保持不变。','. The original is unchanged. ')}<a href={'?project='+encodeURIComponent(result.projectId)+'&view=design'} target="_blank" rel="noreferrer">{t('另开副本查看','Open copy in a new tab')}</a></p>
          : <p role="status">{t('已写入','Saved')} {result.revision?.slice(0,8)} · {connection.session.dirty?t('当前有本地修改，请先保存副本','Save a copy of your local edits first'):t('等待页面接收','Waiting for this tab to receive the changes')}</p>)}
        {recent && <><h3>{t('最近对话修改','Latest Codex changes')} · {recent.revision.slice(0,8)}{revision!==recent.revision?t('（历史）',' (older revision)'):''}</h3>
          <p>{changeLabel(recent.change)}</p>
          <p>{t('保护项','Protected')} · {t(recent.change.protectedItems.join('、')||'无额外指定', recent.change.protectedItems.map(protectedLabel).join(', ')||'None specified')}</p>
          <p role="status">{t('页面已接收','Changes received')} · {recent.revision===revision ? presentationText(connection?.session,revision,s.view) : t('已由新版本替代','A newer revision is in use')}</p>
          {recent.revision===revision && <div className="control-actions">{recent.change.rows.map(row=>{
            if (row.fields.includes('移除')) return null;
            const id=row.id ?? s.projectOriginal.design.layers[row.ordinal-1]?.id;
            if (!s.layers.some(l=>l.id===id)) return null;
            return <button key={layerNumber(row)} className="button" onClick={()=>{store.set({view:'design',sel:id});setOpen(false)}}>{t('查看','View')} {face(row.face)} {layerLabel(row)}</button>;
          })}</div>}
        </>}
        {store.histDepth()[0]>0 ? <button className="button" onClick={()=>{store.undo();setOpen(false)}}>{t('撤销上一步（含手动编辑）','Undo last edit (including manual edits)')}</button> : <p className="muted">{t('当前没有可撤销操作。刷新不保留撤销历史。','Nothing to undo. Reloading clears undo history.')}</p>}
      </section>}
      {message && <p role="status" className={needsAttention ? 'error' : 'muted'}>{feedbackLabel(message)}</p>}
      {projectId && <CreativePanel {...creative} />}
      <details className="codex-connection-details"><summary ref={connectionSummary}>{t('连接详情','Connection details')}</summary>
        <dl>
          <dt>{t('工作台','Session ID')}</dt><dd>{sessionId}</dd>
          {projectId && <><dt>{t('工程 ID','Project ID')}</dt><dd>{projectId}</dd><dt>{t('保存修订','Saved revision')}</dt><dd>{revision || t('尚未保存','Not saved yet')}</dd></>}
          {binding && <><dt>{t('任务','Task ID')}</dt><dd>{binding.taskId}</dd></>}
        </dl>
        {binding && <button className="button" disabled={releasing || offline} onClick={async () => { setReleasing(true); try { await release(); connectionSummary.current?.focus(); } finally { setReleasing(false); } }}>{releasing ? t('正在解除…','Unbinding…') : t('解除绑定','Unbind this tab')}</button>}
      </details>
    </Dialog>}
  </>;
}
