// The macOS half of CI, run by a maintainer before pushing. It checks the
// committed HEAD in a temporary clone, away from the working copy and library.
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = (...args) => execFileSync('git', args, { cwd:root, encoding:'utf8' }).trim();
if (git('status', '--porcelain')) throw Error('Commit or stash your changes first. This check reads the committed HEAD.');

const head = git('rev-parse', 'HEAD');
const dir = mkdtempSync(path.join(realpathSync(tmpdir()), 'openbox3d-check-'));
const at = name => path.join(dir, name), repo = at('repo'), cli = at('cli');
for (const name of ['home', 'codex', 'data']) mkdirSync(at(name));
const cache = execFileSync('npm', ['config', 'get', 'cache'], { encoding:'utf8' }).trim();
const env = { PATH:path.join(cli, 'node_modules/.bin') + path.delimiter + process.env.PATH, TMPDIR:dir, LANG:process.env.LANG ?? 'en_US.UTF-8',
  HOME:at('home'), CODEX_HOME:at('codex'), OPENBOX3D_DATA_DIR:at('data'), OPENBOX3D_PROFILE:at('profile'), OPENBOX3D_PORT:'0', npm_config_cache:cache };
// Only downloads use the shell's proxy settings. Tests see none of them.
const proxy = Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(https?|all|no)_proxy$/i.test(key)));
const run = async (command, args, { cwd = repo, extra } = {}) => {
  console.log(`\n> ${command} ${args.join(' ')}`);
  const [code, signal] = await once(spawn(command, args, { cwd, env:{ ...env, ...extra }, stdio:'inherit' }), 'exit');
  if (code !== 0) throw Error(`${command} ${args.join(' ')} exited with ${signal ?? code}`);
};
const install = (...args) => run('npm', [...args, '--no-audit', '--no-fund', '--prefer-offline'], { extra:proxy });

console.log(`Checking ${head.slice(0, 7)} with Node ${process.version} on ${process.platform} ${process.arch}\n${dir}`);
try {
  await run('git', ['clone', '-q', root, repo], { cwd:dir });
  await run('git', ['checkout', '-q', '--detach', head]);
  await Promise.all([
    install('ci'),
    install('install', '--prefix', cli, '--ignore-scripts', '--no-save', '@openai/codex@0.177.4')
  ]);
  await run('npm', ['run', 'check']);
  for (const target of ['local', 'pages'])
    await run('shasum', ['-a', '256', '--quiet', '-c', `../${target}.sha256`], { cwd:path.join(repo, 'dist', target) });
  await run('npm', ['run', 'test:plugin']);
  await run('git', ['diff', '--exit-code', 'HEAD', '--']);
} catch (error) {
  console.error(`\nFailed: ${error.message}\nThe temporary clone is kept at ${dir}`);
  process.exit(1);
}
rmSync(dir, { recursive:true, force:true });
console.log(`\nPassed: ${head.slice(0, 7)} on ${process.platform} with Node ${process.version}`);
