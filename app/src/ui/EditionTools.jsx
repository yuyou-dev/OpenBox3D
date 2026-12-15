import React, {useEffect, useState} from 'react';
import {IconHelp, IconLayoutGrid} from '@tabler/icons-react';
import {Dialog} from './Dialog.jsx';
import {product} from '../config/product.js';
import {assertProject} from '../projects/validate.js';
import {installBrief} from '../config/install.js';

export const edition = {};
const samples = [
  ['tea','春涧茶盒','直插盒 · 纸纹、水波与击凸'],
  ['mist','雾庭香氛','抽屉盒 · 银箔与抽拉'],
  ['cocoa','折线可可','开口套筒 · 跨面构图']
];

export function HomeLinks({onExample}) {
  const [open,setOpen] = useState(false);
  const [busy,setBusy] = useState('');
  async function start(id) {
    if (busy) return;
    setOpen(false);
    setBusy(id);
    try {
      await onExample(async () => {
        const response = await fetch(import.meta.env.BASE_URL+'examples/'+id+'.boxproj', {redirect:'error'});
        if (!response.ok) throw Error('无法读取案例，请检查安装目录，或在联网后重试。');
        return assertProject(await response.json());
      }, 'three');
    } finally { setBusy(''); }
  }
  useEffect(() => {
    const url = new URL(location.href);
    const id = url.searchParams.get('example');
    if (!samples.some(([key])=>key===id)) return;
    url.searchParams.delete('example');
    history.replaceState(null, '', url);
    start(id);
  }, []);
  return <>
    <button className="button" aria-label="精选案例" disabled={!!busy} onClick={()=>setOpen(true)}>
      <IconLayoutGrid size={16}/>{busy?'正在打开…':'案例'}
    </button>
    {open && <Dialog title="精选案例" onClose={()=>setOpen(false)}>
      <p>选择一个案例，在你的项目库里创建可编辑副本。</p>
      {samples.map(([key,name,detail])=><div className="trash-project" key={key}>
        <div><strong>{name}</strong><span className="muted">{detail}</span></div>
        <button className="button" aria-label={'试用'+name} onClick={()=>start(key)}>试用</button>
      </div>)}
    </Dialog>}
  </>;
}

export function HomeTools() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('');
  async function copy() {
    try { await navigator.clipboard.writeText(installBrief); setStatus('已复制。在助手中打开已核验的发行目录，粘贴并发送。'); }
    catch { setStatus('请选中上面的安装需求，手动复制。'); }
  }
  return <>
    <button className="icon-button" title="安装与帮助" aria-label="安装与帮助" onClick={()=>setOpen(true)}><IconHelp size={19}/></button>
    {open && <Dialog title="安装与帮助" onClose={()=>{setOpen(false);setStatus('');}}>
      <p>{product.live?'当前是浏览器版，支持手动编辑与下载。要让 AI 直接改稿，请先下载工程，再在本机版导入。':'已经打开本机工作台。首次连接时，请把安装需求发给你的助手。'}</p>
      <details><summary>查看完整安装需求</summary><p>{installBrief}</p></details>
      <div className="control-actions">
        <button className="button primary" onClick={copy}>复制安装需求</button>
        <a className="button" href="https://github.com/yuyou-dev/OpenBox3D" target="_blank" rel="noreferrer">GitHub 仓库</a>
      </div>
      {status && <p role="status">{status}</p>}
      <h3>参与社区</h3>
      <p>可以在项目仓库反馈问题、分享作品。提交之前，请检查内容并移除私人素材和工程信息。</p>
      <p className="muted">OpenBox3D · {product.version} · SUVA</p>
    </Dialog>}
  </>;
}
