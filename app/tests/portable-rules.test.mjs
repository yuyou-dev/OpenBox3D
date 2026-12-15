import {test} from 'node:test';
import assert from 'node:assert/strict';
import {embDirOf} from '../src/design/emboss.js';
import {plateKeyOf,PROCESS_PLATES} from '../src/export/printPlan.js';
import {dpiDetailsOf} from '../src/design/layers.js';

test('relief layers take priority over the fallback across every process plate',()=>{
  for (const {key} of PROCESS_PLATES) {
    if (!key.startsWith('emboss-')) assert.equal(plateKeyOf({finish:key},'down'),key);
  }
  for (const [embDir,fallback,expected] of [
    ['up','down','up'],['down','up','down'],[undefined,'down','down'],['','down','down'],['unknown',null,'up']
  ]) {
    const layer={finish:'emboss',embDir};
    assert.equal(embDirOf(layer,fallback),expected);
    assert.equal(plateKeyOf(layer,fallback),'emboss-'+expected);
  }
});
test('placed resolution reports both axes without guessing the missing one',()=>{
  const image={kind:'image',imgW:600,w:25.4,h:12.7,crop:[.2,.3,.5,.25]};
  const one=dpiDetailsOf(image);
  assert.equal(one.dpiX,300);
  assert.equal(one.minimumDpi,null);
  const both=dpiDetailsOf({...image,imgH:500});
  assert.equal(both.minimumDpi,250);
  assert.equal(both.dpiY,250);
});
