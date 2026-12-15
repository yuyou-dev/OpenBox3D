import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { UniformsLib } from 'three';

// Three r184 在断开时重查根节点，且仅在松开 Control 时移除 keyup。
// 预览可被暂存或移出文档，按当次连接的根释放本实例的监听。
export class PreviewControls extends OrbitControls {
  get canPause() {
    // 禁用左键旋转时，按下的指针仍可能占用捕获。
    return this.state === -1 && this._pointers.length === 0;
  }
  connect(canvas) {
    super.connect(canvas);
    this.keyRoot = canvas.getRootNode();
  }
  disconnect() {
    super.disconnect();
    if (!this.keyRoot) return;
    this.keyRoot.removeEventListener('keydown', this._interceptControlDown, { capture: true });
    this.keyRoot.removeEventListener('keyup', this._interceptControlUp, { capture: true });
    this._controlActive = false;
    this.keyRoot = null;
  }
}

// r184 的 DFG 与面光源查找表跨场景共享，纹理上的回调会保留旧上下文。
// 关闭渲染器时释放绑定，表数据仍在，其他预览重绘时可重新上传。
export function releaseLightingTables(renderer, scene) {
  const { properties } = renderer;
  let dfg;
  scene.traverse(({ material }) => {
    if (dfg || !material) return;
    for (const mat of Array.isArray(material) ? material : [material]) {
      if (properties.has(mat)) dfg = properties.get(mat).uniforms?.dfgLUT?.value;
      if (dfg) break;
    }
  });
  dfg?.dispose();
  for (const key of ['LTC_FLOAT_1', 'LTC_FLOAT_2', 'LTC_HALF_1', 'LTC_HALF_2']) {
    const texture = UniformsLib[key];
    if (texture && properties.has(texture)) texture.dispose();
  }
}
