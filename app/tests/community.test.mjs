import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {groupState, startOfDay} from '../src/config/community.js';
import {groupAsset, sha256} from '../scripts/community.mjs';

test('a permanent group image has no scheduled cutoff and temporary invitations use an exclusive date',()=>{
  const permanent={enabled:true,updated:'2026-12-15',validBefore:null,sha256:'a'.repeat(64)};
  const limited={...permanent,validBefore:'2026-12-22'};
  const now=startOfDay(limited.validBefore);
  assert.equal(groupState(permanent,startOfDay('2056-12-22')),'active');
  assert.equal(groupState(limited,now-1),'active');
  assert.equal(groupState(limited,now),'expired');
  assert.equal(groupState(limited,startOfDay('2026-12-14')),'pending');
  for (const validBefore of [undefined,'','2027-02-29','2026-12-14']) {
    assert.equal(groupState({...limited,validBefore},now),'invalid');
  }
});

test('missing, disabled, expired or unreviewed image bytes stay out of the client',t=>{
  const dir=mkdtempSync(join(tmpdir(),'invite-'));
  t.after(()=>rmSync(dir,{force:true,recursive:true}));
  const settings=groupAsset().settings, at=startOfDay(settings.updated);
  const write=patch=>writeFileSync(join(dir,'group.json'),JSON.stringify({...settings,...patch}));
  write({enabled:true,validBefore:null});
  assert.equal(groupAsset(dir,at).state,'missing');
  const source=join(dir,'wecom-group.png');
  writeFileSync(source,'invalid');
  assert.equal(groupAsset(dir,at).state,'invalid');
  if (settings.enabled) {
    writeFileSync(source,groupAsset(undefined,at).bytes);
    assert.equal(sha256(groupAsset(dir,at).bytes),settings.sha256);
  }
  write({enabled:false});
  assert.equal(groupAsset(dir,at).state,'disabled');
  assert.equal(groupAsset(dir,at).bytes,undefined);
  write({enabled:true,updated:'2026-12-01',validBefore:'2026-12-02'});
  assert.equal(groupAsset(dir,startOfDay('2026-12-02')).bytes,undefined);
});
