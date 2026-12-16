import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createCanvas} from '@napi-rs/canvas';
import {BoxEngine} from '../src/render3d/engine.js';
import {domeEnvironment} from '../src/render3d/envDome.js';
import {paperSweep} from '../src/render3d/paperSweep.js';
import {studioShot} from '../src/render3d/studioShot.js';
import {shotRelief} from '../src/render3d/shotRelief.js';
import {fitProductCamera,productViews} from '../src/render3d/productCamera.js';
import {scenePreset,storeToRig,rigToStorePatch} from '../src/render3d/rig.js';

test('真实投影保留长短边、缩放、视向和八个投影角，独立布景不扩大包装',t=>{
  const old=globalThis.document;
  globalThis.document={createElement:()=>createCanvas(1,1)};
  t.after(()=>{globalThis.document=old;});
  const stageGround=paperSweep('#ded1bd');
  t.after(()=>stageGround.userData.dispose());
  const {position,normal,uv}=stageGround.geometry.attributes;
  for(let i=0;i<position.count;i+=2){
    if(i)assert.ok(uv.getY(i)>uv.getY(i-2));
    assert.ok(position.getY(i)>=0);
    assert.ok(normal.getY(i)>=0&&normal.getZ(i)>=0);
  }
  const boxRoot=new T.Mesh(new T.BoxGeometry(80,132,45));
  boxRoot.position.y=66;
  const scene=new T.Scene();
  scene.add(boxRoot,stageGround);
  for(const aspect of [.65,2.3])for(const view of ['hero','shelf']){
    const camera=view==='hero'?new T.PerspectiveCamera(32,aspect,.1,9000):new T.OrthographicCamera(-1,1,1,-1,.1,9000);
    fitProductCamera(boxRoot,camera,aspect,productViews[view]);
    camera.zoom=1.1;
    camera.updateProjectionMatrix();
    const shot=studioShot({camera,scene,boxRoot,stageGround,studio:{shotLighting:()=>({lights:[]})},
      renderer:{toneMappingExposure:1},props:{toneMapping:'neutral',backgroundColor:'#ded1bd'}});
    assert.equal(shot.toneMapping,'neutral');
    assert.equal(shot.points.length,8);
    assert.ok(Math.abs(shot.camera.aspect-aspect)<1e-10);
    const inverse=new T.Matrix4().fromArray(shot.camera.world).invert();
    for(const [x,y,z,u,v] of shot.points) {
      const p=new T.Vector3(x,y,z).applyMatrix4(inverse);
      const h=shot.camera.height||(-2*p.z*Math.tan(T.MathUtils.degToRad(shot.camera.fov)/2));
      assert.ok(Math.abs(p.x*2/h/aspect-u)<1e-8&&Math.abs(p.y*2/h-v)<1e-8);
    }
  }
});

test('正视和低机位的取景下缘仍有纸幕，回到俯视时纸幕重新贴地',t=>{
  const old=globalThis.document;
  globalThis.document={createElement:()=>createCanvas(1,1)};
  t.after(()=>{globalThis.document=old;});
  const stageGround=paperSweep('#9fb9b4');
  t.after(()=>stageGround.userData.dispose());
  const engine=Object.assign(Object.create(BoxEngine.prototype),{stageGround,_displaySpan:256});
  const target=new T.Vector3(0,60,0);
  const camera=new T.OrthographicCamera(-165,165,110,-110,.2,5000);
  const ray=new T.Raycaster();
  for(const [angle,zoom] of [[0,1],[2,1],[0,.8],[-24,1],[-53,1],[-89,1],[18,1],[45,1]]){
    const pitch=angle*Math.PI/180;
    camera.position.set(0,60+400*Math.sin(pitch),400*Math.cos(pitch));
    camera.zoom=zoom;camera.updateProjectionMatrix();camera.lookAt(target);camera.updateMatrixWorld();
    engine.alignSweep(camera,target);
    stageGround.updateMatrixWorld();
    for(const x of [-.99,0,.99])for(const y of [-.99,-.61,-.3,.99]){
      ray.setFromCamera({x,y},camera);
      assert.ok(ray.intersectObject(stageGround).length,`angle ${angle} zoom ${zoom} ray [${x},${y}]`);
    }
    if(angle>=18)assert.equal(stageGround.position.y,0);
  }
  const fromBelow=new T.PerspectiveCamera(35,1.5,.1,5000);
  fromBelow.position.set(80,-262,50);
  fromBelow.lookAt(target);fromBelow.updateMatrixWorld();
  engine.alignSweep(fromBelow,target);stageGround.updateMatrixWorld();
  ray.setFromCamera({x:0,y:0},fromBelow);
  const [paper]=ray.intersectObject(stageGround);
  assert.ok(paper.distance>fromBelow.position.distanceTo(target)+60,'paper stays behind the carton');
});

test('摄影副本按印刷面采样真实毫米高度，跨三角形只移位一次，保留纸芯与源网格',()=>{
  const g=new T.PlaneGeometry(4,4,2,2);
  g.addGroup(0,12,0);
  g.addGroup(12,12,1);
  const data=new Float32Array([.2,.35,-.15,.1]);
  const map=new T.DataTexture(data,2,2,T.RedFormat,T.FloatType);
  map.flipY=true;
  const surface=new T.MeshPhysicalMaterial({displacementMap:map,displacementScale:1,displacementBias:0});
  const mesh=new T.Mesh(g,[surface,new T.MeshStandardMaterial()]);
  const out=shotRelief(mesh,new Map());
  assert.equal(out.attributes.position.getZ(0),data[0]);
  assert.ok(Math.abs(out.attributes.position.getZ(4)-.125)<1e-6);
  assert.equal(out.attributes.position.getZ(8),0);
  assert.equal(g.attributes.position.getZ(0),0);
  assert.equal(shotRelief(new T.Mesh(g,mesh.material[1]),new Map()),null);
});

test('编辑、中性、晨光和冷色窗光影棚可独立保存，黑卡不发光',()=>{
  for(const name of ['edit-soft','neutral-proof','daybreak','rainlight']){
    const rig=scenePreset(name);
    assert.equal(rig.id,name);
    const copy=storeToRig(rigToStorePatch(rig));
    for(const key of ['environment','lights','tone','camera','stage'])assert.deepEqual(copy[key],rig[key]);
  }
  const morning=scenePreset('daybreak');
  assert.equal(morning.stage,'morning-paper');
  assert.equal(scenePreset('rainlight').stage,'rain-paper');
  assert.equal(morning.environment.dome.softboxes.filter(box=>box.energy===0).length,2);
});

test('金属卡影棚独立保存，正面从低机位到斜俯视都跨过灯箱明暗边界',t=>{
  const rig=scenePreset('metallic-card');
  assert.equal(rig.id,'metallic-card');
  assert.deepEqual(storeToRig(rigToStorePatch(rig)),rig);
  assert.equal(rig.tone.mapping,'neutral');
  assert.equal(rig.environment.source,'procedural');
  assert.deepEqual(rig.lights.filter(l=>l.type==='area').map(l=>l.intensity),[.92,.58]);

  // 截取预过滤前的真实穹顶，测 132 mm 高、42 mm 深的立盒正面中线，不模拟材质着色。
  const old=globalThis.document;
  globalThis.document={createElement:()=>createCanvas(1,1)};
  t.after(()=>{globalThis.document=old;});
  t.mock.method(T.PMREMGenerator.prototype,'fromScene',scene=>{
    scene.updateMatrixWorld();
    const ray=new T.Raycaster(),normal=new T.Vector3(0,0,1);
    const energy=(eye,y)=>{
      ray.ray.direction.set(0,y,21).sub(eye).normalize().reflect(normal);
      const [hit]=ray.intersectObjects(scene.children);
      return hit.object.material.map ? 0 : hit.object.material.color.r;
    };
    for(const az of [15,22,30,40,45,50])for(const el of [5,6,10,15,20,25,30]){
      const eye=new T.Vector3().setFromSphericalCoords(790,T.MathUtils.degToRad(90-el),T.MathUtils.degToRad(az));
      eye.y+=132*.4;
      assert.ok(energy(eye,132)-energy(eye,0)>.1,`az=${az} el=${el}`);
    }
    return true;
  });
  assert.equal(domeEnvironment({},rig.environment.dome),true);
});
