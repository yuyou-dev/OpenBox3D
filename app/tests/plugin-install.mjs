// Optional CLI integration. Use a fresh temporary home, never the developer's
// own Codex profile. This file is intentionally outside the normal *.test.mjs run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { setTimeout as pause } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { installer, root } from '../scripts/plugin/companion.mjs';
import { sha, readJSON, version } from '../../plugins/openbox3d/runtime.mjs';

async function workbench(t,env,directory) {
  const child = spawn(process.execPath,[path.join(root,'app/server/index.mjs')],{
    cwd:root,env:{...env,OPENBOX3D_DATA_DIR:directory,OPENBOX3D_PORT:'0'},stdio:['ignore','ignore','pipe']
  });
  let errors = '';
  child.stderr.on('data',chunk => { errors += chunk; });
  t.after(async () => {
    if (child.exitCode !== null || child.signalCode) return;
    const done = once(child,'exit');
    child.kill('SIGTERM');
    await done;
  });
  const file = path.join(directory,'.service.json');
  for (let i=0;i<300 && child.exitCode===null;i++) {
    if (existsSync(file) && readFileSync(file,'utf8').trim().endsWith('}')) {
      const service = readJSON(file);
      assert.equal(service.pid,child.pid);
      assert.equal(service.version,version);
      return service;
    }
    await pause(50);
  }
  throw Error('Temporary workbench failed to start. ' + errors);
}

test('isolated Codex install, retry, library switch, rollback after a broken CLI, restore and removal', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'openbox3d-cli-'));
  const home = path.join(dir, 'test home'), host = path.join(dir, 'codex');
  const profile = path.join(home, '.openbox3d','agent-v2');
  const a = path.join(dir,'data A'), b = path.join(dir,'资料 B');
  for (const folder of [home,host]) mkdirSync(folder);
  const env = {PATH:process.env.PATH,TMPDIR:dir,HOME:home,CODEX_HOME:host,XDG_CACHE_HOME:path.join(dir,'cache'),OPENBOX3D_DATA_DIR:a};
  const run = async (bin, args, extra = {}) => (await promisify(execFile)(bin, args, {
    cwd:dir, env:{...env,...extra}, timeout:90_000
  })).stdout;
  const node = (script, args, extra) => run(process.execPath, [path.join(root,'app/scripts','openbox3d-'+script),...args], extra);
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
  const primary = await workbench(t,env,a), other = await workbench(t,env,b);
  assert.notEqual(primary.instanceId,other.instanceId);
  assert.notEqual(primary.origin,other.origin);
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const direct = {OPENBOX3D_PROFILE:path.join(dir,'direct')};
  await node('plugin.mjs',['configure'],direct);
  await assert.rejects(node('plugin.mjs',['install','--replace'],{...direct,OPENBOX3D_DATA_DIR:b}), /direct connection/);
  assert.equal(readJSON(path.join(direct.OPENBOX3D_PROFILE,'connection.json')).dataDirectory,a);
  await node('plugin.mjs',['uninstall'],direct);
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
  assert.equal(manager().createdBy,installer);
  assert.notEqual(manager().createdBy,'OpenBox3D');
  const cached = manager().current.cache;
  assert.ok(realpathSync(cached).startsWith(realpathSync(host) + path.sep));
  const cacheHash = () => sha(readFileSync(path.join(cached, 'start.mjs')));
  const first = cacheHash();
  const draft = JSON.parse(await node('smoke.mjs', ['--create'])).draft;
  assert.ok(draft.id && draft.plates.length === 2);
  assert.deepEqual(draft.plates,['foil','emboss-up']);
  assert.equal(draft.layers,8);
  const project = path.join(a,'projects',draft.id+'.json');
  const before = sha(readFileSync(project));
  assert.match(await plugin('install'), /No changes/);
  const diagnostic = JSON.parse(await plugin('check'));
  assert.equal(diagnostic.stdio,true);
  assert.equal(diagnostic.tools.length,20);
  assert.ok(diagnostic.tools.includes('box3d_exports'));
  assert.equal(diagnostic.pages.length,0);
  assert.match(diagnostic.next,/workbench/);
  assert.deepEqual(await otherPlugin(), otherState);
  rmSync(path.join(cached, 'start.mjs'));
  await assert.rejects(plugin('check'), /Unexpected companion contents/);
  await assert.rejects(plugin('install'), /--replace/);
  assert.match(await plugin('install', '--replace'), /"stdio": true/);
  assert.equal(cacheHash(), first);
  assert.equal(manager().previous,undefined);
  // Run the generated transport settings directly through the SDK. This checks
  // the command and stdio protocol, not an authenticated host conversation.
  let oldTask;
  for (const name of ['claude','cursor','generic']) {
    const settings = JSON.parse(await node('clients.mjs',[name]));
    const server = name === 'generic' ? settings : settings.mcpServers.openbox3d;
    const client = new Client({name:'openbox3d-client-test',version});
    await client.connect(new StdioClientTransport({...server,env:{...env,...server.env},cwd:dir,stderr:'pipe'}));
    const status = await client.callTool({name:'box3d_status',arguments:{}});
    assert.equal(status.structuredContent.instanceId,primary.instanceId);
    if (name === 'generic') {
      oldTask = client;
      t.after(() => client.close());
    } else await client.close();
  }
  const oldTaskBlocked = async () => {
    const result = await oldTask.callTool({name:'box3d_status',arguments:{}});
    assert.ok(result.isError);
    assert.match(result.content[0].text,/CONFIG/);
  };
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
  await oldTaskBlocked();
  const previous = manager().previous;
  assert.equal(previous.selection.dataDirectory,a);
  rmSync(path.join(manager().current.cache, 'start.mjs'));
  await assert.rejects(plugin('check'), /Unexpected companion contents/);
  assert.match(await plugin('install', '--replace'), /"stdio": true/);
  assert.deepEqual(manager().previous,previous);
  await assert.rejects(node('plugin.mjs',['restore'],{OPENBOX3D_DATA_DIR:a}), /selected checkout/);
  assert.equal(active(),b);
  assert.match(await plugin('restore'), /Restored/);
  env.OPENBOX3D_DATA_DIR = a;
  await oldTaskBlocked();
  assert.equal(active(), a);
  assert.equal(manager().createdBy,installer);
  assert.match(await plugin('check'), /"stdio": true/);
  for (const name of ['connection.previous.json','.openbox3d-profile.json']) {
    const record = path.join(profile,name);
    const original = existsSync(record) ? readFileSync(record) : null;
    const active = ['manager.json','connection.json'].map(name => path.join(profile,name));
    const evidence = active.map(file=>readFileSync(file));
    writeFileSync(record,'{');
    await assert.rejects(plugin('uninstall'),/JSON/);
    assert.deepEqual(active.map(file=>readFileSync(file)),evidence);
    if (original) writeFileSync(record,original);
    else rmSync(record);
    assert.match(await plugin('check'),/"stdio": true/);
  }
  // Simulate the user disabling only this plugin in the temporary test profile.
  const config = path.join(host, 'config.toml');
  const contents = readFileSync(config, 'utf8');
  const disabled = contents.replace(/(\[plugins\.["']openbox3d@openbox3d["']\]\s*enabled\s*=\s*)true/, '$1false');
  assert.notEqual(disabled, contents);
  writeFileSync(config, disabled);
  await assert.rejects(plugin('check'), /enabled state/);
  assert.match(await plugin('uninstall'), /retained/);
  assert.match(await plugin('uninstall'), /No changes/);
  assert.ok(!existsSync(cached));
  await oldTaskBlocked();
  assert.ok(!existsSync(profile));
  assert.equal(sha(readFileSync(project)), before);
  assert.deepEqual(JSON.parse(await codex('marketplace', 'list', '--json')).marketplaces.map(m => m.name), [name]);
  assert.equal(unaffected(), original);
  assert.deepEqual(await otherPlugin(), otherState);
  t.diagnostic('Codex CLI cache verified · ' + first + ' · original project retained · ' + before);
});
