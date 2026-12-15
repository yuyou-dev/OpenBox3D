import React, { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { IconBell, IconCheck, IconAlertCircle, IconLoader2, IconX } from '@tabler/icons-react';
import { Dialog } from '../ui/Dialog.jsx';
import { createNotifications, currentNotifications } from './notifications.js';

const Context = createContext(null);
const ICONS = { success: IconCheck, error: IconAlertCircle, progress: IconLoader2 };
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
    <div className="notification-content"><strong>{item.title}</strong>{item.message && <p>{item.message}</p>}
      {!!item.actions.length && <div className="notification-actions">{item.actions.map(action => action.href
        ? <a key={action.label} className="button quiet" href={action.href} download={action.download}>{action.label}</a>
        : <button key={action.label} className="button quiet" disabled={busy} onClick={() => run(action)}>{action.label}</button>)}</div>}
      {!compact && <time className="muted">{new Date(item.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}{item.tone === 'error' ? ' · 待处理' : ''}</time>}
    </div>
    {compact && <button className="icon-button" aria-label="收起提示" onClick={() => notifications.dismiss(item.key)}><IconX size={15} /></button>}
  </article>;
}
export function NotificationButton() {
  const notifications = useNotifications(), state = useNotificationState(), items = currentNotifications(state);
  const attention = items.filter(item => item.tone === 'error').length;
  const unread = items.filter(item => !item.read).length;
  return <button className="button quiet notification-trigger" data-attention={attention > 0} aria-label={`通知${attention ? ` · ${attention} 项待处理` : unread ? ` · ${unread} 条未读` : ''}`} aria-haspopup="dialog" aria-expanded={state.open} onClick={() => notifications.setOpen(true)}>
    <IconBell size={16} /><span>通知</span>{!!(attention || unread) && <span className="notification-count">{attention || unread}</span>}
  </button>;
}
function NotificationHost() {
  const notifications = useNotifications(), state = useNotificationState(), items = currentNotifications(state);
  const toast = items.find(item => item.toastUntil > 0);
  const deadline = Math.min(...items.filter(item => item.toastUntil > 0).map(item => item.toastUntil));
  useEffect(() => {
    if (!Number.isFinite(deadline)) return;
    const timer = setTimeout(() => notifications.expire(), Math.max(0, deadline - Date.now()));
    return () => clearTimeout(timer);
  }, [deadline, notifications]);
  return <>
    <div className="notification-live" aria-live="polite" aria-atomic="true">{toast?.title} {toast?.message}</div>
    {!state.open && toast && <aside className="notification-toast" aria-label="操作通知"
      onMouseEnter={() => notifications.hold(toast.key, true)} onMouseLeave={event => { if (!event.currentTarget.contains(document.activeElement)) notifications.hold(toast.key, false); }}
      onFocus={() => notifications.hold(toast.key, true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget) && !event.currentTarget.matches(':hover')) notifications.hold(toast.key, false); }}><NotificationItem key={toast.key} item={toast} compact />
      <button className="notification-details button quiet" onClick={() => notifications.setOpen(true)}>查看通知{items.length > 1 ? `（${items.length}）` : ''}</button>
    </aside>}
    {state.open && <Dialog title="通知" onClose={() => notifications.setOpen(false)} footer={<><button className="button quiet" onClick={() => notifications.clearHistory()}>清除已完成记录</button><button className="button" onClick={() => notifications.setOpen(false)}>返回设计</button></>}>
      <p className="muted">{state.scope ? '当前工程' : '项目列表'}的操作记录 · 仅保留在本次页面会话</p>
      {items.length ? <div className="notification-list">{items.map(item => <NotificationItem key={item.key} item={item} />)}</div> : <p className="notification-empty">暂无通知</p>}
    </Dialog>}
  </>;
}
export function NotificationsProvider({ children }) {
  const [notifications] = useState(createNotifications);
  return <Context.Provider value={notifications}>{children}<NotificationHost /></Context.Provider>;
}
