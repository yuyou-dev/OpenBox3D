import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// 闭合书型盒的连续裱纸外表面。仅修饰成品台阶，不改灰板、刀版或折叠轴。
export function buildRigidBookCovers(folder, pieces) {
  const T = folder.T, covers = [];
  for (const pc of pieces) {
    if (!pc.bookCover) continue;
    const nodes = folder.nodes.filter(n => n.piece === pc);
    for (const n of nodes) n.fg.rotation.x = n.sign * n.angle;
    pc.pg.updateMatrixWorld(true);
    const toPiece = pc.pg.matrixWorld.clone().invert(), bounds = new T.Box3();
    const panels = [{ mesh: pc.pg.children.find(n => n.isMesh), spec: pc.tree }, ...nodes];
    const sources = panels.map(({ mesh, spec }) => {
      const matrix = new T.Matrix4().multiplyMatrices(toPiece, mesh.matrixWorld);
      const positions = mesh.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) bounds.expandByPoint(new T.Vector3().fromBufferAttribute(positions, i).applyMatrix4(matrix));
      return { mesh, id: spec.panelId, inverse: matrix.clone().invert(), normal: new T.Vector3(0, 0, 1).transformDirection(matrix) };
    });
    const offset = .12, radius = Math.min(.6, folder._t / 2);
    bounds.expandByScalar(offset);
    const size = bounds.getSize(new T.Vector3()), center = bounds.getCenter(new T.Vector3());
    const geometry = new RoundedBoxGeometry(size.x, size.y, size.z, 5, radius);
    geometry.translate(center.x, center.y, center.z);
    const pos = geometry.attributes.position, uv = geometry.attributes.uv;
    const [sx, sy, ex, ey] = folder.sbb;
    // 每个圆角片沿相邻外面延续原图集；不把纸芯颜色投到包边，也不重画文字。
    const directions = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    for (const group of geometry.groups) {
      const n = new T.Vector3(...directions[group.materialIndex]);
      const point = center.clone().add(n.clone().multiply(size).multiplyScalar(.5));
      let source, closest = Infinity;
      for (const candidate of sources) {
        if (candidate.normal.dot(n) < .5) continue;
        const q = point.clone().applyMatrix4(candidate.inverse), [w, h] = candidate.mesh._previewSize;
        const distance = Math.abs(q.z - folder._t) + Math.max(0, -q.x, q.x - w) + Math.max(0, -q.y, q.y - h);
        if (distance < closest) { closest = distance; source = candidate; }
      }
      for (let i = group.start; i < group.start + group.count; i++) {
        const q = new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(source.inverse), [w, h] = source.mesh._previewSize;
        const [x, y] = source.mesh._previewMap(Math.max(0, Math.min(w, q.x)), Math.max(0, Math.min(h, q.y)));
        uv.setXY(i, (x - sx) / (ex - sx), 1 - (y - sy) / (ey - sy));
      }
    }
    geometry.clearGroups();
    const cover = new T.Mesh(geometry, folder.faceMat);
    cover.name = '书型盒 · 连续裱纸包覆';
    cover.castShadow = true; cover.receiveShadow = true; cover.visible = false;
    cover.userData = { accessory: 'rigid-book-cover', sourcePanelIds: sources.map(s => s.id), previewOffsetMm: offset, previewRadiusMm: radius, productionCut: false };
    pc.pg.add(cover); covers.push(cover);
    for (const node of nodes) node.fg.rotation.x = 0;
    pc.pg.updateMatrixWorld(true);
  }
  return covers;
}

// 书型盒有连动翻盖，闭合包覆只在完全成型时显示，展开时仍检查原板件。
export function applyRigidBookCovers(covers, fold) {
  for (const cover of covers) cover.visible = fold >= 100;
}
