import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { detectFrame, autoTrimBorder, coverFit, containFit } from '../src/design/artwork.js';
import { inheritedPlacement, semanticCraftDisabledReason, craftGray, evaluateSemanticMask, rankSemanticCandidates } from '../src/design/semanticMask.js';

function fixture(t) {
  const previous = globalThis.document;
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  return async (background, fill, inset) => {
    const c = createCanvas(128, 96), ctx = c.getContext('2d');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 128, 96);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(inset, inset, 128 - 2 * inset, 96 - 2 * inset);
    }
    return loadImage(c.toBuffer('image/png'));
  };
}

test('solid fills survive frame detection, while a real border crops and fits the panel', async t => {
  const image = fixture(t);
  assert.equal(autoTrimBorder(await image('#282828')), null);
  const framed = await image('#282828', '#fff', 8);
  assert.deepEqual(detectFrame(framed), [8, 8, 8, 8]);
  const trimmed = await loadImage(autoTrimBorder(framed).dataUrl);
  const args = [[10, 10, 90, 90], trimmed.naturalWidth, trimmed.naturalHeight];
  assert.deepEqual(coverFit(...args), [-6, 10, 112, 80]);
  assert.deepEqual(containFit(...args, 0), [10, 21.5, 80, 57.1]);
});

test('transparent cutout pixels and partial alpha only contribute their actual craft strength', async t => {
  const image = fixture(t);
  const raw = await image('transparent', '#00000080', 20);
  const mask = await loadImage(craftGray(raw, 'emboss'));
  const ctx = createCanvas(128, 96).getContext('2d');
  ctx.drawImage(mask, 0, 0);
  assert.deepEqual([...ctx.getImageData(0, 0, 1, 1).data], [0, 0, 0, 255]);
  assert.deepEqual([...ctx.getImageData(35, 35, 1, 1).data], [128, 128, 128, 255]);
});

test('automatic polarity, explicit registration and guide checks keep distinct review outcomes', async t => {
  const image = fixture(t);
  const raw = await image('#fff', '#000', 24);
  const scaled = { naturalWidth: 64, naturalHeight: 48 };
  const first = await evaluateSemanticMask(raw, scaled, loadImage);
  assert.ok(first.valid);
  assert.equal(first.stats.width, 64);
  assert.equal(first.stats.height, 48);
  await assert.rejects(evaluateSemanticMask(raw, scaled, loadImage, { mode: 'mask' }), /套准/);
  const manual = await evaluateSemanticMask(raw, raw, loadImage, { mode: 'mask' });
  assert.match(manual.reasons.join(' '), /画布边缘/);
  const bad = await evaluateSemanticMask(raw, scaled, loadImage, { guide: await image('#fff'), requireGuide: true });
  assert.match(bad.reasons.join(' '), /重合度/);
  const good = await evaluateSemanticMask(raw, scaled, loadImage, { guide: raw, requireGuide: true });
  const review = rankSemanticCandidates('标志', [bad, first, good]);
  assert.deepEqual(review.candidates, [good, first, bad]);
  assert.deepEqual(review.rejected, [bad]);
  assert.equal(review.agreement, 1);
  assert.equal(review.confidence, 'high');
});

test('mask eligibility and placement preserve the selected artwork and its crop', () => {
  const source = {
    kind:'image', imgSrc:'source', img:{}, panelId:'front', scope:'sheet', crop:[0,2,60,91],
    x:13, y:7, w:48, h:81, rot:-12, opacity:0
  };
  const placement = inheritedPlacement(source);
  assert.deepEqual(placement,{panelId:'front',scope:'sheet',crop:source.crop,x:13,y:7,w:48,h:81,rot:-12,opacity:0});
  assert.notEqual(placement.crop,source.crop);
  assert.equal(semanticCraftDisabledReason(source),'');
  assert.match(semanticCraftDisabledReason(source, () => false), /嵌入/);
  assert.match(semanticCraftDisabledReason({...source, finish:'uv'}), /已有工艺/);
});
