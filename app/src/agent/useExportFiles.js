import { saveExportFile } from '../export/batch.js';
import { useEffect } from 'react';
import { setOutputSink } from '../export/download.js';
import { useNotifications } from '../status/Notifications.jsx';

export function useExportFiles(enabled, projectId) {
  const notifications = useNotifications();
  useEffect(() => {
    if (!enabled) return;
    setOutputSink(async (blob, name) => {
      const id = `export:${crypto.randomUUID()}`, scope = projectId || null;
      notifications.publish({ id, scope, kind: 'export.running', message: name });
      try {
        const artifact = await saveExportFile(blob, name, projectId ? { projectId } : {});
        notifications.publish({ id, scope, kind: 'export.saved', message: artifact.name,
          actions: [{ label: '下载文件', href: artifact.url, download: artifact.name }] });
        const a = document.createElement('a'); a.href = artifact.url;
        a.download = name; a.click();
        return artifact;
      } catch (error) {
        notifications.publish({ id, scope, kind: 'export.failed', message: `${name}：${error.message}`,
          actions: [{ label: '知道了', run: () => notifications.resolve(id, scope) }] });
        return null;
      }
    });
    return () => setOutputSink(null);
  }, [enabled, projectId, notifications]);
}
