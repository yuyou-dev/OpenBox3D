import {rigidReviewNote} from './catalog/rigidReview.js';
import {createPreviewSlot} from './render3d/previewSlot.js';
import {ThemeSwitch, PanelSwitch} from './ui/WorkspaceTools.jsx';
import {t, stockLabel, templateLabel, useLanguage} from './ui/language.js';
import { NotificationButton, useNotifications } from './status/Notifications.jsx';
import { SAVE_STATUS_TONES } from './status/notifications.js';
import { copyProjectName, createSaveSession } from './projects/saveSession.js';
import { WorkspaceConnection, changeLabel } from './agent/workspace/WorkspaceConnection.jsx';
import { useAgentWorkspace } from './agent/useAgentWorkspace.js';
import { useExportFiles } from './agent/useExportFiles.js';
import { WORKSPACES } from './ui/workspaceConfig.js';
import { PreviewLoading } from './ui/PreviewLoading.jsx';
import { IconHome, IconDownload, IconDeviceFloppy } from '@tabler/icons-react';
// 工程首页 + 工作台外壳：项目持久化、顶栏、四个工作区与状态栏
import React, { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { store, useStore, withheldLink } from './state/store.js';
import { geomOf, creaseSegsOf } from './dieline/geom.js';
import { rigidWrapGeomOf } from './dieline/rigidWrap.js';
import { rigidManufacturingView } from './dieline/rigidProduction.js';
import { roundTubeOverviewGeomOf } from './dieline/roundTubeOverview.js';
import { TPLS } from './dieline/templates.js';
import { initialBox } from './dieline/templateChange.js';
import { primaryTemplate } from './catalog/assortment.js';
import { boxCatalogEntryOf, selectionHeld, RIGID_HOLD } from './catalog/boxCatalog.js';
import { specialtyEntryOf } from './dieline/specialtyRegistry.js';
import { artworkStatusOf } from './design/artworkStatus.js';
import { warnsOf } from './design/layers.js';
import { ProjectHome } from './ui/ProjectHome.jsx';
import { edition } from './ui/EditionTools.jsx';
import { product } from './config/product.js';
import { persistDraft, clearDraft, openProjectWithDraft, chooseProjectFile, downloadProject, projectStateOf, projectContentKey, saveProject } from './projects/projects.js';
import { DEMO_MODE } from './config/runtime.js';

const StructureView = lazy(() => import('./ui/StructureView.jsx').then(m => ({ default: m.StructureView })));
const DesignView = lazy(() => import('./ui/DesignView.jsx').then(m => ({ default: m.DesignView })));
const ThreeView = lazy(() => import('./ui/ThreeView.jsx').then(m => ({ default: m.ThreeView })));
const OutputView = lazy(() => import('./ui/OutputView.jsx').then(m => ({ default: m.OutputView })));

const DEMO_PROJECT = {
  id: 'box3d-demo',
  name: '包装工程演示',
  createdAt: '',
  updatedAt: '',
  thumbnail: ''
};

const tabNames = {structure:'Structure',design:'Artwork',three:'3D & finish',output:'Export',review:'Review'};
const saveLabels = {
  '已保存':'Saved', '有修改':'Edited', '保存中…':'Saving…', '保存失败':'Save failed', '草稿保存失败':'Draft failed',
  '已导入':'Imported', '编辑后保存副本':'Edit to save a copy', '尚未存入项目库':'Unsaved example'
};

export function App() {
  useLanguage();
  const s = useStore();
  const notifications = useNotifications();
  const [entryProject] = useState(() => DEMO_MODE ? '' : new URLSearchParams(location.search).get('project') || '');
  const [entryExample] = useState(() => !entryProject && edition.readExample && new URLSearchParams(location.search).get('example'));
  const entryLoaded = useRef(false);
  const [page, setPage] = useState(() => entryProject || entryExample ? 'loading' : !withheldLink && !edition.readExample && new URLSearchParams(location.search).has('view') ? 'workspace' : 'home');
  const [project, setProject] = useState(() => DEMO_MODE && new URLSearchParams(location.search).has('view') ? DEMO_PROJECT : null);
  const [preview, setPreview] = useState(null);
  const example = preview && preview.id === project?.id ? preview.key : '';
  const [saveState, setSaveState] = useState('');
  const [saveError, setSaveError] = useState('');
  const notificationScope = page === 'workspace' ? project?.id || null : null;
  const previewSlot = React.useMemo(()=>notificationScope ? createPreviewSlot() : null, [notificationScope]);
  useEffect(()=>()=>previewSlot?.clear(), [previewSlot]);
  useEffect(() => notifications.setScope(notificationScope), [notificationScope, notifications]);
  useEffect(()=>{
    if(!s.editError)return;
    notifications.publish({id:'layer-protection',scope:notificationScope,kind:'action.failed',message:s.editError});
    store.set({editError:''});
  },[s.editError,notificationScope,notifications]);
  const reportProjectError = error => notifications.publish({ id: 'project-operation', scope: notificationScope, kind: 'project.failed', message: error.message, actions: [{ label: '知道了', run: () => notifications.resolve('project-operation', notificationScope) }] });
  useEffect(() => {
    // 旧链接不能把已下线的盒型带进下一份工程。保留合法工程、示例和它们的视图。
    const url=new URL(location.href);
    if(selectionHeld(boxCatalogEntryOf(url.searchParams.get('tpl')))){
      url.searchParams.delete('tpl');
      if(withheldLink)url.searchParams.delete('view');
      history.replaceState(history.state,'',url);
    }
    if (withheldLink) notifications.publish({id:'template-hold',scope:null,kind:'project.failed',message:t(RIGID_HOLD,'This rigid box is unavailable pending review. Existing files are for review only.')});
  },[notifications]);
  const m = store.mat();
  const g = geomOf(s, m.t);
  const fmt = v => g.rigidProduction?.fit?.kind ? Number(v.toFixed(5)) : Math.round(v * 10) / 10;
  const tplName = (TPLS.find(x => x.id === s.tpl) || TPLS[0]).name;
  const currentProductClass = boxCatalogEntryOf(s.tpl)?.productClass;
  const rigidOutput = currentProductClass === 'rigid-set-up-box';
  const fitmentOutput = currentProductClass === 'fitment-accessory';
  const specialtyOutput = !!specialtyEntryOf(s.tpl);
  const statusG = s.view==='design' && g.rigidProduction && s.designSheetMode!=='parts' ? rigidManufacturingView(g,'paper')
    : s.view === 'structure' && g.rigidProduction ? rigidManufacturingView(g, s.rigidSheetMode === 'board' ? 'board' : 'paper') : s.view === 'structure' && currentProductClass === 'paper-tube' && s.tubeSheetMode !== 'parts' ? roundTubeOverviewGeomOf(s, m.t) : s.view === 'structure' && rigidOutput && !specialtyOutput && s.rigidSheetMode !== 'board' ? rigidWrapGeomOf(s, m.t) : g;
  const sw = statusG.sbb[2] - statusG.sbb[0], sh = statusG.sbb[3] - statusG.sbb[1];
  const sizes = g.rigidProduction && (['review','three'].includes(s.view)||g.rigidProduction.fit&&statusG.productionView!=='board')
    ? g.rigidProduction.parts.filter(p=>p.kind==='wrap').map(p=>
        t(p.name,({'lid-wrap':'Lid wrap','sleeve-wrap':'Sleeve wrap','case-wrap':'Book cover wrap'})[p.id]||'Base wrap')+' '+fmt(p.w)+' × '+fmt(p.h)+' mm').join(' · ')
    : (rigidOutput ? t('排布范围 ','Layout extent ') : '')+fmt(sw)+' × '+fmt(sh)+' mm';
  const creaseSegs = creaseSegsOf(g);
  const artwork=artworkStatusOf(s.layers);
  const warnN = s.layers.filter(l=>l.visible!==false && l.opacity!==0).reduce((a, l) => a + warnsOf(l, creaseSegs, g.sbb).length, 0);
  const workStatus = s.view==='output' ? t('详见项目参数与导出检查','Check export details')
    : artwork.kind!=='artwork' ? t(artwork.label, artwork.kind==='empty'?'No artwork':'Check text') : warnN ? t(`图稿警示 ${warnN} 条`, `Artwork alerts · ${warnN}`) : t('图稿基础检查通过','Basic artwork check passed');
  const tabs = WORKSPACES;
  const [panel,setPanel] = useState('');
  useEffect(()=>setPanel(''),[s.view,project?.id]);

  useEffect(() => {
    if (!entryProject || entryLoaded.current) return;
    let active = true;
    const rawView = new URLSearchParams(location.search).get('view');
    const requestedView = rawView === 'lab' ? 'three' : rawView;
    const view = ['structure','design','material','three','review','output'].includes(requestedView) ? requestedView : 'design';
    (async () => {
      try {
        const doc = await openProjectWithDraft(entryProject), loaded = await projectStateOf(doc, view);
        if (!active) return;
        entryLoaded.current = true;
        // 素材解码完成并绑定保存身份后才进入工作台，避免初始空盒覆盖工程。
        store.reset(loaded); setProject(doc.meta); setSaveState('已保存'); setSaveError(''); setPage('workspace');
      } catch (e) { if (active) { setPage('home'); reportProjectError(e); } }
    })();
    return () => { active = false; };
  }, [entryProject]);

  useEffect(() => {
    if (DEMO_MODE || edition.navigation || page === 'loading' || s.view === edition.workspace) return;
    const url = new URL(location.href);
    if (page === 'workspace' && project?.id) { url.searchParams.set('project', project.id); url.searchParams.set('view', s.view); }
    else if (page === 'home') { url.searchParams.delete('project'); url.searchParams.delete('view'); }
    if (edition.readExample) url.searchParams.delete('example');
    history.replaceState(null, '', url);
  }, [page, project?.id, s.view]);

  const openSerial = useRef(0);
  const saveSession = useRef(null);
  const hotDraft = useRef();
  // 输入中的数字尚未写入工程。离开、保存或改选图层前先提交到所属对象。
  const pendingNumber = () => document.querySelector('.workspace input[data-number-draft]');
  const saveCurrent = () => {
    pendingNumber()?.blur();
    return saveSession.current?.commit() || Promise.resolve(null);
  };
  useEffect(() => {
    if (DEMO_MODE || page !== 'workspace' || !project) return;
    const session = createSaveSession({ getState: store.get, keyOf: projectContentKey, save: saveProject, meta: project,
      resumeState: hotDraft.current, persisted: !example, editing: () => !!pendingNumber(),
      onStatus: (status, error) => { setSaveState(status); if (error || status === '已保存') setSaveError(error); },
      onSaved: doc => { setPreview(null); setProject(doc.meta); }, persistDraft, clearDraft });
    hotDraft.current = undefined;
    saveSession.current = session;
    const unsubscribe = store.subscribe(session.changed);
    const leaving = e => { if (!session.canSync()) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', leaving);
    return () => {
      const unsaved = session.dispose();
      if (import.meta.hot) hotDraft.current = unsaved;
      unsubscribe();
      window.removeEventListener('beforeunload', leaving);
      if (saveSession.current === session) saveSession.current = null;
    };
  }, [page, project?.id]);
  const exportCurrent = async () => {
    const scope = project?.id || null, id = `export:${crypto.randomUUID()}`;
    try { await downloadProject(store.get(), project); }
    catch (error) { notifications.publish({ id, scope, kind: 'export.failed', message: error.message,
      actions: [{ label: '知道了', run: () => notifications.resolve(id, scope) }] }); }
  };
  const recoveryActions = scope => [
    { label: '保存副本', run: () => {
      if (store.get().projectId !== scope) return;
      return saveSession.current?.saveCopy(copyProjectName(project.name), doc => {
        notifications.resolve('save', scope);
        store.set({ projectId: doc.meta.id, projectOriginal: doc });
        setProject(doc.meta);
      });
    } },
    { label: '下载当前工程', run: exportCurrent },
  ];
  const agentWorkspace = useAgentWorkspace({ enabled: !DEMO_MODE && !product.live, page, projectId: project?.id, projectName: project?.name, store, saveSession,
    onConflict: message => notifications.publish({ id: 'save', scope: project.id, kind: 'sync.conflict', message, actions: recoveryActions(project.id) }),
    onSynced: (result, show) => {
      notifications.resolve('save', project.id);
      notifications.publish({id:'synced',scope:project.id,kind:'sync.applied',
        message: result ? project.name+' · '+result.revision.slice(0,8)+' · '+changeLabel(result.change) : '已接收外部保存版本',
        actions:result?.change?[{label:'查看差异',run:()=>{
          notifications.setOpen(false);
          return show();
        }}]:[]});
    }
  });
  useExportFiles(!DEMO_MODE, notificationScope);
  useEffect(() => {
    if (!project || page !== 'workspace') return;
    const scope = project.id;
    if (!saveError) { notifications.resolve('save', scope); return; }
    notifications.publish({ id: 'save', scope, kind: 'save.failed', message: saveError,
      actions: [{ label: '重试保存', run: saveCurrent }, ...recoveryActions(scope)] });
  }, [saveError, project?.id, page, notifications]);

  const createProject = async (tplId=primaryTemplate, name, {box}={}) => {
    const entry = boxCatalogEntryOf(tplId);
    if (entry?.availability !== 'available' || selectionHeld(entry) || (box && box.tpl!==tplId)) return;
    const serial = ++openSerial.current;
    store.reset({ ...(box || initialBox(tplId)), view:'structure', foldFromQuery:false, sel:null, selSeg:null, editMode:false, uiCrop:false });
    if (DEMO_MODE) {
      setProject({ ...DEMO_PROJECT, name: `${entry.name}演示` }); setSaveState('演示版'); setPage('workspace');
      return;
    }
    const stamp = new Date().toLocaleDateString(t('zh-CN','en-US'), { month: '2-digit', day: '2-digit' });
    try {
      const doc = await saveProject(store.get(), { name: name || `${templateLabel(entry.name)} ${stamp}` });
      if (serial !== openSerial.current) return;
      store.set({ projectId: doc.meta.id, projectOriginal: doc });
      setProject(doc.meta); setSaveState('已保存'); setSaveError(''); setPage('workspace');
    } catch (e) { reportProjectError(e); }
  };
  const readyToOpen = (serial, previous) => {
    if (serial !== openSerial.current || previous !== saveSession.current) return false;
    // The old editor remains interactive while the target images decode.
    if (previous && !previous.canSync()) throw Error('加载期间当前工程有修改，已取消切换。请先保存工程或下载备份。');
    return true;
  };
  const openProject = async (id, requestedView) => {
    const serial = ++openSerial.current, previous = saveSession.current;
    try {
      const doc = await openProjectWithDraft(id);
      const view = WORKSPACES.some(([key])=>key===requestedView) ? requestedView
        : matchMedia('(max-width: 560px)').matches && doc.design.layers.length ? 'review' : 'design';
      const loaded = await projectStateOf(doc, view);
      if (!readyToOpen(serial, previous)) return false;
      store.reset(loaded);
      setProject(doc.meta); setSaveState('已保存'); setSaveError(''); setPage('workspace');
      return true;
    } catch (e) { if (serial === openSerial.current) reportProjectError(e); return false; }
  };
  const savePaperCopy = DEMO_MODE ? null : async patch => {
    const session=saveSession.current,source=store.get();
    if(!session?.canSync())throw Error('请先完成当前工程的保存，再打开校对副本。');
    const copy=await saveProject({...source,...patch,projectThumbnail:''},{name:copyProjectName('整纸校对 · '+project.name)});
    if(session===saveSession.current && session.canSync()){
      await openProject(copy.meta.id,'design');
    }else throw Error('已保存整纸副本。当前工程有变化，请从项目首页打开副本。');
  };
  const importProject = async (read = chooseProjectFile, view, exampleKey) => {
    const serial = ++openSerial.current, previous = saveSession.current;
    try {
      const doc = await read();
      if (!doc || serial !== openSerial.current) return;
      const loaded = await projectStateOf(doc, view || (matchMedia('(max-width: 560px)').matches && doc.design.layers.length ? 'review' : 'design'), {importing:true});
      if (!readyToOpen(serial, previous)) return false;
      store.reset(loaded);
      if (DEMO_MODE) {
        setProject({ ...DEMO_PROJECT, name: `${doc.meta.name}（演示）` }); setSaveState('仅本次打开'); setPage('workspace');
        return;
      }
      if (exampleKey && product.live) {
        setPreview({id:doc.meta.id, key:exampleKey});
        setProject(doc.meta); setSaveState('编辑后保存副本'); setSaveError(''); setPage('workspace');
        return true;
      }
      const saved = await saveProject(store.get(), { name: doc.meta.name });
      if (serial !== openSerial.current) return;
      store.set({ projectId: saved.meta.id, projectOriginal: saved });
      setProject(saved.meta); setSaveState('已导入'); setSaveError(''); setPage('workspace');
      return true;
    } catch (e) { if (serial === openSerial.current) reportProjectError(e); return false; }
  };
  function openExample(key, view) {
    const tab = WORKSPACES.some(([name])=>name===view) ? view : 'three';
    return importProject(()=>edition.readExample(key),tab,key);
  }
  useEffect(() => {
    if (!entryExample) return;
    openExample(entryExample,new URLSearchParams(location.search).get('view'))
      .then(ok => { if (ok === false) setPage('home'); });
  },[entryExample]);
  const navigation = useRef(null);
  useEffect(() => {
    if (!edition.navigation) return;
    navigation.current = edition.navigation();
    return () => navigation.current.disconnect();
  },[]);
  useEffect(() => {
    if (page==='loading') return;
    navigation.current?.update({
      route:page==='workspace' ? {id:project?.id,example,view:s.view} : {},
      save:()=>saveSession.current?.canSync() || saveCurrent(),
      open:openProject, preview:openExample, home:()=>setPage('home'),
      cancel:()=>{ openSerial.current++; }
    });
  },[page,project?.id,example,s.view]);
  const dirty = saveSession.current?.dirty() || saveState==='保存中…';
  const backHome = async () => {
    // Reading a clean project must not invalidate pending plans or signed revisions.
    if (!DEMO_MODE && project && !saveSession.current?.canSync() && !(await saveCurrent())) return;
    openSerial.current++;
    setPage('home');
  };

  if (page === 'loading') return <div className="loading-screen" role="status"><img src={product.logo} alt="" /><h1>{t('盒子工作台','Box workspace')}</h1><p>{t('正在打开工程与图层…','Opening project and layers…')}</p></div>;
  if (s.view === edition.workspace && edition.Workspace) return <edition.Workspace />;
  if (page === 'home') return <ProjectHome appliedPlanId={agentWorkspace.connection?.binding?.lastResult?.planId} codexStatus={<><NotificationButton />{!DEMO_MODE && !product.live && <WorkspaceConnection workspace={agentWorkspace} />}</>} demoMode={DEMO_MODE} onCreate={createProject} onOpen={openProject} onImport={() => importProject()} onExample={openExample} onRecover={importProject} />;

  return (
    <div className="workspace" onPointerDownCapture={e => {
      const input = pendingNumber();
      if (input && input !== e.target) input.blur();
    }}>
      <header className="workspace-header">
        <div className="workspace-brand"><img src={product.logo} alt="" /><span className="product-mark">SUVA / {product.mark}</span></div>
        <button className="button" onClick={backHome}><IconHome size={16} />{t('项目','Home')}</button>
        <nav className="segmented" aria-label={t('工作区','Workspace')}>{tabs.map(([id, label]) => <button key={id} aria-pressed={s.view === id || (id === 'three' && s.view === 'material')} onClick={() => store.set({ view: id, ...(id === 'three' ? { check: 'art' } : {}) })}>{t(label, tabNames[id] || label)}</button>)}</nav>
        <div className="workspace-document">
          {rigidOutput && <b className="review-only" title={g.rigidProduction?.fit?t('未经工厂签样','No factory approval'):rigidReviewNote(s.tpl,g.rigidProduction)}>{g.rigidProduction?.fit?t('L1 设计审稿 · 禁止投产','L1 proof only · Do not print'):t('仅供校对 · 禁止投产','Review only · Do not print')}</b>}
          <strong title={project?.name}>{project?.name || t('未保存设计','Unsaved design')}</strong>
          <span role="status" className={SAVE_STATUS_TONES[saveState] || 'muted'}>{t(saveState, saveLabels[saveState] || saveState)}</span>
          <span role="status" className="number-pending">{t('回车应用 · Esc 取消','Enter applies · Esc cancels')}</span>
        </div>
        <div className="workspace-actions">{edition.LanguageSwitch && <edition.LanguageSwitch compact/>}<ThemeSwitch/><NotificationButton />{!DEMO_MODE && !product.live && <WorkspaceConnection key={project?.id} workspace={agentWorkspace} projectId={project?.id} />}<button className="button" aria-label={t('保存','Save')} title={t('保存','Save')} disabled={!project} onClick={saveCurrent}><IconDeviceFloppy size={16} /><span>{t('保存','Save')}</span></button><button className="button" aria-label={t('工程文件','Download project')} title={t('工程文件','Download project')} disabled={!project} onClick={exportCurrent}><IconDownload size={16} /><span>{t('工程文件','Project file')}</span></button></div>
      </header>
      <PanelSwitch view={s.view} panel={panel} setPanel={setPanel}/>
      <div className="workspace-content" data-view={s.view} data-panel={panel}><Suspense fallback={s.view === 'three' || s.view === 'material' || s.view === 'review' ? <div className="preview-startup"><PreviewLoading /></div> : <p className="notice">{t('正在加载工作区…','Loading workspace…')}</p>}>
        {s.view === 'structure' && <StructureView onPaperCopy={savePaperCopy} />}
        {s.view === 'design' && <DesignView onPaperCopy={savePaperCopy} present={agentWorkspace.present} dirty={dirty} />}
        {(s.view === 'three' || s.view === 'material' || s.view === 'review') && <ThreeView present={agentWorkspace.present} previewSlot={previewSlot} key={notificationScope}/>}
        {s.view === 'output' && <OutputView key={notificationScope} dirty={dirty} />}
      </Suspense></div>

      <footer className="workspace-status"><span>{templateLabel(tplName)} · {stockLabel(m.name)} · {sizes}</span><span>{g.rigidProduction?.fit ? t('L1 · 名义尺寸 · 未经工厂签样','L1 · Nominal sizes · No factory approval') : rigidOutput ? t('旧稿校对 · 未经工厂签样','Legacy proof · No factory approval') : <>{workStatus} · {t('制造待核型','Fit unverified')}</>}</span></footer>
      {edition.Notice && <edition.Notice />}
    </div>
  );
}
