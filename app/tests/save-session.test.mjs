import test from 'node:test';
import assert from 'node:assert/strict';
import { createSaveSession } from '../src/projects/saveSession.js';

test('新工程解码中旧稿被编辑，草稿写入失败或仍在保存时不可切换', async t => {
  let state = { projectId:'A', title:'春涧' }, release;
  const session = createSaveSession({
    getState: () => state, keyOf: s => s.title, meta: { id:'A' },
    persistDraft() { throw Error('存储空间不足'); }, clearDraft() {},
    save: async () => {
      await new Promise(resolve => { release = resolve; });
      return { meta:{id:'A'} };
    },
    onStatus() {}, onSaved() {}
  });
  t.after(session.dispose);
  assert.equal(session.canSync(), true);
  state = {...state, title:'春山'};
  session.changed();
  assert.equal(session.canSync(), false);
  const saving = session.commit();
  await Promise.resolve();
  assert.equal(session.canSync(), false);
  release();
  await saving;
  assert.equal(session.canSync(), true);
});

test('清洁时显式保存和首次写入前撤销不产生写盘或假修订', async t => {
  let state = { projectId: 'a', value: 0 };
  const events = [];
  const session = createSaveSession({
    getState: () => state, keyOf: s => s.value, meta: { id: 'a' },
    save: async () => { events.push('write'); return { meta: { id: 'a' } }; },
    onStatus: status => events.push(status), onSaved: () => events.push('saved'),
    persistDraft: () => 'my-draft', clearDraft: (id, token) => events.push([id, token])
  });
  t.after(session.dispose);
  await session.commit();
  assert.deepEqual(events, []);
  state = { ...state, value: 1 }; session.changed();
  state = { ...state, value: 0 }; session.changed();
  await session.commit();
  assert.deepEqual(events, ['有修改', '已保存', ['a', 'my-draft']]);
  assert.equal(session.canSync(), true);
});

test('连续保存同一快照只写一次，写入途中撤销仍需写回原内容', async t => {
  let state = { projectId: 'a', value: 0 }, release, cleared;
  const writes = [], saved = [];
  const session = createSaveSession({
    getState: () => state, keyOf: s => s.value, meta: { id: 'a' },
    save: async snapshot => {
      writes.push(snapshot.value);
      if (snapshot.value === 1) await new Promise(resolve => { release = resolve; });
      return { meta: { id: 'a' }, value: snapshot.value };
    },
    onStatus() {}, onSaved: doc => saved.push(doc.value),
    persistDraft: snapshot => 'draft-' + snapshot.value, clearDraft: (_, token) => { cleared = token; }
  });
  t.after(session.dispose);
  state = { ...state, value: 1 }; session.changed();
  const first = session.commit(), repeat = session.commit();
  await Promise.resolve();
  state = { ...state, value: 0 }; session.changed();
  const undo = session.commit();
  assert.equal(session.canSync(), false);
  release();
  await Promise.all([first, repeat, undo]);
  assert.deepEqual(writes, [1, 0]);
  assert.deepEqual(saved, [1, 0]);
  assert.equal(cleared, 'draft-0');
  assert.equal(session.canSync(), true);
});
test('A/B 延迟响应及切换隔离，失败保留修改', async () => {
 let state={projectId:'a',value:0}, resolve, reject, status, saved=0, drafts=0;
 const session=createSaveSession({getState:()=>state,keyOf:s=>s.value,meta:{id:'a'},save:()=>new Promise((a,b)=>{resolve=a;reject=b;}),onStatus:s=>status=s,onSaved:()=>saved++,persistDraft:()=>drafts++,clearDraft:()=>drafts--});
 state={...state,value:1};session.changed();const a=session.commit();await Promise.resolve();await Promise.resolve();
 state={...state,value:2};session.changed();resolve({meta:{id:'a'}});await a;
 assert.equal(status,'有修改');assert.equal(session.dirty(),true);assert.equal(drafts,2);
 const b=session.commit();await Promise.resolve();await Promise.resolve();reject(Error('conflict'));await b;assert.equal(status,'保存失败');assert.equal(state.value,2);
 const c=session.commit();await Promise.resolve();await Promise.resolve();session.dispose();state={projectId:'new',value:3};resolve({meta:{id:'a'}});await c;assert.equal(saved,1);assert.equal(state.projectId,'new');
});

test('工程切换后旧会话不写草稿、不执行排队保存、不接收延迟回执', async () => {
  let state = { projectId: 'a', value: 0 }, finish;
  const events = [];
  const session = createSaveSession({
    getState: () => state, keyOf: s => s.value, meta: { id: 'a' },
    save: () => new Promise(resolve => { events.push('write'); finish = resolve; }),
    onStatus: status => events.push(status), onSaved: () => events.push('saved'),
    persistDraft: () => events.push('draft'), clearDraft: () => events.push('clear')
  });
  state = { ...state, value: 1 };
  session.changed();
  const first = session.commit(), queued = session.commit();
  await Promise.resolve();
  assert.equal(events.at(-1), 'write');
  events.length = 0;
  state = { projectId: 'b', value: 2 };
  session.changed();
  finish({ meta: { id: 'a' } });
  assert.deepEqual(await Promise.all([first, queued]), [null, null]);
  assert.equal(session.canSync(), false);
  assert.deepEqual(events, []);
  session.dispose();
});

test('开发热更新只接续同一编辑快照的待保存修改，完成前不接收远端', async () => {
  let state = { projectId: 'a', value: 0 };
  const writes = [];
  let draft;
  const open = resumeState => createSaveSession({
    getState: () => state, keyOf: s => s.value, meta: { id: 'a' }, resumeState,
    save: async snapshot => { writes.push(snapshot.value); return { meta: { id: 'a' } }; },
    persistDraft: snapshot => (draft = snapshot.value), clearDraft: () => { draft = undefined; },
    onStatus() {}, onSaved() {}
  });
  const first = open();
  state = { ...state, value: 1 };
  first.changed();
  const pending = first.dispose();
  const refreshed = open(pending);
  assert.equal(draft, 1);
  assert.equal(refreshed.dirty(), true);
  assert.equal(refreshed.canSync(), false);
  assert.equal(refreshed.acceptRemote({ meta: { id: 'a' } }, () => assert.fail('应保留本地修改')), false);
  await refreshed.commit();
  assert.deepEqual(writes, [1]);
  assert.equal(draft, undefined);
  assert.equal(refreshed.canSync(), true);
  assert.equal(refreshed.dispose(), undefined);

  state = { ...state, value: 2 };
  const reopened = open(pending);
  assert.equal(reopened.dirty(), false);
  assert.equal(reopened.canSync(), true);
  reopened.dispose();
});

test('保存副本时继续编辑，只追写同一副本，最后才切换身份并清理本会话草稿', async () => {
  let state = {projectId:'source', value:0}, release, status;
  const writes=[], cleared=[], drafts=[];
  const session=createSaveSession({
    getState:()=>state, keyOf:s=>s.value, meta:{id:'source'},
    save:async (snapshot,target)=>{
      writes.push([target.id,snapshot.value]);
      if(!target.id) await new Promise(resolve=>{release=resolve;});
      return {meta:{id:'copy'},value:snapshot.value};
    },
    onStatus:s=>status=s, onSaved:()=>assert.fail('不能把副本作为源稿保存'),
    persistDraft:s=>drafts.push(s.value),clearDraft:(id,token)=>cleared.push([id,token])
  });
  state={...state,value:1};session.changed();
  const activate=doc=>{state={...state,projectId:doc.meta.id,projectOriginal:doc};};
  const saving=session.saveCopy('副本',activate);
  await session.saveCopy('重复点击',activate);
  state={...state,value:2};session.changed();
  assert.equal(await session.commit(),null);
  assert.equal(session.canSync(),false);
  assert.deepEqual(cleared,[]);
  assert.notEqual(status,'已保存');
  release();await saving;
  assert.deepEqual(writes,[[undefined,1],['copy',2]]);
  assert.deepEqual(drafts,[1,2]);
  assert.deepEqual(cleared,[['source',2]]);
  assert.equal(status,'已保存');
  assert.equal(state.projectId,'copy');
  assert.equal(state.value,state.projectOriginal.value);
  session.dispose();
});

test('副本写入失败或原会话结束时，保留草稿和编辑现场，不迟到切换',async()=>{
  for(const leave of [false,true]) {
    let state={projectId:'s',value:0},release,status;
    const session=createSaveSession({
      getState:()=>state,keyOf:s=>s.value,meta:{id:'s'},
      save:async (_,target)=>{
        if(target.id)throw Error('副本修订冲突');
        await new Promise(r=>release=r);
        return {meta:{id:'copy'}};
      },
      onStatus:s=>status=s,onSaved(){},persistDraft:()=>1,clearDraft:()=>assert.fail('不能清理未保存的草稿')
    });
    state={...state,value:1};session.changed();
    const job=session.saveCopy('副本',()=>assert.fail('不能切换工程'));
    state={...state,value:2};session.changed();
    if(leave)session.dispose();
    release();
    if(leave)await job;
    else {
      await assert.rejects(job,/冲突/);
      assert.equal(status,'保存失败');
      assert.equal(session.dirty(),true);
      assert.equal(session.canSync(),false);
      session.dispose();
    }
    assert.deepEqual(state,{projectId:'s',value:2});
  }
});

test('异步草稿失败只提示本次编辑，已保存的工程与清理错误分开报告',async t=>{
  let state={projectId:'demo',value:0}, status, generation=0;
  const failures=[];
  const session=createSaveSession({
    meta:{id:'demo'},getState:()=>state,keyOf:s=>s.value,
    save:async snapshot=>({meta:{id:'demo'},value:snapshot.value}),
    onStatus:(label,error)=>{status=[label,error]},onSaved(){},
    persistDraft(_s,_m,onError){
      const token=++generation;
      failures.push(()=>onError(token,Error('draft: '+token)));
      return token;
    },
    clearDraft:async()=>{throw Error('cleanup')},
  });
  t.after(()=>session.dispose());
  state={...state,value:1};session.changed();
  state={...state,value:2};session.changed();
  failures[0]();
  assert.deepEqual(status,['有修改','']);
  failures[1]();
  assert.deepEqual(status,['草稿保存失败','draft: 2']);
  const saved=await session.commit();
  assert.equal(saved.value,2);assert.equal(session.dirty(),false);
  assert.deepEqual(status,['已保存','工程已保存，清理草稿失败：cleanup']);
  failures[1]();
  assert.equal(status[0],'已保存');
  state={...state,value:3};session.changed();session.dispose();
  failures[2]();
  assert.deepEqual(status,['有修改','']);
});

test('未入库的模板预览不创建工程，首次显式保存或编辑才写入个人副本', async t => {
  for (const edit of [false,true]) {
    let state = {projectId:'copy', value:0};
    const writes = [], status = [];
    const session = createSaveSession({
      getState:()=>state, keyOf:s=>s.value, meta:{id:'copy'}, persisted:false,
      save:async (snapshot,meta)=>{ writes.push([meta.id,snapshot.value]); return {meta}; },
      onStatus:s=>status.push(s), onSaved:()=>{}, persistDraft:()=> 'token', clearDraft:()=>{}
    });
    t.after(session.dispose);
    state = {...state, view:'review'}; session.changed();
    assert.equal(session.canSync(), true);
    state = {...state, value:1}; session.changed();
    if (!edit) {
      state = {...state, value:0}; session.changed();
      assert.equal(status.at(-1),'尚未存入项目库');
    }
    assert.deepEqual(writes,[]);
    await Promise.all([session.commit(), session.commit()]);
    await session.commit();
    assert.deepEqual(writes,[['copy',Number(edit)]]);
    assert.equal(status.at(-1),'已保存');
  }
});

test('首次保存副本失败，可以重试同一份内容', async t => {
  let attempts = 0;
  const statuses = [], state = {projectId:'copy'};
  const session = createSaveSession({
    getState:()=>state, keyOf:()=>0, meta:{id:'copy'}, persisted:false,
    save:async (_,meta)=>{ if (!attempts++) throw Error('空间不足'); return {meta}; },
    onStatus:s=>statuses.push(s), onSaved:()=>{}
  });
  t.after(session.dispose);
  assert.equal(await session.commit(), null);
  assert.equal(statuses.at(-1),'保存失败');
  assert.equal((await session.commit()).meta.id,'copy');
  assert.equal(attempts,2);
});

test('另存副本递增编号，长标题保留完整后缀',async()=>{
  const {copyProjectName}=await import('../src/projects/saveSession.js');
  const a=copyProjectName('春涧');
  assert.equal(a,'春涧（副本）');
  assert.equal(copyProjectName(a),'春涧（副本 2）');
  assert.equal(copyProjectName('春涧（副本 2）'),'春涧（副本 3）');
  const long=copyProjectName('涧'.repeat(55)+'🍵杯');
  assert.ok(long.length<=60 && long.endsWith('涧（副本）'));
});
