import test from 'node:test';
import assert from 'node:assert/strict';
import { syncRemoteProject } from '../src/agent/browserSync.js';
import { createSaveSession } from '../src/projects/saveSession.js';

test('浏览器只同步干净会话，外部修改不会触发回写', async () => {
  let state = { projectId: 'p', value: 'old' }, writes = 0, conflicts = 0, revision = 'old';
  const session = createSaveSession({ getState: () => state, keyOf: s => s.value, meta: { id: 'p' },
    save: async () => { writes++; return { meta: { id: 'p' } }; },
    onStatus: () => {}, onSaved: () => {}, persistDraft: () => {}, clearDraft: () => {} });
  const options = { id: 'p', session, read: async () => ({ project: { meta: { id: 'p' }, value: 'remote' }, revision: 'new' }),
    decode: async doc => ({ projectId: 'p', value: doc.value }), revisionOf: () => revision,
    accept: (result, loaded) => { state = loaded; session.changed(); revision = result.revision; }, conflict: () => { conflicts++; } };
  assert.equal(await syncRemoteProject(options), 'synced');
  assert.equal(state.value, 'remote'); assert.equal(session.dirty(), false); assert.equal(writes, 0);
  state = { ...state, value: 'local' }; session.changed();
  assert.equal(await syncRemoteProject({ ...options, read: async () => ({ project: { value: 'other' }, revision: 'newer' }) }), 'conflict');
  assert.equal(state.value, 'local'); assert.equal(conflicts, 1);
  session.dispose();
});

test('输入中的尺寸阻止外部覆盖，取消后可同步且不回写半个数字', async t => {
  let editing = false, accepted = 0;
  const state = {projectId:'p',L:80};
  const session = createSaveSession({
    getState:()=>state, keyOf:s=>s.L, meta:{id:'p'}, editing:()=>editing,
    onSaved(){}, onStatus(){}, save:assert.fail, persistDraft:assert.fail
  });
  t.after(session.dispose);
  const options = {
    id:'p',session,revisionOf:()=>'old',conflict:assert.fail,
    read:async()=>({revision:'new',project:{meta:{id:'p'},L:90}}),
    decode:async x=>x,accept:()=>{accepted++;}
  };
  assert.equal(await syncRemoteProject({...options,decode:async()=>{editing=true;}}),'stale');
  assert.equal(session.dirty(),false);
  assert.equal(session.canSync(),false);
  assert.equal(await syncRemoteProject(options),'stale');
  assert.equal(accepted,0);
  editing=false;
  assert.equal(await syncRemoteProject(options),'synced');
  assert.equal(accepted,1);
});

test('图片解码期间的本地编辑、保存和切换不能被远端旧响应覆盖', async () => {
  for (const scenario of ['edit', 'saved', 'disposed', 'switched']) {
    let clean = true, revision = 'a', accepts = 0, conflicts = 0;
    const session = { canSync: () => clean, dirty: () => scenario === 'edit', acceptRemote: (_, apply) => { if (!clean) return false; apply(); return true; } };
    const result = await syncRemoteProject({ id: 'p', session, read: async () => ({ project: {}, revision: 'b' }),
      decode: async () => { if (scenario === 'saved') revision = 'c'; else if (scenario !== 'switched') clean = false; return {}; },
      isCurrent: () => scenario !== 'switched',
      revisionOf: () => revision, accept: () => { accepts++; }, conflict: () => { conflicts++; } });
    assert.equal(accepts, 0); assert.equal(conflicts, scenario === 'edit' ? 1 : 0); assert.notEqual(result, 'synced');
  }
});
