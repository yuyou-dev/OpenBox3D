import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { drawDielineReference } from '../src/creative/dielineReference.js';
import { createDesign, geometryOf } from '../src/agent/design.js';

test('白模刀版参考保留圆孔、多边形孔与无孔面', () => {
  let canvas;
  const previous = globalThis.document;
  globalThis.document = { createElement: () => (canvas = createCanvas(1, 1)) };
  try {
    const panels = [{ panelId: 'test', pts: [[0,0],[100,0],[100,100],[0,100]], holes: [
      { cx: 20, cy: 20, r: 5 },
      { pts: [[40,15],[50,15],[50,25],[40,25]] },
      [[65,15],[75,15],[75,25],[65,25]],
    ] }];
    assert.match(drawDielineReference({ sbb: [0,0,100,100], panels }), /^data:image\/png;base64,/);
    const pixel = (x,y) => [...canvas.getContext('2d').getImageData(36+x*14,36+y*14,1,1).data];
    for (const x of [20,45,70]) assert.deepEqual(pixel(x,20), [255,255,255,255]);
    assert.notDeepEqual(pixel(20,40), [255,255,255,255]);
    for (const tpl of ['paper-bag-rope', 'paper-bag-flat-handle', 'rte']) {
      const project = createDesign({ name: '参考图回归', tpl });
      assert.match(drawDielineReference(geometryOf(project)), /^data:image\/png;base64,/);
    }
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});
