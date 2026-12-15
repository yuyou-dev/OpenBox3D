import React, { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { IconBell, IconCheck, IconAlertCircle, IconLoader2, IconX } from '@tabler/icons-react';
import { Dialog } from '../ui/Dialog.jsx';
import { t, useLanguage } from '../ui/language.js';
import { createNotifications, currentNotifications } from './notifications.js';

const Context = createContext(null);
const ICONS = { success: IconCheck, error: IconAlertCircle, progress: IconLoader2 };
const titles = {
  'export.running':'Saving files', 'export.saved':'Files saved', 'export.backup':'Backup not in export history',
  'export.partial':'Some files could not be generated', 'export.failed':'Could not save files',
  'save.failed':'Project save needs attention', 'sync.conflict':'Project version conflict', 'sync.applied':'Changes received',
  'project.failed':'Project operation failed', 'action.failed':'Action failed'
};
const actions = {
  知道了:'Got it', 保存副本:'Save a copy', 下载当前工程:'Download current project', 重试保存:'Retry save',
  查看差异:'View changes', 下载文件:'Download file', '整批下载 ZIP':'Download ZIP', 下载已有文件:'Download available files'
};
const recovery = {
  'schema: 需要 box3d-project v1/v2':'Choose a .boxproj file exported from the workbench (v1 or v2).',
  'box.tpl: 未知盒型。当前版本无法打开此结构，请保留原文件，回到创建它的版本继续编辑。':'Keep the original and open it in the version that created this box type.',
  '工程不存在。':'Project not found. Check Projects and Trash.',
  '工程已更新或删除。当前修改已保留，请下载、保存副本或重新打开。':'The project changed or was deleted. Save a copy or download your edits before reopening.',
  '加载期间当前工程有修改，已取消切换。请先保存工程或下载备份。':'Save your edits or download a backup before switching projects.',
  '工程文件读写失败。':'Check access to the project folder and try again.',
  '浏览器存储不可用，请下载便携工程。':'Browser storage is unavailable. Download a portable project.',
  '浏览器空间不足，未保存。请下载便携工程。':'Browser storage is full. Download your project before closing this tab.',
  '浏览器存储读写失败，请先下载便携工程。':'Cannot access browser storage. Download a portable project first.',
  '浏览器项目库等待升级。请先保存并关闭其他旧版标签页，再重试。':'Save and close older tabs, then retry the library upgrade.',
  'Live 需要随工程携带图片。请在原工作台下载便携工程。':'Download a portable project with embedded images from the original workbench.',
  '工程修订已变化，未写入该文件，请核对最新版本':'The project changed. Check the latest revision before exporting again.',
  '文件大小不符，请重新导出。':'File size mismatch. Export again.'
};
const titleOf = item => t(item.title, titles[item.kind] || item.title);
const actionLabel = label => Object.hasOwn(actions, label) ? t(label, actions[label]) : label;
function messageOf({kind, message, tone}) {
  // File names and project names are user data. Keep unknown messages and error details intact.
  if (kind === 'sync.applied' && message === '已接收外部保存版本') return t(message, 'Loaded a revision saved elsewhere.');
  if (kind === 'sync.conflict' && message === '工程已有外部修改，当前编辑已保留。请保存副本或下载当前工程。') return t(message, 'This project changed elsewhere. Save a copy or download your current edits.');
  if (tone !== 'error' || !message) return message;
  const backup = ' 已发起下载。请在下载列表中确认文件完整，当前项目仍需另行保存。';
  if (kind === 'export.backup' && message.endsWith(backup)) return t(message, message.slice(0, -backup.length) + ' · Check the file in Downloads. Save the project separately.');
  let hint = Object.hasOwn(recovery, message) && recovery[message];
  if (message.startsWith('图层 #') && message.endsWith(' 的图片缺失或无法读取。原文件已保留，请在原工作台替换图片后重新下载便携工程。')) {
    hint = 'Replace missing images in the original workbench, then download a new portable project.';
  } else if (kind === 'action.failed' && /^(图层|关联工艺层) #.+ 已锁定，请先解锁再修改$/.test(message)) {
    hint = 'Unlock the layer before editing.';
  } else if (kind === 'project.failed' && !hint && /^(JSON Parse error:|JSON\.parse:|Unexpected (token|end of JSON)|.* in JSON at position |(?:meta\.\w+|box(?:\.\w+)?|design\.layers[^:]*|finishLink): )/.test(message)) {
    return t('无法读取工程。请保留原件，重新选择 .boxproj 文件或从备份恢复。','Keep the original. Choose another .boxproj file or restore a backup.') + ' ' + message;
  }
  return hint ? t(message, hint + ' ' + message) : message;
}
export const useNotifications = () => useContext(Context);
function useNotificationState() {
  const notifications = useNotifications();
  return useSyncExternalStore(notifications.subscribe, notifications.getSnapshot);
}
function NotificationItem({ item, compact = false }) {
  const notifications = useNotifications(), Icon = ICONS[item.tone];
  const [busy, setBusy] = useState(false);
  const run = async action => {
    setBusy(true);
    try { await action.run(); }
    catch (error) { notifications.publish({ id: item.id, scope: item.scope, kind: 'action.failed', message: error.message, actions: item.actions }); }
    finally { setBusy(false); }
  };
  return <article className="notification-item" data-tone={item.tone}>
    <Icon className="notification-icon" size={17} aria-hidden="true" />
    <div className="notification-content"><strong>{titleOf(item)}</strong>{item.message && <p>{messageOf(item)}</p>}
      {!!item.actions.length && <div className="notification-actions">{item.actions.map(action => action.href
        ? <a key={action.label} className="button quiet" href={action.href} download={action.download}>{actionLabel(action.label)}</a>
        : <button key={action.label} className="button quiet" disabled={busy} onClick={() => run(action)}>{actionLabel(action.label)}</button>)}</div>}
      {!compact && <time className="muted">{new Date(item.createdAt).toLocaleTimeString(t('zh-CN','en-US'), { hour: '2-digit', minute: '2-digit' })}{item.tone === 'error' ? t(' · 待处理',' · Needs attention') : ''}</time>}
    </div>
    {compact && <button className="icon-button" aria-label={t('收起提示','Dismiss notification')} onClick={() => notifications.dismiss(item.key)}><IconX size={15} /></button>}
  </article>;
}
export function NotificationButton() {
  const notifications = useNotifications(), state = useNotificationState(), items = currentNotifications(state);
  const attention = items.filter(item => item.tone === 'error').length;
  const unread = items.filter(item => !item.read).length;
  const title = t('通知','Notifications');
  return <button className="button quiet notification-trigger" data-attention={attention > 0} aria-label={title + (attention ? t(` · ${attention} 项待处理`,` · ${attention} pending`) : unread ? t(` · ${unread} 条未读`,` · ${unread} unread`) : '')} aria-haspopup="dialog" aria-expanded={state.open} onClick={() => notifications.setOpen(true)}>
    <IconBell size={16} /><span>{title}</span>{!!(attention || unread) && <span className="notification-count">{attention || unread}</span>}
  </button>;
}
function NotificationHost() {
  useLanguage();
  const notifications = useNotifications(), state = useNotificationState(), items = currentNotifications(state);
  const toast = items.find(item => item.toastUntil > 0);
  const deadline = Math.min(...items.filter(item => item.toastUntil > 0).map(item => item.toastUntil));
  useEffect(() => {
    if (!Number.isFinite(deadline)) return;
    const timer = setTimeout(() => notifications.expire(), Math.max(0, deadline - Date.now()));
    return () => clearTimeout(timer);
  }, [deadline, notifications]);
  return <>
    <div className="notification-live" aria-live="polite" aria-atomic="true">{toast && titleOf(toast)} {toast && messageOf(toast)}</div>
    {!state.open && toast && <aside className="notification-toast" aria-label={t('操作通知','Activity notification')}
      onMouseEnter={() => notifications.hold(toast.key, true)} onMouseLeave={event => { if (!event.currentTarget.contains(document.activeElement)) notifications.hold(toast.key, false); }}
      onFocus={() => notifications.hold(toast.key, true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget) && !event.currentTarget.matches(':hover')) notifications.hold(toast.key, false); }}><NotificationItem key={toast.key} item={toast} compact />
      <button className="notification-details button quiet" onClick={() => notifications.setOpen(true)}>{t('查看通知','View notifications')}{items.length > 1 ? t(`（${items.length}）`,` (${items.length})`) : ''}</button>
    </aside>}
    {state.open && <Dialog title={t('通知','Notifications')} onClose={() => notifications.setOpen(false)} footer={<><button className="button quiet" onClick={() => notifications.clearHistory()}>{t('清除已完成记录','Clear completed')}</button><button className="button" onClick={() => notifications.setOpen(false)}>{t('返回设计','Back to design')}</button></>}>
      <p className="muted">{state.scope ? t('当前工程','Current project') : t('项目列表','Project list')}{t('的操作记录 · 仅保留在本次页面会话',' activity · This session only')}</p>
      {items.length ? <div className="notification-list">{items.map(item => <NotificationItem key={item.key} item={item} />)}</div> : <p className="notification-empty">{t('暂无通知','No notifications')}</p>}
    </Dialog>}
  </>;
}
export function NotificationsProvider({ children }) {
  const [notifications] = useState(createNotifications);
  return <Context.Provider value={notifications}>{children}<NotificationHost /></Context.Provider>;
}
