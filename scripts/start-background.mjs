// Start the workbench in its own session so it keeps running after the agent
// command or terminal that launched it ends. Reuses a running service of this
// checkout and prints its URL.
import {spawn} from 'node:child_process';
import {openSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {online, root} from '../app/scripts/plugin/companion.mjs';

const log = path.join(root, 'openbox3d-server.log');
const running = () => online().then(info => info.origin, () => null);

let origin = await running();
if (!origin) {
  const output = openSync(log, 'a');
  const child = spawn(process.execPath, ['app/server/index.mjs'], {
    cwd:root, detached:true, windowsHide:true, stdio:['ignore', output, output]
  });
  let exited = false;
  child.on('exit', () => { exited = true; });
  child.unref();
  for (let i = 0; i < 60 && !origin && !exited; i++) {
    await sleep(500);
    origin = await running();
  }
  if (!origin) {
    console.error(readFileSync(log, 'utf8').trim().split('\n').slice(-12).join('\n'));
    console.error('OpenBox3D did not start. See openbox3d-server.log. / 工作台未能启动，请查看 openbox3d-server.log。');
    process.exit(1);
  }
}
console.log(origin);
