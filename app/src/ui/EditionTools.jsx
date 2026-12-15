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
  readExample, BriefIntro, Examples:Samples,
  ...(product.live && {navigation:followHistory, Recovery:LiveRecovery})
};
const samples = [
  ['tea','春涧茶盒','直插盒 · 烫金击凸'],
  ['mist','雾庭香氛','抽屉盒 · 局部光油与内盒图案'],
  ['cocoa','折线可可','开口套筒 · 跨面色带']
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
    <p><b>试用案例</b>　{product.live ? '修改或保存时会在浏览器中建立副本。' : '打开时会在本机创建可编辑的副本。'}</p>
    <div className="sample-choices">
      {samples.map(([key,name,detail])=><button key={key} className="sample-choice" disabled={!!busy}
        aria-label={'试用'+name} onClick={()=>start(key)}>
        <img src={import.meta.env.BASE_URL+'showcase/'+key+'.webp'} width="480" height={key==='tea'?600:320} alt=""/>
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

function InstallCopy({inline=false}) {
  const [status,setStatus] = useState('');
  async function copy() {
    try { await navigator.clipboard.writeText(installBrief); setStatus('copied'); }
    catch { setStatus('manual'); }
  }
  return <>
    <button className={inline?'install-link':'button primary'} onClick={copy}>复制安装提示词</button>
    {status==='copied' && <span className="install-hint" role="status">已复制。用编程助手打开核验过的发行目录，粘贴并发送。</span>}
    {status==='manual' && <span className="install-hint" role="status">浏览器未允许复制，请手动选取这段话。<span>{installBrief}</span></span>}
  </>;
}

function BriefIntro() {
  return <p>{product.live?'先让编程助手安装本机版，再把设计需求发给它。':'把需求发给已连接的编程助手。初次使用，先让助手安装插件。'} <InstallCopy inline/></p>;
}

export function HomeTools() {
  const [open, setOpen] = useState('');
  function close() { setOpen(''); }
  return <>
    <button className="button" aria-label="社区" onClick={()=>setOpen('community')}><IconUsers size={16}/>社区</button>
    <button className="button" title="安装与帮助" aria-label="安装与帮助" onClick={()=>setOpen('help')}><IconHelp size={16}/>安装与帮助</button>
    {open==='community' && <Dialog title="参与社区" onClose={close}><GroupInvite/></Dialog>}
    {open==='help' && <Dialog title="安装与帮助" onClose={close}>
      <p>{product.live?'当前是浏览器版，支持手动编辑与下载。要让 AI 直接改稿，请先下载工程，再在本机版导入。':'已经打开本机工作台。首次连接时，请把安装需求发给你的助手。'}</p>
      <details><summary>查看完整安装提示词</summary><p>{installBrief}</p></details>
      <div className="control-actions">
        <InstallCopy/>
        <a className="button" href="https://github.com/yuyou-dev/OpenBox3D" target="_blank" rel="noreferrer">GitHub 仓库</a>
      </div>
      <GroupInvite/>
      <p className="muted">OpenBox3D · {product.version} · SUVA</p>
    </Dialog>}
  </>;
}
