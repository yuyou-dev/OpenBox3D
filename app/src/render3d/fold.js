import {caseOf} from '../dieline/rigidCase.js';
import {buildRigidCase,applyRigidCase} from './rigidCase.js';
import {lidSeatOffset} from '../dieline/trayFit.js';
// 折叠树：面板几何（矩形板=BoxGeometry 高细分，异形板=ExtrudeGeometry）+ 展开图图集 UV 重映射
// 每面板标注 uvRect（2D 刀版坐标 mm）+ attach（2D 中与母板的相邻边），
// buildNode 累计 rotZ（0/90/180/270），按规则自动求 flip——主体板零手工方向标定
import * as THREE from 'three';
import { TPLS, discBbox, rigidLayout } from '../dieline/templates.js';
import { assertFeatureParameters, featureSpecsOf, ropeHolesOf } from '../dieline/featureParameters.js';
import { expansionEntryOf, expansionPieces, expansionHolesFor, tuckEndCount } from '../dieline/expansionRegistry.js';
import { specialtyEntryOf, specialtyPieces } from '../dieline/specialtyRegistry.js';
import { buildRoundTube, applyRoundTube } from './roundTubeFold.js';
import { buildCupSleeve, applyCupSleeve } from './cupSleeveFold.js';
import { buildPlannedFitment, applyPlannedFitment } from './plannedFitmentFold.js';
import { attachCaseHardware } from './plannedCaseHardware.js';
import { buildMoonFanFinishing, applyMoonFanFinishing } from './moonFanFinishing.js';
import { buildRigidTrayCovers, applyRigidTrayCovers, RIGID_COVER_OFFSET } from './rigidTrayCover.js';
import { buildRigidInteriors, LINER_OFFSET } from './rigidInteriors.js';
import { buildRigidBookCovers, applyRigidBookCovers } from './rigidBookCover.js';
import { buildPaperBag, applyPaperBag } from './paperBagFold.js';
import { bindCartonBodyBends, bindVerifiedTubeBodyBends, cartonBodyGeometry, cartonBodyCutoutGeometry, prepareCartonBodyBends, applyCartonBodyBends } from './cartonBodyBend.js';
import { buildAutoLidGeometry } from './autoLidGeometry.js';
import { bindAutoLidDetails, prepareAutoLid, applyAutoLid } from './autoLidFold.js';
import { prepareSharedCreases, applySharedCreases } from './sharedCreaseFold.js';
import { geomOf } from '../dieline/geom.js';
import { slottedCaseDimensions } from '../dieline/slottedDimensions.js';
import { resolveTemplateParameters } from '../parametric/runtime.js';
import { cartonLidProfile, cartonDustProfile, cartonBottomProfile, cartonGlueProfile, sleeveProfile, cartonTuckRootProfile, cartonTuckRootCutOf } from '../dieline/cartonProfiles.js';

const deg = d => d * Math.PI / 180;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// 归一化：(up,vp) = f(un,vn, rotZ)
function normUV(un, vn, rotZ) {
  if (rotZ === 0) return [un, vn];
  if (rotZ === 90) return [1 - vn, un];
  if (rotZ === 180) return [1 - un, 1 - vn];
  return [vn, 1 - un]; // 270
}
// 累计 rotZ 下面板的"向外生长方向"（归一系中）：far 保持，near +180，xmin +90，xmax +270
// 注意：pg 系 +y = 2D 系 -y（2D 顶插舌在母板上方，3D far 翼在母板 +y 侧），故 v 映射为 (1-vp)
const OUT = { 0: '+v', 90: '-u', 180: '-v', 270: '+u' };
function flipOf(rotZ, attach) {
  if (!attach) return '';
  const d = OUT[rotZ];
  let f = '';
  if ((d === '+v' && attach === 'b') || (d === '-v' && attach === 't')) f += 'v';
  if ((d === '+u' && attach === 'l') || (d === '-u' && attach === 'r')) f += 'u';
  return f;
}
const ROTADD = { far: 0, near: 180, xmin: 90, xmax: 270 };
const rectPt = (uvRect, up, vp) => [uvRect[0] + up * uvRect[2], uvRect[1] + (1 - vp) * uvRect[3]];

// 面板顶面 UV 重写：顶点(局部 x,y) → 归一(rotZ) → flip → uvRect → 图集 UV；内面 → 纸色角点
function retopUV(geo, lx, ly, rotZ, flip, uvRect, sbb, innerUV, faceZ) {
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  const sw = sbb[2] - sbb[0], sh = sbb[3] - sbb[1];
  const map = i => {
    let [up, vp] = normUV(pos.getX(i) / lx, pos.getY(i) / ly, rotZ);
    if (flip.includes('u')) up = 1 - up;
    if (flip.includes('v')) vp = 1 - vp;
    const [x2, y2] = rectPt(uvRect, up, vp);
    uv.setXY(i, (x2 - sbb[0]) / sw, 1 - (y2 - sbb[1]) / sh);
  };
  if (geo.groups && geo.groups.length) {
    // ExtrudeGeometry：group0 = 顶/底面（z=faceZ 为外面），group1 = 侧面（不动）
    const g0 = geo.groups[0];
    for (let i = g0.start; i < g0.start + g0.count; i++) {
      if (Math.abs(pos.getZ(i) - faceZ) < 1e-6) map(i);
      else uv.setXY(i, innerUV[0], innerUV[1]);
    }
  }
  uv.needsUpdate = true;
}

// BoxGeometry（矩形板）：pz 面 = 外面（重映射 + 可高细分承载压纹置换），nz/侧面 = 纸色/纸芯
function boxUV(geo, lx, ly, t, rotZ, flip, uvRect, sbb, innerUV, wrappedEdges = false) {
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  const sw = sbb[2] - sbb[0], sh = sbb[3] - sbb[1];
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    if (Math.abs(z - t) < 1e-6 && (!wrappedEdges || geo.attributes.normal.getZ(i) > 0.5)) {
      let [up, vp] = normUV(pos.getX(i) / lx, pos.getY(i) / ly, rotZ);
      if (flip.includes('u')) up = 1 - up;
      if (flip.includes('v')) vp = 1 - vp;
      const [x2, y2] = rectPt(uvRect, up, vp);
      uv.setXY(i, (x2 - sbb[0]) / sw, 1 - (y2 - sbb[1]) / sh);
    } else uv.setXY(i, innerUV[0], innerUV[1]);
  }
  uv.needsUpdate = true;
  // 材质组：px,nx,py,ny 侧面=1(core)；pz,nz=0(face)
  // 精装天地盖厚度边显示面纸包边：取无图稿的纸面区，共用纸张/覆膜通道。
  // 仅成品外观示意，不改变灰板实体或推导生产包边尺寸。
  geo.groups.forEach((g, gi) => { g.materialIndex = wrappedEdges || gi >= 4 ? 0 : 1; });
}

// 分件精装校对稿的包边示意。从同一板件边缘向内取色，孔壁与内面仍保留材料色。
// 胶合、搭口、修角宽度没有实测值，绝不改变导出的裁切几何或增加画稿面积。
function previewBoardEdges(geometry, mesh, bounds, innerUV, outline) {
  const {position:p,normal:n,uv}=geometry.attributes;
  const [w,h]=mesh._previewSize,[sx,sy,ex,ey]=bounds;
  const inset=Math.min(.6,w/4,h/4);
  for (let i=0;i<p.count;i++) {
    if (Math.abs(n.getZ(i))>.5) continue;
    const x=p.getX(i),y=p.getY(i);
    const outside=outline || Math.min(x,y,w-x,h-y)<1e-4;
    if(!outside) {uv.setXY(i,...innerUV);continue;}
    const [u,v]=mesh._previewMap(clamp(x-n.getX(i)*inset,inset,w-inset),clamp(y-n.getY(i)*inset,inset,h-inset));
    uv.setXY(i,(u-sx)/(ex-sx),1-(v-sy)/(ey-sy));
  }
  for(const group of geometry.groups)group.materialIndex=0;
}

function shapeOf(T, kind, len, out, n) {
  const S = new T.Shape();
  const q = (cx, cy, x, y) => S.quadraticCurveTo(cx, cy, x, y);
  if (kind === 'disc') {
    // 正 N 边形盖：附著边 (0,0)-(len,0)，凸弧 +y
    const N = n || 24, e = 2 * Math.PI / N;
    const a = len / (2 * Math.tan(Math.PI / N)), Rp = len / (2 * Math.sin(Math.PI / N));
    const cx = len / 2, cy = a, base = Math.atan2(-a, -len / 2);
    S.moveTo(0, 0); S.lineTo(len, 0);
    for (let k = 2; k < N; k++) S.lineTo(cx + Rp * Math.cos(base + k * e), cy + Rp * Math.sin(base + k * e));
    S.closePath();
  } else if (kind === 'dust') {
    const i = Math.min(6, len * 0.12), d5 = Math.min(5, out * 0.3);
    S.moveTo(i * 0.25, 0); S.lineTo(i * 0.6, out - d5); S.lineTo(i * 1.5, out);
    S.lineTo(len - i * 1.5, out); S.lineTo(len - i * 0.6, d5); S.lineTo(len - i * 0.25, 0);
  } else if (kind === 'tuck') {
    const sh = Math.min(5, len * 0.12), rr = Math.min(3.5, out * 0.4);
    S.moveTo(1, 0); S.lineTo(sh, 2); S.lineTo(sh, out - rr); q(sh, out, sh + rr, out);
    S.lineTo(len - sh - rr, out); q(len - sh, out, len - sh, out - rr); S.lineTo(len - sh, 2); S.lineTo(len - 1, 0);
  } else if (kind === 'glue') {
    S.moveTo(0, 0); S.lineTo(len, 0); S.lineTo(len - 5, out); S.lineTo(5, out);
  } else if (kind === 'auto-main' || kind === 'auto-wing' || kind === 'lock-first' || kind === 'lock-second') {
    const inset = Math.min(3, len * 0.1);
    S.moveTo(0, 0); S.lineTo(inset, out); S.lineTo(len - inset, out); S.lineTo(len, 0);
  } else if (kind === 'lock-third') {
    const inset = Math.min(3, len * 0.1), tongueD = Math.min(8, Math.max(3, out * 0.24)), tongueW = Math.min(Math.max(6, len * 0.28), Math.max(4, len - 6)), cx = len / 2, sy = out - tongueD;
    S.moveTo(0, 0); S.lineTo(inset, sy); S.lineTo(cx - tongueW / 2, sy); S.lineTo(cx - tongueW / 2 + 1.5, out);
    S.lineTo(cx + tongueW / 2 - 1.5, out); S.lineTo(cx + tongueW / 2, sy); S.lineTo(len - inset, sy); S.lineTo(len, 0);
  } else if (kind === 'ear') {
    const rr = Math.min(6, out * 0.4);
    S.moveTo(0.5, 0); S.lineTo(len - 0.5, 0); S.lineTo(len - 0.5, out - rr);
    q(len - 0.5, out, len - 0.5 - rr, out); S.lineTo(2, out); S.lineTo(0.5, out - 2);
  } else if (kind === 'insert-glue-ear') {
    // 围边内托角耳：附着边为完整 H，游离边上下各收 3mm；与 2D 梯形刀线一致。
    const inset = Math.min(3, len * 0.25);
    S.moveTo(0, 0); S.lineTo(len, 0); S.lineTo(len - inset, out); S.lineTo(inset, out);
  } else if (kind === 'display-side') {
    const front = n == null ? out * 0.3 : n;
    S.moveTo(0, 0); S.lineTo(len, 0); S.lineTo(len, out); S.lineTo(0, front);
  } else if (kind === 'display-side-mirror') {
    const front = n == null ? out * 0.3 : n;
    S.moveTo(0, 0); S.lineTo(len, 0); S.lineTo(len, front); S.lineTo(0, out);
  } else if (kind === 'divider-slot-bottom') {
    const sw = Math.min(Math.max(Number(n) || 1, 0.2), len * 0.35), a = (len - sw) / 2, b = a + sw;
    S.moveTo(0, 0); S.lineTo(a, 0); S.lineTo(a, out / 2); S.lineTo(b, out / 2); S.lineTo(b, 0); S.lineTo(len, 0); S.lineTo(len, out); S.lineTo(0, out);
  } else if (kind === 'divider-slot-top') {
    const sw = Math.min(Math.max(Number(n) || 1, 0.2), len * 0.35), a = (len - sw) / 2, b = a + sw;
    S.moveTo(0, 0); S.lineTo(len, 0); S.lineTo(len, out); S.lineTo(b, out); S.lineTo(b, out / 2); S.lineTo(a, out / 2); S.lineTo(a, out); S.lineTo(0, out);
  } else if (kind === 'lid' || kind === 'slotted-inner') {
    // 方形盖 / 新增 02 款矩形内摇盖：保持完整附着边与自由边，不套用 dust 内收轮廓。
    S.moveTo(0, 0); S.lineTo(len, 0); S.lineTo(len, out); S.lineTo(0, out);
  } else {
    S.moveTo(0, 0); S.lineTo(len, 0); S.lineTo(len, out); S.lineTo(0, out);
  }
  return S;
}

export class Folder {
  constructor(T, sbb, innerUV) {
    this.T = T; this.sbb = sbb; this.innerUV = innerUV || [0.0002, 0.9998];
    this.hasEmb = false; // 由 engine 在 build 前设置：压纹面板高细分
  }
  edgeFrame(lx, ly, edge) {
    if (edge === 'far') return { px: 0, py: ly, rz: 0, len: lx };
    if (edge === 'near') return { px: lx, py: 0, rz: Math.PI, len: lx };
    if (edge === 'xmax') return { px: lx, py: ly, rz: -Math.PI / 2, len: ly };
    return { px: 0, py: 0, rz: Math.PI / 2, len: ly }; // xmin
  }
  panelMesh(kind, len, out, rotZ, flip, uvRect, spec = {}) {
    const T = this.T, t = this._t;
    // 独立开料板的坐标框不必随展开折叠树累计旋转；纹理和孔共用该显式局部框。
    if(spec.uvFrame){rotZ=spec.uvFrame.rotation;flip=spec.uvFrame.flip;}
    const holePoint = h => {
      let u = h.cx / uvRect[2], v = 1 - h.cy / uvRect[3];
      if (flip.includes('u')) u = 1 - u;
      if (flip.includes('v')) v = 1 - v;
      const local = rotZ === 0 ? [u,v] : rotZ === 90 ? [v,1-u] : rotZ === 180 ? [1-u,1-v] : [1-v,u];
      return [local[0] * len, local[1] * out];
    };
    let geo,bendRect;
    if(spec.autoLidDetail&&this.continuousBodyBends!==false){
      geo=buildAutoLidGeometry(T,spec,len,out,t);
      retopUV(geo,len,out,rotZ,flip,uvRect,this.sbb,this.innerUV,t);
    } else if (kind === 'rect' && !spec.holes?.length && !spec.cutouts?.length && !spec.outline?.length) {
      // 压纹时高细分（顶面承载置换）；段数随面板尺寸
      const dense=this.hasEmb && (!this.reliefPanels || !spec.panelId || this.reliefPanels.includes(spec.panelId));
      const seg = dense ? Math.max(40, Math.min(240, Math.round(len * 2.2))) : 1;
      const segY = dense ? Math.max(40, Math.min(240, Math.round(out * 2.2))) : 1;
      if(dense||spec.trayFold)bendRect=edges=>{
        const bent=cartonBodyGeometry(T,len,out,t,edges,seg,segY,12);
        boxUV(bent,len,out,t,rotZ,flip,uvRect,this.sbb,this.innerUV,spec.wrappedEdges);
        return bent;
      };
      if(spec.bodyBendEdges&&this.continuousBodyBends!==false)geo=cartonBodyGeometry(T,len,out,t,spec.bodyBendEdges,seg,segY);
      else {geo = new T.BoxGeometry(len, out, t, seg, segY, 1);geo.translate(len / 2, out / 2, t / 2);}
      boxUV(geo, len, out, t, rotZ, flip, uvRect, this.sbb, this.innerUV, spec.wrappedEdges);
    } else {
      const shape = spec.outline?.length ? new T.Shape(spec.outline.map(p=>new T.Vector2(p[0],p[1]))) : shapeOf(T, kind, len, out, this._shapeN);
      for (const hole of spec.holes || []) { const [x,y] = holePoint(hole), path = new T.Path(); path.absarc(x, y, hole.r, 0, Math.PI * 2, true); shape.holes.push(path); }
      for(const cutout of spec.cutouts||[]){const pts=cutout.pts.map(([cx,cy])=>holePoint({cx,cy})),path=new T.Path();path.moveTo(...pts[0]);for(const p of pts.slice(1))path.lineTo(...p);path.closePath();shape.holes.push(path);}
      geo = new T.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: spec.holes?.length ? 32 : 6 });
      retopUV(geo, len, out, rotZ, flip, uvRect, this.sbb, this.innerUV, t);
      if(spec.bodyBendEdges&&this.continuousBodyBends!==false){const previous=geo;geo=cartonBodyCutoutGeometry(T,geo,len,out,spec.bodyBendEdges);previous.dispose();}
    }
    // 折叠精装盒的连接耳没有单独的图稿区，不能拉伸复制前后墙图案。
    if (spec.unprinted) {
      const uv=geo.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setXY(i,...this.innerUV);
    }
    const m = new T.Mesh(geo, [this.faceMat, this.coreMat]);
    if(spec.bodyBendEdges && spec.holes?.length===1){
      const [hole]=spec.holes;
      this.windowLight={frame:{value:m.matrixWorld},aperture:{value:new T.Vector4(...holePoint(hole),hole.r,0)}};
    }
    // 仅预览期的局部坐标映射，不放进会随 GLB 导出的 userData。
    if(bendRect)m._bendRect=bendRect;
    m._previewSpec=spec; m._previewSize=[len,out];
    if (!spec.unprinted) m._previewMap=(x,y)=>{let [u,v]=normUV(x/len,y/out,rotZ);if(flip.includes('u'))u=1-u;if(flip.includes('v'))v=1-v;return rectPt(uvRect,u,v);};
    if (spec.previewBoardEdges) previewBoardEdges(geo,m,this.sbb,this.innerUV,spec.outline);
    attachCaseHardware(this,m,spec);
    m.castShadow = true; m.receiveShadow = true;
    if (spec.rope && spec.holes?.length === 2) {
      const points = spec.holes.map(holePoint).sort((a,b) => a[0]-b[0]), [a,b] = points;
      // 底盒墙板的局部 +z 朝外；先沿孔轴贯穿，再在外侧上弯，避免提绳穿进盒壁或盖沿。
      const z = t + spec.rope.diameter + 4, top = out + spec.rope.rise, mid = (a[0]+b[0])/2;
      const A = new T.Vector3(a[0],a[1],z), B = new T.Vector3(b[0],b[1],z), apex = new T.Vector3(mid,top,z);
      const curve = new T.CurvePath();
      curve.add(new T.LineCurve3(new T.Vector3(a[0],a[1],-spec.rope.diameter), A));
      curve.add(new T.CubicBezierCurve3(A, new T.Vector3(a[0],top,z), new T.Vector3(a[0],top,z), apex));
      curve.add(new T.CubicBezierCurve3(apex, new T.Vector3(b[0],top,z), new T.Vector3(b[0],top,z), B));
      curve.add(new T.LineCurve3(B, new T.Vector3(b[0],b[1],-spec.rope.diameter)));
      const rope = new T.Mesh(new T.TubeGeometry(curve, 48, spec.rope.diameter/2, 8, false), new T.MeshStandardMaterial({ color: '#8a6744', roughness: 0.95 }));
      rope.userData.accessory = 'rope-preview'; rope.castShadow = true; m.add(rope);
    }
    return m;
  }
  pillowCap(backUv, frontUv, pw, sag, panelId, bottom = false) {
    const T = this.T, group = new T.Group(), n = 32;
    for (const [side, uvRect, suffix] of [[1, backUv, 'back'], [-1, frontUv, 'front']]) {
      const S = new T.Shape(); S.moveTo(0, 0);
      for (let i = 1; i <= n; i++) { const u = i / n; S.lineTo(pw * u, side * sag * Math.sin(Math.PI * u)); }
      S.closePath();
      const geo = new T.ShapeGeometry(S, 24), pos = geo.attributes.position, uv = geo.attributes.uv;
      const sw = this.sbb[2] - this.sbb[0], sh = this.sbb[3] - this.sbb[1];
      for (let i = 0; i < pos.count; i++) {
        const un = pos.getX(i) / pw, sourceU = side < 0 ? 1 - un : un, a = Math.abs(pos.getY(i)) / sag;
        const y2 = bottom ? uvRect[1] + a * uvRect[3] : uvRect[1] + (1 - a) * uvRect[3];
        uv.setXY(i, (uvRect[0] + sourceU * uvRect[2] - this.sbb[0]) / sw, 1 - (y2 - this.sbb[1]) / sh);
      }
      uv.needsUpdate = true;
      const mesh = new T.Mesh(geo, this.faceMat); mesh.userData.panel = { panelId: `${panelId}-${suffix}`, role: 'structural', surface: 'outside', up: 'top' };
      mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
    }
    return group;
  }
  buildPillow(root, pc) {
    const T = this.T, p = pc.pillow, pg = new T.Group();
    pg.rotation.x = -Math.PI / 2; pg.position.set(0, 0.5, 0); pc.pg = pg;
    const pv = new T.Group(); pv.position.set(pc.off[0], 0, pc.off[1]); pv.add(pg); pc.pivot = pv;
    const makeBody = (uvRect, panelId, role, side) => {
      const geo = new T.BoxGeometry(p.pw, p.bodyH, this._t, 32, 1, 1); geo.translate(p.pw / 2, p.bodyH / 2, this._t / 2);
      boxUV(geo, p.pw, p.bodyH, this._t, 0, '', uvRect, this.sbb, this.innerUV);
      const mesh = new T.Mesh(geo, [this.faceMat, this.coreMat]); mesh.userData.panel = { panelId, role, surface: 'outside', up: 'top' };
      mesh.castShadow = true; mesh.receiveShadow = true; pg.add(mesh);
      return { mesh, base: Float32Array.from(geo.attributes.position.array), side };
    };
    const bodies = [makeBody(p.backUv, 'pillow-back', 'design', 1), makeBody(p.frontUv, 'pillow-front', 'hero', -1)];
    const top = this.pillowCap(p.topBackUv, p.topFrontUv, p.pw, p.sag, 'pillow-top'); top.rotation.x = Math.PI / 2; pg.add(top);
    const bottom = this.pillowCap(p.bottomBackUv, p.bottomFrontUv, p.pw, p.sag, 'pillow-bottom', true); bottom.rotation.x = -Math.PI / 2; bottom.position.y = p.bodyH; pg.add(bottom);
    pc._deform = { bodies, top, bottom }; root.add(pv);
  }
  applyPillow(pc, k) {
    const p = pc.pillow, d = pc._deform, e = k * k * (3 - 2 * k), t = this._t, theta = Math.PI * e;
    for (const body of d.bodies) {
      const pos = body.mesh.geometry.attributes.position, base = body.base;
      for (let i = 0; i < pos.count; i++) {
        const u = base[i * 3], y = base[i * 3 + 1], z0 = base[i * 3 + 2], sn = Math.sin(Math.PI * u / p.pw);
        if (body.side > 0) pos.setXYZ(i, u, y, z0 + e * p.sag * sn);
        else pos.setXYZ(i, p.pw + u * Math.cos(theta) + z0 * Math.sin(theta), y, z0 * Math.cos(theta) - u * Math.sin(theta) - e * p.sag * sn);
      }
      pos.needsUpdate = true; body.mesh.geometry.computeVertexNormals(); body.mesh.geometry.computeBoundingBox(); body.mesh.geometry.computeBoundingSphere();
    }
    d.top.scale.y = e; d.bottom.scale.y = e;
    // 前片从共享纵边翻转 180°；中间态按扫掠半径抬升，避免穿过地面。
    pc.pg.position.y = 0.5 + Math.sin(theta) * p.pw + e * (p.sag + t);
  }
  buildNode(parentGroup, parentDims, spec, depth, pc, rotZ, parentMesh=null) {
    const T = this.T;
    if (depth === 0) {
      const rz = spec.uvRot || 0;
      this._shapeN = spec.n || null;
      const overhang=spec.boardOverhang??0;
      const rootMesh = this.panelMesh(spec.shape || 'rect', spec.lx+2*overhang, spec.ly+2*overhang, rz, flipOf(rz, spec.attach), spec.uv, spec);
      if(overhang)rootMesh.position.set(-overhang,-overhang,0);
      this._shapeN = null;
      rootMesh.userData.panel = { panelId: spec.panelId, role: spec.role, surface: spec.surface, up: spec.up, heroRegion: spec.heroRegion };
      parentGroup.add(rootMesh);
      for (const kid of (spec.kids || [])) this.buildNode(parentGroup, spec, kid, 1, pc, rz,rootMesh);
      return;
    }
    const f = this.edgeFrame(parentDims.lx, parentDims.ly, spec.edge);
    const rz = (rotZ + ROTADD[spec.edge]) % 360;
    const g = new T.Group(); g.position.set(f.px, f.py, 0); g.rotation.z = f.rz;
    if (spec.offsetZ) g.position.z += spec.offsetZ;
    const fg = new T.Group(); g.add(fg);
    if(spec.hingeShift)fg.position.x=spec.hingeShift; // 连同子树沿铰接边平移，区别于仅偏移面板的 edgeShift。
    this._shapeN = spec.n || null;
    const panelLen = spec.len == null ? f.len : spec.len;
    const mesh = this.panelMesh(spec.shape || 'rect', panelLen, spec.out, rz, flipOf(rz, spec.attach), spec.uv, spec);
    if (spec.edgeShift) mesh.position.x += spec.edgeShift;
    mesh.userData.panel = { panelId: spec.panelId, role: spec.role, surface: spec.surface, up: spec.up, heroRegion: spec.heroRegion };
    if(spec.samplingId)mesh.userData.sourcePanelId=spec.samplingId;
    this._shapeN = null;
    // 该偏移是为区分展示层序而设置的纸厚倍数。独立装配位移 sheetOffset 另计。
    const zoff = spec.previewOffsetT ?? { glue: -1.05, dust: -0.62, 'slotted-inner': -0.62, ear: -0.62, tuck: -0.55, 'auto-wing': -0.72, 'lock-second': -0.72, 'auto-main': -0.45, 'lock-first': -0.45, 'lock-third': -0.9 }[spec.shape] ?? 0;
    const continuousLid=spec.autoLidDetail && this.continuousBodyBends!==false;
    if (zoff && !continuousLid) {
      const offsetMm=zoff*this._t;
      mesh.position.z=offsetMm;
      mesh.userData.layerPlacement={offsetMm,shape:spec.shape,kind:'legacy-preview-offset',contactVerified:false};
    }
    if (spec.sheetOffset) mesh.position.z += spec.sheetOffset;
    fg.add(mesh);
    parentGroup.add(g);
    this.nodes.push({ fg, depth, angle: deg(spec.angle == null ? 90 : spec.angle), sign: pc.sign, phase: spec.phase, duration: spec.duration,mesh,parentMesh,spec,frame:f,piece:pc });
    const dims = { lx: panelLen, ly: spec.out };
    for (const kid of (spec.kids || [])) this.buildNode(fg, dims, kid, depth + 1, pc, rz,mesh);
  }

  build(pieces, t, faceMat, coreMat) {
    const T = this.T;
    this._t = t; this.faceMat = faceMat; this.coreMat = coreMat;
    this.nodes = [];
    this.windowLight = null;
    const root = new T.Group();
    for (const pc of pieces) {
      if(pc.kind==='case-shell'){buildRigidCase(this,root,pc);continue;}
      if (pc.kind === 'pillow') { this.buildPillow(root, pc); continue; }
      if (pc.kind === 'round-tube') { buildRoundTube(this, root, pc); continue; }
      if (pc.kind === 'conical-sleeve') { buildCupSleeve(this, root, pc); continue; }
      if (pc.kind === 'planned-fitment') { buildPlannedFitment(this, root, pc); continue; }
      if (pc.kind === 'paper-bag') { buildPaperBag(this, root, pc); continue; }
      const pg = new T.Group();
      pg.rotation.x = -Math.PI / 2;           // 展开图 XY → 地面，+z → 世界上方
      pg.position.set(0, 0.5, 0);
      pc.pg = pg;
      const pv = new T.Group();
      pv.position.set(pc.pose ? 0 : pc.off[0], 0, pc.pose ? 0 : pc.off[1]);
      pv.add(pg); pc.pivot = pv;
      this.buildNode(pg, null, pc.tree, 0, pc, 0);
      if (pc.pose) {
        // 分件的“立起”和“装配定位”必须分属两层枢轴，否则绕 Y 定位会覆盖绕 X 立起。
        const posePivot = new T.Group();
        posePivot.position.set(pc.off[0], 0, pc.off[1]);
        posePivot.add(pv); pc.posePivot = posePivot; root.add(posePivot);
      } else root.add(pv);
    }
    this.moonFanFinishing=buildMoonFanFinishing(this,root,pieces);
    this.rigidTrayCovers=buildRigidTrayCovers(this,pieces);
    this.rigidInteriors=buildRigidInteriors(this,pieces);
    this.rigidBookCovers=buildRigidBookCovers(this,pieces);
    this.maxDepth = Math.max(1, ...this.nodes.map(n => n.depth));
    this.bodyBends=prepareCartonBodyBends(T,this.continuousBodyBends===false?[]:this.nodes,t);
    this.autoLid=this.continuousBodyBends===false?null:prepareAutoLid(T,this.nodes,this.bodyBends,t);
    this.sharedCreases=this.continuousBodyBends===false?null:prepareSharedCreases(T,this.nodes,root,t,pieces[0]?.creaseSource?.segs||[]);
    return root;
  }

  applyFold(pieces, fold, opening) {
    const k = clamp(fold / 100, 0, 1);
    applyRigidTrayCovers(this.rigidTrayCovers,fold);
    for(const group of this.rigidInteriors||[])group.visible=fold>=85;
    applyRigidBookCovers(this.rigidBookCovers,fold);
    applyMoonFanFinishing(this.moonFanFinishing,k);
    const hasAsm = (pieces || []).some(pc => pc.asm || pc.pose);
    const ss = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
    const kF = hasAsm ? clamp(k / 0.68, 0, 1) : k;
    const kA = hasAsm ? clamp((k - 0.7) / 0.3, 0, 1) : 0;
    if(this.windowLight)this.windowLight.aperture.value.w=ss((kF-.5)/.5);
    const ke = ss(kF);
    // 翻件（flip）：一律向纸色面折叠（sign=-1）的盒型折完后盒体挂在幅面下方，
    // 绕世界 x 轴整体翻 180° 立正——与 rte 的 stand 同生态位；窗口避开折叠与装配末段
    const flipWin = hasAsm ? [0.7, 0.85] : [0.85, 1];
    const kFlip = ss(clamp((k - flipWin[0]) / (flipWin[1] - flipWin[0]), 0, 1));
    const D = this.maxDepth || 1;
    for (const n of this.nodes) {
      const kd = clamp(kF * D - (D - n.depth), 0, 1);
      const e = n.phase == null ? kd * kd * (3 - 2 * kd) : ss((kF - n.phase) / (n.duration || 0.2));
      n.fg.rotation.x = n.sign * e * n.angle;
      // 直拼件在板外立起，随后平移抵住端面。没有绕底板内部穿过板芯的折痕。
      if(n.piece.rigidProduction?.fit)n.fg.position.y=(this._t+3)*(1-ss((kF-.7)/.3));
    }
    applyCartonBodyBends(this.bodyBends);
    applyAutoLid(this.autoLid);
    // 成型后的抽拉和移盖只移动零件，不重复计算每个压纹顶点。
    if(this.sharedCreases && this.sharedCreases.foldProgress!==kF){
      applySharedCreases(this.sharedCreases);
      this.sharedCreases.foldProgress=kF;
    }
    for (const pc of (pieces || [])) {
      if(pc.kind==='case-shell'){applyRigidCase(pc,pieces[0],k,kFlip);continue;}
      if (pc.kind === 'pillow') { this.applyPillow(pc, ke); continue; }
      if (pc.kind === 'round-tube') { applyRoundTube(this, pc, k); continue; }
      if (pc.kind === 'conical-sleeve') { applyCupSleeve(this, pc, k); continue; }
      if (pc.kind === 'planned-fitment') { applyPlannedFitment(this, pc, k); continue; }
      if (pc.kind === 'paper-bag') { applyPaperBag(this, pc, k); continue; }
      // 升力：折叠期把幅面抬离地面（盒体下垂不穿地），翻件/装配阶段收回
      const liftK = pc.flip ? ke * (1 - kFlip) : pc.asm && pc.sign < 0 ? ke * (1 - kA) : ke;
      pc.pg.position.y = 0.5 + (pc.sign < 0 ? liftK * (pc.lift || 0) : 0);
      // 翻件（flip）：绕世界 x 轴把下垂盒体转正——= pg.rotation.x 从 -π/2 连续转到 +π/2，
      // 等效印刷面朝下折起（real 折叠物理：对侧墙板朝向相反），不做 y 轴翻件（会把墙板文字转反）
      pc.pg.rotation.x = -Math.PI / 2 + (pc.flip ? Math.PI * kFlip : 0);
      const pv = pc.pivot; if (!pv) continue;
      // 翻件绕 x 轴后世界 z 足迹平移 ly，补回原位
      pv.position.set(pc.pose ? 0 : pc.off[0], 0, pc.pose ? 0 : pc.off[1] - (pc.flip ? pc.tree.ly * kFlip : 0)); pv.rotation.set(0, 0, 0);
      if (pc.stand) {
        const kS2 = ss(clamp((k - 0.85) / 0.15, 0, 1));
        pv.rotation.x = Math.PI / 2 * kS2;
      }
      if (pc.pose) {
        const kP = ss(kA), pose = pc.pose, pp = pc.posePivot;
        pp.position.x = pc.off[0] + ((pose.x || 0) - pc.off[0]) * kP;
        pp.position.y = (pose.y || 0) * kP;
        pp.position.z = pc.off[1] + ((pose.z || 0) - pc.off[1]) * kP;
        pp.rotation.set((pose.rx || 0) * kP, (pose.ry || 0) * kP, 0);
      }
      if (!pc.asm || kA <= 0) continue;
      const { L, W, H, t } = this._dims;
      // 成型后独立改变展示姿态，省略时保留旧工程的装配终点。
      const open = k === 1 && opening != null ? opening / 100 : null;
      if (pc.asm.type === 'lid') {
        const hh = pc.asm.hh, L2 = pc.asm.lx, W2 = pc.asm.ly;
        const landingH = pc.asm.baseH ?? H;
        const fitted=pc.rigidProduction?.fit;
        // 分件天地盖等到底盒翻正，才移到其正上方落盖。
        const kH = fitted?ss((kA-.5)/.28):ss(kA / 0.6), kV = fitted?ss((kA-.78)/.22):ss((kA - 0.6) / 0.4);
        const tx = -(L2 - L) / 2;
        const hover = landingH + hh + 16;
        // sign=-1 折叠后盖口已朝下，直接平移到盒体上方落下（无翻面：z 足迹不再镜像，
        // 盖 z 区间 [z−W2, z]，居中对准盒体 [−W,0] 需 z=(W2−W)/2）
        pv.position.x = pc.off[0] + (tx - pc.off[0]) * kH;
        pv.position.z = ((W2 - W) / 2) * kH;
        const liner=fitted&&pc.rigidProduction.parts.find(p=>p.id==='lid-liner');
        const linerLift=liner&&liner.inset<fitted.perSideGapMm+2*t+RIGID_COVER_OFFSET?LINER_OFFSET:0;
        const seat=landingH+(fitted?RIGID_COVER_OFFSET+linerLift:lidSeatOffset(t));
        pv.position.y = hover * (fitted?ss(kA/.5):kH) - (hover-seat)*kV;
        if (open && !pc.rigidProduction) {
          // 盖裙高过底盒后平移，外侧落至与底板相同的桌面。
          pv.position.y += (hover - pv.position.y) * ss(open * 4);
          pv.position.x += (L + 12 + 2*t - tx) * ss((open - .25) * 2);
          pv.position.y -= (hover - hh + t) * ss((open - .75) * 4);
        }
        if(fitted && k===1){
          // 独立移盖分三段，完全提离、侧移、绕盖中心翻放。压盖和开口共用同一组壳体尺寸。
          const u=(pc.lidOpen||0)/100,lift=ss(u/.25),slide=ss((u-.25)/.35),flip=ss((u-.6)/.4),angle=Math.PI*flip;
          pc.pg.rotation.x+=angle;
          pv.position.x=tx+(L+32+2*t-tx)*slide;
          pv.position.z=(W2*Math.cos(angle)+hh*Math.sin(angle)-W)/2;
          pv.position.y=(seat+(hover-seat)*lift)*(1-flip)+Math.sin(angle)*(hh+2*t);
        }else if(pc.rigidProduction&&!fitted&&k>=.999){
          const open=clamp((pc.lidOpen||0)/100,0,1);
          pc.pg.rotation.x+=Math.PI*open;
          pv.position.x+=(L+70-tx)*open;
          pv.position.z+=(-W2-(W2-W)/2)*open;
          pv.position.y=pv.position.y*(1-open)+Math.sin(Math.PI*open)*(W2/2+hh);
        }
      } else if (pc.asm.type === 'drawer') {
        const kS = ss(kA);
        const target = pc.asm.d - L * 0.15;               // 末态留 15% 抽出
        pv.position.x = pc.off[0] + (target - pc.off[0]) * kS;
        // Keep the tray between the sleeve roof and the folded glue tab.
        pv.position.y = (pc.asm.offsetY ?? t + 0.55) * kS;
        pv.position.z = (pc.flip ? -pc.tree.ly*kFlip : 0) + (pc.asm.offsetZ ?? -(t + 0.35)) * kS;
        if (open != null && pc.asm.inset != null) {
          const inset = pc.asm.inset;
          const travel = L * open + inset * ss(open / .15) + (t + 8) * ss((open - .9) * 10);
          pv.position.x = pc.asm.d + inset - travel;
          // 角耳脱离套筒后再落桌，避免穿过底部糊口。
          pv.position.y -= 3 * t * ss((travel - L - inset - t) / 8);
        }
      }
    }
  }
}

// —— 盒型折叠树（与 2D gen* 共用尺寸公式；uv = 2D 刀版坐标矩形，attach = 2D 中挂于母板哪侧） ——
export function makePieces(tpl,L,W,H,t,glue,parameterValues={},dieline) {
  const parts=makePiecesRaw(tpl,L,W,H,t,glue,parameterValues);
  const source=dieline ?? geomOf({tpl,L,W,H,glue,parameterValues,bleed:0},t);
  const shell=source.rigidProduction?.fit?.kind;
  if(tpl==='rigid-lid-base'||shell)for(const pc of parts){
    if(pc.kind==='case-shell'){
      pc.caseProduction=source.rigidProduction;
      pc.lidOpen=parameterValues.lidOpen??0;
      continue;
    }
    const {allowance,lid,base}=source.rigidReturn??{allowance:source.rigidProduction.turnIn,base:source.rigidProduction.turnIn-t};
    pc.trayCover={height:pc.lift,turnInMm:allowance,innerReturnMm:pc.asm?lid:base};
    pc.rigidProduction=source.rigidProduction;
    if(pc.rigidProduction?.fit){
      pc.tree.boardOverhang=t;
      for(const wall of pc.tree.kids){
        wall.len=wall.uv[2];
        wall.edgeShift=['near','far'].includes(wall.edge)?-t:0;
        wall.phase=0;
        wall.duration=.7;
      }
    }
    pc.lidOpen=parameterValues.lidOpen??0;
  }
  if(!shell&&tpl==='rigid-book-magnetic')for(const pc of parts)pc.bookCover=true;
  if(!shell&&tpl!=='rigid-lid-base' && tpl!=='custom-moon-fan' && TPLS.find(t=>t.id===tpl)?.productClass==='rigid-set-up-box'){
    const mark=n=>{
      if(n.panelId)n.previewBoardEdges=true;
      n.kids?.forEach(mark);
    };
    for(const pc of parts)mark(pc.tree);
  }
  if(tuckEndCount(tpl)===2)bindTuckSamplingRegions(parts,source);
  if(['lidbase','drawer','open-sleeve'].includes(tpl)) {
    const bind=n=>{
      const panel=source.panels.find(p=>p.panelId===n.panelId);
      if (panel) Object.assign(n,{role:panel.role,surface:panel.surface,up:panel.up});
      if (n.tabId) {
        const [x,y,w,h]=n.uv, left=n.attach==='l';
        const tab=source.trayEars[n.tabId];
        n.outline=source.fills[tab.index].map(([u,v])=>left?[y+h-v,x+w-u]:[v-y,u-x]);
      }
      n.kids?.forEach(bind);
    };
    parts.forEach(pc=>bind(pc.tree));
  }
  bindVerifiedTubeBodyBends(parts,t,source.segs);
  for(const pc of parts)pc.creaseSource={tpl,segs:source.segs};
  return parts;
}
// 结构翼片只补预览采样来源，不加入公开设计容器或制造部件表。
function bindTuckSamplingRegions(parts,source) {
  const clean=pts=>pts.filter((p,i)=>!i||p.some((v,j)=>v!==pts[i-1][j])).filter((p,i,a)=>i!==a.length-1||p.some((v,j)=>v!==a[0][j]));
  const same=(a,b)=>a.length===b.length&&a.every((p,i)=>p.every((v,j)=>Math.abs(v-b[i][j])<1e-7));
  for(const pc of parts){
    pc.samplingPanels=[];pc.samplingIssues=[];
    const visit=n=>{
      const panel=source.panels.find(p=>p.panelId===n.panelId);
      if(panel)Object.assign(n,{role:panel.role,surface:panel.surface,up:panel.up});
      if(n.samplingId){
        const expected=clean(n.samplingOutline),matches=source.fills.map((fill,index)=>({pts:clean(n.shape==='tuck'?fill.slice(1,-1):fill),index}))
          .filter(fill=>same(fill.pts,expected));
        if(matches.length===1){const {pts,index}=matches[0];pc.samplingPanels.push({panelId:n.samplingId,role:n.role,surface:n.surface,up:n.up,pts,source:{kind:'fill',index,subregion:n.shape==='tuck'?'tuck':null}});}
        else pc.samplingIssues.push({panelId:n.samplingId,reason:'no-unique-authoritative-fill'});
      }
      (n.kids||[]).forEach(visit);
    };visit(pc.tree);
  }
}
function makePiecesRaw(tpl,L,W,H,t,glue,parameterValues={}) {
  const s={tpl,L,W,H,glue,parameterValues},entry=expansionEntryOf(tpl);assertFeatureParameters(s,tpl==='rigid-lid-base'||caseOf(s)?t:undefined);
  if(specialtyEntryOf(tpl))return specialtyPieces(s,t);
  if(entry&&!entry.baseTpl)return expansionPieces(s,t);
  // 功能变体先验证自身输入；母型只接收自己声明的参数，孔组仍在下方按变体添加。
  const baseValues=entry?.baseTpl?Object.fromEntries(featureSpecsOf(entry.baseTpl).filter(p=>Object.hasOwn(parameterValues,p.key)).map(p=>[p.key,parameterValues[p.key]])):parameterValues;
  const parts=basePieces(entry?.baseTpl||tpl,L,W,H,t,glue,baseValues);
  if(entry?.baseTpl){
    // 旧母型少量面只登记 UV；变体发布时用权威二维面补齐语义，不按数组次序猜测。
    const panels=geomOf(s,t).panels.map(p=>{const xs=p.pts.map(q=>q[0]),ys=p.pts.map(q=>q[1]),x=Math.min(...xs),y=Math.min(...ys);return {...p,uv:[x,y,Math.max(...xs)-x,Math.max(...ys)-y]};});
    const visit=n=>{
      // 自动底母型的主底翼有两侧留缝；变体使用实际刀线宽，不能把整列 UV 拉伸到窄翼片上。
      if(n.shape==='auto-main'&&n.panelId){const p=panels.find(p=>p.panelId===n.panelId);if(p){n.edgeShift=(n.uv[2]-p.uv[2])/2;n.len=p.uv[2];n.uv=p.uv;}}
      const p=panels.find(p=>p.uv.every((v,i)=>Math.abs(v-n.uv[i])<1e-6));if(p)Object.assign(n,{panelId:p.panelId,role:p.role,surface:p.surface,up:p.up});const holes=expansionHolesFor(s,n.panelId,n.uv);if(holes.length)n.holes=holes;(n.kids||[]).forEach(visit);
    };parts.forEach(p=>visit(p.tree));
  }
  if(tuckEndCount(tpl)){
    bindCartonProfiles(parts,L,W,H,t,entry?.baseTpl?0:cartonTuckRootCutOf(s),entry?.baseTpl?{}:parameterValues);
    bindCartonBodyBends(parts,t);
    bindAutoLidDetails(parts,t);
  }
  return parts;
}
// 只对这四种母型绑定刀版轮廓；其它家族的 dust/tuck 仍保留自身实现。
// 轮廓先在权威刀版坐标生成，再按现有 UV 框逆映射到实体局部坐标，避免不对称防尘翼被镜像。
// 沿用现有中性面尺寸补偿，不声称已求解纸厚折弯；零宽锁缝与预糊斜铰链仍未实体化。
function bindCartonProfiles(parts,L,W,H,t,rootCut=0,options={}) {
  const xs=[0,W+t,W+t+L+t,W+t+L+t+W+t,2*(W+t)+2*L+3*t],gap=Math.min(1.5,Math.max(.6,Math.min(L,W)*.04));
  const bottomShapes=['auto-main','auto-wing','lock-first','lock-second','lock-third'];
  const visit=(n,parent=null,parentRot=0)=>{
    const rz=parent?(parentRot+ROTADD[n.edge])%360:(n.uvRot||0),flip=flipOf(rz,n.attach);
    const len=parent?(n.len??(['far','near'].includes(n.edge)?parent.lx:parent.ly)):n.lx,out=parent?n.out:n.ly;
    const [x,y,w,h]=n.uv;let pts;
    if(n.shape==='glue')pts=cartonGlueProfile(w,h);
    if(n.shape==='dust')pts=cartonDustProfile(x,x+w,n.attach==='t'?y+h:y,n.attach==='t'?-1:1,h);
    if(n.shape==='tuck')pts=cartonLidProfile(x,x+w,n.attach==='t'?y+h:y,n.attach==='t'?-1:1,0,h,undefined,options);
    if(bottomShapes.includes(n.shape)){
      const mid=x+w/2,i=xs.findIndex((v,j)=>j<4&&mid>v&&mid<xs[j+1]);
      if(i<0)throw new Error('底翼未能对应既有刀版列');
      pts=cartonBottomProfile(xs[i],xs[i+1],H+t,h,n.shape,L,W,gap);
    }
    if(pts){
      if(n.samplingId)n.samplingOutline=pts;
      const localPoint=p=>{
        let u=(p[0]-x)/w,v=1-(p[1]-y)/h;
        if(flip.includes('u'))u=1-u;if(flip.includes('v'))v=1-v;
        const q=rz===0?[u,v]:rz===90?[v,1-u]:rz===180?[1-u,1-v]:[1-v,u];
        return [q[0]*len,q[1]*out];
      };
      n.outline=pts.filter((p,i)=>!i||p.some((v,j)=>v!==pts[i-1][j])).map(localPoint);
      if(n.shape==='tuck'&&rootCut>0){
        const source=cartonTuckRootProfile(x,x+w,n.attach==='t'?y+h:y,rootCut,{...options,sign:n.attach==='t'?-1:1});
        n.tuckRootFeature={kind:'tuck-root-cut',cutLengthMm:rootCut,returnLengthMm:options.tuckRootReturnCut??0,source,
          local:{crease:source.crease.map(localPoint),cuts:source.cuts.map(line=>line.map(localPoint))},
          topology:'separate-lid-and-tuck-preview',manufacturingVerified:false,
          limitation:'仅关联根部短切与保留压痕；L形竖切位于盖片内，现有独立盖片/插舌网格未拆出该自由边，未模拟局部弹性与插锁可行性'};
      }
    }
    (n.kids||[]).forEach(k=>visit(k,{lx:len,ly:out},rz));
  };
  parts.forEach(p=>visit(p.tree));
}
// Two creases branch from the display face. The left wall owns the glue tab.
// The back touches that tab when closed, with no hinge across the sheet seam.
function sleeveTree(s,t,ox=0,drawer=false) {
  const {band,cols:widths,glue,tab}=sleeveProfile(s,t,drawer);
  const outline=tab.map(([x,y])=>[band-y,-x]);
  const uv=i=>[ox+widths.slice(0,i).reduce((a,b)=>a+b,0),0,widths[i],band];
  return {lx:band,ly:widths[1],...(drawer&&{assemblySleeveSpan:Math.min(glue,...widths)}),uvRot:90,uv:uv(1),panelId:drawer?'sleeve-top':'sleeve-front',kids:[
    {edge:'far',out:widths[0],uv:uv(0),panelId:'sleeve-side-left',attach:'l',kids:[
      {edge:'far',out:glue,shape:'glue',outline,previewOffsetT:0,uv:[ox-glue,0,glue,band],attach:'l'}]},
    {edge:'near',out:widths[2],uv:uv(2),panelId:'sleeve-side-right',attach:'r',kids:[
      {edge:'far',out:widths[3],uv:uv(3),panelId:drawer?'sleeve-bottom':'sleeve-back',attach:'r'}]}
  ]};
}
function basePieces(tpl, L, W, H, t, glue, parameterValues = {}) {
  const fullState = { tpl, L, W, H, glue, parameterValues }, features = assertFeatureParameters(fullState,tpl==='rigid-lid-base'||caseOf(fullState)?t:undefined);
  const dh = Math.min(W * 0.75, 32), tk = Math.min(16, W * 0.55);
  if (tpl === 'fitment-divider') {
    const slot = Math.min(Math.max(t + glue, t), Math.max(1, Math.min(L, W) * 0.35)), gap = 18;
    return [
      { tree: { lx: L, ly: H, shape: 'divider-slot-bottom', n: slot, uv: [0, 0, L, H], panelId: 'divider-long', role: 'hero', surface: 'outside', up: 'top', heroRegion: [0, 0, 0.5 - slot / (2 * L), 1] }, sign: 1, lift: 0, off: [0, 0], stand: true, pose: { x: -L / 2, z: 0 } },
      { tree: { lx: W, ly: H, shape: 'divider-slot-top', n: slot, uv: [L + gap, 0, W, H], panelId: 'divider-cross', role: 'structural', surface: 'outside', up: 'top' }, sign: 1, lift: 0, off: [L + gap, 0], stand: true, pose: { x: 0, z: W / 2, ry: Math.PI / 2 } }
    ];
  }
  if (tpl === 'fitment-folded-insert') {
    const ear = glue, x0 = H, y0 = H, x1 = x0 + L, y1 = y0 + W;
    const earNode = (edge, uv, attach) => ({ edge, out: ear, shape: 'insert-glue-ear', uv, attach });
    const tree = { lx: L, ly: W, uv: [x0, y0, L, W], panelId: 'insert-bed', role: 'hero', surface: 'outside', up: 'top', kids: [
      { edge: 'near', out: H, uv: [x0, 0, L, H], panelId: 'insert-front', role: 'design', surface: 'outside', up: 'top', attach: 't', kids: [earNode('xmin', [x0 - ear, 0, ear, H], 'l'), earNode('xmax', [x1, 0, ear, H], 'r')] },
      { edge: 'far', out: H, uv: [x0, y1, L, H], panelId: 'insert-back', role: 'design', surface: 'outside', up: 'top', attach: 'b', kids: [earNode('xmin', [x0 - ear, y1, ear, H], 'l'), earNode('xmax', [x1, y1, ear, H], 'r')] },
      { edge: 'xmin', out: H, uv: [0, y0, H, W], panelId: 'insert-left', role: 'design', surface: 'outside', up: 'right', attach: 'l' },
      { edge: 'xmax', out: H, uv: [x1, y0, H, W], panelId: 'insert-right', role: 'design', surface: 'outside', up: 'left', attach: 'r' }
    ] };
    return [{ tree, sign: -1, lift: H, off: [0, 0], flip: 1 }];
  }
  if (tpl === 'fitment-cushion') {
    const gap = 18, tree = (ox, prefix, hero) => ({ lx: L, ly: W, uv: [ox, H, L, W], panelId: `${prefix}-bed`, role: hero ? 'hero' : 'design', surface: 'outside', up: 'top', kids: [
      { edge: 'near', out: H, uv: [ox, 0, L, H], panelId: `${prefix}-front`, role: 'structural', surface: 'outside', up: 'top', attach: 't' },
      { edge: 'far', out: H, uv: [ox, H + W, L, H], panelId: `${prefix}-back`, role: 'structural', surface: 'outside', up: 'top', attach: 'b' }
    ] });
    return [
      { tree: tree(0, 'cushion-a', true), sign: -1, lift: H, off: [0, 0], flip: 1 },
      { tree: tree(L + gap, 'cushion-b', false), sign: -1, lift: H, off: [L + gap, 0], flip: 1 }
    ];
  }
  if (tpl.startsWith('rigid-')) {
    const kind = tpl.slice(6), layoutKind = kind === 'book-magnetic' ? 'book-magnetic' : kind === 'shoulder-neck' ? 'shoulder-neck' : kind;
    const layout = rigidLayout(fullState, t, layoutKind), byId = new Map(layout.parts.map(part => [part.panelId || part.key, part]));
    // 灰板按独立开料框取样。装配后的 +Z 为正面，翻件只改变姿态，不继承连片彩盒的镜像。
    const meta = (id, rotation = 0) => {
      const p = byId.get(id), holes = ropeHolesOf(fullState,id);
      if (!p) throw new Error(`${tpl} 缺少精装板件 ${id}`);
      // 穿绳后板旧开料孔距自下边量，保持原孔位并使文字与孔共用同一旋转。
      const uvFrame = { rotation: (rotation + (p.up==='bottom' ? 180 : 0)) % 360, flip:'' };
      return { uv:[p.x,p.y,p.w,p.h], panelId:id, role:p.role, surface:'outside', up:p.up, uvFrame,
        ...(holes.length ? { holes, rope:{diameter:features.ropeDiameter,rise:features.ropeRise} } : {}) };
    };
    const trayTree = (prefix, Lt, Wt, hh, neck = 0) => {
      const lid = prefix==='lid', wrappedEdges = tpl==='rigid-lid-base'||!!caseOf(fullState);
      const wall = (edge, side) => ({
        edge, out:hh, ...meta(`${prefix}-${side}`,lid?180:0), wrappedEdges,
        kids:neck ? [{edge:'far',out:neck,angle:0,...meta(`neck-${side}`)}] : []
      });
      return { lx:Lt, ly:Wt, ...meta(lid?'lid-top':`${prefix}-bottom`), wrappedEdges, kids:[
        // 维持老工程后墙、前墙的节点顺序；底盒翻转后 +Z 前墙接到 far 边。
        wall(lid?'far':'near','back'), wall(lid?'near':'far','front'),
        wall('xmin','left'), wall('xmax','right')
      ] };
    };
    if(caseOf(fullState)){
      const tray=trayTree(kind==='drawer'?'drawer':'book',L,W,H);
      const [first,...rest]=layout.parts.slice(5).map(p=>({lx:p.w,ly:p.h,...meta(p.panelId)}));
      return [
        {tree:tray,sign:-1,lift:H,off:[0,0],flip:1},
        {kind:'case-shell',tree:{...first,kids:rest},asm:{type:'case-shell'}}
      ];
    }
    if (tpl === 'rigid-lid-base' || tpl === 'rigid-rope-handle') {
      const resolved=tpl==='rigid-lid-base'?resolveTemplateParameters(fullState,t).values:null;
      const lidH = resolved?.lidHeight??glue, L2 = resolved?.lidInnerWidth??L + 2 * t + 0.8, W2 = resolved?.lidInnerDepth??W + 2 * t + 0.8, D = L + 2 * H + 45;
      return [
        { tree: trayTree('base', L, W, H), sign: -1, lift: H, off: [0, 0], flip: 1 },
        { tree: trayTree('lid', L2, W2, lidH), sign: -1, lift: lidH, off: [D, 0], asm: { type: 'lid', hh: lidH, lx: L2, ly: W2 } }
      ];
    }
    if (tpl === 'rigid-drawer') {
      const fit = glue, Ls = L + 2 * t + fit, Ws = W + 2 * t + fit, Hs = H + t + fit, D = L + 2 * H + 45;
      const sleeve = { lx: Ls, ly: Ws, ...meta('rigid-sleeve-top'), kids: [{ edge: 'far', out: Hs, ...meta('rigid-sleeve-left',180), kids: [{ edge: 'far', out: Ws, ...meta('rigid-sleeve-bottom'), kids: [{ edge: 'far', out: Hs, ...meta('rigid-sleeve-right') }] }] }] };
      return [
        { tree: trayTree('drawer', L, W, H), sign: -1, lift: H, flip:1, off: [0, 0],
          asm: { type: 'drawer', d: D, offsetY:t+fit/2, offsetZ:-t-fit/2 } },
        { tree: sleeve, sign: -1, lift: Hs, off: [D, 0] }
      ];
    }
    if (tpl === 'rigid-book-magnetic') {
      const tree = { lx:L, ly:W, ...meta('book-bottom'), kids:[
        { edge:'far', out:H, ...meta('book-front') },
        { edge:'xmin', out:H, ...meta('book-left') },
        { edge:'xmax', out:H, ...meta('book-right') },
        { edge:'near', out:H, ...meta('book-back'), kids:[
          { edge:'far', out:W, ...meta('book-lid',180), kids:[
            { edge:'far', out:glue, ...meta('book-magnetic-flap',180), sheetOffset:t }
          ] }
        ] }
      ] };
      return [{ tree, sign: -1, lift: H, off: [0, 0], flip: 1 }];
    }
    if (tpl === 'rigid-shoulder-neck') {
      const lidH = Math.max(20, H * 0.45), L2 = L + 2 * t + 0.8, W2 = W + 2 * t + 0.8, D = L + 2 * (H + glue) + 45, neckInset = Math.max(1, t * 0.5);
      const base = trayTree('base', L, W, H, glue);
      for (const wall of base.kids) for (const neck of wall.kids || []) { neck.len = neck.uv[2]; neck.edgeShift = neckInset; neck.offsetZ = -neckInset; }
      return [
        { tree: base, sign: -1, lift: H + glue, off: [0, 0], flip: 1 },
        { tree: trayTree('lid', L2, W2, lidH), sign: -1, lift: lidH, off: [D, 0], asm: { type: 'lid', hh: lidH, lx: L2, ly: W2, baseH: H + glue } }
      ];
    }
    if (tpl === 'rigid-collapsible') {
      const flap = Math.max(24, H * 0.38), corner = Math.min(45, Math.max(20, W * 0.25));
      const ear = {shape:'ear', out:corner, uv:meta('collapsible-front').uv, unprinted:true};
      const tree = { lx: L, ly: W, ...meta('collapsible-bottom'), kids: [
        { edge: 'far', out: H, phase: 0.48, duration: 0.2, ...meta('collapsible-front'), attach: 't', kids: [
          { edge: 'xmin', ...ear }, { edge: 'xmax', ...ear }
        ] },
        { edge: 'xmin', len: Math.max(10, W - glue), out: H, phase: 0.12, duration: 0.25, ...meta('collapsible-left'), attach: 'l' },
        { edge: 'xmax', len: Math.max(10, W - glue), out: H, phase: 0.12, duration: 0.25, ...meta('collapsible-right'), attach: 'r' },
        { edge: 'near', out: H, phase: 0.28, duration: 0.22, ...meta('collapsible-back'), attach: 'b', kids: [
          { edge: 'xmin', ...ear }, { edge: 'xmax', ...ear },
          { edge: 'far', out: W, phase: 0.66, duration: 0.18, ...meta('collapsible-lid',180), attach: 'b', kids: [{ edge: 'far', out: flap, phase: 0.82, duration: 0.16, ...meta('collapsible-magnetic-flap',180), sheetOffset:t, attach: 'b' }] }
        ] }
      ] };
      return [{ tree, sign: -1, lift: H, off: [0, 0], flip: 1 }];
    }
  }
  if (tpl === 'fefco-0200' || tpl === 'fefco-0201' || tpl === 'fefco-0202' || tpl === 'fefco-0203' || tpl === 'fefco-0204') {
    const style = tpl.slice(-4), dims = slottedCaseDimensions(style, L, W, H, t, parameterValues);
    const bh = dims.bodyHeight, xs = dims.xs;
    const outer = (edge, column, panelId, attach) => ({ edge, out: dims.outerDepth, uv: [xs[column], attach === 't' ? -dims.outerDepth : bh, dims.columns[column], dims.outerDepth], panelId, role: 'structural', surface: 'outside', up: 'top', attach });
    const inner = (edge, column, attach) => ({ edge, out: dims.innerDepth, shape: dims.rectangularInner ? 'slotted-inner' : 'dust', uv: [xs[column], attach === 't' ? -dims.innerDepth : bh, dims.columns[column], dims.innerDepth], attach });
    const sideLeftKids = [
      ...(dims.topEnabled ? [inner('xmin', 0, 't')] : []), inner('xmax', 0, 'b'),
      { edge: 'far', out: glue, shape: 'glue', uv: [-glue, 0, glue, bh], attach: 'l' }
    ];
    const backKids = [
      ...(dims.topEnabled ? [outer('xmin', 3, 'top-back', 't')] : []),
      outer('xmax', 3, 'bottom-back', 'b')
    ];
    const tree = {
      lx: L, ly: H, uv: [xs[1], 0, dims.columns[1], bh], panelId: 'front', role: 'hero', surface: 'outside', up: 'top', kids: [
        { edge: 'xmin', out: W, uv: [xs[0], 0, dims.columns[0], bh], panelId: 'side-left', role: 'design', surface: 'outside', up: 'top', attach: 'l', kids: sideLeftKids },
        { edge: 'xmax', out: W, uv: [xs[2], 0, dims.columns[2], bh], panelId: 'side-right', role: 'design', surface: 'outside', up: 'top', attach: 'r', kids: [
          ...(dims.topEnabled ? [inner('xmax', 2, 't')] : []), inner('xmin', 2, 'b'),
          { edge: 'far', out: L, uv: [xs[3], 0, dims.columns[3], bh], panelId: 'back', role: 'design', surface: 'outside', up: 'top', attach: 'r', kids: backKids }
        ] },
        ...(dims.topEnabled ? [outer('far', 1, 'top-front', 't')] : []),
        outer('near', 1, 'bottom-front', 'b')
      ]
    };
    return [{ tree, sign: -1, lift: Math.max(W, dims.maxFlapDepth), off: [0, 0], stand: true }];
  }
  if (tpl === 'fefco-0409') {
    const endD = glue, rows = [H + t, W + t, H + t, W + t, H + 2 * t], ys = [0]; rows.forEach(h => ys.push(ys[ys.length - 1] + h));
    const endKids = (y, row) => [
      { edge: 'xmin', out: endD, shape: 'dust', uv: [-endD, y, endD, row], attach: 'l' },
      { edge: 'xmax', out: endD, shape: 'dust', uv: [L + 2 * t, y, endD, row], attach: 'r' }
    ];
    const overlapNode = { edge: 'far', out: H, uv: [0, ys[0], L + 2 * t, rows[0]], panelId: 'folder-overlap', role: 'structural', surface: 'outside', up: 'top', attach: 't', kids: endKids(ys[0], rows[0]) };
    const top = { edge: 'far', out: W, uv: [0, ys[1], L + 2 * t, rows[1]], panelId: 'folder-top', role: 'hero', surface: 'outside', up: 'top', attach: 't', kids: [...endKids(ys[1], rows[1]), overlapNode] };
    const back = { edge: 'far', out: H, uv: [0, ys[2], L + 2 * t, rows[2]], panelId: 'folder-back', role: 'design', surface: 'outside', up: 'top', attach: 't', kids: [...endKids(ys[2], rows[2]), top] };
    const bottom = { edge: 'far', out: W, uv: [0, ys[3], L + 2 * t, rows[3]], panelId: 'folder-bottom', role: 'design', surface: 'outside', up: 'top', attach: 't', kids: [...endKids(ys[3], rows[3]), back] };
    const tree = { lx: L, ly: H, uv: [0, ys[4], L + 2 * t, rows[4]], panelId: 'folder-front', role: 'design', surface: 'outside', up: 'top', kids: [...endKids(ys[4], rows[4]), bottom] };
    return [{ tree, sign: -1, lift: H, off: [0, 0], flip: 1 }];
  }
  if (tpl === 'corrugated-retail-display') {
    const Lc = L + 2 * t, Wc = W + t, Hc = H + t, front = glue, tab = Math.min(30, Math.max(15, Hc * 0.16));
    const tree = { lx: L, ly: W, uv: [0, 0, Lc, Wc], panelId: 'display-base', role: 'hero', surface: 'outside', up: 'top', kids: [
      { edge: 'far', out: H, uv: [0, Wc, Lc, Hc], panelId: 'display-back', role: 'design', surface: 'outside', up: 'top', attach: 'b', kids: [
        { edge: 'xmin', out: tab, shape: 'glue', uv: [-tab, Wc, tab, Hc], attach: 'l' },
        { edge: 'xmax', out: tab, shape: 'glue', uv: [Lc, Wc, tab, Hc], attach: 'r' }
      ] },
      { edge: 'near', out: front, uv: [0, -front, Lc, front], panelId: 'display-front', role: 'structural', surface: 'outside', up: 'top', attach: 't', kids: [
        { edge: 'xmin', out: tab, shape: 'glue', uv: [-tab, -front, tab, front], attach: 'l' },
        { edge: 'xmax', out: tab, shape: 'glue', uv: [Lc, -front, tab, front], attach: 'r' }
      ] },
      { edge: 'xmin', out: H, shape: 'display-side', n: front, uv: [-Hc, 0, Hc, Wc], panelId: 'display-side-left', role: 'design', surface: 'outside', up: 'right', attach: 'l' },
      { edge: 'xmax', out: H, shape: 'display-side-mirror', n: front, uv: [Lc, 0, Hc, Wc], panelId: 'display-side-right', role: 'design', surface: 'outside', up: 'left', attach: 'r' }
    ] };
    return [{ tree, sign: -1, lift: H, off: [0, 0], flip: 1 }];
  }
  if (tpl === 'fefco-0427') {
    const Lc = L + 2 * t, Wc = W + t, Hc = H + t, tk2 = glue;
    const tree = { lx: L, ly: W, uv: [0, 0, Lc, Wc], panelId: 'mailer-bottom', role: 'design', surface: 'outside', up: 'top', kids: [
      { edge: 'far', out: H, uv: [0, -Hc, Lc, Hc], panelId: 'mailer-back', role: 'design', surface: 'outside', up: 'top', attach: 't', kids: [
        { edge: 'far', out: W, uv: [0, -Hc - Wc, Lc, Wc], panelId: 'mailer-lid', role: 'hero', surface: 'outside', up: 'top', attach: 't', kids: [
          { edge: 'far', out: tk2, shape: 'tuck', angle: 100, uv: [0, -Hc - Wc - tk2, Lc, tk2], attach: 't' },
          { edge: 'xmin', out: H, shape: 'dust', uv: [-Hc, -Hc - Wc, Hc, Wc], attach: 'l' },
          { edge: 'xmax', out: H, shape: 'dust', uv: [Lc, -Hc - Wc, Hc, Wc], attach: 'r' }
        ] }
      ] },
      { edge: 'near', out: H, uv: [0, Wc, Lc, Hc], panelId: 'mailer-front', role: 'design', surface: 'outside', up: 'top', attach: 'b', kids: [
        { edge: 'far', out: H, angle: 180, uv: [0, Wc + Hc, Lc, Hc], panelId: 'mailer-front-roll', role: 'structural', surface: 'outside', up: 'top', attach: 'b' }
      ] },
      { edge: 'xmin', out: H, uv: [-Hc, 0, Hc, Wc], panelId: 'mailer-wall-left', role: 'design', surface: 'outside', up: 'top', attach: 'l', kids: [
        { edge: 'far', out: H, angle: 180, uv: [-2 * Hc, 0, Hc, Wc], panelId: 'mailer-roll-left', role: 'structural', surface: 'outside', up: 'top', attach: 'l' }
      ] },
      { edge: 'xmax', out: H, uv: [Lc, 0, Hc, Wc], panelId: 'mailer-wall-right', role: 'design', surface: 'outside', up: 'top', attach: 'r', kids: [
        { edge: 'far', out: H, angle: 180, uv: [Lc + Hc, 0, Hc, Wc], panelId: 'mailer-roll-right', role: 'structural', surface: 'outside', up: 'top', attach: 'r' }
      ] }
    ] };
    return [{ tree, sign: -1, lift: H, off: [0, 0], flip: 1 }];
  }
  if (tpl === 'rte' || tpl === 'ste') {
    const bh = H + t, lidH = W + t;
    const xs1 = W + t, xs2 = W + t + L + t, xs3 = xs2 + W + t;
    // 左右墙局部 X 轴相反。左墙 xmin 和右墙 xmax 对应底端，轮廓与 UV 仍取各自的刀版列。
    // 盖的挂接（2026-08-12 对调，与 genTuck 同步）：rte 顶盖挂背面顶缘、底盖挂正面底缘；ste 两盖同挂正面
    const kids = [
      {
        edge: 'xmin', out: W, uv: [0, 0, W + t, bh], panelId:'side-left', attach: 'l', kids: [
          { edge: 'xmin', out: dh, shape: 'dust', uv: [0, bh, W + t, dh], samplingId:'bottom-side-left',role:'structural',surface:'outside',up:'top', attach: 'b' },
          { edge: 'xmax', out: dh, shape: 'dust', uv: [0, -dh, W + t, dh], samplingId:'top-side-left',role:'structural',surface:'outside',up:'top', attach: 't' },
          { edge: 'far', out: glue, shape: 'glue', uv: [-glue, 0, glue, bh], samplingId:'side-glue',role:'glue',surface:'outside',up:'top', attach: 'l' }]
      },
      {
        edge: 'xmax', out: W, uv: [xs2, 0, W + t, bh], panelId:'side-right', attach: 'r', kids: [
          { edge: 'xmax', out: dh, shape: 'dust', uv: [xs2, bh, W + t, dh], samplingId:'bottom-side-right',role:'structural',surface:'outside',up:'top', attach: 'b' },
          { edge: 'xmin', out: dh, shape: 'dust', uv: [xs2, -dh, W + t, dh], samplingId:'top-side-right',role:'structural',surface:'outside',up:'top', attach: 't' },
          {
            edge: 'far', out: L, uv: [xs3, 0, L + 2 * t, bh], panelId:'back', attach: 'r', kids: [
              ...(tpl === 'rte' ? [{
                edge: 'xmin', out: W, shape: 'lid', uv: [xs3, -lidH, L + 2 * t, lidH], panelId:'top', attach: 't', kids: [
                  { edge: 'far', out: tk, shape: 'tuck', angle: 100, uv: [xs3, -lidH - tk, L + 2 * t, tk], samplingId:'top-tuck',role:'structural',surface:'outside',up:'top', attach: 't' }]
              }] : [])
            ]
          }]
      },
      ...(tpl === 'ste' ? [{
        edge: 'far', out: W, shape: 'lid', uv: [xs1, -lidH, L + t, lidH], panelId:'top', attach: 't', kids: [
          { edge: 'far', out: tk, shape: 'tuck', angle: 100, uv: [xs1, -lidH - tk, L + t, tk], samplingId:'top-tuck',role:'structural',surface:'outside',up:'top', attach: 't' }]
      }] : []),
      {
        edge: 'near', out: W, shape: 'lid', uv: [xs1, bh, L + t, lidH], panelId:'bottom', attach: 'b', kids: [
          { edge: 'far', out: tk, shape: 'tuck', angle: 100, uv: [xs1, bh + lidH, L + t, tk], samplingId:'bottom-tuck',role:'structural',surface:'outside',up:'top', attach: 'b' }]
      }
    ];
    return [{ tree: { lx: L, ly: H, uv: [xs1, 0, L + t, bh], panelId: 'front', role: 'hero', surface: 'outside', up: 'top', kids }, sign: -1, lift: W, off: [0, 0], stand: true }];
  }
  if (tpl === 'auto-bottom' || tpl === 'lock-bottom') {
    const bh = H + t, lidH = W + t, gap = Math.min(1.5, Math.max(0.6, Math.min(L, W) * 0.04));
    const xs1 = W + t, xs2 = xs1 + L + t, xs3 = xs2 + W + t, xs4 = xs3 + L + 2 * t;
    const auto = tpl === 'auto-bottom';
    const D = Math.min(W - 2 * gap, Math.max(7, W * (auto ? 0.55 : 0.58) + 2 * t));
    const wingD = Math.min(D - 2, Math.max(5, W * (auto ? 0.44 : 0.42) + t));
    const wingShape = auto ? 'auto-wing' : 'lock-second', frontShape = auto ? 'auto-main' : 'lock-first', backShape = auto ? 'auto-main' : 'lock-third';
    const sideLeft = {
      edge: 'xmin', out: W, uv: [0, 0, W + t, bh], panelId: 'side-left', role: 'design', surface: 'outside', up: 'top', attach: 'l', ...(auto ? {} : { phase: 0, duration: 0.28 }), kids: [
        { edge: 'xmax', out: dh, shape: 'dust', uv: [0, -dh, W + t, dh], attach: 't' },
        { edge: 'xmin', out: wingD, shape: wingShape, uv: [0, bh, W + t, wingD], attach: 'b', ...(auto ? {} : { phase: 0.62, duration: 0.16 }) },
        { edge: 'far', out: glue, shape: 'glue', uv: [-glue, 0, glue, bh], attach: 'l' }
      ]
    };
    const back = {
      edge: 'far', out: L, uv: [xs3, 0, L + 2 * t, bh], panelId: 'back', role: 'design', surface: 'outside', up: 'top', attach: 'r', ...(auto ? {} : { phase: 0.16, duration: 0.28 }), kids: [
        { edge: 'xmin', out: W, shape: 'lid', uv: [xs3, -lidH, L + 2 * t, lidH], panelId: 'top', role: 'structural', surface: 'outside', up: 'top', attach: 't', kids: [
          { edge: 'far', out: tk, shape: 'tuck', angle: 100, uv: [xs3, -lidH - tk, L + 2 * t, tk], attach: 't' }
        ] },
        { edge: 'xmax', out: D, shape: backShape, uv: [xs3, bh, L + 2 * t, D], panelId: 'bottom-back', role: 'structural', surface: 'outside', up: 'top', attach: 'b', ...(auto ? {} : { phase: 0.79, duration: 0.16 }) }
      ]
    };
    const sideRight = {
      edge: 'xmax', out: W, uv: [xs2, 0, W + t, bh], panelId: 'side-right', role: 'design', surface: 'outside', up: 'top', attach: 'r', ...(auto ? {} : { phase: 0, duration: 0.28 }), kids: [
        { edge: 'xmin', out: dh, shape: 'dust', uv: [xs2, -dh, W + t, dh], attach: 't' },
        { edge: 'xmax', out: wingD, shape: wingShape, uv: [xs2, bh, W + t, wingD], attach: 'b', ...(auto ? {} : { phase: 0.62, duration: 0.16 }) },
        back
      ]
    };
    const tree = {
      lx: L, ly: H, uv: [xs1, 0, L + t, bh], panelId: 'front', role: 'hero', surface: 'outside', up: 'top', kids: [
        sideLeft, sideRight,
        { edge: 'near', out: D, shape: frontShape, uv: [xs1, bh, L + t, D], panelId: 'bottom-front', role: 'structural', surface: 'outside', up: 'top', attach: 'b', ...(auto ? {} : { phase: 0.45, duration: 0.16 }) }
      ]
    };
    return [{ tree, sign: -1, lift: W, off: [0, 0], stand: true }];
  }
  if (tpl === 'open-sleeve') {
    const tree=sleeveTree(fullState,t);
    return [{ tree, sign: -1, lift: H, off: [0, 0] }];
  }
  if (tpl === 'pillow') {
    const pw = L + t, bodyH = H + t, endD = Math.min(pw * 0.45, bodyH * 0.22, Math.max(8, W * 0.55));
    const tree = {
      lx: pw, ly: bodyH, uv: [0, 0, pw, bodyH], panelId: 'pillow-back', role: 'design', surface: 'outside', up: 'top', kids: [
        { shape: 'pillow-surface', out: bodyH, uv: [pw, 0, pw, bodyH], panelId: 'pillow-front', role: 'hero', surface: 'outside', up: 'top' },
        { shape: 'glue', out: glue, uv: [-glue, 0, glue, bodyH] }
      ]
    };
    return [{ kind: 'pillow', tree, sign: 1, lift: 0, off: [0, 0], pillow: { pw, bodyH, sag: Math.max(2, W / 2), endD, backUv: [0, 0, pw, bodyH], frontUv: [pw, 0, pw, bodyH], topBackUv: [0, -endD, pw, endD], topFrontUv: [pw, -endD, pw, endD], bottomBackUv: [0, bodyH, pw, endD], bottomFrontUv: [pw, bodyH, pw, endD] } }];
  }
  if (tpl === 'mailer') {
    const tk2 = Math.min(H * 0.7, 28), dw = Math.min(H * 0.8, 26);
    const Lc = L + 2 * t, Wl = W + 3 * t, Hb = H + t, Wb = W + t, Hf = H, Sw = H + t;
    const y1 = Wl, y2 = y1 + Hb, y3 = y2 + Wb;
    const eh = Math.min(Hf - 1, Sw * 0.95);
    const tree = {
      lx: L, ly: W, uv: [0, y2, Lc, Wb], panelId: 'mailer-bottom', role: 'design', surface: 'outside', up: 'top', kids: [
        {
          edge: 'far', out: H, uv: [0, y1, Lc, Hb], panelId: 'mailer-back', role: 'design', surface: 'outside', up: 'top', attach: 't', kids: [{
            edge: 'far', out: W, uv: [0, 0, Lc, Wl], panelId: 'mailer-lid', role: 'hero', surface: 'outside', up: 'top', attach: 't', kids: [
              { edge: 'far', out: tk2, shape: 'tuck', angle: 100, uv: [0, -tk2, Lc, tk2], attach: 't' },
              { edge: 'xmin', out: dw, shape: 'dust', uv: [-dw, 0, dw, y1], attach: 'l' },
              { edge: 'xmax', out: dw, shape: 'dust', uv: [Lc, 0, dw, y1], attach: 'r' }]
          }]
        },
        { edge: 'near', out: H, uv: [0, y3, Lc, Hf], panelId: 'mailer-front', role: 'design', surface: 'outside', up: 'top', attach: 'b' },
        {
          edge: 'xmin', out: H, uv: [-Sw, y2, Sw, Wb], panelId: 'mailer-wall-left', role: 'design', surface: 'outside', up: 'top', attach: 'l', kids: [
            { edge: 'xmin', out: Math.min(H * 0.9, L * 0.45), shape: 'ear', uv: [-Sw, y3, Sw, eh], attach: 'b' }]
        },
        {
          edge: 'xmax', out: H, uv: [Lc, y2, Sw, Wb], panelId: 'mailer-wall-right', role: 'design', surface: 'outside', up: 'top', attach: 'r', kids: [
            { edge: 'xmax', out: Math.min(H * 0.9, L * 0.45), shape: 'ear', uv: [Lc, y3, Sw, eh], attach: 'b' }]
        }
      ]
    };
    return [{ tree, sign: -1, lift: H, off: [0, 0], flip: 1 }];
  }
  const tray = (Lt,Wt,hh,ox,prefix,trayFold=false) => {
    const x=ox+hh, right=x+Lt, front=hh+Wt;
    // The near hinge reverses the local X axis, including its two end tabs.
    const ear=(edge,x0,y,attach)=>({
      edge,out:hh,shape:'ear',role:'glue',uv:[x0,y,hh,hh],attach,previewOffsetT:-1,
      tabId:`${prefix}-${y===0?'back':'front'}-${attach==='l'?'left':'right'}`
    });
    return {
      lx:Lt,ly:Wt,uv:[x,hh,Lt,Wt],panelId:prefix==='lid'?'lid-top':prefix+'-bottom',kids:[
        {trayFold,edge:'far',out:hh,uv:[x,0,Lt,hh],panelId:prefix+'-back',attach:'t',kids:[
          ear('xmin',ox,0,'l'),ear('xmax',right,0,'r')]},
        {trayFold,edge:'near',out:hh,uv:[x,front,Lt,hh],panelId:prefix+'-front',attach:'b',kids:[
          ear('xmax',ox,front,'l'),ear('xmin',right,front,'r')]},
        {trayFold,edge:'xmin',out:hh,uv:[ox,hh,hh,Wt],panelId:prefix+'-left',attach:'l'},
        {trayFold,edge:'xmax',out:hh,uv:[right,hh,hh,Wt],panelId:prefix+'-right',attach:'r'}
      ]
    };
  };
  if (tpl === 'lidbase') {
    const hh2 = Math.max(14, H * 0.45);
    const L2 = L + 2 * t + 1, W2 = W + 2 * t + 1, D = L + 2 * H + 45;
    const ox2 = 2 * H + L + 28;
    return [
      { tree: tray(L,W,H,0,'base',true), sign: -1, lift: H, off: [0, 0], flip: 1 },
      { tree: tray(L2,W2,hh2,ox2,'lid',true), sign: -1, lift: hh2, off: [D, 0], asm: { type: 'lid', hh: hh2, lx: L2, ly: W2 } }
    ];
  }
  // 卷筒盒（圆柱 24 棱 / 六边形 6 棱）：p0 根段 → xmax 出 p1 → far 逐段卷合；正 N 边形顶/底盖
  if (tpl === 'cyl' || tpl === 'hex') {
    const N = tpl === 'cyl' ? 24 : 6;
    const wSeg = tpl === 'cyl' ? Math.PI * L / 24 : W;
    const bh = H + t;
    const { a, Rp, h } = discBbox(N, wSeg);
    let chain = null;
    for (let i = N - 1; i >= 1; i--) {
      chain = { edge: i === 1 ? 'xmax' : 'far', out: wSeg, angle: 360 / N, uv: [i * wSeg, 0, wSeg, bh], attach: 'r', kids: chain ? [chain] : [] };
    }
    const kids = [
      chain,
      { edge: 'far', out: h, shape: 'disc', n: N, uv: [wSeg / 2 - Rp, -(a + Rp), 2 * Rp, a + Rp], attach: 't' },
      { edge: 'near', out: h, shape: 'disc', n: N, uv: [wSeg / 2 - Rp, bh, 2 * Rp, a + Rp], attach: 'b' }
    ].filter(Boolean);
    return [{ tree: { lx: wSeg, ly: bh, uv: [0, 0, wSeg, bh], panelId: 'tube-body', role: 'hero', surface: 'outside', up: 'top', heroRegion: N === 24 ? [9 / 24, 0, 6 / 24, 1] : [3 / 6, 0, 1 / 6, 1], kids }, sign: -1, lift: Rp, off: [0, 0], stand: true }];
  }
  if (tpl !== 'drawer') throw new Error(`未知盒型：${tpl}；请先补齐结构与 3D 同步契约`);
  // drawer：内盒托盘 + 套筒（root uvRot=90：3D lx 沿 2D band 纵向）
  const D2 = L + 2 * H + 45;
  const oxS = 2 * H + L + 28;
  const sleeve=sleeveTree(fullState,t,oxS,true);
  return [
    { tree: tray(L,W,H,0,'drawer'), sign: 1, lift: 0, off: [0, 0], asm: { type: 'drawer', d: D2, inset:(sleeve.lx-L)/2, offsetY:-t, offsetZ:-1.5*t } },
    { tree: sleeve, sign: -1, lift: H, off: [D2, 0] }
  ];
}
