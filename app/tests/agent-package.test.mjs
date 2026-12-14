import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileInventory, sourceIdentity, sourcePlugin } from '../server/companion.mjs';
import { readJSON, root, version } from '../server/config.mjs';
import { startService } from '../server/service.mjs';
import { toolInventory } from '../server/mcp.mjs';

const run = (entry, args = [], env = {}) => execFileSync(process.execPath, [path.join(root,'app/server',entry), ...args], {
  encoding:'utf8', env:{PATH:process.env.PATH, ...env}, stdio:['ignore','pipe','pipe']
});

test('repository catalog, portable package, legacy overlay, review cases and generated tool reference agree', () => {
  const identity = sourceIdentity(root);
  assert.equal(identity.version,version);
  assert.match(identity.digest,/^[0-9a-f]{64}$/);
  assert.equal(fileInventory(sourcePlugin).length,10);
  const read = file => readFileSync(path.join(sourcePlugin,file));
  const manifest = JSON.parse(read('plugin.json'));
  const {review, interface:ui} = manifest.extensions['com.openai'];
  assert.equal(manifest.license, readJSON(path.join(root,'package.json')).license);
  assert.equal(ui.displayName,'OpenBox3D');
  const icon = read(ui.logo);
  assert.equal(icon.subarray(1,4).toString(),'PNG');
  assert.deepEqual([icon.readUInt32BE(16),icon.readUInt32BE(20)],[512,512]);
  assert.ok(ui.defaultPrompt.length && ui.defaultPrompt.length <= 3);
  const names = new Set(toolInventory().map(t => t.name));
  assert.equal(review.test_cases.positive.length,5);
  assert.equal(review.test_cases.negative.length,3);
  for (const item of review.test_cases.positive) {
    assert.ok(item.prompt && item.expected_behavior && item.description);
    assert.ok(item.tools_triggered.split(', ').every(name => names.has(name)));
  }
  for (const item of review.test_cases.negative) assert.ok(item.prompt && item.description);
  for (const name of ['workspace','composition','finishes']) {
    const text = read('skills/' + name + '/SKILL.md').toString();
    assert.ok(text.startsWith('---\nname: ' + name + '\ndescription: "'));
    for (const [tool] of text.matchAll(/box3d_[a-z]+/g)) assert.ok(names.has(tool),tool);
  }
  const reference = readFileSync(path.join(root, 'docs/agent/tools.md'),'utf8');
  assert.equal(run('tools.mjs'), reference);
});

test('generated Claude, Cursor and generic settings launch a real SDK transport against the selected library', async t => {
  const scope = mkdtempSync(path.join(tmpdir(), 'openbox3d-stdio-'));
  const profile = path.join(scope,'local profile'), dist = path.join(scope,'dist');
  const directory = path.join(scope,'data A'), other = path.join(scope,'data B');
  mkdirSync(dist);
  writeFileSync(path.join(dist,'index.html'),'Test');
  const app = await startService({directory, dist, port:0});
  t.after(() => {
    app.close();
    rmSync(scope, {recursive:true, force:true});
  });
  const env = {HOME:scope, CODEX_HOME:path.join(scope,'codex'), OPENBOX3D_PROFILE:profile, OPENBOX3D_DATA_DIR:directory};
  const plugin = (...args) => run('plugin.mjs', args, env);
  const connection = () => readJSON(path.join(profile,'connection.json'));
  assert.match(plugin('configure'), /Workspace selected/);
  assert.match(plugin('configure'), /already selected/);
  for (const name of ['claude','cursor','generic']) {
    const config = JSON.parse(run('clients.mjs', [name], env));
    const server = name === 'generic' ? config : config.mcpServers.openbox3d;
    assert.equal(server.command,process.execPath);
    assert.deepEqual(server.args,[path.join(sourcePlugin,'start.mjs')]);
    assert.deepEqual(server.env,{OPENBOX3D_PROFILE:profile});
    const client = new Client({name:'openbox3d-transport-test', version});
    const transport = new StdioClientTransport({...server,cwd:scope,stderr:'pipe'});
    try {
      await client.connect(transport,{timeout:12000});
      const result = await client.callTool({name:'box3d_status',arguments:{}});
      assert.equal(result.structuredContent.instanceId,app.status.instanceId);
      assert.equal(result.structuredContent.version,version);
      assert.equal(result.structuredContent.client.pluginVersion,version);
    } finally { await client.close(); }
  }
  env.OPENBOX3D_DATA_DIR = other;
  assert.throws(() => plugin('configure'), /different checkout or library/);
  plugin('configure','--replace');
  assert.equal(connection().dataDirectory,other);
  plugin('restore');
  assert.equal(connection().dataDirectory,directory);
  assert.throws(() => plugin('uninstall'), /selection changed/);
  env.OPENBOX3D_DATA_DIR = directory;
  plugin('uninstall');
  assert.ok(!existsSync(profile));
  assert.ok(!existsSync(env.CODEX_HOME));
  assert.ok(!existsSync(other));
});

test('configuration refuses foreign JSON values and preserves pre-existing directories',t=>{
  const scope=mkdtempSync(path.join(tmpdir(),'openbox3d-collision-'));
  t.after(()=>rmSync(scope,{recursive:true,force:true}));
  const profile=path.join(scope,'profile'),sources=path.join(profile,'sources');
  mkdirSync(sources,{recursive:true});
  const env={HOME:scope,CODEX_HOME:path.join(scope,'codex'),OPENBOX3D_PROFILE:profile,OPENBOX3D_DATA_DIR:path.join(scope,'data')};
  const plugin=(...args)=>run('plugin.mjs',args,env);
  for(const name of ['connection.json','manager.json']){
    const file=path.join(profile,name);
    for(const value of ['null','false','""','0','{}']){
      writeFileSync(file,value);
      assert.throws(()=>plugin('configure','--replace'));
      assert.equal(readFileSync(file,'utf8'),value);
    }
    rmSync(file);
  }
  plugin('configure');
  plugin('uninstall');
  assert.ok(existsSync(sources));
  assert.ok(!existsSync(path.join(profile,'connection.json')));
});

test('the installer refuses paths that change with a host working directory',t=>{
  const home=mkdtempSync(path.join(tmpdir(),'openbox3d-roots-'))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  for(const key of ['OPENBOX3D_PROFILE','CODEX_HOME']){
    const env={HOME:home,CODEX_HOME:path.join(home,'codex'),OPENBOX3D_PROFILE:path.join(home,'chosen'),[key]:'./relative'}
    assert.throws(()=>run('plugin.mjs',['preflight'],env),/absolute path/)
  }
})
