import test from 'node:test';
import assert from 'node:assert/strict';
import { creativeReviewState } from '../src/creative/reviewState.js';

test('only the currently displayed concept can be reported as approved', () => {
  const first = { conceptId: 'first' }, latest = { conceptId: 'latest' };
  const run = { runId: 'run', concepts: [first, latest], approvedConceptId: 'first', assets: [{conceptId:'first'}, {conceptId:'latest'}] };
  const state = creativeReviewState(run);
  assert.equal(state.concept, latest);
  assert.equal(state.approved, false);
  assert.equal(state.pending, true);
  assert.equal(state.label, '待对话确认');
  assert.equal(state.assetCount, 1);
  assert.equal(creativeReviewState({...run, approvedConceptId:'latest'}).label, '概念已确认');
  assert.equal(creativeReviewState({...run,mode:'automatic',approvedConceptId:'latest'}).label, '已自动采用');
  assert.notEqual(creativeReviewState({...run,runId:'another'}).token, state.token);
});
test('empty and reference-only runs never suggest an approval exists', () => {
  assert.equal(creativeReviewState(null).pending, false);
  const run = {runId:'run', concepts:[], assets:[], approvedConceptId:null};
  assert.equal(creativeReviewState(run).label, '准备白模中');
  assert.equal(creativeReviewState({...run,references:{}}).label, '白模已就绪');
  assert.equal(creativeReviewState({...run,approvedConceptId:'old'}).approved, false);
});
