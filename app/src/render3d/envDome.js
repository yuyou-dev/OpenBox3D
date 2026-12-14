// Lightformer 风格可编辑程序化穹顶：穹顶渐变 3 色 + 柔光箱列表（矩形 w×h / energy HDR 发光强度 / tint / azimuth / elevation，朝向球心）→ PMREM
// 由 lighting.js 旧 proceduralEnvironment/canvasGradient 迁入；DOME_PRESETS 复刻旧 CONFIG 三组（含背景幕 bg），保证旧视觉可复现
import * as THREE from 'three';

import {normalizeDomeSpec} from './studioSpecs.js';

export function canvasGradient(colors, radial = false) {
  const c = document.createElement('canvas'); c.width = radial ? 1024 : 4; c.height = radial ? 1024 : 128;
  const g = c.getContext('2d');
  const grad = radial ? g.createRadialGradient(512, 390, 90, 512, 500, 880) : g.createLinearGradient(0, 0, 0, 128);
  colors.forEach((color, i) => grad.addColorStop(i / (colors.length - 1), color));
  g.fillStyle = grad; g.fillRect(0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 穹顶 spec → PMREM 环境贴图（返回 target，调用方负责 dispose）
export function domeEnvironment(renderer, spec) {
  const dome = normalizeDomeSpec(spec);
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene();
  const domeTex = canvasGradient(dome.colors);
  const domeGeo = new THREE.SphereGeometry(60, 32, 24), domeMat = new THREE.MeshBasicMaterial({ map: domeTex, side: THREE.BackSide });
  es.add(new THREE.Mesh(domeGeo, domeMat));
  for (const b of dome.softboxes) {
    const geo = new THREE.PlaneGeometry(b.w, b.h);
    // tint 的 sRGB 数值直接当线性系数乘 energy（复刻旧 (e, e*0.985, e*0.95) 的 HDR 写法）
    const n = parseInt(b.tint.slice(1), 16);
    const mat = new THREE.MeshBasicMaterial();
    mat.color.setRGB((n >> 16 & 255) / 255 * b.energy, (n >> 8 & 255) / 255 * b.energy, (n & 255) / 255 * b.energy);
    const mesh = new THREE.Mesh(geo, mat);
    const a = b.azimuth * Math.PI / 180, e = b.elevation * Math.PI / 180;
    mesh.position.set(b.distance * Math.cos(e) * Math.cos(a), b.distance * Math.sin(e), b.distance * Math.cos(e) * Math.sin(a));
    mesh.lookAt(0, 0, 0); es.add(mesh);
  }
  const target = pm.fromScene(es);
  es.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  domeTex.dispose(); pm.dispose();
  return target;
}
