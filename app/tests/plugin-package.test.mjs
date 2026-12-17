import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { prepareLibrary } from '../server/paths.mjs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { files, pluginHash, readJSON, selection, service, version } from '../../plugins/openbox3d/runtime.mjs';
import { root, sourceIdentity, sourcePlugin } from '../scripts/plugin/companion.mjs';
import { checkTools } from '../scripts/plugin/client.mjs';

const read = file => readFileSync(path.join(root,file),'utf8');

function isolated(t) {
  const home = mkdtempSync(path.join(tmpdir(),'openbox3d-profile-'));
  t.after(() => rmSync(home,{recursive:true,force:true}));
  const profile = path.join(home,'选择 profile'), library = path.join(home,'library A');
  // This suite never invokes an installed Codex or starts a service.
  const env = {HOME:home,PATH:home,TMPDIR:home,CODEX_HOME:path.join(home,'codex'),
    OPENBOX3D_PROFILE:profile,OPENBOX3D_DATA_DIR:library};
  const run = (...args) => execFileSync(process.execPath,args,{cwd:home,encoding:'utf8',env,stdio:['ignore','pipe','pipe']});
  const script = (name,...args) => run(path.join(root,'app/scripts/openbox3d-'+name+'.mjs'),...args);
  const plugin = (...args) => script('plugin',...args);
  return {home,profile,library,env,run,script,plugin};
}

test('catalog, portable and compatibility manifests, reviewed skills and native tools agree', () => {
  const identity = sourceIdentity(root);
  assert.equal(identity.version,version);
  assert.match(identity.digest,/^[a-f0-9]{64}$/);
  const pkg = readJSON(path.join(sourcePlugin,'plugin.json'));
  const {review,interface:ui} = pkg.extensions['com.openai'];
  assert.equal(ui.displayName,'OpenBox3D');
  assert.ok(ui.shortDescription.length <= 30 && ui.defaultPrompt.length <= 3);
  assert.equal(ui.brandColor,'#be1248');
  const icon = readFileSync(path.join(sourcePlugin,ui.logo));
  assert.equal(icon.subarray(1,4).toString(),'PNG');
  assert.deepEqual([icon.readUInt32BE(16),icon.readUInt32BE(20)],[512,512]);
  const names = new Set([...read('app/server/agent-mcp.mjs').matchAll(/\btool\(\s*['"](box3d_[a-z_]+)['"]/g)].map(m => m[1]));
  const docs = read('docs/agent/tools.md');
  assert.ok(names.size > 0);
  const tools = [...names].reverse().map(name => ({name}));
  checkTools({tools});
  for (const missing of tools) {
    assert.throws(() => checkTools({tools:tools.filter(tool => tool !== missing)}), new RegExp('Missing tool ' + missing.name));
  }
  assert.throws(() => checkTools({tools:[...tools,tools[0]]}), /Unexpected MCP tool list/);
  assert.throws(() => checkTools({tools,nextCursor:'more'}), /Unexpected MCP tool list/);
  for (const name of names) assert.ok(docs.includes('`'+name+'`'),name);
  for (const item of review.test_cases.positive) {
    assert.ok(item.prompt && item.expected_behavior && item.description);
    for (const name of item.tools_triggered.split(', ')) assert.ok(names.has(name),name);
  }
  assert.equal(review.test_cases.positive.length,5);
  assert.equal(review.test_cases.negative.length,3);
  for (const name of ['workspace','composition','finishes']) {
    const text = read('plugins/openbox3d/skills/'+name+'/SKILL.md');
    assert.ok(text.startsWith('---\nname: '+name+'\ndescription: "'));
    for (const [tool] of text.matchAll(/\bbox3d_[a-z_]+/g)) assert.ok(names.has(tool),tool);
  }
  assert.ok(files.includes('runtime.mjs'));
});

test('offline preflight, explicit selection, client settings, move, restore and removal stay isolated',t=>{
  const {home,profile,library,env,script,plugin} = isolated(t);
  const connection = () => readJSON(path.join(profile,'connection.json'));
  assert.match(plugin('preflight'),/openbox3d@openbox3d/);
  assert.ok(!existsSync(profile) && !existsSync(env.CODEX_HOME));
  assert.match(plugin('configure'),/Workspace selected/);
  assert.match(plugin('configure'),/already selected/);
  assert.deepEqual(connection(),selection(root,library,pluginHash(sourcePlugin)));
  for (const name of ['claude','cursor','generic']) {
    const settings = JSON.parse(script('clients',name));
    const server = name === 'generic' ? settings : settings.mcpServers[service];
    assert.equal(server.command,process.execPath);
    assert.deepEqual(server.args,[path.join(sourcePlugin,'start.mjs')]);
    assert.deepEqual(server.env,{OPENBOX3D_PROFILE:profile});
    assert.equal(server.type,name === 'cursor' ? undefined : 'stdio');
  }
  const quoted = value => "'" + value + "'";
  assert.equal(script('clients','codex').trim(),['codex mcp add openbox3d --env',quoted('OPENBOX3D_PROFILE='+profile),'--',
    quoted(process.execPath),quoted(path.join(sourcePlugin,'start.mjs'))].join(' '));
  env.OPENBOX3D_DATA_DIR = path.join(home,'资料 B');
  assert.throws(() => plugin('configure'),/different checkout or library/);
  plugin('configure','--replace');
  assert.equal(connection().dataDirectory,env.OPENBOX3D_DATA_DIR);
  plugin('restore');
  assert.equal(connection().dataDirectory,library);
  assert.throws(() => plugin('uninstall'),/selection changed/);
  env.OPENBOX3D_DATA_DIR = library;
  plugin('uninstall');
  assert.ok(!existsSync(profile) && !existsSync(env.CODEX_HOME) && !existsSync(library));
});

test('foreign profiles, occupied folders, relative paths and public output paths are left untouched',t=>{
  const {profile,library,env,plugin} = isolated(t);
  for (const key of ['OPENBOX3D_PROFILE','OPENBOX3D_DATA_DIR','CODEX_HOME']) {
    const value = env[key];
    env[key] = 'relative';
    assert.throws(() => plugin('preflight'),/absolute path/);
    env[key] = value;
  }
  env.OPENBOX3D_PROFILE = path.join(root,'dist','public');
  assert.throws(() => plugin('preflight'),/private data/);
  env.OPENBOX3D_PROFILE = profile;
  mkdirSync(profile);
  mkdirSync(library);
  writeFileSync(path.join(library,'.DS_Store'),'');
  for (const name of ['connection.json','manager.json']) {
    const file = path.join(profile,name);
    for (const invalid of ['null','false','""','0','{}',JSON.stringify({createdBy:'OpenBox3D',service,protocol:1})]) {
      writeFileSync(file,invalid);
      assert.throws(() => plugin('configure','--replace'));
      assert.equal(readFileSync(file,'utf8'),invalid);
    }
    rmSync(file);
  }
  const existing = path.join(library,'existing.project');
  writeFileSync(existing,'user data');
  assert.throws(() => plugin('configure','--replace'),/empty directory/);
  assert.equal(readFileSync(existing,'utf8'),'user data');
  rmSync(existing);
  plugin('configure');
  plugin('uninstall');
  assert.ok(existsSync(profile) && existsSync(path.join(library,'.DS_Store')));
});

test('direct rollback requires the original workspace, release and library before consuming the backup',async t=>{
  const {home,library,profile,env,run,plugin} = isolated(t);
  const old = path.join(home,'第一份 workspace');
  const installer = 'app/scripts/openbox3d-plugin.mjs';
  const agent = 'app/src/agent/version.js';
  for (const file of [installer,agent,'package.json','.agents/plugins/marketplace.json','plugins/openbox3d',
    'app/scripts/plugin/companion.mjs','app/server/paths.mjs','app/server/agent-mcp.mjs']) {
    cpSync(path.join(root,file),path.join(old,file),{recursive:true});
  }
  await prepareLibrary(library);
  run(path.join(old,installer),'configure');
  const connection = path.join(profile,'connection.json'), backup = path.join(profile,'connection.previous.json');
  const prior = readJSON(connection);
  env.OPENBOX3D_DATA_DIR = path.join(home,'next library');
  plugin('configure','--replace');
  const current = readFileSync(connection), saved = readFileSync(backup);
  const refused = reason => {
    assert.throws(()=>plugin('restore'),reason);
    assert.deepEqual(readFileSync(connection),current);
    assert.deepEqual(readFileSync(backup),saved);
  };
  renameSync(old,old+'.moved');
  refused(/BACKUP/);
  renameSync(old+'.moved',old);
  for(const [file,reason] of [[agent,/VERSION/],['plugins/openbox3d/start.mjs',/BACKUP/]]) {
    writeFileSync(path.join(old,file),'changed');
    refused(reason);
    writeFileSync(path.join(old,file),read(file));
  }
  renameSync(library,library+'.moved');
  refused(/LIBRARY/);
  renameSync(library+'.moved',library);
  plugin('restore');
  assert.deepEqual(readJSON(connection),prior);
  assert.ok(!existsSync(backup));
  // The selected library and release match, but this checkout no longer owns the connection.
  env.OPENBOX3D_DATA_DIR = library;
  const manager = path.join(profile,'manager.json');
  writeFileSync(manager,JSON.stringify({createdBy:'OpenBox3D',host:env.CODEX_HOME,
    current:{...sourceIdentity(old),selection:readJSON(connection)}}));
  assert.throws(()=>plugin('uninstall'),/selection changed/);
  assert.deepEqual(readJSON(connection),prior);
  assert.ok(existsSync(manager));
});

test('the guard pins the selected instance and rejects stale tasks without network I/O',async t=>{
  const {profile,library,plugin} = isolated(t);
  plugin('configure');
  // Load a fresh copy of the entry module with this test process's own profile.
  const previous = process.env.OPENBOX3D_PROFILE;
  process.env.OPENBOX3D_PROFILE = profile;
  let runtime;
  try { runtime = await import('../../plugins/openbox3d/runtime.mjs?isolated'); }
  finally {
    if (previous === undefined) delete process.env.OPENBOX3D_PROFILE;
    else process.env.OPENBOX3D_PROFILE = previous;
  }
  const {connection,descriptor,resolveSelection,sha} = runtime;
  const selected = readJSON(connection);
  mkdirSync(library);
  const info = {...selected,workspaceId:sha(realpathSync(root)),libraryId:sha(realpathSync(library)),
    pid:123,instanceId:'test',origin:'http://127.0.0.1:1'};
  const publish = extra => writeFileSync(path.join(library,'.service.json'),JSON.stringify({...info,...extra}));
  const {checkSelection} = resolveSelection();
  assert.throws(checkSelection,/OFFLINE/);
  for (const bad of [{origin:'http://localhost:1'},{service:'foreign'},{version:'0'},{protocol:1},
    {workspaceId:'other'},{libraryId:'other'}]) {
    publish(bad);
    assert.throws(() => descriptor(selected));
  }
  publish({});
  checkSelection();
  publish({instanceId:'restarted'});
  assert.throws(checkSelection,/INSTANCE/);
  const fresh = resolveSelection();
  fresh.checkSelection();
  writeFileSync(connection+'.new',JSON.stringify(selected));
  renameSync(connection+'.new',connection);
  assert.throws(fresh.checkSelection,/CONFIG/);
  writeFileSync(connection,JSON.stringify({...selected,pluginSha256:'mismatch'}));
  assert.throws(() => resolveSelection(),/CONFIG/);
});

test('modified bytes, extra files and links cannot be used as the reviewed plugin',t=>{
  const {home} = isolated(t);
  const clone = path.join(home,'copy');
  cpSync(sourcePlugin,clone,{recursive:true});
  const digest = pluginHash(clone);
  const start = path.join(clone,'start.mjs');
  writeFileSync(start,'changed');
  assert.notEqual(pluginHash(clone),digest);
  const extra = path.join(clone,'extra');
  writeFileSync(extra,'keep');
  assert.throws(() => pluginHash(clone),/Unexpected companion/);
  rmSync(extra);
  if (process.platform !== 'win32') {
    rmSync(start);
    symlinkSync(path.join(sourcePlugin,'start.mjs'),start);
    assert.throws(() => pluginHash(clone),/Symbolic links/);
  }
});

test('host paths stay separate from the library and published application, including aliases',async t=>{
  const {profile,library,env,plugin}=isolated(t);
  const alias=path.join(env.HOME,'public');
  symlinkSync(path.join(root,'app/public'),alias,'dir');
  for (const dir of [library,profile,root,path.join(root,'dist/test'),path.join(alias,'test')]) {
    env.CODEX_HOME=dir;
    assert.throws(()=>plugin('preflight'),/private data|separate/);
  }
  await assert.rejects(prepareLibrary(path.join(alias,'test')),/private data/);
  assert.ok(!existsSync(profile) && !existsSync(library));
});

test('none of the three private directories may contain another, even through an existing alias',t=>{
  const {home,library,profile,env,plugin} = isolated(t);
  const keys = ['OPENBOX3D_DATA_DIR','OPENBOX3D_PROFILE','CODEX_HOME'];
  for (const parent of keys) for (const child of keys) if (parent !== child) {
    const original = env[child];
    env[child] = path.join(env[parent],'nested');
    assert.throws(()=>plugin('configure'),/DIRECTORY/);
    env[child] = original;
  }
  assert.ok(!existsSync(profile) && !existsSync(library) && !existsSync(env.CODEX_HOME));
  mkdirSync(library);
  const alias = path.join(home,'alias');
  symlinkSync(library,alias,'dir');
  env.OPENBOX3D_PROFILE = path.join(alias,'nested');
  assert.throws(()=>plugin('configure'),/DIRECTORY/);
  assert.ok(!existsSync(env.OPENBOX3D_PROFILE));
});

test('an otherwise empty Finder folder starts without touching .DS_Store, never adopting user data',async t=>{
  const {library,plugin}=isolated(t);
  mkdirSync(library);
  const finder=path.join(library,'.DS_Store');
  mkdirSync(finder);
  await assert.rejects(prepareLibrary(library),/已有其他文件/);
  assert.throws(()=>plugin('configure'),/empty directory/);
  rmSync(finder,{recursive:true});
  writeFileSync(finder,'finder');
  const foreign=path.join(library,'other');
  writeFileSync(foreign,'work');
  await assert.rejects(prepareLibrary(library),/已有其他文件/);
  assert.equal(readFileSync(foreign,'utf8'),'work');
  rmSync(foreign);
  plugin('configure');
  await prepareLibrary(library);
  await prepareLibrary(library);
  assert.equal(readFileSync(finder,'utf8'),'finder');
  assert.deepEqual(readJSON(path.join(library,'.openbox3d-library.json')),{service,schema:2});
});

test('a truncated ownership record stops direct uninstall before removing the selection',t=>{
  const {profile,plugin}=isolated(t);
  plugin('configure');
  const selectionFile=path.join(profile,'connection.json');
  const selected=readFileSync(selectionFile);
  for(const name of ['.openbox3d-profile.json','connection.previous.json']){
    const file=path.join(profile,name);
    const previous=existsSync(file)?readFileSync(file):null;
    writeFileSync(file,'{');
    assert.throws(()=>plugin('uninstall'),/JSON/);
    assert.deepEqual(readFileSync(selectionFile),selected);
    if(previous)writeFileSync(file,previous);
    else rmSync(file);
  }
  plugin('uninstall');
  assert.ok(!existsSync(selectionFile));
});

test('short install prompts, detailed guides and the copy button target this release', async () => {
  const {installBrief, installBriefEn} = await import('../src/config/install.js');
  const commands = docs => [...docs.matchAll(/```sh\n([\s\S]*?)```/g)].map(m => m[1].trim());
  const home = read('README.md'), zh = read('docs/zh-CN/README.md');
  const manual = commands(home);
  assert.deepEqual(commands(zh),manual);
  assert.deepEqual(manual, ['git clone --depth 1 '+'https://github.com/yuyou-dev/OpenBox3D.git\ncd OpenBox3D\nnpm run check:upstream\nnpm ci\nnpm run build\nnpm start', 'npm run build:pages\nnpm run preview']);
  const scripts = readJSON(path.join(root,'package.json')).scripts;
  for (const [_,script] of manual.join('\n').matchAll(/^npm (?:run )?([\w:-]+)$/gm)) {
    if (script !== 'ci') assert.ok(scripts[script],script);
  }
  const repo = 'https://github.com/yuyou-dev/OpenBox3D';
  const setup = read('INSTALL.md');
  assert.ok(setup.includes('git clone --depth 1 '+repo+'.git OpenBox3D'));
  assert.ok(setup.includes("require('./package.json').version"));
  const steps = commands(setup).join('\n');
  assert.doesNotMatch(steps,/nohup|launchctl|npm start$/m);
  for (const script of ['plugin:preflight','check:upstream','start:background','plugin:install','plugin:check','agent:smoke']) {
    assert.ok(steps.includes('npm run '+script) && scripts[script],script);
  }
  assert.doesNotMatch(steps,/--create|--replace/);
  const {AGENT_VERSION} = await import('../src/agent/version.js');
  assert.equal(AGENT_VERSION,version);
  for (const [page,guide] of [[home,'docs/agent/README.md'],[zh,'docs/agent/zh-CN.md']]) {
    const short = page.match(/```text\n([\s\S]*?)```/)?.[1].trim().split('\n').join(page===zh?'':' ');
    const full = read(guide).split('\n').find(line=>line.startsWith('> '))?.slice(2);
    assert.equal(short,full,guide);
    assert.equal(full,page===zh ? installBrief : installBriefEn);
    assert.ok(full.includes(repo) && full.includes('INSTALL.md'),guide);
    assert.doesNotMatch(full,/\d+\.\d+\.\d+|春涧|docs\/agent\//);
    const lang = page===zh?'zh':'en';
    assert.ok(page.includes('/OpenBox3D/?lang='+lang+')'));
    assert.ok(page.indexOf('/OpenBox3D/?lang=') < page.indexOf('hero.webp'));
    for (const example of ['umbra','flux','nova','tea','mist','cocoa']) {
      assert.ok(page.includes('examples/'+example+'.boxproj?raw=1'));
      assert.ok(page.includes('/OpenBox3D/?example='+example+'&view=three&lang='+lang));
    }
  }
});
