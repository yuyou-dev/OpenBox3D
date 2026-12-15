import * as T from 'three';
import { DEFAULT_MATERIAL } from '../materials/parameters.js';

export const ROPE_APPEARANCE_KEYS = ['ropeWeave3d', 'ropeColor3d', 'ropeRoughness3d', 'ropeWeavePitch3d', 'ropeWeaveStrength3d'];
const appearances = new WeakMap();

// 服务器预览重建的是普通 BufferGeometry，管径与弧长由 geometry.userData.tube 携带。
function tubeOf(mesh) {
  if (mesh.geometry?.type === 'TubeGeometry') return { length: mesh.geometry.parameters.path.getLength(), radius: mesh.geometry.parameters.radius };
  return mesh.geometry?.userData.tube;
}

export function isRopeMesh(mesh) {
  return mesh.isMesh && mesh.userData.accessory === 'rope-preview' && !!tubeOf(mesh)
    && !mesh.userData.bandKind && !mesh.userData.purchasedHardware;
}

// Rounded yarn bundles cross in alternating over/under order. The visible
// strand's fine filaments follow that strand; adding both families everywhere
// makes a diamond engraving instead of woven yarn. Heights are optical only.
export function braidHeight(u, v) {
  const a = u + v, b = u - v;
  const yarn = (across, along, over) => {
    const center = Math.round(across), d = across - center;
    const radius = .31;
    if (Math.abs(d) >= radius) return 0;
    const round = Math.sqrt(1 - (d / radius) ** 2);
    // A yarn falls below the opposite family at every other crossing.
    const lift = .55 + .45 * over * Math.cos(Math.PI * center) * Math.cos(Math.PI * along);
    const fibre = .012 * Math.cos(2 * Math.PI * (12 * d + .12 * Math.sin(2 * Math.PI * along)));
    return round * (.3 + .7 * lift + fibre);
  };
  return Math.max(yarn(a, b, 1), yarn(b, a, -1));
}

export function braidNormalData(size = 256) {
  const data = new Uint8Array(size * size * 4), step = 1 / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    const dx = (braidHeight(u + step, v) - braidHeight(u - step, v)) / (2 * step) * .40;
    const dy = (braidHeight(u, v + step) - braidHeight(u, v - step)) / (2 * step) * .40;
    const length = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    data[i] = Math.round(127.5 * (1 - dx / length));
    data[i + 1] = Math.round(127.5 * (1 - dy / length));
    data[i + 2] = Math.round(127.5 * (1 + 1 / length));
    data[i + 3] = 255;
  }
  return data;
}
let normalData;
function restore(mesh) {
  const saved = appearances.get(mesh);
  if (!saved) return;
  mesh.material = saved.original;
  saved.texture?.dispose();
  saved.material.dispose();
  appearances.delete(mesh);
  delete mesh.userData.ropeAppearance;
}

export function applyRopeAppearance(root, values = {}) {
  if (!root) return;
  const p = Object.fromEntries(ROPE_APPEARANCE_KEYS.map(k => [k, values[k] ?? DEFAULT_MATERIAL[k]]));
  const signature = JSON.stringify(p);
  root.traverse(mesh => {
    if (!isRopeMesh(mesh)) return;
    if (appearances.get(mesh)?.signature === signature) return;
    restore(mesh);
    if (p.ropeWeave3d === 'legacy') return;
    const original = mesh.material, material = original.clone();
    material.color.set(p.ropeColor3d);
    material.roughness = p.ropeRoughness3d;
    let texture;
    if (p.ropeWeave3d === 'braided') {
      normalData ||= braidNormalData();
      texture = new T.DataTexture(normalData, 256, 256, T.RGBAFormat);
      texture.wrapS = texture.wrapT = T.RepeatWrapping;
      texture.magFilter = T.LinearFilter;
      texture.minFilter = T.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      const { length, radius } = tubeOf(mesh);
      // TubeGeometry u follows arc length, v goes around the circumference.
      // Integer circumferential periods close the UV seam on a curved handle.
      texture.repeat.set(length / p.ropeWeavePitch3d, Math.max(1, Math.round(2 * Math.PI * radius / p.ropeWeavePitch3d)));
      texture.needsUpdate = true;
      material.normalMap = texture;
      material.normalScale.set(p.ropeWeaveStrength3d, p.ropeWeaveStrength3d);
    }
    mesh.material = material;
    mesh.userData.ropeAppearance = { mode: p.ropeWeave3d, pitchMm: p.ropeWeavePitch3d, normalOnly: true };
    appearances.set(mesh, { original, material, texture, signature });
  });
}

export function disposeRopeAppearance(root) {
  root?.traverse(restore);
}
