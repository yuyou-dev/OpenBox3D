import {HOSTED_MODE} from '../config/runtime.js';
import { previewSettings } from '../render3d/cardObservation.js';
import { useCallback, useEffect, useState, useRef } from 'react';
import { sameEditableContent, projectStateOf, savedRevisionOf, acceptProjectRevision } from '../projects/projects.js';
import { syncRemoteProject } from './browserSync.js';
import { remoteEditorState } from '../state/store.js';
import { rememberAppliedRevision, workspaceHeartbeat } from './workspace/receipt.js';
import { workspaceRequest as request, postWorkspace } from './workspace/client.js';

export function useAgentWorkspace({ enabled, page, projectId, projectName, store, saveSession, onConflict, onSynced }) {
  const [feedback, setFeedback] = useState({ message: '', tone: 'muted' }), [connection, setConnection] = useState(null);
  const setMessage = (message, tone = 'muted') => setFeedback({ message, tone });
  const [health, setHealth] = useState('connecting');
  const sessionId = useRef(crypto.randomUUID()).current;
  const [lost, setLost] = useState(false), [recent, setRecent] = useState(null);
  const [openRequest, requestDetails] = useState(0);
  const frame = useRef(null), wake = useRef(null), released = useRef(null);
  // Receipt and presentation are separate. A pending frame cannot acknowledge
  // another document, a newer edit, or a view the user already left.
  const present = useCallback((layers,view,phase)=>{
    const prior = frame.current;
    if (prior?.layers===layers && prior.view===view && prior.phase===phase) return;
    const next=frame.current={layers,view,phase};
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const state=store.get();
      if (frame.current!==next || state.layers!==layers || state.view!==view) return;
      next.presented=true;
      wake.current?.();
    }));
  },[store]);
  const lastApplied = useRef(null), executing = useRef(new Set());
  useEffect(() => {
    if (!enabled) return;
    let active = true, timer, bound = null, busy = false, nextPoll = false;
    const storageKey = 'box3d.recent-change';
    let events, recorded;
    function watch() {
      if (HOSTED_MODE || !projectId || page!=='workspace' || !window.EventSource || !active) return;
      if (document.hidden) { events?.close(); events=null; return; }
      if (events) return;
      const source=events=new EventSource('/api/agent/events?sessionId='+sessionId);
      events.onmessage=poll;
      // Fall back to the periodic heartbeat. Retry after it succeeds.
      events.onerror=()=>{ source.close(); if(events===source)events=null; };
    }
    const display = response => {
      const result = response.binding?.lastResult;
      if (bound && !response.binding) setLost(released.current!==bound);
      bound = response.binding?.bindingId;
      if (bound) {
        setLost(false);
        if (released.current && bound!==released.current) { released.current=null; setMessage(''); }
      }
      setConnection(response);
      if (!result?.change || result.projectId!==projectId || result.deleted) return;
      if (response.session.lastAppliedPlanId!==result.planId || ![response.session.revision, response.session.lastAppliedRevision].includes(result.revision)) return;
      if (recorded===result.planId) return;
      recorded=result.planId;
      const record = {projectId, planId:result.planId, revision:result.revision, change:result.change};
      setRecent(old=>old?.planId===record.planId?old:record);
      // A launcher replaying an older plan can still send raw string layer IDs.
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(record,(key,value)=>
          key==='id' && !Number.isSafeInteger(value) ? undefined : value));
      } catch { /* Session-only fallback. */ }
    };
    setLost(false);
    setRecent(null);
    try {
      const stored=JSON.parse(sessionStorage.getItem(storageKey));
      if (projectId && stored?.projectId===projectId && stored.planId===store.get().projectOriginal?.meta?.agentPlanId) setRecent(stored);
    } catch { /* The page remains usable with storage disabled. */ }
    setMessage('');
    setConnection(null);
    setHealth('connecting');
    async function heartbeat(session) {
      if (!active || saveSession.current !== session) throw Error('工作台会话已变化');
      const state = store.get(), receipt = lastApplied.current?.projectId === projectId ? lastApplied.current : null;
      const visible=frame.current;
      const presentation=document.hidden ? 'background'
        : visible?.presented && visible.layers===state.layers && visible.view===state.view ? visible.phase : 'pending';
      const dirty = !!session && (session.dirty() || session.editing());
      const context = workspaceHeartbeat({
        sessionId, projectName, presentation, lastAppliedPlanId: receipt?.planId || state.projectOriginal?.meta.agentPlanId, lastAppliedRevision:receipt?.revision, saving: session ? !session.canSync() && !dirty : false, projectId: page === 'workspace' ? projectId : null,
        revision: savedRevisionOf(projectId), selectedLayerId: state.sel,
        selection:page==='workspace' && ['three','material','review'].includes(state.view) ? state.picked : null,
        view: page === 'workspace' ? state.view : 'home', dirty, focused: document.hasFocus()
      });
      const response = await request('/api/agent/sessions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(context) });
      if (!active || saveSession.current !== session) throw Error('工作台会话已变化');
      return response;
    }
    async function poll() {
      if (!active) return;
      if (busy) { nextPoll=true; return; }
      busy=true;
      clearTimeout(timer);
      try {
        const session = saveSession.current;
        const response = await heartbeat(session);
        if (!active) return;
        display(response);
        watch();
        setHealth('connected');
        for (const command of response.commands || []) {
          if (executing.current.has(command.commandId)) continue;
          executing.current.add(command.commandId);
          (async () => {
            try {
              if (command.kind === 'preview-settings') {
                if (!active || saveSession.current !== session || !session?.canSync() || projectId !== command.projectId || savedRevisionOf(projectId) !== command.revision) throw Error('工作台工程或修订已变化');
                store.set(previewSettings(command.settings));
              } else {
                const execute = command.kind === 'material-inspection' ? (await import('../materials/renderInspection.js')).executeMaterialInspection : (await import('../creative/references.js')).executeReferenceCommand;
                await execute(command, () => active && saveSession.current === session && session?.canSync() && savedRevisionOf(projectId) === command.revision, () => heartbeat(session));
              }
              await postWorkspace('/api/agent/ack', { commandId: command.commandId, sessionId, status: 'done' });
            } catch (error) {
              await postWorkspace('/api/agent/ack', { commandId: command.commandId, sessionId, status: 'failed', error: error.message });
              if (active) setMessage('工作台渲染失败：' + error.message, 'error');
            } finally { executing.current.delete(command.commandId); }
          })().catch(error => { if (active) setMessage('工作台回执失败：' + error.message, 'error'); });
        }
        setFeedback(previous => previous.source === 'connection' ? { message: '', tone: 'muted' } : previous);
        if (response.binding?.lastResult?.deleted) {
          setMessage('此工程已移至回收站；当前画面保留，可返回项目列表。', 'error');
        } else if (page === 'workspace' && projectId && session) {
          const status = await syncRemoteProject({ id: projectId, session,
            isCurrent: () => active && saveSession.current === session,
            read: id => request('/api/projects/' + encodeURIComponent(id)),
            decode: doc => projectStateOf(doc, store.get().view), revisionOf: savedRevisionOf,
            accept: (result, loaded) => {
              if (!active || saveSession.current !== session) return;
              const current = store.get();
              if (sameEditableContent(current, loaded)) {
                store.set({ projectOriginal: result.project, projectThumbnail: loaded.projectThumbnail });
              } else {
                const next=remoteEditorState(current,loaded);
                const planId=result.project.meta.agentPlanId;
                if(planId && planId!==current.projectOriginal?.meta?.agentPlanId) store.acceptAgent(next);
                else store.reset(next);
              }
              acceptProjectRevision(projectId, result.revision);
              lastApplied.current = rememberAppliedRevision(lastApplied.current, { projectId, planId:result.project.meta.agentPlanId, revision:result.revision });
            },
            conflict: () => { if (active) onConflict('工程已有外部修改，当前编辑已保留。请保存副本或下载当前工程。'); }
          });
          if (active && status === 'synced') {
            const applied=response.binding?.lastResult;
            setMessage('');
            onSynced?.(applied?.revision===savedRevisionOf(projectId) ? applied : null, ()=>requestDetails(n=>n+1));
            display(await heartbeat(session));
          }
        }
      } catch (error) { if (active) { setHealth('offline'); setFeedback({ message: `对话连接暂不可用：${error.message}`, tone: 'error', source: 'connection' }); } }
      finally {
        busy=false;
        if (active) timer = setTimeout(poll, nextPoll ? 0 : 2000);
        nextPoll=false;
      }
    }
    // Report local edits and selection promptly, without issuing overlapping reads.
    const fingerprint = () => {
      const {sel,view,picked}=store.get();
      return JSON.stringify([saveSession.current?.dirty(),sel,view,picked]);
    };
    let previous = fingerprint();
    const unsubscribe = store.subscribe(() => {
      const {layers,view} = store.get();
      if (frame.current && (frame.current.layers!==layers || frame.current.view!==view)) frame.current=null;
      const key = fingerprint();
      if (key === previous) return;
      previous = key;
      clearTimeout(timer);
      timer = setTimeout(poll, 30);
    });
    wake.current=()=>{ if (bound && saveSession.current?.canSync()) poll(); };
    function leave() {
      events?.close();events=null;
      navigator.sendBeacon('/api/agent/release', JSON.stringify({sessionId}));
    }
    document.addEventListener('visibilitychange',watch);
    window.addEventListener('pagehide',leave);
    poll();
    return () => {
      active=false;
      wake.current=frame.current=null;
      clearTimeout(timer);
      events?.close();
      unsubscribe();
      document.removeEventListener('visibilitychange',watch);
      window.removeEventListener('pagehide',leave);
    };
  }, [enabled, page, projectId, projectName, store, saveSession]);
  async function release() {
    const bindingId=connection.binding.bindingId;
    try {
      await postWorkspace('/api/agent/release', { sessionId, bindingId });
      released.current=bindingId;
      setLost(false);
      setConnection(old=>old?.binding?.bindingId===bindingId ? {...old,binding:null} : old);
      setMessage('已解除绑定。重新指定此工作台后可继续对话修改。');
    } catch(error) { setMessage(error.message, 'error'); }
  }
  return { present, recent:recent?.projectId===projectId?recent:null, lost, openRequest, message: feedback.message, messageTone: feedback.tone, connection, sessionId, health, release };
}
