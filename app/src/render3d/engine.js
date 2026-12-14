// 3D 引擎（P1 满血版）：整版 UV 图集 + 全套 PBR 贴图 + 单材质装配
// 烫金(metalnessMap)×压纹(normal+displacement) 在同一 MeshPhysicalMaterial 内叠加
import {pick as pickSurface} from './pick.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Folder, makePieces } from './fold.js';
import { bakeAtlas, paintFilmChannels, paintFoilRoughness } from './bake.js';
import { makeAtlasTextures, disposeTextures, applyFaceMaterial, applyCoreMaterial } from './materials.js';
import { setupStudio } from './lighting.js';
import { makeStageGround } from './stage.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const STUDIO_CONTROL_KEYS = ['environmentIntensity', 'environmentRotation', 'backgroundShown', 'backgroundMode', 'backgroundColor', 'backgroundBlur', 'domeSpec', 'shadowSoftness', 'shadowOpacity'];
const FILM_CONTROL_KEYS = ['filmClearcoat', 'filmClearcoatRoughness', 'uvClearcoat', 'uvRoughness'];
const MATERIAL_CONTROL_KEYS = ['surfaceRoughness', 'filmRoughnessFactor', 'filmSheen', 'foilMetalness', 'iridescence', 'holoSpan', 'embNormalStrength', 'embDisplacementStrength'];
const cameraTypeOf = v => v === 'orthographic' ? 'orthographic' : 'perspective';

// Three r184 looks up the root again during disposal. React may already
// have detached the canvas, including while the Control key is held.
export class CanvasControls extends OrbitControls {
  constructor(camera, canvas) {
    super(camera, canvas);
    this.keyRoot = canvas.getRootNode();
  }
  dispose() {
    this.keyRoot.removeEventListener('keydown', this._interceptControlDown, {capture:true});
    this.keyRoot.removeEventListener('keyup', this._interceptControlUp, {capture:true});
    super.dispose();
  }
}

export class BoxEngine {
  constructor(container, props = {}) {
    this.el = container;
    this.props = { ...props };
    this.ready = false;
    this._disposed = false;
    this.faceMat = new THREE.MeshPhysicalMaterial({ color: 0xf4f1e8, roughness: 0.5 });
    this.coreMat = new THREE.MeshStandardMaterial({ color: 0xd8cdb2, roughness: 0.92 });
    this.init().catch(e => {
      if (!this._disposed) this.props.onFailure?.(e);
    });
  }

  // 外部驱动：props 全量下发，内部 diff
  update(props) {
    const prev = this.props;
    this.props = { ...props };
    if (!this.ready) return;
    const p = this.props;
    if (Object.keys(p).some(k => p[k] !== prev[k] && !['panels','layers','sbb','onPick','onFailure'].includes(k))) this.invalidate();
    if (prev.l !== p.l || prev.w !== p.w || prev.h !== p.h || prev.t !== p.t || prev.tpl !== p.tpl || prev.glue !== p.glue || prev.sbbKey !== p.sbbKey) {
      clearTimeout(this._at);
      this._at = null;
      this.build(); this.rebake(); this.applyFold(); this.frame();
    } else if (prev.bakeKey !== p.bakeKey) {
      clearTimeout(this._at);
      this._at = null;
      // Artwork and Agent edits must reach the first new frame. Coalesce slider input only.
      if (prev.layers !== p.layers) this.rebake();
      else this._at = setTimeout(() => {
        this._at = null;
        if (!this._disposed) this.rebake();
      }, 100);
    }
    if (prev.fold !== p.fold || prev.opening !== p.opening || prev.fixedFrame!==p.fixedFrame) {
      this.applyFold();
      clearTimeout(this._ft);
      const fv = this.num('fold', 0);
      if (p.fixedFrame && fv>=99.5) {
        if (prev.fixedFrame!==p.fixedFrame || prev.fold!==p.fold) this.frame();
      } else if (p.fitFold === '1' || fv >= 99.5) this.frame(!matchMedia('(prefers-reduced-motion: reduce)').matches);
      else if (fv <= 0.5) this.frame();
    }
    if (prev.fitFold === '1' && p.fitFold !== '1' && this.num('fold', 0) < 99.5) this._fitGoal = null;
    if (prev.film !== p.film || FILM_CONTROL_KEYS.some(k => prev[k] !== p[k])) this.updateFilm();
    if (prev.foilRoughness !== p.foilRoughness) this.updateFoilRoughness();
    if (prev.check !== p.check || prev.embOn !== p.embOn || prev.embBoost !== p.embBoost || prev.embDepth !== p.embDepth || prev.film !== p.film || MATERIAL_CONTROL_KEYS.some(k => prev[k] !== p[k])) this.applyFlags();
    if (prev.environment !== p.environment && this.studio) this.loadEnvironment(p.environment);
    if (prev.lightsSpec !== p.lightsSpec && this.studio) { this.studio.setLights(p.lightsSpec); this.studio.updateHelpers(); }
    if (prev.lightEdit !== p.lightEdit && this.studio) this.studio.setHelpersVisible(p.lightEdit === '1');
    if (prev.selLight !== p.selLight && this.studio) this.studio.setHelperSelected(p.selLight || null);
    if (STUDIO_CONTROL_KEYS.some(k => prev[k] !== p[k])) this.applyStudioControls();
    if (prev.stage !== p.stage) this.setStage(p.stage);

    if (prev.exposure !== p.exposure && this.renderer) this.renderer.toneMappingExposure = this.num('exposure', 1.05);
    if (prev.toneMapping !== p.toneMapping && this.renderer) this.applyToneMapping();
    if (prev.cameraType !== p.cameraType && this.camera) this.switchCamera(cameraTypeOf(p.cameraType));
    if (prev.fov !== p.fov && this.camera && this.camera.isPerspectiveCamera) {
      this.camera.fov = clamp(this.num('fov', 35), 16, 46);
      this.camera.updateProjectionMatrix();
    }
  }
  num(n, d) { const v = parseFloat(this.props[n]); return isNaN(v) ? d : v; }

  async init() {
    const T = this.T = THREE;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMappingExposure = this.num('exposure', 1.02); this.applyToneMapping();
    r.shadowMap.enabled = true;
    // The camera can orbit freely without changing the light-space depth maps.
    r.shadowMap.autoUpdate = false;
    r.shadowMap.type = THREE.PCFShadowMap; // 低半径 PCF 只做边缘抗锯齿；距离相关半影由有限角主光样本产生
    r.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    this.el.appendChild(r.domElement);
    r.domElement.addEventListener('webglcontextlost', () => {
      if(!this._disposed)this.props.onFailure?.();
    });
    this.scene = new THREE.Scene();
    this.setStudio();
    this.setStage(this.props.stage);
    this.camera = new THREE.PerspectiveCamera(clamp(this.num('fov', 35), 16, 46), 1, 1, 9000);
    this.controls = new CanvasControls(this.camera, r.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI;
    this.controls.minDistance = 15; this.controls.maxDistance = 5000;
    this.controls.screenSpacePanning = true;
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls.addEventListener('start', () => { this._pauseSpin = Date.now() + 4000; this._fitGoal = null; }); // 用户接管即中断自动适配过渡
    r.domElement.addEventListener('dblclick', () => this.frame());
    this.setMode('rotate');
    let down;
    r.domElement.addEventListener('pointerdown', e => {down = [e.clientX,e.clientY];});
    r.domElement.addEventListener('pointerup', e => {
      if(down && e.button===0 && Math.hypot(e.clientX-down[0],e.clientY-down[1])<4 && this.ready){
        this.props.onPick?.(pickSurface(this,e));
      }
      down=null;
    });
    this.controls.addEventListener('change',()=>this.invalidate('camera'));
    const pick = e => {
      const rc = r.domElement.getBoundingClientRect();
      const nd = new THREE.Vector2(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1);
      this._ray = this._ray || new THREE.Raycaster();
      this._ray.setFromCamera(nd, this.camera);
      const pt = new THREE.Vector3();
      return this._ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pt) ? pt : null;
    };
    r.domElement.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      this._fitGoal = null; // 用户接管（移动盒子/转盒走自定义分支，不进 OrbitControls start）：中断自动适配过渡
      if (this._mode === 'move') {
        const p = pick(e); if (!p) return;
        this._mvDrag = { p0: p, box0: this.boxRoot.position.clone(), tg0: this.controls.target.clone() };
        try { r.domElement.setPointerCapture(e.pointerId); } catch (_) { /* 合成/CDP 事件环境防御 */ }
        this._pauseSpin = Date.now() + 4000;
      } else if (this._mode === 'turn' && this.boxRoot) {
        // 转盒：仅绕盒心水平旋转（钉在桌面上，不倾斜），只转 boxRoot 不影响折叠
        this._tnDrag = { x0: e.clientX, done: 0 };
        try { r.domElement.setPointerCapture(e.pointerId); } catch (_) { /* 合成/CDP 事件环境防御 */ }
        this._pauseSpin = Date.now() + 4000;
      }
    });
    r.domElement.addEventListener('pointermove', e => {
      if (this._tnDrag) {
        const d = this._tnDrag, total = (e.clientX - d.x0) * 0.01;
        this.turnBox(total - d.done); d.done = total; // 增量式绕盒心转，枢轴不漂
        this._pauseSpin = Date.now() + 4000;
        return;
      }
      if (!this._mvDrag) return;
      const p = pick(e); if (!p) return;
      const d = this._mvDrag;
      const dx = p.x - d.p0.x, dz = p.z - d.p0.z;
      this.invalidate(); this.boxRoot.position.set(d.box0.x + dx, d.box0.y, d.box0.z + dz);
      this.controls.target.set(d.tg0.x + dx, d.tg0.y, d.tg0.z + dz);
      this.controls.update();
      this._pauseSpin = Date.now() + 4000;
    });
    const endMv = () => { this._mvDrag = null; this._tnDrag = null; };
    r.domElement.addEventListener('pointerup', endMv);
    r.domElement.addEventListener('pointercancel', endMv);
    // P3 灯光可视化编辑：捕获阶段挂在容器上、先于 OrbitControls——命中 helper 进入拖灯（stopPropagation 拦住相机），
    // 未命中记录候选点击，pointerup 位移 <4px 视为点击空白 → onLightSelect(null)
    const ndcOf = e => {
      const rc = r.domElement.getBoundingClientRect();
      return new THREE.Vector2(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1);
    };
    const helperAt = e => {
      if (!this.studio) return null;
      this._ray = this._ray || new THREE.Raycaster();
      this._ray.setFromCamera(ndcOf(e), this.camera);
      return this.studio.pickHelper(this._ray);
    };
    this._ndcOf = ndcOf;
    this._ltDown = e => {
      if (this._disposed || this.props.lightEdit !== '1' || e.button !== 0 || e.target !== r.domElement) return;
      const id = helperAt(e);
      if (!id) { this._ltClick = { x: e.clientX, y: e.clientY }; return; }
      e.stopPropagation(); e.preventDefault(); // 拖灯期间暂停 OrbitControls（相机不动）
      const ang = this.studio.lightAnglesOf(id) || { azimuth: 0, elevation: 45 };
      this._ltDrag = { id, x0: e.clientX, y0: e.clientY, moved: false };
      try { r.domElement.setPointerCapture(e.pointerId); } catch (_) { /* 合成/CDP 事件环境可能抛错，拖拽改走 window 监听 */ }
      this._pauseSpin = Date.now() + 4000;
      this._dragEvents?.abort();
      const drag = this._dragEvents = new AbortController();
      const options = {signal:drag.signal};
      window.addEventListener('pointermove', ev => this.lightDragMove(ev), options);
      window.addEventListener('pointerup', () => { drag.abort(); this.lightDragEnd(); }, options);
      window.addEventListener('pointercancel', () => { drag.abort(); this._ltDrag = null; }, options);
    };
    this._ltUp = e => {
      if (this._disposed || !this._ltClick) { this._ltClick = null; return; }
      const c = this._ltClick; this._ltClick = null;
      if (this.props.lightEdit !== '1' || e.button !== 0 || e.target !== r.domElement) return;
      if (Math.hypot(e.clientX - c.x, e.clientY - c.y) < 4 && this.props.onLightSelect) this.props.onLightSelect(null);
    };
    this.el.addEventListener('pointerdown', this._ltDown, true);
    this.el.addEventListener('pointerup', this._ltUp, true);
    this._ro = new ResizeObserver(() => this.resize()); this._ro.observe(this.el);
    this.ready = true;
    this.resize(); this.build(); this.rebake(); this.applyFold(); this.frame();
    if (cameraTypeOf(this.props.cameraType) === 'orthographic') this.switchCamera('orthographic');
    this.frames = 0;
    this.invalidate();
    const loop = () => {
      if (this._disposed) return;
      this._raf = requestAnimationFrame(loop);
      if (!this._dirty && !this._fitGoal && this.props.spin!=='1' && this.lastRatio===devicePixelRatio) return;
      if (document.hidden || !this.el.clientWidth || !this.el.clientHeight) return;
      // Moving to another display may change DPR without a CSS resize.
      if (this.lastRatio !== devicePixelRatio) this.resize();
      this._dirty = false;
      const now = performance.now(), dt = this._loopAt ? Math.min((now - this._loopAt) / 1000, 0.05) : 1 / 60;
      this._loopAt = now; this.stepFrame(dt);
      if (this.props.spin === '1' && this.boxRoot && Date.now() > (this._pauseSpin || 0)) this.turnBox(.27 * dt);
      this.controls.update(); r.render(this.scene, this.camera);
      r.domElement.dataset.frames=String(++this.frames);
      r.domElement.dataset.ready=this._dirty || this._fitGoal || this._at || this._environment ||
        this.stageGround?.userData.loading ? 'refining' : 'ready';
    };
    loop();
  }
  // 拖灯：相机射线 ∩ 以盒心为心、半径=该灯 distance（平行光固定 400）的球面，取离当前灯位最近的交点换算 az/el；
  // studio 走 setLights 就地参数更新（同 id 同角色不重建灯），再经 onLightEdit 回传候选
  lightDragMove(e) {
    const d = this._ltDrag;
    if (!d || !this.studio) return;
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 3) d.moved = true;
    let list;
    try { list = JSON.parse(this.props.lightsSpec); } catch (_) { return; }
    if (!Array.isArray(list)) return;
    const light = list.find(l => l.id === d.id);
    if (!light) return;
    this._ray = this._ray || new THREE.Raycaster();
    this._ray.setFromCamera(this._ndcOf(e), this.camera);
    const center = new THREE.Vector3(...this.studio.helperCenter());
    const radius = light.type === 'point' ? (Number.isFinite(+light.distance) ? +light.distance : 350) : 400;
    const oc = this._ray.ray.origin.clone().sub(center), dir = this._ray.ray.direction;
    const b = oc.dot(dir), disc = b * b - (oc.lengthSq() - radius * radius);
    if (disc < 0) return;
    const sq = Math.sqrt(disc), cur = this.studio.lightPositionOf(d.id) || [0, radius, 0];
    let bestPt = null, bestD = Infinity;
    for (const t of [-b - sq, -b + sq]) {
      if (t <= 0) continue;
      const pt = this._ray.ray.origin.clone().addScaledVector(dir, t);
      const dd = (pt.x - cur[0]) * (pt.x - cur[0]) + (pt.y - cur[1]) * (pt.y - cur[1]) + (pt.z - cur[2]) * (pt.z - cur[2]);
      if (dd < bestD) { bestD = dd; bestPt = pt; }
    }
    if (!bestPt) return;
    const n = bestPt.sub(center).normalize();
    const az = Math.round(Math.atan2(n.z, n.x) * 1800 / Math.PI) / 10;
    const el = Math.round(Math.min(85, Math.max(5, Math.asin(Math.min(1, Math.max(-1, n.y))) * 180 / Math.PI)) * 10) / 10;
    const next = list.map(l => l.id === d.id ? { ...l, azimuth: az, elevation: el } : l);
    this.studio.setLights(JSON.stringify(next)); this.studio.updateHelpers();
    if (this.props.onLightEdit) this.props.onLightEdit(d.id, { azimuth: az, elevation: el });
    this._pauseSpin = Date.now() + 4000;
  }
  lightDragEnd() {
    const d = this._ltDrag; this._ltDrag = null;
    if (d && !d.moved && this.props.onLightSelect) this.props.onLightSelect(d.id); // 位移 <4px 视为点选
  }
  invalidate(change = 'scene') {
    this._dirty = true;
    if (!this.renderer) return;
    if (change !== 'camera') this.renderer.shadowMap.needsUpdate = true;
    this.renderer.domElement.dataset.ready = 'refining';
  }
  resize() {
    if (!this.el.clientWidth || !this.el.clientHeight) return;
    this.invalidate('camera');
    const w = this.el.clientWidth || 10, h = this.el.clientHeight || 10;
    const resized = w !== this.cssWidth || h !== this.cssHeight;
    if (!resized && this.lastRatio===devicePixelRatio) return;
    this.cssWidth=w; this.cssHeight=h; this.lastRatio=devicePixelRatio;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    if (this.camera.isOrthographicCamera) {
      const halfH = Math.max(1, this._orthoHeight || 100) / 2;
      this.camera.left = -halfH * aspect; this.camera.right = halfH * aspect;
      this.camera.top = halfH; this.camera.bottom = -halfH;
    } else this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    if(resized && this.boxRoot)this.frame();
  }
  syncOrthoFrustum() {
    if (!this.camera || !this.camera.isOrthographicCamera) return;
    const w = this.el.clientWidth || 10, h = this.el.clientHeight || 10, halfH = Math.max(1, this._orthoHeight || 100) / 2;
    this.camera.left = -halfH * w / h; this.camera.right = halfH * w / h;
    this.camera.top = halfH; this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  // 透视 ↔ 正交：以当前目标距离对应的可见垂直高度换算，避免切换时构图尺度跳变。
  switchCamera(type) {
    const next = cameraTypeOf(type);
    if (!this.camera || (next === 'orthographic') === !!this.camera.isOrthographicCamera) return;
    const T = this.T, old = this.camera, target = this.controls.target.clone();
    const dir = old.position.clone().sub(target);
    if (dir.lengthSq() < 1e-8) dir.set(1, 0.7, 1);
    const distance = Math.max(1, dir.length()), unit = dir.normalize();
    const fov = clamp(this.num('fov', 35), 16, 46);
    const visibleH = old.isOrthographicCamera
      ? Math.max(1, (old.top - old.bottom) / Math.max(1e-6, old.zoom))
      : Math.max(1, 2 * distance * Math.tan(T.MathUtils.degToRad(old.fov) / 2));
    let camera;
    if (next === 'orthographic') {
      this._orthoHeight = visibleH;
      camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 9000);
      camera.position.copy(target).addScaledVector(unit, distance);
      camera.zoom = 1;
    } else {
      camera = new T.PerspectiveCamera(fov, 1, 1, 9000);
      const d = visibleH / (2 * Math.tan(T.MathUtils.degToRad(fov) / 2));
      camera.position.copy(target).addScaledVector(unit, d);
    }
    camera.up.copy(old.up);
    this.camera = camera;
    this.controls.object = camera;
    this.controls.minDistance = 15; this.controls.maxDistance = 5000;
    this.controls.minZoom = 0.05; this.controls.maxZoom = 40;
    if (camera.isOrthographicCamera) this.syncOrthoFrustum();
    else {
      camera.aspect = this.el.clientWidth / Math.max(1, this.el.clientHeight);
      camera.updateProjectionMatrix();
    }
    this.invalidate();
    this.controls.update();
  }

  // 绕盒心水平转盒（钉桌面）：枢轴=盒心，位置随动补偿使盒心原地不漂；d 为增量弧度
  turnBox(d) {
    this.invalidate();
    if (!this.boxRoot || !d) return;
    this.boxRoot.updateWorldMatrix(true, false);
    const c = this._centerL ? this.boxRoot.localToWorld(this._centerL.clone()) : new this.T.Vector3();
    const p = this.boxRoot.position, dx = p.x - c.x, dz = p.z - c.z;
    const cos = Math.cos(d), sin = Math.sin(d);
    p.x = c.x + dx * cos + dz * sin; p.z = c.z - dx * sin + dz * cos; // 绕 Y 轴旋转矩阵 [cos,sin;-sin,cos]
    this.boxRoot.rotation.y += d;
  }

  build() {
    const T = this.T;
    if (this.boxRoot) {
      this.scene.remove(this.boxRoot);
      this.boxRoot.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    }
    const L = this.num('l', 80), W = this.num('w', 40), H = this.num('h', 120);
    const t = Math.max(0.2, this.num('t', 0.45)); // 下限 0.2：art200(t=0.22) 薄纸在 3D 里保持真实厚度
    this._dims = { L, W, H, t };
    const sbb = (this.baked && this.baked.atlasSbb) || this.props.sbb || [0, 0, 100, 100];
    this.folder = new Folder(T, sbb, (this.baked || {}).innerUV);
    this.folder.hasEmb = !!(this.props.embOn === '1' && (this.baked || this._lastBakeInput || {}).hasEmb !== false);
    this.folder._dims = this._dims;
    this.pieces = makePieces(this.props.tpl || 'rte', L, W, H, t, this.num('glue', 14));
    this.boxRoot = this.folder.build(this.pieces, t, this.faceMat, this.coreMat);
    this.scene.add(this.boxRoot);
    if (this.studio) {
      this.studio.setHelperTarget(0, H * 0.35, 0); // 灯位 helper 的指向/拖拽球心跟随盒高
      this.studio.setShadowBounds(L, W, H); // 按盒体尺寸收紧阴影相机，保持接触处解析度
    }
  }

  // 图集烘焙：图层/工艺/基材变化时重烘（防抖由 update 控制）
  rebake() {
    const p = this.props;
    if (!p.layers || !p.sbb) return;
    const input = {
      layers: p.layers, panels: p.panels, sbb: p.sbb, bleed: +p.bleed || 0, paperId: p.paper || 'coated-white', filmId: p.film || 'none',
      grainStrength: this.num('grainStrength', 0.45), grainScale: this.num('grainScale', 8),
      filmClearcoat: this.num('filmClearcoat', NaN), filmClearcoatRoughness: this.num('filmClearcoatRoughness', NaN),
      uvClearcoat: this.num('uvClearcoat', 1), uvRoughness: this.num('uvRoughness', 0.05), foilRoughness: this.num('foilRoughness', 0.22),
      foilColor: p.foilColor || '#ffdb91', silverColor: p.silverColor || '#faf7f2', holoColor: p.holoColor || '#edf1f6', paperTint: p.paperTint || '', holoRainbow: this.num('holoRainbow', 0),
      foilOn: p.foilOn === '1', suvOn: p.suvOn === '1', glossOn: p.glossOn === '1', embOn: p.embOn === '1', holoOn: p.holoOn === '1',
      glossRoughness: this.num('glossRoughness', 0.08),
      embDepth: this.num('embDepth', 0.3), embSharpness: this.num('embSharpness', 0.85), embDir: p.embDir || 'up', embBoost: p.embBoost === '1'
    };
    this._lastBakeInput = input;
    const baked = bakeAtlas(input);
    this.invalidate(); this.baked = baked;
    const old = this._tex;
    this._tex = makeAtlasTextures(baked);
    disposeTextures(old);
    applyCoreMaterial(this.coreMat, p.paper || 'coated-white');
    // 压纹有无变化 → 可能需要重建高细分网格
    const needEmb = p.embOn === '1' && baked.hasEmb;
    const atlasChanged = !this.folder || baked.atlasSbb.some((v, i) => Math.abs(v - this.folder.sbb[i]) > 1e-7);
    if (atlasChanged || (this.folder && !!this.folder.hasEmb !== !!needEmb)) {
      // Tessellation changes must not move a box the reviewer has framed.
      const previous = this.boxRoot;
      this.build();
      this.boxRoot.position.copy(previous.position);
      this.boxRoot.quaternion.copy(previous.quaternion);
      this.applyFold();
    }
    this.applyFlags();
  }
  applyFlags() {
    if (!this._tex) return;
    applyFaceMaterial(this.faceMat, {
      paperId: this.props.paper || 'coated-white', filmId: this.props.film || 'none',
      roughness: this.num('surfaceRoughness', 0.48), filmRoughnessFactor: this.num('filmRoughnessFactor', 1), filmSheen: this.num('filmSheen', 0),
      foilMetalness: this.num('foilMetalness', 1), iridescence: this.num('iridescence', 0), holoSpan: this.num('holoSpan', 0.5), embNormalStrength: this.num('embNormalStrength', 1), embDisplacementStrength: this.num('embDisplacementStrength', 1)
    }, this._tex, {
      check: this.props.check || 'art',
      embOn: this.props.embOn === '1', hasEmb: (this.baked || {}).hasEmb,
      embDepth: this.num('embDepth', 0.3), embBoost: this.props.embBoost === '1', embDir: this.props.embDir || 'up'
    });
  }
  updateFilm() {
    if (!this.baked || !this._tex) return;
    paintFilmChannels(this.baked, this.props.film || 'none', {
      filmClearcoat: this.num('filmClearcoat', NaN), filmClearcoatRoughness: this.num('filmClearcoatRoughness', NaN),
      uvClearcoat: this.num('uvClearcoat', 1), uvRoughness: this.num('uvRoughness', 0.05)
    });
    this._tex.cc.needsUpdate = true; this._tex.ccR.needsUpdate = true;
  }
  updateFoilRoughness() { if (this.baked && this._tex) { paintFoilRoughness(this.baked, this.num('foilRoughness', 0.22)); this._tex.rough.needsUpdate = true; } }
  applyToneMapping() {
    if (!this.renderer) return;
    this.renderer.toneMapping = { agx: THREE.AgXToneMapping, neutral: THREE.NeutralToneMapping, linear: THREE.LinearToneMapping }[this.props.toneMapping] || THREE.ACESFilmicToneMapping;
    if (this.faceMat) this.faceMat.needsUpdate = true;
    if (this.coreMat) this.coreMat.needsUpdate = true;
  }
  applyFold() { if (this.folder) { this.folder._dims = this._dims; this.folder.applyFold(this.pieces, this.num('fold', 0), this.num('opening', 0)); } }

  applyStudioControls() {
    if (!this.studio) return;
    const p = this.props;
    this.studio.setControls({
      environmentIntensity: p.environmentIntensity, environmentRotation: p.environmentRotation,
      backgroundMode: p.backgroundShown === '1' ? 'hdri' : (p.backgroundMode === 'color' ? 'color' : 'gradient'),
      backgroundColor: p.backgroundColor, backgroundBlur: p.backgroundBlur, domeSpec: p.domeSpec,
      shadowSoftness: p.shadowSoftness, shadowOpacity: p.shadowOpacity
    });
  }

  // 影棚不再按 id 重建：灯具由 lightsSpec（JSON 字符串）经 setLights 按 id reconcile，其余参数经 setControls 下发
  setStudio() {
    if (this.studio) this.studio.dispose();
    const shadowQuery = new URLSearchParams(location.search);
    const requestedSamples = shadowQuery.get('dev3d') === '1' ? +shadowQuery.get('shadowSamples') : this.num('shadowSamples', 5);
    const shadowSamples = [3, 5, 7].includes(requestedSamples) ? requestedSamples : 5; // ?shadowSamples=3|5|7 仅用于 Dev3D 性能/视觉对照；默认 5：7 个样本灯 +8 贴图 +env 恰好顶满 16 纹理单元，iridescence 无处安放
    this.studio = setupStudio(this.renderer, this.scene, shadowSamples);
    this.loadEnvironment(this.props.environment || 'studio_small_08');
    this.studio.setLights(this.props.lightsSpec);
    this.studio.setHelpersVisible(this.props.lightEdit === '1');
    this.studio.setHelperSelected(this.props.selLight || null);
    this.studio.updateHelpers();
    this.applyStudioControls();
    this.applyFlags();
  }

  loadEnvironment(id) {
    const task = this._environment = this.studio.setEnvironment(id);
    task.then(() => {
      if (this._disposed || this._environment !== task) return;
      this._environment = null;
      this.invalidate();
    });
  }

  // 地面场景切换：none 时只有 lighting.js 的透明阴影承接网
  setStage(id) {
    if (this.stageGround) {
      this.scene.remove(this.stageGround);
      if (this.stageGround.userData.dispose) this.stageGround.userData.dispose();
      this.stageGround = null;
    }
    const g = makeStageGround(id || 'none', this.renderer,()=>this.invalidate());
    if (g) { this.stageGround = g; this.scene.add(g); }
  }

  setMode(m) {
    this._mode = m;
    const T = this.T;
    this.controls.mouseButtons.LEFT = m === 'rotate' ? T.MOUSE.ROTATE : m === 'pan' ? T.MOUSE.PAN : -1;
    this.renderer.domElement.style.cursor = m === 'move' || m === 'turn' ? 'grab' : m === 'pan' ? 'all-scroll' : 'default';
  }
  setView(v) {
    if (!this.boxRoot) return;
    // Stop residual orbit motion before aligning a view with the box itself.
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = true;
    this.boxRoot.rotation.set(0, 0, 0);
    this.frame();
    if (v === 'reset') return;
    const r = this._fitR, t = this.controls.target;
    const front = ['cyl','hex'].includes(this.props.tpl) ? -r : r;
    const iso = front * 1.2 / Math.sqrt(3);
    const p = { front:[0,0,front], back:[0,0,-front], side:[front,0,0],
      top:[0,r,.01], iso:[iso,Math.abs(iso),iso] }[v];
    if (!p) return;
    this.camera.position.set(t.x + p[0], t.y + p[1], t.z + p[2]);
    this.controls.update();
  }
  frame(smooth = false) {
    const T = this.T;
    // Review all three drawer positions with the same framing.
    const fixed=this.props.fixedFrame && this.props.tpl==='drawer' && this.props.fold===100;
    if(fixed)this.folder.applyFold(this.pieces,100,100);
    const bb = new T.Box3().setFromObject(this.boxRoot);
    if(fixed)this.applyFold();
    const c = bb.getCenter(new T.Vector3()), sz = bb.getSize(new T.Vector3());
    this.boxRoot.updateWorldMatrix(true, true);
    this._centerL = this.boxRoot.worldToLocal(c.clone()); // 盒心（局部坐标）——转盒/spin 的旋转枢轴，折叠或换型后随 frame 刷新
    const boxX = this.boxRoot.position.x - c.x, boxZ = this.boxRoot.position.z - c.z;
    const wide = ['mailer','lidbase','drawer','sleeve'].includes(this.props.tpl);
    const tube = ['cyl','hex'].includes(this.props.tpl);
    const flat = this.num('fold',100)<10;
    const dir = flat ? new T.Vector3(0,1,.03) : wide ? new T.Vector3(.42,1.22,1) : new T.Vector3(.49,.32,1);
    if(tube){dir.x*=-1;dir.z*=-1}
    dir.normalize();
    const right=new T.Vector3(dir.z,0,-dir.x).normalize();
    const up=new T.Vector3().crossVectors(dir,right);
    const span=v=>Math.abs(v.x)*sz.x+Math.abs(v.y)*sz.y+Math.abs(v.z)*sz.z;
    const aspect=Math.max(.1,this.el.clientWidth/Math.max(this.el.clientHeight,1));
    const tan=Math.tan(T.MathUtils.degToRad(this.num('fov',35))/2);
    // Keep both control bars clear of the artwork in a short, zoomed viewport.
    const h = this.el.clientHeight;
    const vertical = h < 480 ? Math.max(.36, 1 - 100 / Math.max(1,h)) : .82;
    const distance=Math.max(span(up)/vertical,span(right)/(.82*aspect))/(2*tan)+span(dir)*.26;
    this._fitR=Math.max(sz.x/aspect,sz.y,sz.z)/(2*Math.min(.8,vertical)*tan)+Math.min(sz.x,sz.z)*.5;
    this._fitH=sz.y;
    const target=new T.Vector3(0,c.y,0);
    const camera=target.clone().addScaledVector(dir,distance);
    this.invalidate();
    const orthoHeight = this.camera.isOrthographicCamera
      ? Math.max(60, 2 * camera.distanceTo(target) * Math.tan(T.MathUtils.degToRad(clamp(this.num('fov', 35), 16, 46)) / 2))
      : null;
    if (smooth) { this._fitGoal = { boxX, boxZ, camera, target, orthoHeight }; return; }
    this._fitGoal = null;
    this.boxRoot.position.x = boxX; this.boxRoot.position.z = boxZ;
    this.camera.position.copy(camera); this.controls.target.copy(target);
    if (orthoHeight != null) {
      this._orthoHeight = orthoHeight;
      this.camera.zoom = 1;
      this.syncOrthoFrustum();
    }
    this.controls.update();
  }
  stepFrame(dt) {
    const g = this._fitGoal;
    if (!g || !this.boxRoot) return;
    this.renderer.shadowMap.needsUpdate = true;
    const a = 1 - Math.exp(-dt * 9);
    this.boxRoot.position.x += (g.boxX - this.boxRoot.position.x) * a;
    this.boxRoot.position.z += (g.boxZ - this.boxRoot.position.z) * a;
    this.camera.position.lerp(g.camera, a); this.controls.target.lerp(g.target, a);
    if (g.orthoHeight != null && this.camera.isOrthographicCamera) {
      this._orthoHeight += (g.orthoHeight - this._orthoHeight) * a;
      this.camera.zoom = 1;
      this.syncOrthoFrustum();
    }
    const left = Math.max(
      Math.abs(g.boxX - this.boxRoot.position.x), Math.abs(g.boxZ - this.boxRoot.position.z),
      this.camera.position.distanceTo(g.camera), this.controls.target.distanceTo(g.target)
    );
    if (left < 0.02) {
      this.boxRoot.position.x = g.boxX; this.boxRoot.position.z = g.boxZ;
      this.camera.position.copy(g.camera); this.controls.target.copy(g.target);
      if (g.orthoHeight != null && this.camera.isOrthographicCamera) { this._orthoHeight = g.orthoHeight; this.syncOrthoFrustum(); }
      this._fitGoal = null;
    }
  }
  dispose() {
    this._disposed = true;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._dragEvents?.abort();
    if (this._ro) this._ro.disconnect();
    if (this._ltDown) this.el.removeEventListener('pointerdown', this._ltDown, true);
    if (this._ltUp) this.el.removeEventListener('pointerup', this._ltUp, true);
    this._ltDrag = null; this._ltClick = null;
    clearTimeout(this._at); clearTimeout(this._ft);
    this.setStage('none');
    if (this.studio) { this.studio.dispose(); this.studio = null; }
    disposeTextures(this._tex);
    if (this.controls) this.controls.dispose();
    // r184's shared physical-lighting LUT keeps a dispose listener per GL
    // context. Release it before the renderer forgets its material uniforms.
    const lookup = mat => this.renderer?.properties.get(mat).uniforms?.dfgLUT?.value;
    (lookup(this.faceMat) ?? lookup(this.coreMat))?.dispose();
    this.faceMat.dispose(); this.coreMat.dispose();
    if (this.boxRoot) this.boxRoot.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    if (this.renderer) { this.renderer.dispose(); this.renderer.forceContextLoss(); if (this.renderer.domElement.parentNode) this.renderer.domElement.parentNode.removeChild(this.renderer.domElement); }
  }
}
