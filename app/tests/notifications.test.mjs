import test from 'node:test';
import assert from 'node:assert/strict';
import { createNotifications, currentNotifications } from '../src/status/notifications.js';

test('导出并发各自完成；短提示到期后下载入口仍在记录中', () => {
  let time = 1000;
  const n = createNotifications({ now: () => time }); n.setScope('a');
  for (const id of ['pdf', 'box']) n.publish({ id, kind: 'export.running' });
  n.publish({ id: 'pdf', kind: 'export.saved', actions: [{ href: '/exports/file', label: '下载文件' }] });
  assert.equal(n.getSnapshot().items.length, 2);
  time += 7000; n.expire();
  assert.equal(n.getSnapshot().items.find(i => i.id === 'pdf').toastUntil, 0);
  assert.equal(n.getSnapshot().items.find(i => i.id === 'pdf').actions[0].href, '/exports/file');
  assert.equal(n.getSnapshot().items.find(i => i.id === 'box').tone, 'progress');
});
test('重复轮询冲突不重新弹出；收起、已读和清历史不清除真实错误', () => {
  let time = 1000; const n = createNotifications({ now: () => time });
  const event = { id: 'sync', kind: 'sync.conflict', message: '保留现场' };
  const key = n.publish(event); n.dismiss(key); time += 100;
  n.publish(event); assert.equal(n.getSnapshot().items[0].toastUntil, 0);
  n.setOpen(true); n.clearHistory(); assert.equal(n.getSnapshot().items.length, 1);
  n.resolve('sync'); assert.equal(n.getSnapshot().items.length, 0);
});
test('切换项目隔离通知及恢复动作，旧导出异步完成不打扰新项目', () => {
  const n = createNotifications(); n.setScope('a'); n.publish({ id: 'one', kind: 'export.running' });
  n.setScope('b'); n.publish({ id: 'one', scope: 'a', kind: 'export.saved' });
  assert.deepEqual(currentNotifications(n.getSnapshot()), []);
  n.setScope('a'); const [entry] = currentNotifications(n.getSnapshot());
  assert.equal(entry.kind, 'export.saved'); assert.equal(entry.toastUntil, 0);
});
test('历史限额只裁剪完成项；活动错误不会被高频成功记录挤掉', () => {
  const n = createNotifications(); n.publish({ id: 'save', kind: 'save.failed' });
  for (let i = 0; i < 50; i++) n.publish({ id: `export-${i}`, kind: 'export.saved' });
  assert.equal(n.getSnapshot().items.length, 31);
  assert.ok(n.getSnapshot().items.find(i => i.id === 'save'));
});
test('通知打开时的新消息直接进入记录；未知类型必须先登记策略', () => {
  const n = createNotifications(); n.setOpen(true); n.publish({ id: 'ok', kind: 'sync.applied' });
  assert.equal(n.getSnapshot().items[0].read, true); assert.equal(n.getSnapshot().items[0].toastUntil, 0);
  assert.throws(() => n.publish({ id: 'no', kind: 'unknown' }), /未知通知类型/);
});
test('操作提示被鼠标或键盘占用时不自动消失，释放后恢复计时', () => {
  let time = 1000; const n = createNotifications({ now: () => time });
  const key = n.publish({ id: 'export', kind: 'export.saved' });
  n.hold(key, true); time += 10000; n.expire();
  assert.equal(n.getSnapshot().items[0].toastUntil, Infinity);
  n.hold(key, false); time += 6001; n.expire();
  assert.equal(n.getSnapshot().items[0].toastUntil, 0);
});
test('异步打包前捕获的输出管道不会随当前工作台切换', async () => {
  const { getOutputSink, setOutputSink } = await import('../src/export/download.js');
  const calls = [];
  try {
    setOutputSink(() => calls.push('a')); const captured = getOutputSink();
    setOutputSink(() => calls.push('b')); await captured();
    assert.deepEqual(calls, ['a']);
  } finally { setOutputSink(null); }
});
test('保存故障升级为版本冲突后只有一条恢复记录，普通失败不能覆盖冲突', () => {
  const n = createNotifications(); n.publish({ id: 'save', kind: 'save.failed' });
  n.publish({ id: 'save', kind: 'sync.conflict' }); n.publish({ id: 'save', kind: 'save.failed' });
  assert.equal(n.getSnapshot().items.length, 1);
  assert.equal(n.getSnapshot().items[0].kind, 'sync.conflict');
  n.resolve('save'); assert.equal(n.getSnapshot().items.length, 0);
});

test('排版和单件通知在本机提供链接，在浏览器库提供真正的文件读取动作',async()=>{
  const {fileDownloadAction}=await import('../src/export/batch.js');
  const vector={url:'/api/exports/item',name:'图稿.svg'};
  assert.deepEqual(fileDownloadAction(vector,null),{href:vector.url,download:'图稿.svg'});
  const direct=fileDownloadAction(vector,{download:file=>file.name});
  assert.equal(direct.href,undefined);
  assert.equal(await direct.run(),vector.name);
});

test('本机交付过大或存储不可写时仍给便携工程下载机会，其他交付保持失败', async t => {
  const {archiveForDownload, saveExportFile, LOCAL_FILE_LIMIT} = await import('../src/export/batch.js');
  let requests = 0;
  const file = {name:'原稿.boxproj'};
  t.mock.method(globalThis,'fetch',async () => {
    requests++;
    return Response.json({ok:true,artifact:file});
  });
  const large = {size:LOCAL_FILE_LIMIT + 1};
  assert.equal(await archiveForDownload(large,file.name,{}), null);
  await assert.rejects(archiveForDownload(large,'审稿.pdf',{}), /64 MiB/);
  await assert.rejects(saveExportFile(large,file.name,{batchId:'batch'}), /64 MiB/);
  assert.equal(requests,0);
  assert.deepEqual(await archiveForDownload({size:LOCAL_FILE_LIMIT},file.name,{}), file);
  assert.equal(requests,1);
  const full = async () => { throw Error('存储不足'); };
  assert.equal(await archiveForDownload(new Blob(),file.name,{},full), null);
  await assert.rejects(archiveForDownload(new Blob(),'工艺版.pdf',{},full), /存储不足/);
});
