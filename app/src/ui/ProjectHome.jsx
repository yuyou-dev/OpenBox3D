import { ProjectThumbnail } from './ProjectThumbnail.jsx';
import { ThemeSwitch } from './WorkspaceTools.jsx';
import { FirstBrief } from '../agent/workspace/FirstBrief.jsx';
import { product } from '../config/product.js';
import React, { useEffect, useState } from 'react';
import { IconPlus, IconSearch, IconArrowRight, IconTrash, IconUpload } from '@tabler/icons-react';
import { listProjects, deleteProject, listTrash, restoreProject } from '../projects/projects.js';
import { boxCatalogEntryOf, reviewOnly } from '../catalog/boxCatalog.js';
import { BoxTypePreview } from './BoxTypePreview.jsx';
import { BoxTypeChooserDialog } from './BoxTypeChooser.jsx';
import { edition, HomeLinks, HomeTools } from './EditionTools.jsx';
import { Dialog } from './Dialog.jsx';
import { t, templateLabel } from './language.js';

const proofLabel=p=>reviewOnly(boxCatalogEntryOf(p.box?.tpl))?t('仅供校对 · 禁止投产','Review only · Do not print'):'';
const versionLabel = p => [p.meta.name,t('修订','rev.')+' '+p.revision.slice(0,8),proofLabel(p)].filter(Boolean).join(' · ');
const updatedAt = p => new Date(p.meta.updatedAt).toLocaleString(t('zh-CN','en-US'));
export function ProjectHome({ onCreate, onOpen, onImport, onExample, onRecover, codexStatus, appliedPlanId }) {
  const [projects, setProjects] = useState([]), [query, setQuery] = useState('');
  const [trash, setTrash] = useState(null);
  const [unfiled, setUnfiled] = useState([]);
  const [unreadable, setUnreadable] = useState([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [creating, setCreating] = useState(false), [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false), [limit, setLimit] = useState(12);
  const request = React.useRef(0);
  async function refresh() {
    const serial = ++request.current;
    try {
      const result = await listProjects();
      if (serial !== request.current) return;
      setProjects(result.projects);
      setUnfiled(result.unfiled || []);
      setUnreadable(result.unreadable || []);
      setError('');
    } catch (e) {
      if (serial === request.current) setError(e.message);
    } finally {
      if (serial === request.current) setLoading(false);
    }
  }
  useEffect(() => {
    refresh();
    // An agent can create a document while its bound tab is still on Home.
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [appliedPlanId]);
  const filtered = projects.filter(p => p.meta.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <main className={'workspace-home'+(projects.length?' has-projects':'')}>
    <header className="home-topbar"><span className="product-mark">SUVA <span>／</span> {product.mark}</span><div className="home-topbar-actions"><ThemeSwitch/>{codexStatus}<HomeLinks onExample={onExample} /><span className="muted">{product.library} <b>{projects.length}</b></span>{!!projects.length && <button className="button" onClick={onImport}><IconUpload size={16} />{t('导入工程','Import project')}</button>}<HomeTools /></div></header>
    {!!projects.length && <section className="home-introduction"><img className="home-brand-logo" src={product.logo} alt={product.name} /><div className="home-title-line"><h1>{product.name}</h1><span className="mono muted">{product.version}</span></div><p>{t('从一个盒子，开始下一次设计。','Start your next design with a box.')}</p><label className="home-search"><IconSearch size={19} /><input type="search" aria-label={t('搜索项目','Search projects')} placeholder={t('搜索项目名称','Search by project name')} value={query} onChange={e => { setQuery(e.target.value); setLimit(12); }} /></label></section>}
    <section className="home-projects"><div className="home-projects-heading"><div className="home-projects-label"><h2>{t('我的项目','My projects')}</h2><button className="button" onClick={async () => { try { setTrash((await listTrash()).projects); } catch(e) { setError(e.message); } }}>{t('回收站','Trash')}</button><span className="mono muted">{filtered.length}</span></div>{projects.length>0 && <button className="button primary" onClick={() => setCreating(true)}><IconPlus size={17} />{t('新建项目','New project')}</button>}</div>
      {edition.Recovery && !!unfiled.length && <edition.Recovery drafts={unfiled} onRecover={onRecover} refresh={refresh}/>}
      {!!unreadable.length && <p role="alert" className="notice error">{t(`${unreadable.length} 个工程文件无法读取，已保留原文件。请检查数据目录或从备份恢复：`,`Unreadable projects (${unreadable.length}). The original files are intact. Check storage or restore a backup. `)}{unreadable.join(t('、',', '))}</p>}
      {error && <div role="alert" className="notice error">{error}<button className="button" onClick={refresh}>{t('重试','Retry')}</button></div>}
      {loading ? <div className="home-empty" role="status">{t('正在读取项目…','Loading projects…')}</div> : !error && !projects.length ? <div className="home-start">
        <div><img className="home-brand-logo" src={product.logo} alt={product.name} /><h1>{product.name}</h1><p>{t('从一句话到可编辑的包装盒','Turn a short brief into an editable box.')}</p></div>
        <FirstBrief Introduction={edition.BriefIntro}><button className="button" onClick={()=>setCreating(true)}>{t('手动选盒型','Choose a box')}</button><button className="button" onClick={onImport}>{t('导入工程','Import project')}</button></FirstBrief>
        {edition.Examples && <edition.Examples onExample={onExample}/>}
      </div> : !error && !filtered.length ? <div className="home-empty"><h3>{t('没有找到匹配的项目','No matching projects')}</h3><button className="button" onClick={() => setQuery('')}>{t('清除搜索','Clear search')}</button></div> : <div className="home-project-grid">{filtered.slice(0, limit).map(p => <article key={p.meta.id} className="project-card"><button className="project-card-open" aria-label={`${t('打开项目','Open project')} ${versionLabel(p)}`} onClick={() => onOpen(p.meta.id)}><div className="project-card-drawing">{proofLabel(p)&&<span className="project-card-proof">{proofLabel(p)}</span>}<ProjectThumbnail project={p} fallback={<BoxTypePreview tpl={p.box.tpl} parameters={p.box} mode="two" preview3dUrl={boxCatalogEntryOf(p.box.tpl)?.preview3dUrl} />} /></div><div className="project-card-caption"><strong>{p.meta.name}</strong><IconArrowRight size={17} /><span>{templateLabel(boxCatalogEntryOf(p.box.tpl)?.name)} · {p.revision?.slice(0,8)} · {new Date(p.meta.updatedAt).toLocaleDateString(t('zh-CN','en-US'))}</span></div></button><button className="project-card-delete icon-button" aria-label={`${t('删除项目','Move to trash')} ${versionLabel(p)}`} onClick={() => setDeleting(p)}><IconTrash size={16} /></button></article>)}</div>}
      {limit < filtered.length && <button className="button load-more" onClick={() => setLimit(n => n + 12)}>{t('加载更多项目','Show more projects')}</button>}<p className="home-storage-note">{product.storage}</p>
    </section>
    {creating && <BoxTypeChooserDialog onClose={() => !busy && setCreating(false)} onConfirm={async (...args) => { setBusy(true); try { await onCreate(...args); } finally { setBusy(false); } }} creating busy={busy} />}
    {deleting && <Dialog title={t('删除项目','Move to trash?')} onClose={() => !busy && setDeleting(null)} footer={<><button className="button" disabled={busy} onClick={() => setDeleting(null)}>{t('保留项目','Keep project')}</button><button className="button danger" disabled={busy} onClick={async () => { setBusy(true); try { await deleteProject(deleting.meta.id, deleting.revision); setDeleting(null); await refresh(); } catch (e) { setDeleting(null); setError(e.message); } finally { setBusy(false); } }}>{t('确认删除','Move to trash')}</button></>}><p>{t(`删除「${versionLabel(deleting)}」？`,`Move “${versionLabel(deleting)}” to the trash?`)}<br/>{t(`更新于 ${updatedAt(deleting)}。工程移入回收站，图片继续保留。`,`Updated ${updatedAt(deleting)}. The project moves to the trash. Its images are kept.`)}</p></Dialog>}
    {trash && <Dialog title={t('回收站','Trash')} onClose={() => setTrash(null)}>
      <p>{t('按所选版本恢复内容并生成新修订。已有同一工程时不会覆盖，回收副本和图片继续保留。','Restore a version as a new revision. Existing projects are never overwritten. The copy in the trash and its images are kept.')}</p>
      {!trash.length && <p>{t('回收站为空','Trash is empty')}</p>}
      {trash.map(p => {
        const exists=projects.some(item=>item.meta.id===p.meta.id);
        const action=exists?t('已有工程','Already in library'):t('恢复','Restore');
        return <div key={p.trashId} className="trash-project">
          <div><strong>{versionLabel(p)}</strong><span className="muted">{t('更新于','Updated')} {updatedAt(p)}</span></div>
          <button className="button" disabled={exists} aria-label={`${action} ${versionLabel(p)}`}
            onClick={async () => {
              try { await restoreProject(p.trashId); setTrash(null); await refresh(); }
              catch(e) { setError(e.message); setTrash(null); }
            }}>{action}</button>
        </div>;
      })}
    </Dialog>}
  </main>;
}
