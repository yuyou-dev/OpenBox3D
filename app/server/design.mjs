import { isDeepStrictEqual } from 'node:util';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { loadImage } from '@napi-rs/canvas';
import { z } from 'zod';
import { geomOf } from '../src/dieline/geom.js';
import { TPLS, MATS } from '../src/dieline/templates.js';
import { bboxOfPts, reflowLayersToContainers } from '../src/design/containers.js';
import { FIN } from '../src/design/layers.js';
import { detached, syncLinks } from '../src/design/links.js';
import { platePlan } from '../src/export/separations.js';
import { inspectDelivery } from '../src/export/delivery.js';
import { PAPER_PRESETS, FILM_PRESETS } from '../src/render3d/presets.js';
import { DEFAULT_MATERIAL } from '../src/render3d/materialPresets.js';
import { blank } from '../src/projects/projects.js';
import { check, readJSON, root, sha } from './config.mjs';
import { sameDesign, validate } from './library.mjs';
import { waveImage, waveRecipe } from './pattern.mjs';

const templates = z.enum(TPLS.map(t => t.id));
const boardIds = z.enum(MATS.map(m => m.id));
const mm = z.number().positive().max(2000);
const unit = z.number().min(0).max(1);
const id = z.union([z.string().min(1), z.number().int()]);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const finish = z.enum(Object.keys(FIN));
const direction = z.enum(['up', 'down']);
const boxSchema = z.strictObject({
  L:mm, W:mm, H:mm, matId:boardIds,
  bleed:z.number().min(0).max(100), glue:z.number().min(0).max(100)
}).partial();
const placement = z.strictObject({
  panelId:z.string(), u:unit.optional(), v:unit.optional(),
  dxMm:z.number().optional(), dyMm:z.number().optional(),
  across:z.array(z.string()).optional(), angle:z.number().optional()
});
const patch = z.strictObject({
  name:z.string(), panelId:z.string().nullable(), content:z.string(), color,
  x:z.number(), y:z.number(), rot:z.number(), size:mm, w:mm, h:mm,
  font:z.string(), weight:z.number().int().min(100).max(900),
  scaleX:z.number().positive(), scaleY:z.number().positive(),
  opacity:unit, visible:z.boolean(), locked:z.boolean(),
  finish, embDir:direction, pattern:waveRecipe, placement
}).partial();
const materialPatch = z.strictObject({
  paper3d:z.enum(PAPER_PRESETS.map(p => p.id)),
  film3d:z.enum(FILM_PRESETS.map(f => f.id)),
  paperTint3d:z.union([color,z.literal('')]), surfaceRoughness:z.number().min(0.12).max(1),
  grainStrength:z.number().min(0).max(1.2), grainScale:z.number().min(3).max(20),
  foilColor3d:color, silverColor3d:color, holoColor3d:color, foilMetalness3d:unit,
  foilRoughness3d:z.number().min(0.04).max(0.65), uvClearcoat3d:unit,
  uvRoughness3d:z.number().min(0.02).max(0.7), embDepth:z.number().min(0.05).max(1.5)
}).partial();

const examples = {tea:'ste', mist:'drawer', cocoa:'sleeve'};
const exampleFile = name => path.join(root, 'examples', name + '.boxproj');
const defaults = blank('Untitled').box;
const board = box => MATS.find(m => m.id === (box.matId || defaults.matId));
const geometry = box => geomOf({...defaults, ...box}, board(box).t);
const panelAngle = {top:0, bottom:180, left:-90, right:90};
const plateList = project => platePlan({...project.design, embDir:project.appearance?.embDir});

export const catalogSchema = z.strictObject({
  scope:z.enum(['featured', 'all']).optional(), tpl:templates.optional(), box:boxSchema.optional()
});
export const prepareSchema = z.strictObject({
  action:z.enum(['create', 'copy', 'edit']),
  bindingId:z.string().optional(), id:z.string().optional(), revision:z.string().optional(),
  name:z.string().trim().min(1).max(100).optional(),
  example:z.enum(Object.keys(examples)).optional(), tpl:templates.optional(), box:boxSchema.optional(),
  materials:materialPatch.optional(),
  layers:z.array(patch.extend({id:id.optional(), kind:z.enum(['text', 'shape', 'image'])})).optional(),
  updates:z.array(z.strictObject({id, patch})).optional(), remove:z.array(id).optional(),
  links:z.array(z.strictObject({sourceId:id, finish, id:id.optional(), embDir:direction.optional(), name:z.string().optional()})).optional(),
  unlinkFinishLayerIds:z.array(id).optional(),
  preserve:z.strictObject({layerIds:z.array(id)}).optional(),
  reviewOnly:z.boolean().optional()
});

function geometryInfo(box) {
  const g = geometry(box);
  return {
    unit:'mm', bounds:g.sbb, board:board(box),
    panels:g.panels.map(({panelId, pts, up, role, surface, heroBox}) => ({
      panelId, up, angle:panelAngle[up] ?? 0, role, surface, bounds:bboxOfPts(pts), heroBox, pts
    }))
  };
}

export function catalog({scope, tpl, box}) {
  const examplesAvailable = Object.keys(examples).filter(key => existsSync(exampleFile(key)));
  const result = {
    templates:TPLS.filter(t => scope !== 'featured' || Object.values(examples).includes(t.id)),
    examples:examplesAvailable.map(key => ({key, tpl:examples[key]})), boards:MATS,
    delivery:['structure', 'rgb', 'finish plates', 'diagnostics'], production:'unverified'
  };
  if (!tpl) return result;
  const params = {...defaults, ...box, tpl};
  return {...result, box:params, geometry:geometryInfo(params)};
}

export function materialChoices() {
  return {boards:MATS, papers:PAPER_PRESETS, films:FILM_PRESETS, finishes:FIN,
    production:'unverified', note:'A surface preset does not select structural board thickness.'};
}

// Placement is centered on the panel in reading coordinates. Across-panel
// artwork is explicitly unbound and spans only consecutive whole creases.
function place(layer, anchor, g) {
  const sequence = [anchor.panelId, ...(anchor.across || [])].map(id => {
    const panel = g.panels.find(p => p.panelId === id);
    check(panel, 'PANEL', 'Read catalog for a valid panelId');
    return panel;
  });
  const [first] = sequence;
  const [left, top, right, bottom] = bboxOfPts(sequence.flatMap(p => p.pts));
  for (let i = 1; i < sequence.length; i++) {
    const prev = sequence[i - 1], next = sequence[i];
    const [, y1, edge, y2] = bboxOfPts(prev.pts), [other, a, , b] = bboxOfPts(next.pts);
    const crease = g.segs.some(s => s.t === 'crease' && s.pts.length === 2 &&
      s.pts.every(([x]) => x === edge) && Math.min(...s.pts.map(p => p[1])) === y1 &&
      Math.max(...s.pts.map(p => p[1])) === y2);
    check(crease && prev.pts.length === 4 && next.pts.length === 4 && y1 === a && y2 === b && edge === other && first.up === next.up,
      'NOT_ADJACENT', 'Use adjacent rectangular panels from left to right on the sheet');
  }
  const angle = panelAngle[first.up] ?? 0;
  const radians = angle * Math.PI / 180;
  const swapped = Math.abs(angle) === 90;
  const du = ((anchor.u ?? 0.5) - 0.5) * (swapped ? bottom - top : right - left) + (anchor.dxMm ?? 0);
  const dv = ((anchor.v ?? 0.5) - 0.5) * (swapped ? right - left : bottom - top) + (anchor.dyMm ?? 0);
  const cx = (left + right) / 2 + du * Math.cos(radians) - dv * Math.sin(radians);
  const cy = (top + bottom) / 2 + du * Math.sin(radians) + dv * Math.cos(radians);
  layer.panelId = sequence.length > 1 ? null : first.panelId;
  layer.rot = angle + (anchor.angle ?? 0);
  layer.x = layer.kind === 'text' ? cx : cx - layer.w / 2;
  layer.y = layer.kind === 'text' ? cy + layer.size * 0.345 : cy - layer.h / 2;
}

function writeLayer(layer, update, g) {
  const {placement, ...values} = update;
  const keys = Object.keys(values);
  if (layer.locked) check(keys.length === 1 && values.locked === false && !placement,
    'LOCKED', 'Unlock this layer separately before editing');
  if (layer.sourceId != null) check(!placement && keys.every(k =>
    ['name', 'locked', 'visible', 'finish', 'embDir'].includes(k)),
    'LINKED', 'Edit the source or unlink this finish first / 请编辑原稿或先解除关联');
  if (placement) check(!keys.some(k => ['x','y','rot','panelId'].includes(k)),
    'PLACEMENT', 'Use placement or sheet coordinates, not both');
  if (layer.kind !== 'text') check(!keys.some(k => ['size','font','weight','scaleX','scaleY'].includes(k)),
    'KIND', 'Use font fields on a text layer only');
  if (layer.kind === 'text') check(!keys.some(k => ['w','h'].includes(k)), 'KIND', 'Use size in mm for text');
  if (values.pattern) check(layer.kind === 'image', 'KIND', 'A wave recipe requires an image layer');
  const result = {...layer, ...values};
  if (values.pattern) Object.assign(result, waveImage(result.w, result.h, values.pattern));
  if (placement) place(result, placement, g);
  return result;
}

function materialize(doc, input) {
  const g = geometry(doc.box);
  let layers = doc.design.layers;
  const existing = key => {
    const layer = layers.find(l => l.id === key);
    check(layer, 'MISSING_LAYER', 'Layer not found. Check the ID and its type.');
    return layer;
  };
  const removed = new Set(input.remove || []);
  for (const key of removed) existing(key);
  for (const key of input.unlinkFinishLayerIds || []) {
    const layer = existing(key);
    check(layer.sourceId != null && !layer.locked, 'UNLINK', 'Choose an unlocked linked finish');
    layers[layers.indexOf(layer)] = detached(layer);
  }
  const updated = new Set();
  for (const edit of input.updates || []) {
    const layer = existing(edit.id);
    check(!updated.has(edit.id) && !removed.has(edit.id) && !removed.has(layer.sourceId),
      'DUPLICATE', 'Specify each target once, without deleting it');
    updated.add(edit.id);
    layers[layers.indexOf(layer)] = writeLayer(layer, edit.patch, g);
  }
  let seq = Math.max(doc.design.seq || 1, 1);
  const ids = new Set(layers.map(l => l.id));
  const allocate = explicit => {
    while (ids.has(seq)) seq++;
    const next = explicit ?? seq++;
    check(!ids.has(next), 'DUPLICATE', 'Choose an unused layer ID');
    ids.add(next);
    if (typeof next === 'number') seq = Math.max(seq, next + 1);
    return next;
  };
  for (const {id:explicit, kind, ...values} of input.layers || []) {
    check(values.placement || (values.x != null && values.y != null), 'POSITION', 'Set placement or both x and y');
    if (kind !== 'text') check(values.w && values.h, 'SIZE', 'Specify w and h in mm');
    if (kind === 'image') check(values.pattern, 'IMAGE', 'Use a wave recipe or import the picture in the workbench');
    const layer = {id:allocate(explicit), kind, finish:'none', visible:true, color:'#135746'};
    if (kind === 'text') {
      check(values.content?.trim(), 'TEXT', 'Add the text content');
      Object.assign(layer, {size:6, font:'Noto Sans SC', weight:400});
    }
    layers.push(writeLayer(layer, values, g));
  }
  for (const link of input.links || []) {
    const source = existing(link.sourceId);
    check(source.sourceId == null && !removed.has(link.sourceId) && link.finish !== 'none',
      'LINK', 'Choose a source layer and a finish');
    layers.push({...link, id:allocate(link.id), visible:true});
  }
  doc.design.layers = syncLinks(layers.filter(l => !removed.has(l.id)));
  if (input.layers?.length || input.links?.length) doc.design.seq = seq;
}

function surface(base, patch) {
  const next = {...base};
  if (patch.paper3d) {
    const p = PAPER_PRESETS.find(t => t.id === patch.paper3d);
    Object.assign(next, {surfaceRoughness:p.roughness, grainStrength:p.grainStrength, grainScale:p.grainMm, paperTint3d:''});
  }
  if (patch.film3d) {
    const f = FILM_PRESETS.find(t => t.id === patch.film3d);
    Object.assign(next, {filmClearcoat3d:f.clearcoat, filmClearcoatRoughness3d:f.clearcoatRoughness,
      filmRoughnessFactor3d:f.roughnessFactor, filmSheen3d:f.sheen});
  }
  return {...next, ...patch};
}

export function design(input, original) {
  let seed = original;
  if (input.example) {
    check(!original && existsSync(exampleFile(input.example)), 'EXAMPLE', 'Choose an installed example when creating a project');
    seed = readJSON(exampleFile(input.example));
  }
  const doc = seed ? structuredClone(seed) : blank(input.name, {tpl:input.tpl || 'ste'});
  if (input.name) doc.meta.name = input.name;
  check(!input.tpl || input.tpl === doc.box.tpl, 'TEMPLATE', 'Create a new project to change template');
  if (input.box) {
    const next = {...doc.box, ...input.box};
    if (['L','W','H','matId'].some(k => next[k] !== doc.box[k])) {
      check(!Object.keys(doc.box.ovr || {}).length && !Object.keys(doc.box.typeOvr || {}).length,
        'DIELINE', 'Inspect manual dieline changes before resizing in the workbench');
      doc.design.layers = reflowLayersToContainers(doc.design.layers, geometry(doc.box), geometry(next));
    }
    doc.box = next;
  }
  if (input.materials) {
    doc.appearance ||= {};
    doc.appearance.material = surface(doc.appearance.material, input.materials);
  }
  materialize(doc, input);
  validate(doc);
  if (seed) {
    for (const layer of seed.design.layers.filter(l => l.locked)) {
      const current = doc.design.layers.find(l => l.id === layer.id);
      check(current && isDeepStrictEqual(layer, {...current, locked:true}), 'LOCKED',
        'This change would affect a locked layer or linked finish');
    }
  }
  const protectedIds = input.preserve?.layerIds || [];
  for (const layerId of protectedIds) {
    const layer = seed?.design.layers.find(l => l.id === layerId);
    check(layer && isDeepStrictEqual(layer, doc.design.layers.find(l => l.id === layerId)),
      'PROTECTED', 'Protected layer absent or changed');
  }
  check(input.action !== 'edit' || !sameDesign(original, doc), 'NO_CHANGE', 'No change. Revision retained. / 内容未变，保留当前修订');
  return {doc, change:diff(original, doc, protectedIds), plates:plateList(doc)};
}

function diff(before, doc, protectedIds) {
  const oldLayers = new Map((before?.design.layers || []).map(l => [l.id, l]));
  const added = [], updated = [];
  for (const layer of doc.design.layers) {
    const prev = oldLayers.get(layer.id);
    if (!prev) added.push(layer.id);
    else {
      const fields = [...new Set([...Object.keys(prev), ...Object.keys(layer)])]
        .filter(k => !isDeepStrictEqual(prev[k], layer[k]));
      if (fields.length) updated.push({id:layer.id, fields});
      oldLayers.delete(layer.id);
    }
  }
  const fields = ['box','appearance','scene'].filter(k => !isDeepStrictEqual(before?.[k], doc[k]));
  if (before?.meta.name !== doc.meta.name) fields.push('name');
  return {added, updated, removed:[...oldLayers.keys()], protected:protectedIds, fields};
}

// The portable format preserves arbitrary legacy metadata. Tool responses
// describe the drawing without forwarding imported metadata or image bytes.
const fields = (item, keys) => Object.fromEntries(keys.filter(key => Object.hasOwn(item,key)).map(key => [key,item[key]]));
export const boxInfo = box => box && fields(box, Object.keys(defaults));
const layerKeys = ['id','sourceId','kind','name','panelId','content','color','x','y','w','h','rot','size',
  'font','weight','scaleX','scaleY','opacity','visible','locked','finish','embDir','crop','imgW','imgH','pxw','maskMode'];

export function projectInfo({project, revision}) {
  const {id, name} = project.meta;
  const layers = project.design.layers.map(l => {
    const layer = fields(l, layerKeys);
    if (l.imgSrc) layer.image = l.imgSrc.startsWith('data:') ? sha(l.imgSrc) : 'missing';
    if (l.pattern) layer.pattern = fields(l.pattern,Object.keys(waveRecipe.shape));
    return layer;
  });
  const mat = project.appearance?.material;
  return {id, name, revision, box:boxInfo(project.box), layers, material:mat && fields(mat,Object.keys(DEFAULT_MATERIAL)),
    geometry:geometryInfo(project.box), plates:plateList(project)};
}

// Decode only validated inline bytes. Never pass user URLs, paths or markup to a decoder.
export async function inspect({project, revision}) {
  const layers = [];
  validate(project);
  for (const layer of project.design.layers) {
    if (layer.kind !== 'image' || !layer.imgSrc?.startsWith('data:')) {
      layers.push(layer);
      continue;
    }
    try {
      const bytes = Buffer.from(layer.imgSrc.split(',')[1], 'base64');
      const img = await loadImage(bytes);
      layers.push({...layer, img});
    } catch { layers.push(layer); }
  }
  const report = inspectDelivery({...defaults, ...project.box, layers, embDir:project.appearance?.embDir}, board(project.box));
  return {id:project.meta.id, revision, ...report};
}
