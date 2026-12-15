import test from 'node:test';
import assert from 'node:assert/strict';
import {blankSource, sourceKey} from '../vendor/card-layout/v1/src/layout/index.mjs';
import {getOutputSink, setOutputSink} from '../src/export/download.js';

globalThis.location = {search:''};
const {store} = await import('../src/state/store.js');
const {uploadImage, dropImages} = await import('../src/design/images.js');
const {exportLayoutSVG} = await import('../src/layout/workspace.js');

// 控制每张图的解码完成顺序，保留真实的 store、选层、工艺同步和撤销逻辑。
let picker;
const pending = [];
globalThis.document = {createElement:() => picker = {click(){}}};
globalThis.FileReader = class {
  readAsDataURL(file) { this.result = file.name; this.onload(); }
};
globalThis.Image = class {
  set src(_) { this.naturalWidth = 300; this.naturalHeight = 200; pending.push(this); }
};
const files = ['一','二'].map(name => ({type:'image/png', name}));
const panel = {panelId:'front', pts:[[0,0],[80,0],[80,100],[0,100]]};
const image = {kind:'image', id:1, x:3, y:5, w:20, h:15, imgSrc:'原图', visible:true};
const open = (projectId, layers=[{...image}]) => store.reset({projectId, layers, seq:layers.length+1});
function pick(id, add, signal) {
  uploadImage(add, id, signal);
  picker.files = files;
  return picker.onchange();
}

test('替换、新增与多图拖入在同号图层换工程或离开图稿后均不生效', async () => {
  for (const leave of ['switch','unmount']) {
    open('A');
    const scope = new AbortController();
    const jobs = [pick(1, null, scope.signal), pick(null, assert.fail, scope.signal), dropImages(files, [20,20], panel, scope.signal)];
    pending.pop().onload();
    if (leave === 'switch') open('B');
    else scope.abort();
    const before = store.get();
    pending.splice(0).forEach(img => img.onload());
    await Promise.all(jobs);
    assert.equal(store.get(), before);
    assert.deepEqual(store.histDepth(), [0,0]);
  }
});

test('文件选择前已绑定工程，解码前换工程不会开始导入', async () => {
  open('A');
  uploadImage(assert.fail);
  open('B');
  const before = store.get();
  picker.files = files;
  await picker.onchange();
  assert.equal(pending.length, 0);
  assert.equal(store.get(), before);
});

test('换图等待中目标被锁定、编辑、删除或替换，保留最新图层及提示', async () => {
  for (const layers of [[{...image, locked:true}], [{...image, x:9}], [], [{...image, imgSrc:'较新图片'}]]) {
    open('A');
    const job = pick(1);
    store.set({layers});
    const history = store.histDepth();
    pending.shift().onload();
    await job;
    assert.deepEqual(store.get().layers, layers);
    assert.match(store.get().editError, /未替换图片/);
    assert.deepEqual(store.histDepth(), history);
  }
});

test('换图按原目标和工艺关联一次提交，选区切换不改目标，撤销保留之前的编辑', async () => {
  const mask = {...image, id:2, finish:'foil', finishLink:{mode:'artwork', sourceLayerId:1}};
  open('A', [{...image}, mask, {...image, id:3}]);
  const job = pick(1);
  store.set(s => ({sel:3, layers:s.layers.map(l => l.id === 3 ? {...l, imgSrc:'另图'} : l)}));
  pending.shift().onload();
  await job;
  const sources = () => store.get().layers.map(l => l.imgSrc);
  assert.deepEqual(sources(), ['一','一','另图']);
  assert.equal(store.get().sel, 3);
  store.undo();
  assert.deepEqual(sources(), ['原图','原图','另图']);
});

test('独立遮罩仍可替换，原稿和跟随原稿的工艺图像保持不变', async () => {
  const linked = {...image, id:2, finish:'foil', finishLink:{mode:'artwork', sourceLayerId:1}};
  const mask = {...image, id:3, finish:'emboss', finishLink:{mode:'placement', sourceLayerId:1}};
  open('A', [{...image}, linked, mask]);
  const job = pick(3);
  pending.pop().onload();
  await job;
  assert.deepEqual(store.get().layers.map(l => l.imgSrc), ['原图','原图','一']);
  assert.equal(store.get().layers[2].finishLink.mode, 'placement');
});

test('多图拖入按文件顺序一次加入、一次撤销，读取失败时无部分写入', async () => {
  open('A');
  const drop = () => dropImages(files, [25,25], panel);
  const job = drop();
  pending.pop().onload();
  pending.pop().onload();
  await job;
  assert.deepEqual(store.get().layers.slice(1).map(l => [l.id,l.imgSrc,l.panelId]), [[2,'一','front'],[3,'二','front']]);
  store.undo();
  const before = store.get();
  const failed = drop();
  pending.pop().onload();
  pending.pop().onerror();
  await failed;
  assert.equal(store.get().layers, before.layers);
  assert.match(store.get().editError, /读取失败/);
  assert.deepEqual(store.histDepth(), [0,1]);
});

test('导出排版容器时切换工程，诊断和 SVG 仍交给发起工程', async t => {
  const original = getOutputSink();
  t.after(() => setOutputSink(original));
  const source = blankSource();
  const layout = {source, snapshot:{schemaVersion:1, sourceKey:sourceKey(source), viewBox:[0,0,90,120],
    elements:[{tag:'path', attrs:{d:'M2 3H80V90Z', fill:'#ddaa55'}, children:[]}], diagnostics:{overflow:[]}}};
  const layer = {kind:'layout', id:3, x:0, y:0, w:40, h:60, visible:true, layout};
  const received = [];
  const switchToB = () => { open('B'); setOutputSink(assert.fail); };
  t.mock.method(globalThis, 'fetch', assert.fail);
  {
    open('A', [layer]);
    setOutputSink((blob, name) => {
      received.push([name, blob]);
      if (name.endsWith('.json')) switchToB();
    });
    await exportLayoutSVG(layer);
  }
  assert.deepEqual(received.map(([name]) => name.split('.').at(-1)), ['json','svg']);
  assert.equal(JSON.parse(await received[0][1].text()).projectId, 'A');
  assert.match(await received[1][1].text(), /#ddaa55/);
});

test('重开后替换为同一文件不生成历史，缺图重传仍可修复实际素材', async () => {
  const {createHash} = await import('node:crypto');
  const data = Buffer.from('image');
  const dataUrl = 'data:image/png;base64,' + data.toString('base64');
  const key = createHash('sha256').update(data).digest('hex');
  const original = {...image, imgSrc:'/api/project/assets/content?key='+key+'.png',imgW:300,imgH:200,pxw:300};
  for (const decoded of [true,false]) {
    open('A',[{...original,img:decoded ? {} : null}]);
    const previous=store.get();
    uploadImage(null,1);
    picker.files=[{type:'image/png',name:dataUrl}];
    const job=picker.onchange();
    pending.shift().onload();
    await job;
    assert.equal(store.get()===previous,decoded);
    assert.deepEqual(store.histDepth(),[decoded?0:1,0]);
    if(!decoded)assert.equal(store.get().layers[0].imgSrc,dataUrl);
  }
});
