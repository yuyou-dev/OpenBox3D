import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL('../../'+path, import.meta.url));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

test('portable print rules match the reviewed, self-contained release', () => {
  const bytes = read('docs/upstream.json');
  assert.equal(digest(bytes), '7dd50d18f3eb08e74f26836730a174e3c8719856d87cf48c870775f3f68014c0');
  const {files, contract} = JSON.parse(bytes);
  assert.equal(contract, 1);
  assert.deepEqual(files.map(f => f.path), ['finish.js', 'resolution.js'].map(name => 'app/src/interop/portable/'+name));
  for (const file of files) {
    assert.equal(file.license, 'Local candidate only');
    assert.deepEqual(file.dependencies, []);
    const source = read(file.path);
    assert.equal(digest(source), file.sha256);
    assert.doesNotMatch(source.toString(), /\b(import|require)\b|\bexport\b[^;]*\bfrom\s*["']/);
  }
});
