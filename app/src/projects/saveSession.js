// 一个打开会话拥有保存状态；旧会话响应不能修改新文档。
export function createSaveSession({ getState, keyOf, save, meta, onStatus, onSaved, persistDraft, clearDraft, resumeState }) {
  // 热更新会重建 effect。只接回原对象，切换工程或重新打开均使用新的保存基线。
  const resume = resumeState === getState();
  let active = true, savedKey = resume ? null : keyOf(getState()), currentKey = savedKey, timer, pending = 0, accepting = false;
  let tail = Promise.resolve(), draftToken, copying = false;
  const isCurrent = () => active && getState().projectId === meta.id;
  const dirty = () => currentKey !== savedKey;
  function markClean() {
    onStatus('已保存', '');
    if (draftToken != null) clearDraft(meta.id, draftToken);
    draftToken = undefined;
  }
  function changed() {
    if (accepting || !isCurrent()) return;
    const state = getState(), next = keyOf(state);
    if (next === currentKey) return;
    currentKey = next;
    clearTimeout(timer);
    // 写入尚未开始时，撤销回保存点只需撤掉定时器和本会话草稿。
    if (!dirty() && !pending && !copying) { markClean(); return; }
    onStatus('有修改', '');
    try { draftToken = persistDraft(state, meta); } catch (e) { onStatus('草稿保存失败', e.message); }
    if (!copying) timer = setTimeout(() => { commit(); }, 800);
  }
  function commit() {
    clearTimeout(timer);
    if (!isCurrent() || copying) return Promise.resolve(null);
    if (!dirty() && !pending) return Promise.resolve({ meta });
    const snapshot = getState(), key = keyOf(snapshot);
    pending++;
    onStatus('保存中…', '');
    const task = tail.then(async () => {
      if (!isCurrent() || copying) return null;
      // 排队期间，上一笔可能已保存相同快照，也可能刚把保存点改为别的版本。
      let doc = { meta };
      if (key !== savedKey) {
        doc = await save(snapshot, meta);
        if (!isCurrent()) return null;
        meta = doc.meta; savedKey = key;
        currentKey = keyOf(getState());
        onSaved(doc);
      }
      if (dirty()) { onStatus('有修改', ''); return null; }
      if (pending === 1) markClean();
      return doc;
    }).catch(e => { if (isCurrent()) onStatus('保存失败', e.message); return null; }).finally(() => { pending--; });
    tail = task;
    return task;
  }
  // 另存时继续接收编辑和持久化草稿。只有副本追上当前内容才切换身份。
  async function saveCopy(name, activate) {
    if (!isCurrent() || copying) return;
    clearTimeout(timer);
    copying = true;
    let target = { name };
    try {
      do {
        const snapshot = getState();
        onStatus('保存中…', '');
        const doc = await save(snapshot, target);
        if (!isCurrent()) return;
        if (keyOf(snapshot) === keyOf(getState())) {
          markClean();
          activate(doc);
          return;
        }
        target = doc.meta;
      } while (isCurrent());
    } catch (error) {
      if (isCurrent()) {
        onStatus('保存失败', error.message);
        throw error;
      }
    } finally { copying = false; }
  }
  const canSync = () => isCurrent() && !copying && !dirty() && pending === 0;
  function acceptRemote(doc, apply) {
    if (!canSync() || doc.meta.id !== meta.id) return false;
    accepting = true;
    try { apply(); meta = doc.meta; savedKey = currentKey = keyOf(getState()); }
    finally { accepting = false; }
    onSaved(doc); onStatus('已保存', '');
    return true;
  }
  function dispose() {
    const unsaved = isCurrent() && (dirty() || pending) ? getState() : undefined;
    active = false;
    clearTimeout(timer);
    return unsaved;
  }
  if (resume) changed();
  return { changed, commit, saveCopy, dirty, canSync, acceptRemote, dispose };
}
