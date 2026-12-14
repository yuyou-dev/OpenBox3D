import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { catalog, design, inspect, prepareSchema, projectInfo } from '../server/design.mjs';
import { root, sha } from '../server/config.mjs';
import { waveImage } from '../server/pattern.mjs';

const draft = (args, original) => design(prepareSchema.parse(args), original);
const source = () => draft({action:'create', name:'Test', tpl:'ste', layers:[
  {id:1, kind:'text', content:'春涧', finish:'foil', placement:{panelId:'front'}},
  {id:'1', kind:'text', content:'春涧', placement:{panelId:'back'}},
  {id:3, kind:'shape', w:8, h:8, placement:{panelId:'front', v:0.2}}
], links:[{sourceId:1, id:2, finish:'emboss', embDir:'up'}]}).doc;

test('composition skill JSON and bundled examples open as editable, inspectable projects', async () => {
  const text = readFileSync(path.join(root, 'plugins/openbox3d/skills/composition/SKILL.md'), 'utf8');
  const inputs = [...text.matchAll(/```json\n([^]*?)\n```/g)].map(match => JSON.parse(match[1]));
  assert.equal(inputs.length, 2);
  const {examples} = catalog({scope:'featured'});
  assert.equal(examples.length, 3);
  for (const {key, tpl} of examples) {
    const {doc} = draft({action:'create', example:key, name:'Copy'});
    assert.equal(doc.box.tpl, tpl);
    assert.equal(doc.meta.name, 'Copy');
    assert.ok(doc.design.layers.length > 5);
    const info = projectInfo({project:doc});
    assert.ok(!JSON.stringify(info).includes('data:image'));
  }
  for (const input of inputs) {
    const {doc, plates} = draft(input);
    const review = await inspect({project:doc});
    assert.deepEqual(plates.map(p => p.key), ['foil', 'emboss-up']);
    assert.ok(review.images.some(img => img.dpi >= 300));
    assert.equal(review.signedOff, false);
    assert.ok(!review.diagnostics.some(d => d.level === 'error'));
    assert.equal(doc.design.layers.find(l => l.sourceId === 1).content, doc.design.layers[0].content);
  }
});

test('typed addresses, linked locks, protection, standalone finish and deletion boundaries', () => {
  const project = source();
  const edit = body => draft({action:'edit', ...body}, project);
  const patch = (id, values) => ({updates:[{id, patch:values}]});
  const text = {content:'春山'};
  const back = edit({...patch('1', text), preserve:{layerIds:[1,2,3]}});
  assert.deepEqual(back.change.updated, [{id:'1', fields:['content']}]);
  const front = edit(patch(1,text));
  assert.deepEqual(front.change.updated.map(v => v.id), [1,2]);
  assert.deepEqual(edit({remove:[1]}).change.removed, [1,2]);
  const unlinked = edit({unlinkFinishLayerIds:[2],...patch(2,text)});
  assert.equal(unlinked.doc.design.layers.at(-1).sourceId, undefined);
  assert.equal(unlinked.doc.design.layers[0].content, '春涧');
  for (const [body, code] of [
    [patch('2',text), 'MISSING_LAYER'],
    [patch(2,text), 'LINKED'],
    [patch(1,{w:42}), 'KIND'],
    [patch(3,{font:'Wrong target'}), 'KIND'],
    [patch(3,{panelId:'other'}), 'INVALID_PROJECT'],
    [patch(3,{x:3,placement:{panelId:'back'}}), 'PLACEMENT'],
    [patch(3,{placement:{panelId:'missing'}}), 'PANEL'],
    [{updates:[...patch(1,text).updates, ...patch(1,text).updates]}, 'DUPLICATE'],
    [{...patch(1,text), remove:[1]}, 'DUPLICATE'],
    [{...patch(1,text), preserve:{layerIds:[2]}}, 'PROTECTED'],
    [{links:[{sourceId:2,finish:'foil'}]}, 'LINK'],
    [{links:[{sourceId:1,finish:'foil',id:1}]}, 'DUPLICATE'],
    [{layers:[{kind:'text',content:'X'}]}, 'POSITION'],
    [{layers:[{kind:'image',w:2,h:4,placement:{panelId:'front'}}]}, 'IMAGE'],
    [{tpl:'drawer'}, 'TEMPLATE'],
    [{}, 'NO_CHANGE']
  ]) assert.throws(() => edit(body), {code});
  project.design.layers.at(-1).locked = true;
  for (const body of [patch(1,text), {remove:[1]}, {remove:[2]}, {box:{H:150}}]) {
    assert.throws(() => edit(body), {code:'LOCKED'});
  }
  assert.throws(() => edit({unlinkFinishLayerIds:[2]}), {code:'UNLINK'});
  assert.throws(() => edit(patch(2,{locked:false, visible:false})), {code:'LOCKED'});
  const unlocked = edit(patch(2,{locked:false}));
  assert.equal(unlocked.doc.design.layers.at(-1).locked, false);
  assert.equal(project.design.layers.at(-1).locked, true);
  assert.equal(project.design.layers[0].content, '春涧');
  assert.equal(project.box.H,120);
});

test('continuous wave field crosses a real fold only, independent of source resizing and surface settings', () => {
  const input = {action:'create', name:'Wave', layers:[{
    id:1, kind:'image', w:120.9, h:29, pattern:{lines:12}, placement:{panelId:'front',across:['side-right']}
  }]};
  const {doc} = draft(input);
  const wave = doc.design.layers[0];
  assert.equal(wave.panelId,null);
  assert.equal(wave.pattern.lines,12);
  assert.equal(sha(waveImage(120.9,29,wave.pattern).imgSrc),sha(wave.imgSrc));
  assert.equal(wave.imgW,Math.ceil(120.9 * 300 / 25.4));
  const resized = draft({action:'edit', box:{L:90}, preserve:{layerIds:[1]}}, doc);
  assert.deepEqual(resized.doc.design.layers,[wave]);
  const material = draft({action:'edit', materials:{paper3d:'ivory-uncoated', paperTint3d:'#fbf4de'}},doc);
  assert.deepEqual(material.doc.box,doc.box);
  assert.equal(material.doc.appearance.material.paperTint3d,'#fbf4de');
  assert.deepEqual(material.change.fields,['appearance']);
  assert.deepEqual(material.doc.scene,doc.scene);
  input.layers[0].placement.across = ['back'];
  assert.throws(() => draft(input), {code:'NOT_ADJACENT'});
  assert.throws(() => waveImage(5,2,{}), /amplitude/);
  assert.throws(() => waveImage(800,800,{}), /16 MP/);
  assert.throws(() => prepareSchema.parse({action:'edit', file:'bad'}));
  assert.throws(() => prepareSchema.parse({action:'edit', updates:[{id:1,patch:{imgSrc:'bad'}}]}));
});
