import test from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import * as THREE from 'three';
import { BoxEngine } from '../src/render3d/engine.js';
import { createPreviewSlot } from '../src/render3d/previewSlot.js';
import { PreviewControls, releaseLightingTables } from '../src/render3d/previewResources.js';

test('暂存时停用轨道输入，反复唤醒不叠加，按住 Control 离开也能卸载',t=>{
  globalThis.devicePixelRatio=1;
  t.after(()=>{delete globalThis.devicePixelRatio;});
  const doc=new EventTarget(), detached=new EventTarget();
  let root=doc;
  const canvas=Object.assign(new EventTarget(),{style:{},ownerDocument:doc,getRootNode:()=>root,setPointerCapture(){}});
  const controls=new PreviewControls(new THREE.PerspectiveCamera(),canvas);
  const hooks=()=>['keydown','keyup'].map(type=>getEventListeners(doc,type).length);
  const e=Object.assign(Object.create(BoxEngine.prototype),{
    controls,_tick(){},el:{remove(){root=detached;}},update(){},resize(){},props:{},
    renderer:{domElement:canvas,getPixelRatio:()=>1}
  });
  for(let n=0;n<3;n++){
    assert.deepEqual(hooks(),[1,0]);
    doc.dispatchEvent(Object.assign(new Event('keydown'),{key:'Control'}));
    assert.deepEqual(hooks(),[1,1]);
    e._previewShown=true;
    assert.equal(e.pausePreview(),true);
    assert.deepEqual(hooks(),[0,0]);
    root=doc;
    e.resumePreview({});
    assert.equal(controls._controlActive,false);
  }
  controls.mouseButtons.LEFT=-1;
  canvas.dispatchEvent(Object.assign(new Event('pointerdown'),{button:0,pointerId:1,pointerType:'mouse'}));
  assert.equal(controls.state,-1);
  e._previewShown=true;
  assert.equal(e.pausePreview(),false);
  root=detached;
  controls.dispose();
  assert.deepEqual(hooks(),[0,0]);
  assert.equal(getEventListeners(doc,'pointermove').length,0);
  assert.equal(getEventListeners(canvas,'wheel').length,0);
});

test('关闭独立预览只释放曾使用的共享光照表，不碰纸面贴图',t=>{
  const disposed=[];
  const tex=name=>{
    const texture=new THREE.DataTexture();
    texture.addEventListener('dispose',()=>disposed.push(name));
    return texture;
  };
  const mat=new THREE.MeshStandardMaterial({map:tex('paper')}),scene=new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(),[new THREE.MeshBasicMaterial(),mat]));
  const area=tex('area'),old=THREE.UniformsLib.LTC_FLOAT_1;
  THREE.UniformsLib.LTC_FLOAT_1=area;
  t.after(()=>{if(old)THREE.UniformsLib.LTC_FLOAT_1=old;else delete THREE.UniformsLib.LTC_FLOAT_1;});
  const properties=new WeakMap([[mat,{uniforms:{dfgLUT:{value:tex('dfg')}}}],[area,{}]]);
  releaseLightingTables({properties:new WeakMap()},scene);
  assert.deepEqual(disposed,[]);
  releaseLightingTables({properties},scene);
  assert.deepEqual(disposed,['dfg','area']);
});

test('审稿面向不受转盒和计数盒摆放影响，返回后恢复编辑取景',()=>{
  for(const tilt of [null,-Math.PI/2]){
    const props={tpl:tilt?'custom-diamond-counter-square-tuck':'ste',layers:[],fold:100};
    const engine=Object.assign(Object.create(BoxEngine.prototype),{
      props,ready:true,T:THREE,el:{clientWidth:820,clientHeight:720},
      boxRoot:new THREE.Mesh(new THREE.BoxGeometry(80,120,40)),
      camera:new THREE.PerspectiveCamera(35),controls:{target:new THREE.Vector3(),update(){}},
      renderer:{setSize(){}},requestRender(){},schedulePartTextures(){},
      _mode:'turn',setMode(mode){this._mode=mode;}
    });
    engine.setDisplayRotationX(tilt);
    engine.turnBox(Math.PI);
    engine.controls.target.set(4,12,6);
    engine.camera.position.set(-120,36,300);
    const root=engine.boxRoot, rotation=root.rotation.clone(), position=root.position.clone();
    for(const [view,expected] of [['正面',[0,0,1]],['背面',[0,0,-1]],['展开',[0,1,0]],['侧面',[1,0,0]]]){
      engine.update({...props,fold:view==='展开'?0:100,reviewShot:{view}});
      const direction=engine.camera.position.clone().sub(engine.controls.target).normalize().applyQuaternion(root.quaternion.clone().invert());
      assert.ok(direction.distanceTo(new THREE.Vector3(...expected))<.001,view);
      assert.equal(engine._mode,'rotate');
      assert.equal(engine._fitGoal,null);
    }
    engine.update(props);
    assert.equal(engine._mode,'turn');
    assert.equal(engine.lyingDown,!!tilt);
    assert.ok(root.rotation.equals(rotation));
    assert.ok(root.position.equals(position));
    assert.deepEqual(engine.camera.position.toArray(),[-120,36,300]);
    assert.deepEqual(engine.controls.target.toArray(),[4,12,6]);
    assert.ok(engine.camera.isPerspectiveCamera);
  }
});

test('同工程只暂存一个画布，取回、失效、换工程、超时都能释放', t => {
  let seq=0,disposed=0;
  const timers=new Map();
  t.mock.method(globalThis,'setTimeout',(fn,ms)=>{assert.equal(ms,30000);timers.set(++seq,fn);return seq;});
  t.mock.method(globalThis,'clearTimeout',id=>timers.delete(id));
  const slot=createPreviewSlot(),make=(eligible=true,lost=false)=>({
    dispose:()=>disposed++,pausePreview:()=>eligible,
    renderer:{getContext:()=>({isContextLost:()=>lost})}
  });
  const first=make();
  slot.keep(first);
  assert.equal(slot.take(),first);
  assert.equal(timers.size,0);
  slot.keep(first);
  slot.keep(make());
  assert.equal(disposed,1);
  slot.clear();
  assert.equal(disposed,2);
  slot.keep(make(false));
  assert.equal(disposed,3);
  slot.keep(make(true,true));
  assert.equal(slot.take(),null);
  assert.equal(disposed,4);
  slot.keep(make());
  timers.get(seq)();
  assert.equal(disposed,5);
  assert.equal(slot.take(),null);
});

test('暂离时取消帧与投影，未完成烘焙、分面纹理和拖动中的预览不保留',t=>{
  const frames=[];
  globalThis.requestAnimationFrame=fn=>frames.push(fn);
  globalThis.cancelAnimationFrame=id=>frames.splice(id-1,1);
  t.after(()=>{delete globalThis.requestAnimationFrame;delete globalThis.cancelAnimationFrame;});
  let observed=true,removed=false;
  const e=Object.assign(Object.create(BoxEngine.prototype),{_previewShown:true,_tick:()=>{},
    controls:{canPause:false,disconnect(){}},
    el:{remove(){removed=true;}},_ro:{disconnect(){observed=false;}}});
  assert.equal(e.pausePreview(),false);
  e.controls.canPause=true;
  for(const key of ['_bt','_pendingSheet','partTextures','_ltDrag','_mvDrag','_tnDrag']){
    e[key]={};assert.equal(e.pausePreview(),false);e[key]=null;
  }
  e.requestRender();assert.equal(frames.length,1);
  assert.equal(e.pausePreview(),true);
  e.requestRender();assert.equal(frames.length,0);
  assert.equal(observed,false);assert.equal(removed,true);
});

test('返回项目时仍在更新图集，旧画面不能触发就绪',()=>{
  let shown=0;
  const e=Object.assign(Object.create(BoxEngine.prototype),{
    _environmentReady:true,boxRoot:{},_bt:1,controls:{update(){}},
    renderFrame(){},props:{onPreviewReady(){shown++;}}
  });
  e.drawPreview(1);assert.equal(shown,0);
  e._bt=null;e.drawPreview(2);assert.equal(shown,1);
});

test('缺图、草图、局部细化和当前画面完成分开报告，未烘焙的画面不报到',()=>{
  const phases=[],layers=[{kind:'image', visible:true}];
  const engine=Object.assign(Object.create(BoxEngine.prototype),{
    props:{layers,onPresented:(shown,phase)=>{assert.equal(shown,layers);phases.push(phase);}},
    _environmentReady:true, _previewShown:true, _bt:1
  });
  engine.reportFrame(false);
  engine._bt=null;
  engine.reportFrame(false);
  layers[0].img={};
  engine._draftSheet=true;
  engine.reportFrame(false);
  engine._draftSheet=false;
  engine.reportFrame(true);
  engine.partTextures={};
  engine.reportFrame(false);
  engine.partTextures=null;
  engine.reportFrame(false);
  assert.deepEqual(phases,['incomplete','refining','refining','visible','ready']);
});
