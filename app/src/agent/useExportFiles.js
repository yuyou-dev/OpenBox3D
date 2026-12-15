import {browserLibrary} from '../config/storage.js';
import { saveExportFile } from '../export/batch.js';
import { useEffect } from 'react';
import { browserDownload, setOutputSink } from '../export/download.js';
import { useNotifications } from '../status/Notifications.jsx';

export function useExportFiles(enabled, projectId) {
  const notifications = useNotifications();
  useEffect(() => {
    if (!enabled) return;
    setOutputSink(async (blob, name) => {
      const id = `export:${crypto.randomUUID()}`, scope = projectId || null;
      notifications.publish({ id, scope, kind: 'export.running', message: name });
      let artifact;
      try {
        artifact = await saveExportFile(blob, name, projectId ? { projectId } : {});
        const action = browserLibrary ? { run: () => browserLibrary.download(artifact) }
          : { href: artifact.url, download: artifact.name };
        notifications.publish({ id, scope, kind: 'export.saved', message: artifact.name,
          actions: [{ label: '下载文件', ...action }] });
        if (browserLibrary) browserDownload(blob, name);
        else {
          const a = document.createElement('a'); a.href = artifact.url;
          a.download = name; a.click();
        }
        return artifact;
      } catch (error) {
        // A portable backup is the user's escape route when IndexedDB is full.
        if (browserLibrary && !artifact && name.endsWith('.boxproj')) {
          browserDownload(blob, name);
          notifications.publish({ id, scope, kind: 'export.backup',
            message: name + ' 已发起下载。请在下载列表中确认文件完整，当前项目仍需另行保存。' });
          return null;
        }
        if (artifact) {
          notifications.publish({ id, scope, kind: 'action.failed', message: name + ' 已存入交付记录，请从记录中再次下载。' });
          return artifact;
        }
        notifications.publish({ id, scope, kind: 'export.failed', message: `${name}：${error.message}`,
          actions: [{ label: '知道了', run: () => notifications.resolve(id, scope) }] });
        return null;
      }
    });
    return () => setOutputSink(null);
  }, [enabled, projectId, notifications]);
}
