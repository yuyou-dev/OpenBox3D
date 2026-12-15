import React, {useState} from 'react';
import {IconHelp, IconLayoutGrid, IconUsers, IconArrowUpRight} from '@tabler/icons-react';
import {Dialog} from './Dialog.jsx';
import {product} from '../config/product.js';
import {assertProject} from '../projects/validate.js';
import {installBrief} from '../config/install.js';
import {GroupInvite} from './GroupInvite.jsx';
import {LiveRecovery} from './LiveRecovery.jsx';
import {followHistory} from '../live/navigation.js';

export const edition = {
  readExample,
  ...(product.live && {navigation:followHistory, Examples:Samples, Recovery:LiveRecovery})
};
const samples = [
  ['tea','春涧茶盒','直插盒 · 跨面水波与击凸'],
  ['mist','雾庭香氛','抽屉盒 · 局部光油与抽拉'],
  ['cocoa','折线可可','开口套筒 · 跨面构图']
];

export async function readExample(id) {
  if (!samples.some(([key])=>key===id)) throw Error('没有这个案例。请从首页的“案例”中重新选择。');
  const response = await fetch(import.meta.env.BASE_URL+'examples/'+id+'.boxproj', {redirect:'error'});
  if (!response.ok) throw Error('无法读取案例，请检查安装目录，或在联网后重试。');
  const doc = assertProject(await response.json());
  if (product.live) {
    const now = new Date().toISOString();
    doc.meta = {...doc.meta, id:crypto.randomUUID(), name:doc.meta.name+'（副本）', createdAt:now, updatedAt:now};
  }
  return doc;
}

function Samples({onExample}) {
  const [busy,setBusy] = useState('');
  async function start(id) {
    if (busy) return;
    setBusy(id);
    try { await onExample(id); }
    finally { setBusy(''); }
  }
  return <section className="sample-shelf" aria-label="可编辑案例">
    <p>{product.live ? '先看成盒，修改或保存后自动建立副本。重新打开案例可从原稿开始。' : '选择案例，在本机项目库创建一份可编辑副本。'}</p>
    <div className="sample-choices">
      {samples.map(([key,name,detail])=><button key={key} className="sample-choice" disabled={!!busy}
        aria-label={'试用'+name} onClick={()=>start(key)}>
        <strong>{busy===key?'正在打开…':name}<IconArrowUpRight size={15}/></strong>
        <span>{detail}</span>
      </button>)}
    </div>
  </section>;
}

export function HomeLinks({onExample}) {
  const [open,setOpen] = useState(false);
  return <>
    <button className="button" aria-label="精选案例" onClick={()=>setOpen(true)}>
      <IconLayoutGrid size={16}/>案例
    </button>
    {open && <Dialog wide title="精选案例" onClose={()=>setOpen(false)}>
      <Samples onExample={id=>{setOpen(false);return onExample(id);}}/>
    </Dialog>}
  </>;
}

export function HomeTools() {
  const [open, setOpen] = useState('');
  const [status, setStatus] = useState('');
  async function copy() {
    try { await navigator.clipboard.writeText(installBrief); setStatus('已复制。在助手中打开已核验的发行目录，粘贴并发送。'); }
    catch { setStatus('请选中上面的安装需求，手动复制。'); }
  }
  function close() { setOpen(''); setStatus(''); }
  return <>
    <button className="button" aria-label="社区" onClick={()=>setOpen('community')}><IconUsers size={16}/>社区</button>
    <button className="icon-button" title="安装与帮助" aria-label="安装与帮助" onClick={()=>setOpen('help')}><IconHelp size={19}/></button>
    {open==='community' && <Dialog title="参与社区" onClose={close}><GroupInvite/></Dialog>}
    {open==='help' && <Dialog title="安装与帮助" onClose={close}>
      <p>{product.live?'当前是浏览器版，支持手动编辑与下载。要让 AI 直接改稿，请先下载工程，再在本机版导入。':'已经打开本机工作台。首次连接时，请把安装需求发给你的助手。'}</p>
      <details><summary>查看完整安装需求</summary><p>{installBrief}</p></details>
      <div className="control-actions">
        <button className="button primary" onClick={copy}>复制安装需求</button>
        <a className="button" href="https://github.com/yuyou-dev/OpenBox3D" target="_blank" rel="noreferrer">GitHub 仓库</a>
      </div>
      {status && <p role="status">{status}</p>}
      <GroupInvite/>
      <p className="muted">OpenBox3D · {product.version} · SUVA</p>
    </Dialog>}
  </>;
}
