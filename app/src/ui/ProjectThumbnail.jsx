import React, { useEffect, useRef, useState } from 'react';

export function ProjectThumbnail({ project: { meta: { id, name }, revision }, fallback }) {
  const host = useRef(null);
  const [result, setResult] = useState(null);
  useEffect(() => {
    let controller;
    const observer = new IntersectionObserver(([entry]) => {
      controller?.abort();
      if (!entry.isIntersecting) { setResult(null); return; }
      controller = new AbortController();
      const { signal } = controller;
      import('../projects/thumbnail.js')
        .then(({ projectThumbnail }) => projectThumbnail(id, revision, signal))
        .catch(() => null)
        .then(preview => { if (!signal.aborted) setResult({ id, revision, preview }); });
    }, { rootMargin: '80px' });
    observer.observe(host.current);
    return () => { observer.disconnect(); controller?.abort(); };
  }, [id, revision]);

  const preview = result?.id === id && result.revision === revision ? result.preview : undefined;
  return <div ref={host} className="project-front-preview" style={{ position: 'relative', display: 'grid', gridTemplate: '100% / 100%', alignItems: 'center', width: '100%', height: '100%' }}>
    {preview === undefined ? null : !preview ? fallback : <>
      <img src={preview.src} alt={`${name}的主面图稿`} decoding="async"
        onError={() => setResult({ id, revision, preview: null })}
        style={{ width: '100%', height: '100%', objectFit: 'contain', boxSizing: 'border-box', padding: preview.finishes.length ? '9px 18px 30px' : '11px 18px', filter: 'drop-shadow(0 2px 4px rgba(0,0,0,.16))' }} />
      {!!preview.finishes.length && <span title={preview.finishes.join('、')}
        style={{ position: 'absolute', bottom: 5, right: 8, padding: '2px 6px', borderRadius: 3, border: '1px solid var(--hairline)', background: 'var(--surface)', color: 'var(--ink)', fontSize: 12 }}>
        {preview.finishes.slice(0, 2).join(' · ')}{preview.finishes.length > 2 && ` +${preview.finishes.length - 2}`}
      </span>}
    </>}
  </div>;
}
