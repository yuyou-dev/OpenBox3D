import { useEffect, useState } from 'react';
import { workspaceRequest } from '../agent/workspace/client.js';

export function useCreativeRun(projectId) {
  const [result, setResult] = useState({ projectId, run: null, error: '', loading: !!projectId });
  useEffect(() => {
    if (!projectId) return;
    let active = true, timer;
    async function poll() {
      try {
        const { runs } = await workspaceRequest('/api/creative/runs?projectId=' + encodeURIComponent(projectId));
        if (active) setResult({ projectId, run: runs[0] || null, error: '', loading: false });
      } catch (error) {
        if (active) setResult(previous => ({ projectId, run: previous.projectId === projectId ? previous.run : null, error: error.message, loading: false }));
      } finally { if (active) timer = setTimeout(poll, 3000); }
    }
    poll();
    return () => { active = false; clearTimeout(timer); };
  }, [projectId]);
  return result.projectId === projectId ? result : { run: null, error: '', loading: !!projectId };
}
