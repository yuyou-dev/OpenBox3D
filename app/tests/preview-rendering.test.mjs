import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BoxEngine } from '../src/render3d/engine.js';

test('静态预览合并请求并停帧，阻尼、环境加载和运动可重新唤醒', async t => {
  const queue = new Map(), frames = [];
  let seq = 0, ready = 0, settle;
  globalThis.requestAnimationFrame = fn => { queue.set(seq, fn); return seq++; };
  globalThis.cancelAnimationFrame = id => queue.delete(id);
  t.after(() => { delete globalThis.requestAnimationFrame; delete globalThis.cancelAnimationFrame; });
  const engine = Object.assign(Object.create(BoxEngine.prototype), {
    _tick: now => engine.drawPreview(now), boxRoot: new THREE.Group(), _reducedMotion: { matches: false },
    controls: { update() {} }, props: { onPreviewReady: () => ready++ },
    studio: { setEnvironment: () => new Promise(resolve => { settle = resolve; }) },
    renderFrame: time => frames.push(time)
  });
  function tick() {
    assert.equal(queue.size, 1);
    const [[id, fn]] = queue;
    queue.delete(id);
    fn(16 * (id + 1));
  }
  engine.setEnvironment('studio');
  engine.requestRender();
  tick();
  assert.equal(queue.size, 0);
  assert.equal(ready, 0);
  settle();
  await Promise.resolve();
  tick();
  assert.equal(ready, 1);
  assert.equal(queue.size, 0);
  engine.controls.update = () => engine.requestRender();
  engine.requestRender();
  tick();
  engine.controls.update = () => {};
  tick();
  assert.equal(queue.size, 0);
  engine.props.naturalMotion = true;
  engine.requestRender();
  tick();
  assert.ok(frames.at(-1) > 0);
  engine._reducedMotion.matches = true;
  tick();
  assert.equal(frames.at(-1), null);
  assert.equal(queue.size, 0);
  assert.equal(ready, 1);
  engine.props.spin = '1';
  engine._centerL = new THREE.Vector3(10, 0, 20);
  engine.requestRender();
  tick();
  assert.ok(engine.boxRoot.rotation.y > 0);
  engine.turnBox(-engine.boxRoot.rotation.y);
  assert.ok(engine.boxRoot.position.length() < 1e-10);
  engine.stopRendering();
  engine.requestRender();
  assert.equal(queue.size, 0);
});

test('静止时只提交绘制，不强制再遍历一次整个场景', () => {
  let draws = 0;
  BoxEngine.prototype.renderFrame.call({ renderer: { render: () => draws++ } });
  assert.equal(draws, 1);
});

test('地面三张纹理全部到达后刷新一次，已切走的地面不再触发绘制', t => {
  const loads = [];
  t.mock.method(THREE.TextureLoader.prototype, 'load', (_, done) => {
    loads.push(done);
    return new THREE.Texture();
  });
  let draws = 0;
  const engine = Object.assign(Object.create(BoxEngine.prototype), {
    scene: new THREE.Scene(), renderer: { capabilities: { getMaxAnisotropy: () => 4 } },
    requestRender: () => draws++
  });
  engine.setStage('wood');
  const before = draws;
  loads[2]();
  loads[1]();
  assert.equal(draws, before);
  loads[0]();
  assert.equal(draws, before + 1);
  assert.ok(engine.stageGround.material.map);
  engine.setStage('crepe_satin');
  engine.setStage('none');
  const after = draws;
  loads.slice(3).forEach(done => done());
  assert.equal(draws, after);
  assert.equal(engine.stageGround, null);
});

test('仅相机变化复用阴影，场景更新、适配末帧和运动结束必须重绘', () => {
  const shadowMap = { autoUpdate: true }, frames = [];
  const engine = Object.assign(Object.create(BoxEngine.prototype), {
    renderer: { shadowMap }, props: {}, _reducedMotion: { matches: false },
    controls: { update() {} }, stepFrame() { this._fitGoal = null; },
    renderFrame() { frames.push(shadowMap.autoUpdate); }
  });
  engine.drawPreview(0);
  engine.requestRender(true);
  engine.drawPreview(16);
  assert.equal(shadowMap.autoUpdate, true);
  engine.requestRender();
  engine.requestRender(true);
  engine.drawPreview(32);
  engine._fitGoal = {};
  engine.drawPreview(48);
  engine.props.naturalMotion = true;
  engine.drawPreview(64);
  engine.props.naturalMotion = false;
  engine.drawPreview(80);
  engine.drawPreview(96);
  assert.deepEqual(frames, [true, false, true, true, true, true, false]);
});

test('仅修改清漆时原位刷新，局部材质和同步改稿仍完整烘焙', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let coats = 0, bakes = 0;
  const engine = Object.assign(Object.create(BoxEngine.prototype), {
    ready: true, baked: { localMaterials: false }, props: { atlasKey: 'a', bakeKey: 'a0' },
    updateFilm: () => coats++, applyFlags() {}, rebake: () => bakes++
  });
  engine.update({ ...engine.props, filmClearcoat: .3, bakeKey: 'a1' });
  t.mock.timers.tick(151);
  assert.deepEqual([coats, bakes], [1, 0]);
  engine.update({ ...engine.props, filmClearcoat: .4, bakeKey: 'b2', atlasKey: 'b' });
  t.mock.timers.tick(151);
  engine.baked.localMaterials = true;
  engine.update({ ...engine.props, uvRoughness: .4, bakeKey: 'b3' });
  t.mock.timers.tick(151);
  assert.deepEqual([coats, bakes], [3, 2]);
});

test('转盒只暂降主光采样，松手恢复完整阴影，连续自动旋转保留设置',()=>{
  const budgets=[];
  let scheduled=0;
  const engine=Object.assign(Object.create(BoxEngine.prototype),{
    props:{interactive:true,shadowSoftness:20},T:THREE,boxRoot:new THREE.Group(),
    renderer:{domElement:{width:800,height:600}},controls:{update(){}},lightingBudget:{shadowSamples:5},
    studio:{setShadowSampleBudget(n){budgets.push(n);}},renderFrame(){},requestRender(){scheduled++;}
  });
  engine.turnBox(.1);
  engine.drawPreview(0);
  assert.equal(scheduled,2);
  engine.drawPreview(16);
  engine._tnDrag={};
  engine.turnBox(.3);
  engine.drawPreview(32);
  engine.drawPreview(48);
  engine._tnDrag=null;
  engine.endTurn();
  engine.drawPreview(64);
  engine.props.spin='1';
  engine.drawPreview(80);
  assert.deepEqual(budgets,[1,5,1,1,5,5]);
  // A plain carton already fits the full budget. It need not wait a frame
  // to restore the light after each turn.
  engine.props.spin='0';engine.folder={hasEmb:false};
  scheduled=0;engine.turnBox(.16);engine.drawPreview(96);
  assert.equal(scheduled,1);
  assert.equal(budgets.at(-1),5);
  for(const extra of [{folder:{hasEmb:true}},{_windowRims:[{}]},{_partTextureMode:{fiberCarton:true}}]){
    Object.assign(engine,{folder:{hasEmb:false},_windowRims:[]},extra);
    engine.turnBox(.15);engine.drawPreview(112);
    assert.equal(budgets.at(-1),1);
  }
});

test('WebGL 丢失时渲染器可能静默返回，不发送已呈现或可复用的空白帧',()=>{
  const events=[];
  let lost=false;
  const engine=Object.assign(Object.create(BoxEngine.prototype),{
    ready:true, _environmentReady:true, _tick:()=>{}, boxRoot:new THREE.Group(),
    _reducedMotion:{matches:false}, controls:{update(){},canPause:true},
    renderer:{getContext:()=>({isContextLost:()=>lost})},
    props:{layers:[],onPreviewReady:()=>events.push('ready'),onPresented:()=>events.push('shown'),
      onPreviewError:error=>events.push(error.message)},
    renderFrame:()=>{lost=true;}
  });
  engine.drawPreview(0);
  assert.equal(events.length,1);
  assert.match(events[0],/WebGL.*图稿.*备份/);
  assert.equal(engine.ready,false);
  assert.equal(engine.pausePreview(),false);
  assert.equal(engine._tick,null);
  engine.drawPreview(50);
  engine.contextLost(true);
  assert.equal(events.length,1);
});

test('WebGL 初始化失败会终止隐藏的模型任务并保留二维恢复提示',async t=>{
  const real=globalThis.document;
  globalThis.document={createElementNS:()=>({addEventListener(){},removeEventListener(){},setAttribute(){},style:{},getContext:()=>null})};
  const original=console.error,messages=[];
  console.error=value=>messages.push(String(value));
  t.after(()=>{console.error=original;if(real===undefined)delete globalThis.document;else globalThis.document=real;});
  let error;
  const engine=new BoxEngine({}, {onPreviewError:e=>{error=e;}});
  await Promise.resolve();
  assert.equal(engine.previewError,error);
  assert.match(error.message,/WebGL 2.*图稿.*工程备份/);
  assert.equal(engine.ready,false);
  assert.equal(engine.pausePreview(),false);
  engine.dispose();
});

test('窄屏与大幅展开按当前视角容纳裁片，横屏不改已合适的构图',()=>{
  for (const ortho of [false,true]) {
    const target=new THREE.Vector3(), el={clientWidth:960,clientHeight:670};
    const camera=ortho?new THREE.OrthographicCamera():new THREE.PerspectiveCamera(35,1,.1,9000);
    const controls={target,update(){camera.lookAt(target);camera.updateMatrixWorld();}};
    const root=new THREE.Mesh(new THREE.BoxGeometry(180,45,28));
    const engine=Object.assign(Object.create(BoxEngine.prototype),{
      T:THREE,ready:true,camera,controls,boxRoot:root,props:{tpl:'ste',fold:100},el,
      renderer:{setSize(){}},requestRender(){},schedulePartTextures(){}
    });
    const extent=()=>{
      const b=new THREE.Box3().setFromObject(root);
      let max=0;
      for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){
        const p=new THREE.Vector3(x,y,z).project(camera);
        max=Math.max(max,Math.abs(p.x),Math.abs(p.y));
        assert.ok(Math.abs(p.z)<=1);
      }
      return max;
    };
    engine.resize();engine.frame();
    assert.ok(camera.position.distanceTo(new THREE.Vector3(342,252,342)) < 1e-9);
    const original=camera.position.clone(),center=target.clone(),height=engine._orthoHeight;
    const resize=(w,h)=>{el.clientWidth=w;el.clientHeight=h;engine.resize()};
    for (const [w,h] of [[1,0],[0,1],[1,10],[10,1]]) {
      resize(w,h);
      assert.ok(camera.position.equals(original) && target.equals(center));
    }
    for (const [w,h] of [[190,850],[285,740],[245,740]]) {
      resize(w,h);
      assert.ok(extent()<=1);
    }
    resize(960,670);
    assert.ok(camera.position.distanceTo(original)<1e-9 && target.distanceTo(center)<1e-9);
    assert.equal(engine._orthoHeight,height);
    engine.setView('side');
    const side=camera.position.clone(), sideCenter=target.clone();
    resize(95,1070);
    resize(960,670);
    assert.ok(camera.position.distanceTo(side)<1e-9 && target.distanceTo(sideCenter)<1e-9);
    engine.frame();
    Object.assign(el,{clientWidth:390,clientHeight:680});
    engine.resize();
    assert.ok(extent()<1);
    root.scale.x=9;
    engine.frame();
    for (const view of ['front','top','side','iso']) {
      engine.setView(view);
      assert.ok(extent()<=1,view+' '+extent());
      assert.ok(controls.maxDistance>=camera.position.distanceTo(target));
    }
    engine._manualCamera=true;
    const before=camera.position.clone();
    el.clientWidth=310;engine.resize();
    assert.equal(camera.position.distanceTo(before),0);
    resize(1280,720);
    assert.equal(camera.position.distanceTo(before),0);
    root.geometry.dispose();root.material.dispose();
  }
});
