import {persistLiveDraft, readLiveDraft, clearLiveDraft} from '../live/drafts.js';

const live = import.meta.env?.MODE === 'pages';
export const storageScope = 'openbox3d:v2:' + (import.meta.env?.BASE_URL || '/') + ':';

export const browserLibrary = live ? {
  persistDraft: persistLiveDraft,
  readDraft: readLiveDraft,
  clearDraft: clearLiveDraft,
  download: async file => (await import('../live/library.js')).downloadLiveExport(file)
} : null;

export function libraryRequest(input, options) {
  if (!live) return fetch(input, options);
  return import('../live/library.js').then(({liveRequest}) => liveRequest(input, options));
}
