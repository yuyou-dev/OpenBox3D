// 全局操作反馈的唯一展示策略；业务状态仍由保存、同步等领域模块拥有。
export const NOTIFICATION_KINDS = {
  'export.running': { title: '正在保存交付文件', tone: 'progress', duration: 0 },
  'export.saved': { title: '交付文件已保存', tone: 'success', duration: 6000 },
  'export.backup': { title: '备份未写入交付记录', tone: 'error', duration: 10000 },
  'export.partial': { title: '部分文件未生成', tone: 'error', duration: 8000 },
  'export.failed': { title: '交付文件保存失败', tone: 'error', duration: 8000 },
  'save.failed': { title: '工程保存需要处理', tone: 'error', duration: 8000 },
  'sync.conflict': { title: '工程版本冲突', tone: 'error', duration: 8000, priority: 1 },
  'sync.applied': { title: '页面已接收修改', tone: 'success', duration: 6000 },
  'project.failed': { title: '项目操作未完成', tone: 'error', duration: 8000 },
  'action.failed': { title: '操作未完成', tone: 'error', duration: 8000 },
};
export const SAVE_STATUS_TONES = { '保存失败': 'error', '草稿保存失败': 'error' };
const keyOf = (scope, id) => `${scope || 'home'}:${id}`;
export function createNotifications({ now = Date.now } = {}) {
  let state = { scope: null, items: [], open: false };
  const listeners = new Set();
  const update = next => { state = next; listeners.forEach(fn => fn()); };
  return {
    subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    getSnapshot: () => state,
    setScope(scope) {
      if (state.scope === scope) return;
      update({ ...state, scope, open: false, items: state.items.map(item => ({ ...item, toastUntil: 0 })) });
    },
    publish({ id, scope = state.scope, kind, message = '', actions = [] }) {
      const policy = NOTIFICATION_KINDS[kind];
      if (!policy) throw Error(`未知通知类型：${kind}`);
      const key = keyOf(scope, id), previous = state.items.find(item => item.key === key);
      // 同一保存问题升级为版本冲突后，后续普通保存失败不能降级覆盖恢复建议。
      if ((previous?.priority || 0) > (policy.priority || 0)) return key;
      const repeated = previous?.kind === kind && previous.message === message;
      const visible = scope === state.scope && !state.open;
      const item = { key, scope, id, kind, message, actions, ...policy, createdAt: repeated ? previous.createdAt : now(),
        read: repeated ? previous.read : state.open && scope === state.scope,
        toastUntil: repeated ? previous.toastUntil : visible ? (policy.duration ? now() + policy.duration : Infinity) : 0 };
      // 只裁剪普通历史；未处理的错误和进行中的操作不能静默丢弃。
      let history = 0;
      update({ ...state, items: [item, ...state.items.filter(entry => entry.key !== key)].filter(entry =>
        entry.tone === 'error' || entry.tone === 'progress' || ++history <= 30) });
      return key;
    },
    resolve(id, scope = state.scope) { update({ ...state, items: state.items.filter(item => item.key !== keyOf(scope, id)) }); },
    dismiss(key) { update({ ...state, items: state.items.map(item => item.key === key ? { ...item, toastUntil: 0, read: true } : item) }); },
    hold(key, held) { update({ ...state, items: state.items.map(item => item.key === key && item.toastUntil > 0
      ? { ...item, toastUntil: held || !item.duration ? Infinity : now() + item.duration } : item) }); },
    expire() { const time = now(); update({ ...state, items: state.items.map(item => item.toastUntil <= time ? { ...item, toastUntil: 0 } : item) }); },
    setOpen(open) { update({ ...state, open, items: state.items.map(item => open && item.scope === state.scope ? { ...item, read: true, toastUntil: 0 } : item) }); },
    clearHistory() { update({ ...state, items: state.items.filter(item => item.scope !== state.scope || item.tone === 'error' || item.tone === 'progress') }); },
  };
}
export const currentNotifications = state => state.items.filter(item => item.scope === state.scope);
