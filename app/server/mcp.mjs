import { randomUUID } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { check, LocalError, sha, version } from './config.mjs';
import { boxInfo, catalog, catalogSchema, design, inspect, materialChoices, prepareSchema, projectInfo } from './design.mjs';
import { waveImage, waveRecipe } from './pattern.mjs';

const nonempty = z.string().min(1);
const fields = shape => z.strictObject(shape);
const empty = fields({});
const project = fields({id:nonempty});
const target = fields({id:nonempty, revision:nonempty, bindingId:nonempty});
const plan = fields({planId:nonempty, digest:nonempty});
const read = {readOnlyHint:true, destructiveHint:false, openWorldHint:false};
const stage = {...read, readOnlyHint:false};
const write = {...stage, destructiveHint:true};
const capabilities = {
  units:'mm', format:'box3d-project v1', storage:'local workbench',
  layers:['text', 'shape', 'image with wave recipe'],
  placement:'Use sheet x,y or placement with panelId, u,v and optional dxMm,dyMm,angle. u,v give center fractions from the reading top left. Across follows complete vertical creases to the right on the sheet.',
  finishes:'Set finish on the drawing. Add another plate with links:[{sourceId,finish}]. Linked content follows its source. Remove by exact plate layer ID.',
  plans:'For a preview only, use reviewOnly. For edits bind a specific foreground page, then prepare and apply once. Read context to confirm the exact applied plan and revision.',
  delivery:'The bound browser makes draft PDFs and plates. Read exports for the archived ZIP, hashes and diagnostics. No press approval or ICC proof.',
  privacy:'Project text and design metadata returned by tools are visible to the calling host. No image bytes are returned.'
};

function plansFor({library, workspace, status}) {
  const plans = new Map();
  function source(input, client) {
    if (input.action === 'create') {
      check(!input.id && !input.revision && !input.bindingId && input.name, 'CREATE',
        'Give the new project a name. Omit existing project and binding IDs.');
      return {};
    }
    check(target.safeParse({id:input.id, revision:input.revision, bindingId:input.bindingId}).success,
      'TARGET', 'Provide the bound project ID, bindingId and revision');
    const page = workspace.writable(input, client);
    const entry = library.get(input.id);
    check(entry.revision === input.revision, 'STALE', 'Reopen and review the latest project revision', 409);
    return {page, original:entry.project};
  }

  function prepare(input, client) {
    const {original} = source(input, client);
    const {doc, change, plates} = design(input, original);
    const summary = {action:input.action, name:doc.meta.name, box:boxInfo(doc.box), change, plates};
    if (input.reviewOnly) return {reviewOnly:true, summary, draft:projectInfo({project:doc})};
    const planId = randomUUID();
    const digest = sha(JSON.stringify({planId, input, doc}));
    plans.set(planId, {digest, clientId:client.id, doc, input, change});
    // Keep recent retries idempotent. An absent plan always fails closed.
    if (plans.size > 100) plans.delete(plans.keys().next().value);
    return {planId, digest, summary};
  }

  function apply({planId, digest}, client) {
    const saved = plans.get(planId);
    check(saved?.digest === digest && saved.clientId === client.id, 'PLAN', 'Use the exact plan from this connection or prepare again', 409);
    if (saved.receipt) return saved.receipt;
    const {doc, input, change} = saved;
    const {page} = source(input, client);
    const edit = input.action === 'edit';
    const next = library.save({project:doc, revision:input.revision}, edit ? input.id : undefined);
    const id = next.project.meta.id;
    const receipt = {
      planId, projectId:id, id, revision:next.revision, action:input.action,
      openUrl:status.url + '/?project=' + id + '&view=three',
      appliedAt:new Date().toISOString(), change, acknowledgement:edit ? 'pending' : 'open-project'
    };
    plans.set(planId, {digest, clientId:client.id, receipt});
    if (edit) workspace.notify(page, receipt);
    return receipt;
  }
  return {prepare, apply};
}

function toolsFor({library, workspace, status}, plans, client) {
  const openUrl = id => status.url + '/?project=' + id + '&view=three';
  const tools = [
    ['status', 'Identify this local OpenBox3D application, stdio plugin and workbench address.', empty, read,
      () => ({...status, client:{version:client.version, pluginVersion:client.pluginVersion}})],
    ['capabilities', 'Read workflow, placement, finish and delivery limits.', empty, read, () => capabilities],
    ['catalog', 'List actual box structures, boards and example keys. Pass tpl and box for sheet panels and reading directions in mm.',
      catalogSchema, read, catalog],
    ['materials', 'Discover supported stock, paper, film and finish choices. Appearance is not a manufacturing certificate.',
      empty, read, materialChoices],
    ['pattern', 'Check a 300 dpi wave recipe in mm, then pass the recipe as pattern on an image layer. No file is written.',
      fields({w:z.number(), h:z.number(), pattern:waveRecipe}), read, ({w,h,pattern}) => {
        const {imgSrc, ...result} = waveImage(w,h,pattern);
        return {...result, sha256:sha(Buffer.from(imgSrc.split(',')[1], 'base64'))};
      }],
    ['projects', 'List local projects with unique IDs. Never select a target by name alone.', empty, read,
      () => ({projects:library.list().map(({thumbnail,box,...info}) => ({...info,box:boxInfo(box)}))})],
    ['project', 'Read one project, its typed layer IDs, revision, geometry, finish plates and openUrl.', project, read,
      ({id}) => ({...projectInfo(library.get(id)), openUrl:openUrl(id)})],
    ['inspect', 'Check saved artwork, decoded inline image DPI, bleed settings and plate candidates. Review actual output separately.',
      project, read, ({id}) => inspect(library.get(id))],
    ['context', 'List live browser tabs or read the bound tab, selected layer, dirty flags and matching submission receipt.',
      fields({bindingId:nonempty.optional()}), read, ({bindingId}) => workspace.context(bindingId, client)],
    ['bind', 'Bind a specific local workbench tab and project to this task. Use IDs observed in context and the visible page.',
      fields({taskId:nonempty, sessionId:nonempty, projectId:nonempty}), stage, input => workspace.bind(input, client)],
    ['prepare', 'Stage create, edit or copy. Use example:tea for a complete editable draft. For an edit use exact id, bindingId and revision. Use reviewOnly to return a proposal without an applicable plan.',
      prepareSchema, stage, input => plans.prepare(input, client)],
    ['apply', 'Commit the prepared plan once. Inspect context for a matching foreground receipt. A saved response is not a visible-page receipt.',
      plan, write, input => plans.apply(input, client)],
    ['export', 'Request a draft ZIP from the bound browser. Read context and exports for its completion. Keep the page in the foreground.',
      target, stage, input => {
        check(library.get(input.id).revision === input.revision, 'STALE', 'Export the current revision');
        return workspace.requestExport(input, client);
      }],
    ['exports', 'List ZIP downloads for this project. Recheck an archive and its PDF hashes by key, defaulting to the latest.',
      fields({id:nonempty, key:nonempty.optional()}), read, ({id, key}) => {
        const {revision} = library.get(id);
        const list = library.listExports(id).map(item => ({
          ...item, key:item.url.split('/').pop(), url:status.url + item.url, current:item.revision === revision
        }));
        const chosen = key || list[0]?.key;
        const verified = chosen ? library.readExport(id, chosen) : null;
        return {id, revision, exports:list, verifiedKey:chosen, report:verified?.report};
      }]
  ];
  return tools.map(([name, description, inputSchema, annotations, run]) =>
    ({name:'box3d_' + name, description, inputSchema, annotations, run}));
}

export function toolInventory() {
  return toolsFor({}, {}, {}).map(({name, description, annotations}) => ({name, description, ...annotations}));
}

function result(data, isError = false) {
  const text = JSON.stringify(data, (_,v) => typeof v === 'string' && /data:image\//i.test(v) ? '[embedded image]' : v);
  return {content:[{type:'text', text}], structuredContent:JSON.parse(text), isError};
}

export function createAgent(context) {
  const plans = plansFor(context);
  return {
    async request(req, res, input) {
      const client = {
        id:req.headers['x-openbox3d-client'],
        version:req.headers['x-openbox3d-version'],
        pluginVersion:req.headers['x-openbox3d-plugin']
      };
      check(client.id && client.version === version && client.pluginVersion === version,
        'VERSION', 'Reinstall this version of the local companion', 409);
      const mcp = new McpServer({name:'openbox3d', version});
      for (const {name, description, inputSchema, annotations, run} of toolsFor(context, plans, client)) {
        mcp.registerTool(name, {description, inputSchema, annotations}, async args => {
          try { return result(await run(args)); }
          catch (error) {
            if (error instanceof LocalError) return result({code:error.code, error:error.message}, true);
            return result({code:'LOCAL', error:'Check parameters, limits and local storage. No external service was called.'}, true);
          }
        });
      }
      const transport = new StreamableHTTPServerTransport({sessionIdGenerator:undefined, enableJsonResponse:true});
      await mcp.connect(transport);
      res.once('close', () => mcp.close());
      await transport.handleRequest(req, res, input);
    }
  };
}
