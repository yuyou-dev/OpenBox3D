import test from 'node:test';
import assert from 'node:assert/strict';
import {t, faceLabel, finishLabel, stockLabel, studioLabel, templateLabel, setLanguage, subscribeLanguage} from '../src/ui/language.js';
import {contextPrompt} from '../src/design/artwork.js';
import {batchSummary} from '../src/export/batch.js';

test('language changes labels without touching project identifiers or panel dimensions', () => {
  const face = '外套正面', panel = Object.freeze([4,8,102.5,128]);
  const original = contextPrompt('直插盒','白卡 400g',panel);
  assert.match(original,/98\.5×120mm/);
  assert.equal(faceLabel(face),face);
  assert.equal(studioLabel('金属卡影棚'),'金属卡影棚');
  try {
    setLanguage('en');
    assert.equal(t('保存','Save'),'Save');
    assert.equal(faceLabel(face),'Sleeve · Front');
    assert.equal(finishLabel('击凸'),'Emboss');
    assert.equal(templateLabel('直插盒'),'Straight tuck');
    assert.equal(stockLabel('白卡 400g'),'White card 400 gsm');
    assert.equal(studioLabel('金属卡影棚'),'Metallic Card Studio');
    for (const fn of [templateLabel,faceLabel,finishLabel,stockLabel,studioLabel]) {
      for (const unknown of ['春涧 01','constructor','toString',null]) assert.equal(fn(unknown),unknown);
    }
    const prompt = contextPrompt(templateLabel('直插盒'),stockLabel('白卡 400g'),panel,'en');
    assert.match(prompt,/98\.5×120 mm on White card 400 gsm/);
    assert.match(prompt,/full bleed/);
    setLanguage('other');
    assert.equal(t('保存','Save'),'Save');
  } finally { setLanguage('zh'); }
  assert.equal(faceLabel(face),face);
  assert.equal(contextPrompt('直插盒','白卡 400g',panel),original);
});

test('a mounted toolbar follows real language switches, then releases its listener', () => {
  const updates = [];
  const dispose = subscribeLanguage(() => updates.push(t('适配','Fit')));
  try {
    setLanguage('en');
    setLanguage('en');
    setLanguage('other');
    setLanguage('zh');
    dispose();
    setLanguage('en');
    assert.deepEqual(updates,['Fit','适配']);
  } finally { dispose(); setLanguage('zh'); }
});

test('both delivery summaries retain warnings and partial failures', () => {
  const batch = {files:[{name:'draft.pdf'},{batch:{final:true}}], failures:[{name:'draft.dxf'}],warning:'DIE_MIN_CLEARANCE'};
  assert.equal(batchSummary(batch),'部分失败 · 1 项未完成 · 1 份 PDF、1 份 诊断 · DIE_MIN_CLEARANCE');
  assert.match(batchSummary(batch,'en'),/^1 failed · 1 PDF, 1 report · .*DIE_MIN_CLEARANCE$/);
});
