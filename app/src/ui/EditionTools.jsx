import React, {useState} from 'react';
import {IconHelp, IconLayoutGrid, IconUsers, IconArrowUpRight} from '@tabler/icons-react';
import {Dialog} from './Dialog.jsx';
import {t, useLanguage} from './language.js';
import {product, chooseLanguage} from '../config/product.js';
import {assertProject} from '../projects/validate.js';
import {installBrief, installBriefEn} from '../config/install.js';
import {GroupInvite} from './GroupInvite.jsx';
import {LiveRecovery} from './LiveRecovery.jsx';
import {followHistory} from '../live/navigation.js';

export const edition = {
  readExample, BriefIntro, LanguageSwitch, Examples:Samples,
  ...(product.live && {navigation:followHistory, Recovery:LiveRecovery})
};
const featured = [
  ['umbra','日蚀','直插盒 · 整面烫金与凹凸','Umbra','Carton · Full gold sides and relief'],
  ['flux','引力','抽屉盒 · 烫银与压纹','Flux','Drawer · Silver foil and relief'],
  ['nova','棱光','天地盖 · 镭射与烫银','Nova','Lid and base · Holographic foil and silver']
];
const classics = [
  ['tea','春涧茶盒','直插盒 · 烫金击凸','Spring tea','Straight tuck · Raised gold foil'],
  ['mist','雾庭香氛','抽屉盒 · 局部光油与内盒图案','Mist Garden','Drawer · Spot gloss and a printed tray'],
  ['cocoa','折线可可','开口套筒 · 跨面色带','Fold cocoa','Open sleeve · Wraparound band']
];

export async function readExample(id) {
  if (![...featured,...classics].some(([key])=>key===id)) throw Error(t('没有这个案例。请从首页的“案例”中重新选择。','Example unavailable. Choose another from Examples on the home page.'));
  const response = await fetch(import.meta.env.BASE_URL+'examples/'+id+'.boxproj', {redirect:'error'});
  if (!response.ok) throw Error(t('无法读取案例，请检查安装目录，或在联网后重试。','Cannot open the example. Check the installation or reconnect and retry.'));
  const doc = assertProject(await response.json());
  if (product.live) {
    const now = new Date().toISOString();
    doc.meta = {...doc.meta, id:crypto.randomUUID(), name:doc.meta.name+t('（副本）',' (copy)'), createdAt:now, updatedAt:now};
  }
  return doc;
}

function LanguageSwitch({compact=false}) {
  const selected = useLanguage();
  if (compact) return <button className="button language-toggle"
    title={t('Switch to English','切换至中文')} aria-label={t('Switch to English','切换至中文')}
    onClick={()=>chooseLanguage(selected==='zh'?'en':'zh')}>{t('EN','中文')}</button>;
  return <div className="language-choice" role="group" aria-label="中文 / English">
    <button lang="zh-CN" aria-pressed={selected==='zh'} onClick={()=>chooseLanguage('zh')}>中文</button>
    <button lang="en" aria-label="English" aria-pressed={selected==='en'} onClick={()=>chooseLanguage('en')}>EN</button>
  </div>;
}

function Samples({onExample}) {
  const [busy,setBusy] = useState('');
  const [classic,setClassic] = useState(false);
  const samples = classic ? classics : featured;
  async function start(id) {
    if (busy) return;
    setBusy(id);
    try { await onExample(id); }
    finally { setBusy(''); }
  }
  return <section className="sample-shelf" aria-label={t('可编辑案例','Editable examples')}>
    <p><b>{t('试用案例','Try an example')}</b>　{product.live
      ? t('修改或保存时会在浏览器中建立副本。','Edit or save to make a copy in this browser.')
      : t('打开时会在本机创建可编辑的副本。','Opening an example makes a local copy.')}　<button className="install-link" disabled={!!busy} onClick={()=>setClassic(!classic)}>
        {classic ? t('查看黑卡系列','Show black stock') : t('查看春涧等经典案例','Show classic examples')}
      </button></p>
    <div className="sample-choices">
      {samples.map(([key,name,detail,title,subtitle],index)=><button key={key} className="sample-choice" disabled={!!busy}
        aria-label={t('试用'+name,'Try '+title)} onClick={()=>start(key)}>
        <img src={import.meta.env.BASE_URL+'showcase/'+key+'.webp'} width="480" height={index===0?600:320} alt=""/>
        <strong>{busy===key?t('正在打开…','Opening…'):t(name,title)}<IconArrowUpRight size={15}/></strong>
        <span>{t(detail,subtitle)}</span>
      </button>)}
    </div>
  </section>;
}

export function HomeLinks({onExample}) {
  const [open,setOpen] = useState(false);
  return <>
    <button className="button" aria-label={t('精选案例','Examples')} onClick={()=>setOpen(true)}>
      <IconLayoutGrid size={16}/>{t('案例','Examples')}
    </button>
    {open && <Dialog wide title={t('精选案例','Examples')} onClose={()=>setOpen(false)}>
      <Samples onExample={id=>{setOpen(false);return onExample(id);}}/>
    </Dialog>}
  </>;
}

function InstallCopy({inline=false}) {
  const [result,setResult] = useState(null);
  const brief = t(installBrief, installBriefEn);
  const state = result?.brief === brief && result;
  async function copy() {
    try { await navigator.clipboard.writeText(brief); setResult({brief, copied:true}); }
    catch { setResult({brief, show:true}); }
  }
  return <>
    <button className={inline?'install-link':'button primary'} onClick={copy}>{t('复制安装提示词','Copy install prompt')}</button>
    {state && <span className="install-hint">
      <span role="status">{state.copied
        ? t('粘贴到能运行本机命令的助手中并发送。无需提前下载或 fork。','Paste this into an agent that can run local commands. No fork or previous download needed.')
        : t('浏览器未允许复制，请手动复制下方原文。','Copy was blocked. Copy the prompt below manually.')}</span>
      {state.copied && <button className="install-link" aria-expanded={!!state.show} onClick={()=>setResult({...state,show:!state.show})}>
        {state.show ? t('收起原文','Hide prompt') : t('粘贴不符？查看原文并手动复制','Wrong text? View and copy manually')}
      </button>}
      {state.show && <textarea readOnly rows={5} aria-label={t('安装提示词原文','Full install prompt')} value={brief}
        onFocus={e=>e.target.select()} onClick={e=>e.currentTarget.select()}/>}
    </span>}
  </>;
}

function BriefIntro() {
  return <p>{product.live
    ? t('先让编程助手安装本机版，再把设计需求发给它。','For agent edits, install the local app first.')
    : t('把需求发给已连接的编程助手。初次使用，先让助手安装插件。','Send the brief to your connected agent. New here? Install the plugin first.')} <InstallCopy inline/></p>;
}

export function HomeTools() {
  const [open, setOpen] = useState('');
  function close() { setOpen(''); }
  return <>
    <LanguageSwitch/>
    <button className="button" aria-label={t('社区','Community')} onClick={()=>setOpen('community')}><IconUsers size={16}/>{t('社区','Community')}</button>
    <button className="button" title={t('安装与帮助','Install & help')} aria-label={t('安装与帮助','Install & help')} onClick={()=>setOpen('help')}><IconHelp size={16}/>{t('安装与帮助','Install & help')}</button>
    {open==='community' && <Dialog title={t('参与社区','Community')} onClose={close}><GroupInvite/></Dialog>}
    {open==='help' && <Dialog title={t('安装与帮助','Install & help')} onClose={close}>
      <p>{product.live
        ? t('当前是浏览器版，支持手动编辑与下载。要让 AI 直接改稿，请先下载工程，再在本机版导入。','Edit and download here. For agent edits, download the project and import it in the local app.')
        : t('已经打开本机工作台。首次连接时，请把安装需求发给你的助手。','This is the local app. Send the install prompt to your agent to connect the plugin.')}</p>
      <p>{t('试用日蚀，在图稿里选择 UMBRA，改字后撤销。保存后可从项目页重开。','Try Umbra. In Artwork select the front title, edit the text, then Undo. Save and reopen it from Home.')}</p>
      <p className="muted">{t('高级参数、部分诊断及案例原文保留中文。','Advanced controls, some diagnostics and original artwork remain in Chinese.')}</p>
      <details><summary>{t('查看完整安装提示词','Read the install prompt')}</summary><p>{t(installBrief, installBriefEn)}</p></details>
      <div className="control-actions">
        <InstallCopy/>
        <a className="button" href="https://github.com/yuyou-dev/OpenBox3D" target="_blank" rel="noreferrer">{t('GitHub 仓库','GitHub repository')}</a>
      </div>
      <GroupInvite/>
      <p className="muted">OpenBox3D · {product.version} · SUVA</p>
    </Dialog>}
  </>;
}
