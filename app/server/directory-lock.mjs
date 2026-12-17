import {open, access, unlink, statfs, readFile} from 'node:fs/promises';
import {hostname} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

export function lockMode(value=process.env.OPENBOX3D_LOCK_MODE || 'exclusive-file') {
  if (!['exclusive-file','kernel'].includes(value)) throw Error('OPENBOX3D_LOCK_MODE 必须是 exclusive-file 或 kernel');
  if (value==='kernel' && process.platform!=='linux') throw Error('kernel 锁仅支持已验证挂载的 Linux 部署');
  return value;
}
// A lock written as pid@host on this machine whose process has exited is left
// over from a crash. Older PID-only locks and other hosts' locks are never removed.
async function staleLock(file) {
  const [, pid, host] = /^(\d+)@(.+)$/.exec(await readFile(file,'utf8').catch(() => '')) || [];
  if (!pid || host !== hostname() || Number(pid) === process.pid) return false;
  try { process.kill(Number(pid), 0); return false; } catch (error) { return error.code === 'ESRCH'; }
}
async function absent(file, message) {
  try { await access(file); } catch (error) { if(error.code==='ENOENT') return; throw error; }
  throw Error(message);
}

// flock belongs to the open file description: the Python child locks an inherited
// duplicate, then exits; Node retains the descriptor for the entire writer lifetime.
// Never unlink a kernel lock file, which would let contenders lock different inodes.
export async function acquireDirectoryLock(directory, name='.service', mode=lockMode()) {
  mode=lockMode(mode);
  if(mode==='kernel') {
    // Remote mounts require their own cross-client proof; never infer support from
    // one successful syscall. This pilot accepts known local Linux filesystems.
    const localTypes=[0xef53,0x01021994,0x58465342,0x9123683e,0x794c7630];
    if(!localTypes.includes(Number((await statfs(directory)).type)>>>0))throw Error('未知或远程文件系统：未验证跨客户端锁，拒绝启用 kernel 模式');
  }
  const legacy=path.join(directory,name+'.lock'),kernel=path.join(directory,name+'.flock');
  const migration='锁模式迁移未完成；请确认旧实例停止后处理旧锁，不能自动清理';
  await absent(mode==='kernel'?legacy:kernel,migration);
  const file=mode==='kernel'?kernel:legacy;
  const create=()=>open(file,mode==='kernel'?'a+':'wx',0o600).catch(error=>{
    if(error.code==='EEXIST')throw Object.assign(Error('数据目录已被服务占用；异常退出后需确认旧实例已停止再恢复 / The data folder is in use by another service'),{busy:true});
    throw error;
  });
  const handle=await create().catch(async error=>{
    if(!error.busy || !await staleLock(file))throw error;
    await unlink(file).catch(()=>{});
    return create();
  });
  try {
    if(mode==='kernel') {
      const result=spawnSync('python3',['-c','import fcntl; fcntl.flock(3, fcntl.LOCK_EX | fcntl.LOCK_NB)'],
        {stdio:['ignore','ignore','pipe',handle.fd],timeout:10000});
      if(result.error)throw Error('无法执行内核锁检查：'+result.error.code);
      if(result.status!==0)throw Error('无法获得目录内核锁；已有写入进程或挂载不支持 flock');
    }
    await absent(mode==='kernel'?legacy:kernel,migration);
    if(mode==='exclusive-file')await handle.writeFile(process.pid+'@'+hostname());
  } catch(error) {
    await handle.close();
    if(mode==='exclusive-file')await unlink(file);
    throw error;
  }
  let closed=false;
  return {async close(){
    if(closed)return;closed=true;
    if(mode==='exclusive-file')await unlink(file);
    await handle.close();
  }};
}
