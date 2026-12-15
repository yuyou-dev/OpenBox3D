import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSvgImage} from '../vendor/card-creative/1.0.0/svg-image.mjs';

const svg='<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="#c8a55b"/></svg>';

function mockImage(t,event) {
 const original=Object.getOwnPropertyDescriptor(globalThis,'Image');
 let image,decodeCalls=0;
 globalThis.Image=class {
  constructor(){image=this;}
  set src(value){this.url=value;if(event)queueMicrotask(()=>this[event]?.());}
  decode(){decodeCalls++;return new Promise(()=>{});}
 };
 t.after(()=>{if(original)Object.defineProperty(globalThis,'Image',original);else delete globalThis.Image;});
 return {get image(){return image;},get decodeCalls(){return decodeCalls;}};
}

test('SVG images: loaded pixels remain available when host decode never settles',async t=>{
 const host=mockImage(t,'onload');
 const image=await loadSvgImage(svg,{timeoutMs:100});
 assert.equal(image,host.image);
 assert.equal(decodeURIComponent(image.url.split(',')[1]),svg);
 assert.match(image.url,/^data:image\/svg\+xml;charset=utf-8,/);
 assert.equal(host.decodeCalls,0);
 assert.equal(image.onload,null);assert.equal(image.onerror,null);
});

test('SVG images: a failed load rejects instead of leaving PBR busy',async t=>{
 const host=mockImage(t,'onerror');
 await assert.rejects(loadSvgImage(svg,{timeoutMs:100}),/SVG 贴图加载失败/);
 assert.equal(host.image.onload,null);assert.equal(host.image.onerror,null);
});

test('SVG images: a host that sends no image event has a bounded retryable error',async t=>{
 const host=mockImage(t,null);
 await assert.rejects(loadSvgImage(svg,{timeoutMs:5}),/SVG 贴图加载超时/);
 assert.equal(host.image.onload,null);assert.equal(host.image.onerror,null);
});
