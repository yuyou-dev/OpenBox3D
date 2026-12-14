// Optional CLI integration. Use a fresh temporary home, never the developer's
// own Codex profile. This file is intentionally outside the normal *.test.mjs run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { startService } from '../server/service.mjs';
import { root, sha, readJSON } from '../server/config.mjs';

test('isolated Codex install, retry, library switch, rollback after a broken CLI, restore and removal', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'openbox3d-cli-'));
  const home = path.join(dir, 'test home'), host = path.join(dir, 'codex');
  const profile = path.join(home, '.openbox3d');
  const dist = path.join(dir, 'dist'), a = path.join(dir, 'data A'), b = path.join(dir, '资料 B');
  for (const folder of [home, host, dist]) mkdirSync(folder);
  writeFileSync(path.join(dist, 'index.html'), 'Test');
  const env = {PATH:process.env.PATH, TMPDIR:dir, HOME:home, CODEX_HOME:host, OPENBOX3D_DATA_DIR:a};
  const run = async (bin, args, extra = {}) => (await promisify(execFile)(bin, args, {
    cwd:dir, env:{...env,...extra}, timeout:60_000
  })).stdout;
  const node = (script, args, extra) => run(process.execPath, [path.join(root, 'app/server', script),...args], extra);
  const plugin = (...args) => node('plugin.mjs', args);
  const codex = (...args) => run('codex', ['plugin',...args]);
  const unrelated = path.join(dir, 'unrelated');
  const name = 'untouched-local';
  mkdirSync(path.join(unrelated, '.agents/plugins'), {recursive:true});
  mkdirSync(path.join(unrelated, 'plugins/example/skills/hello'), {recursive:true});
  writeFileSync(path.join(unrelated, '.agents/plugins/marketplace.json'), JSON.stringify({name, plugins:[
    {name:'example', source:{source:'local',path:'./plugins/example'}, policy:{installation:'AVAILABLE', authentication:'ON_USE'}, category:'Productivity'}
  ]}));
  writeFileSync(path.join(unrelated,'plugins/example/plugin.json'), JSON.stringify({
    $schema:'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',name:'example',version:'1.0.0'
  }));
  writeFileSync(path.join(unrelated,'plugins/example/skills/hello/SKILL.md'), '---\nname: hello\ndescription: A local greeting.\n---\nSay hello.\n');
  const primary = await startService({directory:a, dist, port:0}), other = await startService({directory:b, dist, port:0});
  t.after(() => {
    primary.close();
    other.close();
    rmSync(dir, {recursive:true, force:true});
  });
  await codex('marketplace', 'add', unrelated);
  const control = JSON.parse(await codex('add', 'example@' + name, '--json'));
  const unaffected = () => sha(readFileSync(path.join(control.installedPath, 'plugin.json')));
  const original = unaffected();
  const otherPlugin = async () => JSON.parse(await codex('list', '-m', name, '--json')).installed.find(p => p.pluginId === 'example@' + name);
  const otherState = await otherPlugin();
  assert.ok(otherState.enabled);
  assert.match(await plugin('preflight'), /codex-cli/);
  assert.match(await plugin('install'), /"stdio": true/);
  const manager = () => readJSON(path.join(profile, 'manager.json'));
  const active = () => readJSON(path.join(profile, 'connection.json')).dataDirectory;
  assert.equal(active(), a);
  const cached = manager().current.cache;
  assert.ok(realpathSync(cached).startsWith(realpathSync(host) + path.sep));
  const cacheHash = () => sha(readFileSync(path.join(cached, 'start.mjs')));
  const first = cacheHash();
  const draft = JSON.parse(await node('smoke.mjs', ['--create'])).draft;
  assert.ok(draft.id && draft.plates.length === 2);
  const project = path.join(a, 'projects', draft.id + '.json');
  const before = sha(readFileSync(project));
  assert.match(await plugin('install'), /No changes/);
  assert.match(await plugin('check'), /"stdio": true/);
  assert.deepEqual(await otherPlugin(), otherState);
  rmSync(path.join(cached, 'start.mjs'));
  await assert.rejects(plugin('check'), /Unexpected companion contents/);
  await assert.rejects(plugin('install'), /--replace/);
  assert.match(await plugin('install', '--replace'), /"stdio": true/);
  assert.equal(cacheHash(), first);
  env.OPENBOX3D_DATA_DIR = b;
  await assert.rejects(plugin('install'), /different checkout or library/);
  await assert.rejects(plugin('check'), /Select this workspace/);
  await assert.rejects(node('smoke.mjs',['--create']));
  assert.equal(active(), a);

  // Simulate a single host-side failure after removing the previous registration.
  // The wrapper is available to this child process only and delegates all other calls.
  const shim = path.join(dir, 'bin');
  mkdirSync(shim);
  writeFileSync(path.join(shim, 'package.json'), '{"type":"commonjs"}');
  const fail = path.join(shim, 'fail-once');
  writeFileSync(fail, 'once');
  writeFileSync(path.join(shim, 'codex'), [
    '#!/usr/bin/env node',
    "const fs = require('node:fs');",
    "const args = process.argv.slice(2);",
    "const file = " + JSON.stringify(fail) + ";",
    "if (args[1] === 'add' && fs.existsSync(file)) { fs.unlinkSync(file); process.exit(29); }",
    "process.env.PATH = " + JSON.stringify(env.PATH) + ";",
    "process.exit(require('node:child_process').spawnSync('codex', args, {stdio:'inherit'}).status);"
  ].join('\n'), {mode:0o700});
  await assert.rejects(node('plugin.mjs', ['install','--replace'], {PATH:shim + path.delimiter + env.PATH}), /Codex plugin add failed/);
  assert.ok(!existsSync(fail));
  assert.equal(active(), a);
  assert.equal(first, cacheHash());
  assert.deepEqual(await otherPlugin(), otherState);
  assert.match(await node('plugin.mjs',['check'], {OPENBOX3D_DATA_DIR:a}), /"stdio": true/);
  assert.match(await plugin('install', '--replace'), /"stdio": true/);
  assert.equal(active(), b);
  assert.match(await plugin('restore'), /Restored/);
  env.OPENBOX3D_DATA_DIR = a;
  assert.equal(active(), a);
  assert.match(await plugin('check'), /"stdio": true/);
  // Simulate the user disabling only this plugin in the temporary test profile.
  const config = path.join(host, 'config.toml');
  const contents = readFileSync(config, 'utf8');
  const disabled = contents.replace(/(\[plugins\.["']openbox3d@openbox3d-local["']\]\s*enabled\s*=\s*)true/, '$1false');
  assert.notEqual(disabled, contents);
  writeFileSync(config, disabled);
  await assert.rejects(plugin('check'), /enabled state/);
  assert.match(await plugin('uninstall'), /retained/);
  assert.match(await plugin('uninstall'), /No changes/);
  assert.ok(!existsSync(cached));
  assert.ok(!existsSync(profile));
  assert.equal(sha(readFileSync(project)), before);
  assert.deepEqual(JSON.parse(await codex('marketplace', 'list', '--json')).marketplaces.map(m => m.name), [name]);
  assert.equal(unaffected(), original);
  assert.deepEqual(await otherPlugin(), otherState);
  t.diagnostic('Codex CLI cache verified · ' + first + ' · original project retained · ' + before);
});
