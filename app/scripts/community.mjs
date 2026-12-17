import {createHash} from 'node:crypto';
import {readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {groupState} from '../src/config/community.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const folder = resolve(root,'docs/community');
export const sha256 = data => createHash('sha256').update(data).digest('hex');
export function groupAsset(directory = folder, now = Date.now()) {
  let settings;
  try {
    const {enabled,updated,validBefore,sha256} = JSON.parse(readFileSync(resolve(directory,'group.json'),'utf8'));
    if (typeof enabled !== 'boolean' || (enabled && (typeof updated !== 'string' ||
      typeof sha256 !== 'string' || (validBefore !== null && typeof validBefore !== 'string')))) throw new Error();
    settings = {enabled,updated,validBefore,sha256};
  } catch {
    return {settings:{enabled:false},state:'invalid'};
  }
  const state = groupState(settings,now);
  if (state !== 'active') return {settings,state};
  let bytes;
  try {
    bytes = readFileSync(resolve(directory,'wecom-group.png'));
  } catch {
    return {settings,state:'missing'};
  }
  const hash = sha256(bytes);
  if (hash !== settings.sha256 || bytes.toString('hex',0,8) !== '89504e470d0a1a0a') return {settings,state:'invalid',hash};
  return {settings,state,hash,bytes,name:'group/openbox3d-'+hash.slice(0,16)+'.png'};
}

// Only an enabled, current, hash-checked crop can enter the client.
export function communityImage(directory = folder){
  const {settings,state,name,bytes} = groupAsset(directory);
  if (state === 'invalid' || state === 'missing') console.warn('Community image unavailable, using the feedback links.');
  return {
    name:'openbox3d-community-image',
    config: () => ({define:{__OPENBOX3D_GROUP__:JSON.stringify({...settings,state,name})}}),
    generateBundle(){
      if (bytes) this.emitFile({type:'asset',fileName:name,source:bytes});
    },
    configureServer(server){
      if (bytes) server.middlewares.use('/'+name,(_req,res)=>{
        res.writeHead(200,{'Content-Type':'image/png'});res.end(bytes);
      });
    }
  };
}

const begin = '<!-- openbox3d:community -->';
const end = '<!-- /openbox3d:community -->';
const issues = 'https://github.com/yuyou-dev/OpenBox3D/issues/new/choose';

function section(zh,{state,settings}) {
  const lines = [zh ? '## 交流与反馈' : '## Community'];
  if (state === 'active') {
    const {updated,validBefore} = settings;
    const image = (zh ? '../community/' : 'docs/community/') + 'wecom-group.png';
    const alt = zh ? 'OpenBox3D 官方交流群二维码' : 'OpenBox3D group invitation';
    const until = validBefore ? (zh ? ' · '+validBefore+' 00:00 到期（台北时间）' : ' · Expires '+validBefore+' at 00:00 UTC+8') : '';
    lines.push(zh ? '**企业支持**　如需企业部署、系统集成或培训支持，可用微信或企业微信扫码加入 OpenBox3D 官方交流群咨询。入群和获取支持完全自愿，商用无需入群或购买服务。'
      : '**Enterprise support** · For help with deployment, integration or training, scan the code with WeChat or WeCom to join the official OpenBox3D group. Commercial use requires neither membership nor a support purchase.',
      `<img src="${image}" width="180" alt="${alt}">`,
      (zh ? updated+' 更新' : 'Updated '+updated) + until);
  }
  lines.push(zh
    ? `[反馈问题或提出建议](${issues})前，请移除个人信息和客户资料。安全问题请按[安全说明](../../.github/SECURITY.md)私下报告。`
    : `[Report a bug or suggest a feature](${issues}) without personal or client data. For sensitive issues, follow the [security guide](.github/SECURITY.md) and keep details private.`);
  return lines.join('\n\n');
}

function update(path,body) {
  const file = resolve(root,path);
  const text = readFileSync(file,'utf8');
  const first = text.indexOf(begin), last = text.indexOf(end);
  if (first < 0 || last < first || first !== text.lastIndexOf(begin) || last !== text.lastIndexOf(end)) {
    throw new Error(path+' needs exactly one ordered pair of community markers.');
  }
  const before = text.slice(0,first+begin.length), after = text.slice(last);
  if (before.includes('wecom-group.png') || after.includes('wecom-group.png')) {
    throw new Error(path+' references wecom-group.png outside the community markers.');
  }
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const next = before + eol + body.replaceAll('\n',eol) + eol + after;
  return {file,path,next,changed:next !== text};
}

function maintain(command) {
  if (!['sync','check'].includes(command) || process.argv.length !== 3) {
    throw new Error('Usage: node app/scripts/community.mjs sync|check');
  }
  const asset = groupAsset();
  console.log('Community:',asset.state);
  if (asset.hash) console.log('PNG SHA-256:',asset.hash);
  const degraded = !['active','disabled'].includes(asset.state);
  if (degraded) console.warn('Check docs/community/group.json and the reviewed PNG, or set enabled to false.');
  // Check both marker pairs before touching either document.
  const changes = [update('README.md',section(false,asset)),update('docs/zh-CN/README.md',section(true,asset))]
    .filter(row => row.changed);
  if (command === 'check') {
    if (changes.length) console.error('Run node app/scripts/community.mjs sync for',changes.map(row=>row.path).join(', '));
    if (changes.length || degraded) process.exitCode = 1;
  } else for (const {file,next,path} of changes) {
    writeFileSync(file,next);
    console.log('Updated',path);
  }
}

// Node gives the main module its real path; compare real paths so a symlinked
// checkout or temp folder (macOS /var → /private/var) still runs the command.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { maintain(process.argv[2]); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
