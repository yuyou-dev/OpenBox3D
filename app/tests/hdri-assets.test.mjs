import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { ENVIRONMENT_PRESETS } from '../src/render3d/presets.js';

test('环境预设引用的 HDR 文件大小和摘要与上游清单一致', () => {
  const { files } = JSON.parse(readFileSync(new URL('../../docs/upstream.json', import.meta.url), 'utf8'));
  for (const preset of ENVIRONMENT_PRESETS.filter(preset => preset.url)) {
    const file = 'public/' + preset.url.replace(/^\//, '');
    const bytes = readFileSync(new URL('../' + file, import.meta.url));
    const expected = files.find(entry => entry.path === 'app/' + file);
    assert.ok(expected, file);
    assert.equal(bytes.length, expected.bytes, file);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected.sha256, file);
  }
});
