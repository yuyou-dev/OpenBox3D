import test from 'node:test';
import assert from 'node:assert/strict';
import {waitForFonts} from '../vendor/card-creative/1.0.0/font-ready.mjs';

class Fonts extends EventTarget {
  constructor(status){super();this.status=status;}
  get ready(){throw Error('Do not depend on the stalled host fonts.ready promise');}
}

test('Fonts: an already loaded host does not access its stalled ready promise',async()=>{
  await waitForFonts(new Fonts('loaded'),{timeoutMs:5});
});

test('Fonts: loading completion events release the PBR wait',async()=>{
  for(const type of ['loadingdone','loadingerror']){
    const fonts=new Fonts('loading'),pending=waitForFonts(fonts,{timeoutMs:100});
    fonts.status='loaded';fonts.dispatchEvent(new Event(type));
    await pending;
  }
});

test('Fonts: a loaded status without an event also releases the wait',async()=>{
  const fonts=new Fonts('loading'),pending=waitForFonts(fonts,{timeoutMs:200});
  fonts.status='loaded';
  await pending;
});

test('Fonts: deadline checks the final loaded status and rejects a real stall',async()=>{
  const completed=new Fonts('loading'),pending=waitForFonts(completed,{timeoutMs:5});
  completed.status='loaded';
  await pending;
  await assert.rejects(waitForFonts(new Fonts('loading'),{timeoutMs:5}),/字体准备超时/);
});
