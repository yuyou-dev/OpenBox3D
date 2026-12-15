import * as THREE from 'three';

// 窗口饰片的贯穿切口顶点（展平局部坐标，与 panelMesh 的 holePoint 同一映射）。
export function windowRimsOf(pieces) {
  const rims = [];
  for (const pc of pieces) for (const { mesh, n, base } of pc._bagMeshes || []) for (const cutout of n.cutouts || []) {
    const pts = cutout.pts.map(([x, y]) => [x / n.uv[2] * n.lx, (1 - y / n.uv[3]) * n.ly]);
    const lo = [0, 1].map(k => Math.min(...pts.map(p => p[k])) - 1e-4), hi = [0, 1].map(k => Math.max(...pts.map(p => p[k])) + 1e-4), indices = [];
    for (let i = 0; i < base.length / 3; i++) if (base[i * 3] >= lo[0] && base[i * 3] <= hi[0] && base[i * 3 + 1] >= lo[1] && base[i * 3 + 1] <= hi[1]) indices.push(i);
    if (indices.length) rims.push({ mesh, indices });
  }
  return rims;
}
// 当前折叠态下每个切口的世界包络，外扩 5mm 覆盖内袋接收面与过渡带。
export function windowRegionsOf(rims) {
  const p = new THREE.Vector3();
  return rims.filter(({ mesh }) => mesh.visible).map(({ mesh, indices }) => {
    mesh.updateWorldMatrix(true, false);
    const box = new THREE.Box3(), position = mesh.geometry.attributes.position;
    for (const i of indices) box.expandByPoint(p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
    return box.expandByScalar(5);
  });
}
