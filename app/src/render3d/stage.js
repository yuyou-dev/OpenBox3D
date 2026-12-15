// 地面场景：Poly Haven CC0 实拍 PBR 材质（diff + nor_gl + arm 三件套，public/textures/）
// arm 打包图：R=AO、G=Roughness、B=Metalness——roughnessMap 读 G 通道，直接用
import * as THREE from 'three';
import { paperSweep } from './paperSweep.js';
import { stagePreset } from './studioPresets.js';

// 生成地面 mesh（半径 R mm）；none 返回 null。贴图异步加载，就绪前是中性灰；
// 返回对象带 dispose()——加载未完成就销毁会置标志，迟到的贴图直接释放不上屏。
export function makeStageGround(id, renderer, onReady, color) {
  const spec = stagePreset(id);
  if (!spec || spec.id === 'none') return null;
  if (spec.id === 'rain-paper') return paperSweep(color||'#64848a','rain');
  if (spec.id === 'morning-paper') return paperSweep(color||'#d3bca2');
  const R = 3200, repeat = (R * 2) / spec.tileMm;
  const mat = new THREE.MeshStandardMaterial({ color: 0xb8b4ac, roughness: 0.85, metalness: 0 });
  const geo = new THREE.CircleGeometry(R, 72);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0; // 与实体落地基准一致；承影网只上移 0.01 mm 避免 z-fight。
  mesh.receiveShadow = false; // 阴影统一由 y=0 的透明承影网合成，避免实体地面再接收一次形成过黑双影
  const loader = new THREE.TextureLoader(), texs = [];
  let disposed = false, pending = 3;
  const mk = (file, srgb) => {
    const t = loader.load(`${import.meta.env?.BASE_URL ?? '/'}textures/${file}`, () => {
      if (disposed) { t.dispose(); return; }
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeat, repeat);
      t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      if (--pending === 0) {
        [mat.map, mat.normalMap, mat.roughnessMap] = texs;
        mat.roughness = 1;
        mat.color.set(0xffffff);
        mat.needsUpdate = true;
        onReady();
      }
    });
    texs.push(t);
    return t;
  };
  mk(spec.id + '_diff_1k.jpg', true);
  mk(spec.id + '_nor_gl_1k.jpg', false);
  mk(spec.id + '_arm_1k.jpg', false);
  mesh.userData.dispose = () => { disposed = true; geo.dispose(); mat.dispose(); texs.forEach(t => t.dispose()); };
  return mesh;
}
