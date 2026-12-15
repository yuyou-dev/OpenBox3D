// 独立重建折叠模型并采样，避免导出过程修改正式预览的节点、几何和材质。
import { AnimationClip, VectorKeyframeTrack, QuaternionKeyframeTrack, NumberKeyframeTrack, Float32BufferAttribute, InterpolateDiscrete } from 'three';
import { Folder, makePieces } from './fold.js';

export const FOLD_ANIMATION = { fps: 30, duration: 6 };

// 哈希仅用于查找候选；逐元素相等才复用，避免哈希碰撞改变几何。
function frameHash(frame) {
  let hash = 2166136261;
  for (const values of [frame.position, frame.normal]) {
    const bits = new Uint32Array(values.buffer, values.byteOffset, values.length);
    for (const value of bits) hash = Math.imul(hash ^ value, 16777619);
  }
  return hash;
}
const sameFrame = (a, b) => a.position.every((v, i) => v === b.position[i]) && a.normal.every((v, i) => v === b.normal[i]);

export function buildAnimatedBox(engine) {
  const { L, W, H, t } = engine._dims;
  const folder = new Folder(engine.folder.T, engine.folder.sbb, engine.folder.innerUV);
  folder._dims = { L, W, H, t }; folder.hasEmb = engine.folder.hasEmb;
  folder.reliefPanels=engine.folder.reliefPanels;
  const pieces = makePieces(engine.props.tpl || 'rte', L, W, H, t, Number(engine.props.glue ?? 14), engine.props.parameterValues || {});
  const root = folder.build(pieces, t, engine.faceMat, engine.coreMat);
  const applyFold=fold=>folder.applyFold(pieces,fold);
  root.position.copy(engine.boxRoot.position); root.quaternion.copy(engine.boxRoot.quaternion); root.scale.copy(engine.boxRoot.scale);
  const ownedMaterials = new Set(), geometries = new Set();
  root.traverse(node => {
    if (node.geometry) geometries.add(node.geometry);
    (Array.isArray(node.material) ? node.material : [node.material]).forEach(mat => {
      if (mat && mat !== engine.faceMat && mat !== engine.coreMat) ownedMaterials.add(mat);
    });
  });
  const dispose = () => { geometries.forEach(g => g.dispose()); ownedMaterials.forEach(m => m.dispose()); };
  try {
    applyFold(0);
    const samples = [];
    root.traverse(node => {
      node.name = 'Box3D_Fold_' + (samples.length + 1);
      const geometry = node.geometry, position = geometry?.attributes.position;
      samples.push({ node, position: [], quaternion: [], scale: [], visibility: [],
        basePosition: position ? Float32Array.from(position.array) : null,
        baseNormal: geometry?.attributes.normal ? Float32Array.from(geometry.attributes.normal.array) : null,
        version: position?.version, frames: new Map() });
    });
    const { fps, duration } = FOLD_ANIMATION, count = fps * duration, times = [];
    for (let frame = 0; frame <= count; frame++) {
      times.push(frame / fps); applyFold(frame / count * 100);
      for (const sample of samples) {
        const node = sample.node;
        node.position.toArray(sample.position, sample.position.length);
        node.quaternion.toArray(sample.quaternion, sample.quaternion.length);
        node.scale.toArray(sample.scale, sample.scale.length); sample.visibility.push(node.visible);
        const position = node.geometry?.attributes.position;
        if (frame && position && position.version !== sample.version) {
          sample.frames.set(frame, { position: Float32Array.from(position.array), normal: Float32Array.from(node.geometry.attributes.normal.array) });
          sample.version = position.version;
        }
      }
    }
    applyFold(0);
    const tracks = [], changes = (values, size) => values.some((v, i) => i >= size && Math.abs(v - values[i % size]) > 1e-8);
    for (const sample of samples) {
      const { node, position, quaternion, scale, visibility } = sample;
      if (changes(position, 3)) tracks.push(new VectorKeyframeTrack(node.uuid + '.position', times, position));
      if (changes(quaternion, 4)) tracks.push(new QuaternionKeyframeTrack(node.uuid + '.quaternion', times, quaternion));
      const visibilityChanges = visibility.some(v => v !== visibility[0]);
      if (visibilityChanges || !visibility[0]) {
        // glTF 不携带 visible；隐藏绳柄用零缩放，离散插值保留正式预览的出现时刻。
        visibility.forEach((visible, frame) => { if (!visible) scale.fill(0, frame * 3, frame * 3 + 3); });
        node.visible = true; node.scale.fromArray(scale);
      }
      if (changes(scale, 3)) tracks.push(new VectorKeyframeTrack(node.uuid + '.scale', times, scale, visibilityChanges ? InterpolateDiscrete : undefined));
      if (!sample.frames.size) continue;
      const changed = [...sample.frames.values()].some(f => f.position.some((v, i) => Math.abs(v - sample.basePosition[i]) > 1e-7));
      if (!changed) continue;
      const geometry = node.geometry, positions = [], normals = [];
      const base = { position: sample.basePosition, normal: sample.baseNormal };
      const unique = [base], buckets = new Map([[frameHash(base), [0]]]), frameTargets = [];
      let latest = base;
      for (let frame = 1; frame <= count; frame++) {
        latest = sample.frames.get(frame) || latest;
        const hash = frameHash(latest), bucket = buckets.get(hash) || [];
        let index = bucket.find(i => sameFrame(unique[i], latest));
        if (index === undefined) {
          index = unique.length; unique.push(latest); bucket.push(index); buckets.set(hash, bucket);
          positions.push(new Float32BufferAttribute(latest.position.map((v, i) => v - sample.basePosition[i]), 3));
          normals.push(new Float32BufferAttribute(latest.normal.map((v, i) => v - sample.baseNormal[i]), 3));
        }
        // 基态不需要形变目标；相同形变态在所有采样时刻引用同一个目标。
        frameTargets.push(index - 1);
      }
      geometry.attributes.position.array.set(sample.basePosition); geometry.attributes.position.needsUpdate = true;
      geometry.attributes.normal.array.set(sample.baseNormal); geometry.attributes.normal.needsUpdate = true;
      geometry.morphTargetsRelative = true; geometry.morphAttributes.position = positions; geometry.morphAttributes.normal = normals;
      node.updateMorphTargets();
      const weights = new Float32Array((count + 1) * positions.length);
      frameTargets.forEach((target, i) => { if (target >= 0) weights[(i + 1) * positions.length + target] = 1; });
      tracks.push(new NumberKeyframeTrack(node.uuid + '.morphTargetInfluences', times, weights));
    }
    return { root, clip: tracks.length ? new AnimationClip('Box3D_Fold', duration, tracks) : null, dispose };
  } catch (error) { dispose(); throw error; }
}
