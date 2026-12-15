// GLB 导出：当前折叠态盒子（含烘焙图集贴图）→ GLTFExporter 二进制 glb 下载，供 Blender 等 DCC 继续布光
// 只读操作：GLTFExporter 只读取几何与贴图（CanvasTexture 的 flipY 由导出器在写图时翻转，UV 约定自动对齐 glTF），
// 不修改场景；镭射参数随 KHR_materials_iridescence 扩展写出（r184 原生支持），displacement 无 glTF 对应物自动忽略
import { foldMorphPlugin } from './morphExport.js';
import { shotRelief } from './shotRelief.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { Group, Box3, Vector3, DataUtils, CanvasTexture, HalfFloatType } from 'three';
import { buildAnimatedBox, FOLD_ANIMATION } from './foldAnimation.js';

const pad = n => String(n).padStart(2, '0');

// sheen 权重折叠：glTF KHR_materials_sheen 没有权重字段，GLTFExporter 只写 sheenColor、
// GLTFLoader 回读时 sheen 固定=1——权重 0.05 的哑膜绒毛会变成满强度白绒把画面洗白（2026-08 实测色差根因）。
// 在材质副本上把 sheen 乘进 sheenColor（glTF 语义无损）。
// 注意盒体分件是材质数组（[faceMat, coreMat] 按组对应），单查 o.material.isMeshPhysicalMaterial 会全漏。
function foldSheenWeight(root) {
  const mats = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
      if (m && m.isMeshPhysicalMaterial && m.sheen > 0 && m.sheen < 1 && !mats.includes(m)) mats.push(m);
    });
  });
  mats.forEach(m => m.sheenColor.multiplyScalar(m.sheen));
}

// GLTFExporter treats DataTexture channels as bytes and putImageData ignores flipY.
// Convert optical half-floats on the export copy and let its normal canvas path orient them.
export function normalForGLB(texture) {
  const {width,height,data}=texture.image;
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(width,height);
  for(let i=0;i<data.length;i++)pixels.data[i]=DataUtils.fromHalfFloat(data[i])*255;
  ctx.putImageData(pixels,0,0);
  const result=new CanvasTexture(canvas);
  result.flipY=texture.flipY;
  return result;
}

export async function generateBoxGLB(engine, { meters = false, animation = false, shot, blenderStill = !!shot } = {}) {
  if (!engine || !engine.ready || !engine.boxRoot) throw new Error('3D 尚未就绪，请稍候再导出。');
  if(engine._pendingSheet) {
    const sheet=engine._pendingSheet;
    await sheet;
    if(engine._disposed||sheet!==engine._pendingSheet||engine._bt)throw Error('图稿已变化，请等待贴图更新后再导出。');
  }
  if (engine.applyFold && !shot) engine.applyFold(); // 幂等：确保 boxRoot 处于当前 fold 状态（盒引擎有；杯套引擎无此方法，跳过）
  // 副本独享材质，异步导出不临时改动正在显示的材质；几何和贴图只读共享。
  const animated = animation ? buildAnimatedBox(engine) : null;
  const root = animated ? animated.root : engine.boxRoot.clone(true), materials = new Map();
  const animations = animated?.clip ? [animated.clip] : [];
  const geometryCopies = [], normals = new Map(), samplers=new Map();
  const copy = source => {
    if (!materials.has(source)) {
      const material=source.clone();
      if (blenderStill && material.iridescence>0 && material.iridescenceMap) {
        // Blender imports the mask into glTF metadata, not the surface.
        material.userData.box3dFilm=[material.iridescenceIOR,material.iridescenceThicknessRange[1]];
      }
      for(const key of ['normalMap','clearcoatNormalMap']){
        const texture=material[key];
        if(texture?.type!==HalfFloatType)continue;
        if(!normals.has(texture))normals.set(texture,normalForGLB(texture));
        material[key]=normals.get(texture);
      }
      materials.set(source,material);
    }
    return materials.get(source);
  };
  root.traverse(o => {
    if (!o.isMesh) return;
    // 空材质组表示已删除的纸芯封口。导出器会把零索引组误写成非索引三角形。
    // 只在导出副本移除空组，保留正式网格、有效三角形及材质组顺序。
    const relief=shot && shotRelief(o,samplers);
    if (relief || o.geometry.groups.some(group => group.count === 0)) {
      o.geometry = relief || (animated ? o.geometry : o.geometry.clone());
      o.geometry.groups = o.geometry.groups.filter(group => group.count > 0);
      if (relief || !animated) geometryCopies.push(o.geometry);
    }
    o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
  });
  samplers.clear();
  const dimensionsMm = new Box3().setFromObject(root).getSize(new Vector3()).toArray();
  foldSheenWeight(root);
  const scene = new Group();
  scene.name = 'Box3D'; scene.add(root);
  if (shot) {
    scene.userData.box3dStudio=JSON.stringify(shot);
    if(engine.stageGround){
      const stage=engine.stageGround.clone();
      stage.name='Box3D Stage';
      stage.userData={box3dStage:true};
      scene.add(stage);
    }
  }
  if (animations.length) scene.userData.box3dAnimation = { ...FOLD_ANIMATION };
  if (meters) scene.scale.setScalar(0.001); // 只在副本顶层换算：毫米 → glTF 米。
  let buf;
  const exporter = new GLTFExporter();
  if (animations.length) exporter.register(foldMorphPlugin);
  try { buf = await exporter.parseAsync(scene, { binary: true, animations }); } finally { geometryCopies.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); normals.forEach(t=>t.dispose()); animated?.dispose(); }
  if (!buf || !buf.byteLength) throw new Error('GLB 导出结果为空。');
  const d = new Date();
  const name = 'box3d-' + (engine.props.tpl || 'box') + '-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.glb';
  return { buffer: buf, name, dimensionsMm, hasAnimation: animations.length > 0 };
}

export async function exportBoxGLB(engine) {
  const { buffer: buf, name } = await generateBoxGLB(engine);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buf], { type: 'model/gltf-binary' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return { name, bytes: buf.byteLength };
}
