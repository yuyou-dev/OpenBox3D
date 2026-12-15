import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { communityImage } from './scripts/community.mjs';
import { staticExamples } from './scripts/site.mjs';

// Local immutable build artifacts only. Never compress user data or API responses.
const compressClient = {
  name: 'box3d-local-gzip',
  apply: 'build',
  writeBundle({ dir }, bundle) {
    for (const entry of Object.values(bundle)) {
      if (!/\.(js|css)$/.test(entry.fileName)) continue;
      const source = entry.type === 'chunk' ? entry.code : entry.source;
      if (source.length > 8192) writeFileSync(join(dir, entry.fileName + '.gz'), gzipSync(source));
    }
  }
};

export default defineConfig({
  plugins: [react(), communityImage(), staticExamples(), compressClient],
  // Temporary regression checkouts may contain HTML and their own dependencies.
  // Scan only the product entry so they cannot inject a second Three.js runtime.
  optimizeDeps: { entries: ['index.html'] },
  build: { outDir: '../dist/local', emptyOutDir: true, target:'esnext' },
  server: { host: '127.0.0.1', watch: { ignored: ['**/dist/**', '**/tmp/**', '**/data/**', '**/.tmp/**'] } },
});
