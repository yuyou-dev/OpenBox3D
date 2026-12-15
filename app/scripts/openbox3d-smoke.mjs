// The default check reads the installed plugin. Only --create writes a project.
import { check, version } from '../../plugins/openbox3d/runtime.mjs';
import { connectMcp } from './plugin/client.mjs';
import { checkInstalled, checkStatus, managedCache, online, root, sourceIdentity, sourcePlugin } from './plugin/companion.mjs';

const flags = process.argv.slice(2);
check(flags.every(arg => ['--source','--create'].includes(arg)), 'USAGE',
  'Use --source to test the source checkout or --create to add a new draft.');
const direct = flags.includes('--source');
const expected = await online();
const folder = direct ? sourcePlugin : managedCache();
if (direct) sourceIdentity(root);
else checkInstalled(folder);
const {call, tools, close} = await connectMcp(folder,{direct});
try {
  const status = await call('box3d_status');
  checkStatus(status,expected);
  const {domains} = await call('box3d_capabilities');
  const structure = {tpl:'ste',box:{L:80,W:40,H:120}};
  const catalog = await call('box3d_catalog',structure);
  const panels = catalog.geometry.panels.map(panel => panel.panelId);
  check(panels.includes('front') && panels.includes('back') && catalog.geometry.unit === 'mm',
    'GEOMETRY','Missing the expected carton panels.');
  const result = {version,url:status.origin,entry:folder,tools:tools.length,domains,panels};
  if (flags.includes('--create')) result.draft = await firstDraft(call,structure);
  console.log(JSON.stringify(result,null,2));
} finally { await close(); }

async function firstDraft(call,structure) {
  const recipe = await call('box3d_capabilities',{domain:'pattern'});
  check(recipe.unit === 'mm', 'PATTERN', 'Check the active pattern contract.');
  const text = (panelId,v,content,size) => ({
    kind:'text',placement:{panelId,v},content,size,color:'#183D37',weight:500
  });
  const plan = await call('box3d_prepare',{
    action:'create',name:'春涧 · First steep',...structure,
    layers:[
      {...text('front',.24,'春涧',13),finish:'foil',color:'#AD792B'},
      text('front',.36,'F I R S T   S T E E P',3),
      {kind:'image',name:'水纹 · Ripples',placement:{panelId:'front',v:.64},
        pattern:{w:60,h:36,paths:[{x:0,y:6,dx:60,copies:20,stepY:1.22,width:.23,
          colors:['#2F6154','#437763','#547056'],vectors:[
            {rx:0,ry:3.5,frequency:1.2,phaseStep:7},
            {rx:0,ry:1.3,frequency:2.2,phaseStep:-6}
          ]}]}},
      text('front',.88,'春 茶  /  S P R I N G',3),
      text('back',.31,'一盏春涧',6),
      text('back',.45,'静候茶叶舒展',3.8),
      text('back',.54,'Sip slowly.',3.5)
    ],
    materials:[{category:'emboss',direction:'up',mode:'overlay',target:{scope:'layers',layerIds:[1]}}]
  });
  check(plan.summary.mode === 'new-project' && !plan.applied &&
    plan.print.plates.some(p => p.key === 'foil') && plan.print.plates.some(p => p.key === 'emboss-up'),
    'PLAN','Unexpected first draft. Check the planned plates before applying.');
  const {projectId:id,revision,openUrl,reviewUrl} = await call('box3d_apply',{planId:plan.planId,digest:plan.digest});
  const draft = await call('box3d_project',{id});
  const review = await call('box3d_inspect',{id});
  const layers = draft.project.design.layers;
  check(draft.revision === revision && review.revision === revision && draft.project.meta.agentPlanId === plan.planId,
    'STALE','Read the latest saved revision.');
  check(layers.some(layer => layer.pattern && layer.imgSrc) &&
    layers.some(layer => layer.finish === 'emboss' && layer.finishLink?.sourceLayerId === 1),
    'DESIGN','Check the editable pattern and linked relief in the saved project.');
  return {id,revision,openUrl,reviewUrl,planId:plan.planId,layers:layers.length,
    plates:draft.print.plates.map(p => p.key),preflight:review.preflight,
    verified:'saved draft only · open the workbench to check the page and appearance'};
}
