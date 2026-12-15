// React 壳在引擎开始初始化前先绘制加载状态。
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BoxEngine } from './engine.js';
import { PreviewLoading } from '../ui/PreviewLoading.jsx';
export function BoxCanvas(props) {
  const ref = useRef(null), engRef = useRef(null), latest = useRef(props);
  const [status, setStatus] = useState('loading'), [error, setError] = useState('');
  const [refining,setRefining]=useState(null);
  latest.current = props;
  const {previewSlot} = props;
  useLayoutEffect(() => {
    let cancelled = false, frame, failed = false;
    const callbacks = { onPreviewReady: () => { if (!cancelled) setStatus('ready'); }, onPreviewError: e => { if (!cancelled) { failed=true; setError(e.message); setStatus('error'); } },onPreviewRefining:value=>{if(!cancelled)setRefining(value);} };
    const attach = cached => {
      if (cancelled) return;
      const mount = cached?.el || document.createElement('div');
      mount.style.cssText='position:absolute;inset:0';
      ref.current.appendChild(mount);
      const next = {...latest.current,...callbacks};
      const eng = engRef.current = cached || new BoxEngine(mount, next);
      if (next.engineRef) next.engineRef.current = eng;
      if (cached) cached.resumePreview(next);
    };
    const cached = previewSlot?.take();
    if (cached) attach(cached);
    else frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => attach()); });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      const eng = engRef.current;
      if (eng && previewSlot && !failed) previewSlot.keep(eng);
      else eng?.dispose();
      engRef.current = null;
      if (latest.current.engineRef) latest.current.engineRef.current = null;
    };
  }, [previewSlot]);
  useEffect(() => { if (engRef.current) { const { onPreviewReady, onPreviewError,onPreviewRefining } = engRef.current.props; engRef.current.update({ ...props, onPreviewReady, onPreviewError,onPreviewRefining }); } });
  return <><div ref={ref} aria-busy={status === 'loading'} style={{ position: 'absolute', inset: 0, overflow: 'hidden', visibility: status === 'ready' ? 'visible' : 'hidden' }} />{status !== 'ready' && <PreviewLoading error={error} />}
    {status==='ready'&&refining&&refining.status!=='ready'&&<div role="status" style={{position:'absolute',right:12,bottom:56,padding:'7px 10px',background:'var(--surface)',color:'var(--ink)',borderRadius:8,fontSize:12,maxWidth:320}}>{refining.status==='loading'?'正在细化击凸表面…':`精细预览未完成：${refining.message}`}</div>}</>;
}
