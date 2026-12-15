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
