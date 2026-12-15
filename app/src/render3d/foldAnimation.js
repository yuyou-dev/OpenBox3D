// 独立重建折叠模型并采样，避免导出过程修改正式预览的节点、几何和材质。
import { AnimationClip, VectorKeyframeTrack, QuaternionKeyframeTrack, NumberKeyframeTrack, BufferAttribute, InterpolateDiscrete } from 'three';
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
const sameFrame = (a,b) => a.position.every((v,i)=>Object.is(v,b.position[i]))
  && a.normal.every((v,i)=>Object.is(v,b.normal[i]));

// Retain one immutable sample per exact pose, not a fresh copy for every
// frame during a pause. Convert to relative displacements only after sampling.
function recordPose(sample,frame) {
  const {position,normal}=sample.node.geometry.attributes;
  if (!sample.unique) {
    const base={position:sample.basePosition,normal:sample.baseNormal};
    sample.unique=[base];
    sample.buckets=new Map([[frameHash(base),[0]]]);
  }
  const pose={position:position.array,normal:normal.array};
  const hash=frameHash(pose),bucket=sample.buckets.get(hash)||[];
  let id=bucket.find(i=>sameFrame(sample.unique[i],pose));
  if (id===undefined) {
    id=sample.unique.length;
    sample.unique.push({position:Float32Array.from(pose.position),normal:Float32Array.from(pose.normal)});
    bucket.push(id);
    sample.buckets.set(hash,bucket);
  }
  sample.frames.set(frame,id-1);
  sample.version=position.version;
}

function relative(values,base) {
  for (let i=0;i<values.length;i++) values[i]-=base[i];
  return new BufferAttribute(values,3);
}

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
          recordPose(sample,frame);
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
      const poses=sample.unique.slice(1);
      if (!poses.some(f=>f.position.some((v,i)=>Math.abs(v-sample.basePosition[i])>1e-7))) continue;
      const geometry=node.geometry;
      const positions=poses.map(p=>relative(p.position,sample.basePosition));
      const normals=poses.map(p=>relative(p.normal,sample.baseNormal));
      geometry.attributes.position.array.set(sample.basePosition); geometry.attributes.position.needsUpdate = true;
      geometry.attributes.normal.array.set(sample.baseNormal); geometry.attributes.normal.needsUpdate = true;
      geometry.morphTargetsRelative = true; geometry.morphAttributes.position = positions; geometry.morphAttributes.normal = normals;
      node.updateMorphTargets();
      const weights = new Float32Array((count + 1) * positions.length);
      let target=-1;
      for (let frame=1;frame<=count;frame++) {
        target=sample.frames.get(frame) ?? target;
        if (target>=0) weights[frame*positions.length+target]=1;
      }
      tracks.push(new NumberKeyframeTrack(node.uuid + '.morphTargetInfluences', times, weights));
    }
    return { root, clip: tracks.length ? new AnimationClip('Box3D_Fold', duration, tracks) : null, dispose };
  } catch (error) { dispose(); throw error; }
}
