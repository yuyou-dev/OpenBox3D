import {t as labelFor, subscribeLanguage} from '../ui/language.js';
import {tuckEndCount} from '../dieline/expansionRegistry.js';
import {loadLayerFonts} from '../design/layerFonts.js';
import {reliefPanelIds} from './reliefSampling.js';
import {assortmentOf} from '../catalog/assortment.js';
import {projectedFrame,viewAngles,reviewViewsOf,setProductView,stopCameraMotion} from './productCamera.js';
import {viewportSize} from './photoFrame.js';
import {previewBaker} from './previewBake.js';
import { cardMotionPose, frameDamping } from './cardObservation.js';
import { materialSamplerBudget } from './samplerBudget.js';
import { CANVAS_MODES, CAMERA_VIEWS } from '../ui/workspaceConfig.js';
const cameraLabels = {front:'Front', side:'Side', top:'Top', iso:'Iso'};
const modeLabels = {
  rotate:['Orbit','Orbit the camera around the box.'],
  pan:['Pan','Move the camera without moving the box.'],
  move:['Move','Drag the box along the ground.'],
  turn:['Turn','Turn the box around its center.']
};
const shadowHint = enabled => enabled
  ? labelFor('移动时使用单样本投影，静止后累积 16 次。仅影响当前预览','Use one sample in motion and 16 at rest. Preview only.')
  : labelFor('需要可投影的柔光、非开窗接触阴影、退出灯光编辑且画布不超过 419 万像素','Use a soft shadow light without window contact shadows, exit light editing and keep the canvas below 4.19 MP.');
// 3D 引擎：整版 UV 图集；精装装配按可见部件分配 PBR 贴图。
// 烫金(metalnessMap)×压纹(normal+displacement) 在同一 MeshPhysicalMaterial 内叠加
import * as THREE from 'three';
import { PreviewControls, releaseLightingTables } from './previewResources.js';
import { Folder, makePieces } from './fold.js';
import {foldSurfaceCoverageOf} from './foldSurfaceCoverage.js';
import { bakeAtlas, draftAtlas, repaintInk, paintFilmChannels } from './bake.js';
import { makeAtlasTextures, disposeTextures, applyFaceMaterial, applyCoreMaterial } from './materials.js';
import {shadowAccumulator} from './progressiveShadows.js';
import { setupStudio, PROGRESSIVE_SAMPLES } from './lighting.js';
import { makeStageGround } from './stage.js';
import { applyMoonFanPose } from '../dieline/customMoonFanTemplates.js';
import { groundVisibleObject } from './rigidInteriors.js';
import { applyRopeAppearance, disposeRopeAppearance, ROPE_APPEARANCE_KEYS } from './ropeAppearance.js';
import { PartTextures } from './partTextures.js';
import { windowRimsOf, windowRegionsOf } from './windowContact.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const STUDIO_CONTROL_KEYS = ['environmentIntensity', 'environmentRotation', 'backgroundShown', 'backgroundMode', 'backgroundColor', 'backgroundBlur', 'domeSpec', 'shadowSoftness', 'shadowOpacity'];
const FILM_CONTROL_KEYS = ['filmClearcoat', 'filmClearcoatRoughness', 'uvClearcoat', 'uvRoughness'];
const MATERIAL_CONTROL_KEYS = ['surfaceRoughness', 'filmRoughnessFactor', 'filmSheen', 'foilMetalness', 'iridescence', 'holoStrength', 'holoSpan', 'embNormalStrength', 'embDisplacementStrength'];
const cameraTypeOf = v => v === 'orthographic' ? 'orthographic' : 'perspective';
const fiberTuckCarton = p => p.materialParameters?.paperOptics3d==='fiber'&&tuckEndCount(p.tpl)===2;
const showReviewPaper = p => p.reviewShot?.view==='展开' && !!p.sourceGeometry?.rigidProduction;

export class BoxEngine {
  constructor(container, props = {}, host = null) {
    this.el = container;
    this.props = { ...props };
    this.ready = false;
    this._disposed = false;
    this.faceMat = new THREE.MeshPhysicalMaterial({ color: 0xf4f1e8, roughness: 0.5 });
    this.coreMat = new THREE.MeshStandardMaterial({ color: 0xd8cdb2, roughness: 0.92 });
    // Additional cartons own their geometry and atlases only. One WebGL
    // context, orbit control, lighting rig, ground and render loop per set.
    if (host) {
      this.host=host;
      this.T=THREE;
      this.renderer=host.renderer;
      this.scene=host.scene;
      this.studio=host.studio;
      this.motionRoot=host.motionRoot;
      this.ready=true;
      return;
    }
    this.init().catch(e => {
      this.failPreview(e);
      console.error(e);
    });
  }

  // 外部驱动：props 全量下发，内部 diff
  update(props) {
    const prev = this.props;
    this.props = { ...props };
    if (!this.ready) return;
    const p = this.props;
    // Scalar props include bake/geometry signatures; ignore refreshed callback/object wrappers.
    if (prev.layers !== p.layers || !!prev.reviewShot !== !!p.reviewShot || Object.entries(p).some(([key, value]) => value !== prev[key] && typeof value !== 'object' && typeof value !== 'function')) this.requestRender();
    if (prev.tpl !== p.tpl) this._displayRotationX = null;
    const samplingSourceChanged=fiberTuckCarton(p)&&(!fiberTuckCarton(prev)||(prev.sourceGeometry!==p.sourceGeometry&&JSON.stringify(prev.sourceGeometry?.fills)!==JSON.stringify(p.sourceGeometry?.fills)));
    const geometryChanged=prev.l !== p.l || prev.w !== p.w || prev.h !== p.h || prev.t !== p.t || prev.tpl !== p.tpl || prev.glue !== p.glue || prev.parameterKey !== p.parameterKey || prev.sbbKey !== p.sbbKey || samplingSourceChanged;
    if (!prev.reviewShot && p.reviewShot && this.boxRoot) this.enterReview();
    if (geometryChanged) this._editorPose = null;
    // Only a single, non-local atlas can update both coating maps in place.
    const coatingOnly = !this._bt && p.atlasKey && p.atlasKey === prev.atlasKey && this.baked && !this.baked.localMaterials && !this._partTextureMode;
    if (geometryChanged || (!coatingOnly && prev.bakeKey !== p.bakeKey)) {
      // 同一批尺寸和图稿更新只烘焙一次，网格直接使用新图集的边界。
      const inkOnly = !geometryChanged && !this._geometryPending && this.canUpdateInk(p);
      if (!inkOnly) {
        this._bakeController?.abort();
        this.partTextures?.dispose();this.partTextures=null;
        this._surfaceKey = null;
      }
      this._geometryPending ||= geometryChanged;
      clearTimeout(this._bt);
      const token = this._bt = setTimeout(async () => {
        try {
          const fonts=loadLayerFonts(p.layers);
          if(fonts)await fonts;
          if (this._disposed || this._bt !== token) return;
          const rebuild = this._geometryPending;
          this._geometryPending = false;
          if (inkOnly && this.canUpdateInk(p)) this.updateInk(p.layers);
          else this.rebake(rebuild);
          if (rebuild) this.frame();
        } catch (error) {
          if (!this._disposed && this._bt === token) this.props.onPreviewError?.(error);
        } finally {
          if (this._bt === token) this._bt=null;
        }
      }, inkOnly ? 36 : 150);
    }
    if (showReviewPaper(p)!==showReviewPaper(prev)) this.attachPartTextures();
    const poseChanged=p.poseKey!==prev.poseKey || p.appearanceKey!==prev.appearanceKey;
    if (poseChanged && !geometryChanged) {
      if (p.tpl==='rigid-lid-base'||p.sourceGeometry?.rigidProduction?.fit) {
        for (const pc of this.pieces||[]) pc.lidOpen=p.parameterValues?.lidOpen??0;
        this.applyFold();
        this.frame();
      } else if (p.tpl==='custom-moon-fan') this.updateFanAssembly(p.parameterValues);
    }
    if (prev.fold !== p.fold || prev.opening !== p.opening) {
      this.applyFold();
      const fv = this.num('fold', 0);
      if (p.fitFold === '1' || fv >= 99.5) this.frame(true,prev.fold===p.fold && !geometryChanged);
      else if (fv <= 0.5) this.frame();
    }
    if (prev.fitFold === '1' && p.fitFold !== '1' && this.num('fold', 0) < 99.5) this._fitGoal = null;
    if (!geometryChanged && ROPE_APPEARANCE_KEYS.some(k => prev[k] !== p[k])) applyRopeAppearance(this.boxRoot, p);
    const filmChanged = prev.film !== p.film || FILM_CONTROL_KEYS.some(k => prev[k] !== p[k]);
    if (filmChanged) { this._surfaceKey=null; this.updateFilm(); }
    if (filmChanged || prev.check !== p.check || prev.embOn !== p.embOn || prev.embBoost !== p.embBoost || prev.embDepth !== p.embDepth || MATERIAL_CONTROL_KEYS.some(k => prev[k] !== p[k])) this.applyFlags();
    if (prev.environment !== p.environment && this.studio) this.setEnvironment(p.environment);
    if (prev.lightsSpec !== p.lightsSpec && this.studio) { this.studio.setLights(p.lightsSpec); this.studio.updateHelpers(); this.applyFlags(); }
    if (prev.lightEdit !== p.lightEdit && this.studio) this.studio.setHelpersVisible(p.lightEdit === '1');
    if (prev.selLight !== p.selLight && this.studio) this.studio.setHelperSelected(p.selLight || null);
    if (STUDIO_CONTROL_KEYS.some(k => prev[k] !== p[k])) this.applyStudioControls();
    if (prev.stage !== p.stage || (this.stageGround?.userData.sweep && prev.backgroundColor !== p.backgroundColor)) this.setStage(p.stage);
    if (prev.spin !== p.spin) this.syncTurnReset();
    if (prev.exposure !== p.exposure && this.renderer) this.renderer.toneMappingExposure = this.num('exposure', 1.05);
    if (prev.toneMapping !== p.toneMapping && this.renderer) this.applyToneMapping();
    if (!p.reviewShot && prev.cameraType !== p.cameraType && this.camera) this.switchCamera(cameraTypeOf(p.cameraType));
    if (prev.fov !== p.fov && this.camera && this.camera.isPerspectiveCamera) {
      this.camera.fov = clamp(this.num('fov', 35), 16, 46);
      this.camera.updateProjectionMatrix();
      this.schedulePartTextures();
    }
    if (prev.reviewShot && !p.reviewShot) this.exitReview();
    else if (p.reviewShot && p.reviewShot !== prev.reviewShot) this.frame();
  }
  updateFanAssembly(settings) {
    const {pieces, folder} = this;
    if (!pieces?.length) return;
    // Update the paper bridge from the new board positions before recalculating bounds.
    applyMoonFanPose(pieces, settings);
    folder?.moonFanFinishing?.update();
    this.applyFold();
  }

  num(n, d) { const v = parseFloat(this.props[n]); return isNaN(v) ? d : v; }

  failPreview(error) {
    if (this._disposed || this.previewError) return;
    this.previewError = error;
    this.ready = this._previewShown = false;
    this.stopRendering();
    this._bakeController?.abort();
    this.props.onPreviewError?.(error);
  }

  contextLost(notified = false) {
    if (!this.previewError && (notified || this.renderer?.getContext?.()?.isContextLost?.())) {
      this.failPreview(Error('WebGL 连接中断。可切回图稿或结构继续编辑，下载工程备份，再重进三维预览。'));
    }
    return !!this.previewError;
  }

  async init() {
    const T = this.T = THREE;
    let r;
    try {
      r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
    } catch (cause) {
      throw Error('无法启动 WebGL 2。可切回图稿或结构继续编辑并下载工程备份。请检查硬件加速或换用支持 WebGL 2 的浏览器。',{cause});
    }
    this._contextLost = () => this.contextLost(true);
    r.domElement.addEventListener('webglcontextlost',this._contextLost);
    r.setPixelRatio(this.props.photoFrame ? 1 : Math.min(devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMappingExposure = this.num('exposure', 1.02); this.applyToneMapping();
    r.shadowMap.enabled = new URLSearchParams(location.search).get('shadow') !== '0'; // ?shadow=0 调试（软渲染无头截图用）
    r.shadowMap.type = THREE.PCFShadowMap; // 低半径 PCF 只做边缘抗锯齿；距离相关半影由有限角主光样本产生
    r.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    this.el.appendChild(r.domElement);
    this.scene = new THREE.Scene();
    this.motionRoot = new T.Group(); this.motionRoot.matrixAutoUpdate = false; this.scene.add(this.motionRoot);
    this._reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    this.setStudio();
    this.setStage(this.props.stage);
    this.camera = new THREE.PerspectiveCamera(clamp(this.num('fov', 35), 16, 46), 1, 1, 9000);
    this.controls = new PreviewControls(this.camera, r.domElement);
    this.controls.addEventListener('change', () => { this.requestRender(true); this.schedulePartTextures(); });
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI;
    this.controls.minDistance = 15; this.controls.maxDistance = 5000;
    this.controls.screenSpacePanning = true;
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls.addEventListener('start', () => { this._manualCamera = true; this._pauseSpin = Date.now() + 4000; this._fitGoal = null; }); // 用户接管即中断自动适配过渡
    r.domElement.addEventListener('dblclick', () => this.frame());
    // 视角按钮
    const tb = document.createElement('div');
    tb.className = 'canvas-toolbar canvas-toolbar-bottom'; tb.setAttribute('role', 'group');
    const views = [];
    const mkBtn = (zh, en, fn) => {
      const b = document.createElement('button');
      views.push([b, zh, en]);
      b.onclick = fn; tb.appendChild(b);return b;
    };
    CAMERA_VIEWS.forEach(([id, label]) => mkBtn(label, cameraLabels[id], () => this.setView(id)));
    mkBtn('适配', 'Fit', () => this.frame());
    if(this.props.interactive&&r.shadowMap.enabled&&r.extensions.has('EXT_color_buffer_float')){
      const button=mkBtn('渐进柔影','Shadows',()=>{
        this.progressive=!this.progressive;
        button.setAttribute('aria-pressed',String(this.progressive));
        this.requestRender();
        if(!this.progressive)this.releaseAccumulation();
      });
      this._shadowButton=button;
      button.disabled=true;
      button.setAttribute('aria-pressed','false');
    }
    this.el.appendChild(tb);
    // C4D 式拖拽模式：旋转 / 平移 / 移动盒子 / 转盒
    const mb = document.createElement('div');
    mb.className = 'canvas-toolbar canvas-toolbar-top'; mb.setAttribute('role', 'group');
    this._modeBtns = {};
    CANVAS_MODES.forEach(({ id }) => {
      const b = document.createElement('button');
      b.onclick = () => this.setMode(id);
      this._modeBtns[id] = b; mb.appendChild(b);
    });
    // 回正：转盒后一键归零 boxRoot 旋转；自动旋转（spin）时 rotation.y 被持续驱动，回正无意义故禁用
    const rb = document.createElement('button');
    rb.onclick = () => { if (this.boxRoot) this.turnBox(-this.boxRoot.rotation.y); };
    this._turnResetBtn = rb; mb.appendChild(rb);
    this.el.appendChild(mb);
    this._toolbars = [tb, mb];
    const refreshLabels = () => {
      tb.setAttribute('aria-label', labelFor('三维视角', 'Camera views'));
      mb.setAttribute('aria-label', labelFor('三维拖拽模式', 'Drag modes'));
      for (const [b, zh, en] of views) b.textContent = labelFor(zh, en);
      for (const {id, label, description} of CANVAS_MODES) {
        const [en, hint] = modeLabels[id];
        this._modeBtns[id].textContent = labelFor(label, en);
        this._modeBtns[id].title = labelFor(description, hint);
      }
      rb.textContent = labelFor('盒子回正','Reset');
      rb.title = labelFor('盒子旋转归零（转盒模式后用）','Reset the box rotation');
      if (this._shadowButton) this._shadowButton.title = shadowHint(!this._shadowButton.disabled);
    };
    refreshLabels();
    this._unsubscribeLanguage = subscribeLanguage(refreshLabels);
    this.syncTurnReset();
    this.setMode('rotate');
    const pick = e => {
      const rc = r.domElement.getBoundingClientRect();
      const nd = new THREE.Vector2(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1);
      this._ray = this._ray || new THREE.Raycaster();
      this._ray.setFromCamera(nd, this.camera);
      const pt = new THREE.Vector3();
      return this._ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pt) ? pt : null;
    };
    r.domElement.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !this.boxRoot) return;
      this._manualCamera = true; this._fitGoal = null; // 用户接管（移动盒子/转盒走自定义分支，不进 OrbitControls start）：中断自动适配过渡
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
      this.boxRoot.position.set(d.box0.x + dx, d.box0.y, d.box0.z + dz);
      this.controls.target.set(d.tg0.x + dx, d.tg0.y, d.tg0.z + dz);
      this.requestRender();
      this.controls.update();
      this._pauseSpin = Date.now() + 4000;
    });
    const endMv = () => { this._mvDrag = null; this._tnDrag = null; this.endTurn(); };
    r.domElement.addEventListener('pointerup', endMv);
    r.domElement.addEventListener('pointercancel', endMv);
    r.domElement.addEventListener('lostpointercapture', endMv);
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
      this._lightEvents?.abort();
      this._ltDrag = { id, x0: e.clientX, y0: e.clientY, moved: false };
      try { r.domElement.setPointerCapture(e.pointerId); } catch (_) { /* 合成/CDP 事件环境可能抛错，拖拽改走 window 监听 */ }
      this._pauseSpin = Date.now() + 4000;
      const events = this._lightEvents = new AbortController();
      const options = { signal: events.signal };
      window.addEventListener('pointermove', ev => this.lightDragMove(ev), options);
      window.addEventListener('pointerup', () => { events.abort(); this.lightDragEnd(); }, options);
      window.addEventListener('pointercancel', () => { events.abort(); this._ltDrag = null; }, options);
    };
    this._ltUp = e => {
      if (this._disposed || !this._ltClick) { this._ltClick = null; return; }
      const c = this._ltClick; this._ltClick = null;
      if (this.props.lightEdit !== '1' || e.button !== 0 || e.target !== r.domElement) return;
      if (Math.hypot(e.clientX - c.x, e.clientY - c.y) < 4 && this.props.onLightSelect) this.props.onLightSelect(null);
    };
    this.el.addEventListener('pointerdown', this._ltDown, true);
    this.el.addEventListener('pointerup', this._ltUp, true);
    if (!this.props.photoFrame) {
      this._ro = new ResizeObserver(() => {
        this.resize();
        if (this.props.reviewShot) this.frame();
      });
      this._ro.observe(this.el);
    }
    let layers;
    do {
      layers = this.props.layers;
      await loadLayerFonts(layers);
      if (this._disposed || this.contextLost()) return;
    } while (layers !== this.props.layers);
    this.ready = true;
    this.resize(); this.rebake(); this.frame();
    if (!this.props.reviewShot && cameraTypeOf(this.props.cameraType) === 'orthographic') this.switchCamera('orthographic');
    this._tick = now => {
      try { this.drawPreview(now); }
      catch (error) { this.failPreview(error); console.error(error); }
    };
    this._motionChange = () => this.requestRender();
    this._reducedMotion.addEventListener('change', this._motionChange);
    this.requestRender();
  }

  releaseAccumulation() {
    this._accumulator?.dispose();
    this._accumulator=null;
  }
  cancelRefinement() {
    clearTimeout(this._shadowTimer);this._shadowTimer=null;
    if(this._shadowFrame!=null)cancelAnimationFrame(this._shadowFrame);
    this._shadowFrame=null;
  }
  async settleDisplay() {
    await this.studio.environmentReady;
    await this.settleTextures();
    if(this._disposed)return;
    this.progressive=!!this._shadowButton && this.props.studio!=='edit-soft';
    this.requestRender();
    // A display has no automatic motion. Interaction invalidates old samples
    // through requestRender and starts another series from the new camera.
    while(!this._disposed && (this._raf!=null || this._shadowTimer!=null || this._shadowFrame!=null)){
      await new Promise(requestAnimationFrame);
    }
  }
  refineShadows() {
    this._shadowTimer=null;
    const r=this.renderer,{width,height}=r.domElement;
    let index=0;
    const sample=()=>{
      this._shadowFrame=null;
      try{
        this._accumulator??=shadowAccumulator(width,height);
        this.studio.placeShadowSample(index);
        this.renderFrame();
        if (this.contextLost()) return;
        this._accumulator.draw(r,index++);
        if(index<PROGRESSIVE_SAMPLES)this._shadowFrame=requestAnimationFrame(sample);
        else this.reportFrame(false);
      }catch(error){
        this.progressive=false;
        this._shadowButton?.setAttribute('aria-pressed','false');
        this.releaseAccumulation();this.requestRender();
        console.warn('渐进柔影不可用，恢复常规预览',error);
      }finally{
        this.studio.placeShadowSample(null);
        this._shadowsDirty=true;
      }
    };
    this._shadowFrame=requestAnimationFrame(sample);
  }
  // A detached editor canvas has no observers, animation, shadow sampling or
  // pending work. Worker-backed and per-panel previews keep their own lifecycle.
  pausePreview() {
    if (this.contextLost() || !this._previewShown || !this._tick || this._bt || this._pendingSheet || this.partTextures ||
        this._tnDrag || this._ltDrag || this._mvDrag || !this.controls.canPause || this._disposed) return false;
    this._suspended = true;
    this.cancelRefinement();
    clearTimeout(this._resumeTimer);
    if (this._raf != null) cancelAnimationFrame(this._raf);
    this._raf = this._loopAt = null;
    this._ro?.disconnect();
    this.controls.disconnect();
    this.el.remove();
    return true;
  }
  resumePreview(props) {
    this.controls.connect(this.renderer.domElement);
    this._suspended = false;
    this._previewShown = false;
    this.update(props);
    if (this.renderer.getPixelRatio() !== Math.min(devicePixelRatio,2)) this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    this._ro?.observe(this.el);
    this.resize();
    this.props.onFoldSurfaceReady?.(this.foldSurfaceCoverage);
  }
  requestRender(cameraOnly = false) {
    if (this._suspended || this._disposed || this.previewError) return;
    if(this.host)return this.host.requestRender(cameraOnly);
    this.cancelRefinement();
    if (!cameraOnly) this._shadowsDirty = true;
    if (this._tick && this._raf == null) this._raf = requestAnimationFrame(this._tick);
  }
  stopRendering() {
    this.cancelRefinement();this.releaseAccumulation();
    if (this._raf != null) cancelAnimationFrame(this._raf);
    clearTimeout(this._resumeTimer);
    this._raf = this._tick = null;
    if (this._motionChange) this._reducedMotion.removeEventListener('change', this._motionChange);
  }
  drawPreview(now) {
    this._raf = null;
    if (this._disposed || this.previewError) return;
    const dt = this._loopAt == null ? 1 / 60 : Math.min((now - this._loopAt) / 1000, .05);
    this._loopAt = now;
    const fitting = !!this._fitGoal;
    this.stepFrame(dt);
    const pauseMs = (this._pauseSpin || 0) - Date.now();
    const paused = pauseMs > 0;
    const spin = this.props.spin === '1' && this.boxRoot;
    const motion = this.props.naturalMotion && !this._reducedMotion.matches && this.props.lightEdit !== '1';
    if (spin && !paused) this.turnBox(.27 * dt);
    // OrbitControls 在阻尼仍有位移时触发 change，稳定后不再请求下一帧。
    this.controls.dampingFactor = frameDamping(.05, dt);
    this.controls.update();
    // Orbiting changes the view but leaves world-space shadow maps intact.
    // Never consume a scene invalidation queued alongside a controls event.
    const time = motion && !paused ? now / 1000 : null;
    const shadows = this.renderer?.shadowMap;
    const budget=this.lightingBudget?.shadowSamples;
    const canvas=this.renderer?.domElement;
    const supported=budget>0&&this.props.lightEdit!=='1'&&!this._windowRims?.length
      &&this.num('shadowSoftness',0)>0&&canvas.width*canvas.height<=4*1024*1024;
    if(this._shadowButton&&this._shadowButton.disabled===supported){
      this._shadowButton.disabled=!supported;
      this._shadowButton.title=shadowHint(supported);
    }
    const refine=this.progressive&&supported;
    if(budget)this.studio.setShadowSampleBudget(refine||this._turning?1:budget);
    if(this._accumulator&&(!refine||this._accumulator.width!==canvas.width||this._accumulator.height!==canvas.height))this.releaseAccumulation();
    const reuse = shadows?.autoUpdate && this._shadowsDirty === false && !fitting && time === null;
    this._shadowsDirty = time !== null;
    if (reuse) shadows.autoUpdate = false;
    try { this.renderFrame(time); }
    finally { if (reuse) shadows.autoUpdate = true; }
    // A lost WebGL context can silently skip a draw before the DOM event fires.
    if (this.contextLost()) return;
    // Pointer drags finish on release. Other turn commands restore full
    // shadow sampling on the very next frame without an extra idle timer.
    if (this._turning && !this._tnDrag) this.endTurn();
    if (this._environmentReady && this.boxRoot && !this._bt && !this._previewShown) {
      this._previewShown = true;
      this.props.onPreviewReady?.();
    }
    this.reportFrame(refine);
    clearTimeout(this._resumeTimer);
    if (this._fitGoal || ((motion || spin) && !paused)) this.requestRender();
    else if (motion || spin) this._resumeTimer = setTimeout(() => this.requestRender(), pauseMs);
    if (this._raf == null) {
      this._loopAt = null;
      if(refine&&this._environmentReady&&this.boxRoot)this._shadowTimer=setTimeout(()=>this.refineShadows(),180);
    }
  }
  reportFrame(refining) {
    const {onPresented,layers} = this.props;
    if (!onPresented || !this._previewShown || !this._environmentReady || this._bt) return;
    // Per-panel textures change with the camera. Claim only this frame.
    const phase = layers.some(l=>l.visible!==false && l.kind==='image' && !l.img) ? 'incomplete'
      : refining || this._draftSheet ? 'refining' : this.partTextures ? 'visible' : 'ready';
    onPresented(layers,phase);
  }
  // A curved backdrop follows the lens, including the inspection cameras.
  alignSweep(camera,target) {
    const paper=this.stageGround;
    if (!paper?.userData.sweep) return;
    const span=this._displaySpan||this._stageExtent||140;
    const eye=new THREE.Vector3().subVectors(camera.position,target);
    // Below the carton the lens would see over the back wall. Tilt the
    // paper towards it, clearing the package by its projected depth.
    const tilt=Math.max(0,Math.atan2(-eye.y,Math.hypot(eye.x,eye.z)));
    paper.rotation.set(tilt,Math.atan2(eye.x,eye.z),0,'YXZ');
    paper.scale.setScalar(Math.max(.35,span/180));
    // A level orthographic lens also sends rays below the table. Keep the
    // bottom of the frame on the paper, without moving the box or camera.
    const y=camera.isOrthographicCamera?(camera.bottom-camera.top)/2/camera.zoom:0;
    const bottom=new THREE.Vector3(0,y,0).applyQuaternion(camera.quaternion).add(camera.position);
    const up=new THREE.Vector3(0,1,0).applyQuaternion(paper.quaternion);
    paper.position.copy(up).multiplyScalar(Math.min(bottom.dot(up),tilt ? -span*Math.sin(tilt) : 0));
  }
  // Apply motion only while drawing. Geometry, exports, framing and folding see the exact rest pose.
  renderFrame(time = null) {
    if (this.stageGround?.userData.sweep) this.alignSweep(this.camera,this.controls.target);
    if (time === null || !this.boxRoot) return this.renderer.render(this.scene, this.camera);
    const root = this.motionRoot;
    const pose = cardMotionPose(time), center = this._centerL?.clone() || new THREE.Vector3();
    this.boxRoot.localToWorld(center);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.rx, pose.ry, pose.rz));
    const position = center.clone().sub(center.clone().applyQuaternion(q));
    position.y += pose.y * (this._fitH || 0);
    root.matrix.compose(position, q, new THREE.Vector3(1, 1, 1)); root.matrixWorldNeedsUpdate = true;
    try { this.renderer.render(this.scene, this.camera); }
    finally { root.matrix.identity(); root.matrixWorldNeedsUpdate = true; root.updateMatrixWorld(true); }
  }
  // 拖灯：相机射线 ∩ 以盒心为心、半径=该灯 distance（平行光固定 400）的球面，取离当前灯位最近的交点换算 az/el；
  // studio 走 setLights 就地参数更新（同 id 同角色不重建灯），再经 onLightEdit 回传候选
  lightDragMove(e) {
    this.requestRender();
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
    const center = new THREE.Vector3(...(light.target || this.studio.helperCenter()));
    const radius = light.position ? new THREE.Vector3(...light.position).distanceTo(center) : light.type === 'point' ? (Number.isFinite(+light.distance) ? +light.distance : 350) : 400;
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
    const position = bestPt.toArray(), n = bestPt.sub(center).normalize();
    const az = Math.round(Math.atan2(n.z, n.x) * 1800 / Math.PI) / 10;
    const el = Math.round(Math.min(85, Math.max(5, Math.asin(Math.min(1, Math.max(-1, n.y))) * 180 / Math.PI)) * 10) / 10;
    const patch = light.position ? { position } : { azimuth: az, elevation: el };
    const next = list.map(l => l.id === d.id ? { ...l, ...patch } : l);
    this.studio.setLights(JSON.stringify(next)); this.studio.updateHelpers();
    if (this.props.onLightEdit) this.props.onLightEdit(d.id, patch);
    this._pauseSpin = Date.now() + 4000;
  }
  lightDragEnd() {
    const d = this._ltDrag; this._ltDrag = null;
    if (d && !d.moved && this.props.onLightSelect) this.props.onLightSelect(d.id); // 位移 <4px 视为点选
  }
  resize() {
    // A detached tab can briefly report 1 × 0. It has no usable aspect ratio.
    if (!this.props.photoFrame && this.el && (this.el.clientWidth<=1 || this.el.clientHeight<=1)) return;
    this.requestRender();
    const [w,h] = viewportSize(this);
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    const previous = this._viewportAspect;
    this._viewportAspect = aspect;
    const changed = previous !== undefined && aspect !== previous;
    if (changed && this.boxRoot && !this.props.reviewShot && !this._manualCamera && !this.props.photoFrame) {
      if (this._fitGoal || (assortmentOf(this.props.tpl)?.opening && this.num('fold',0)===100)) this.frame(false,true);
      else if (aspect < previous || this._naturalFrame) this.fitCurrentView(this._naturalFrame);
    }
    if (this.camera.isOrthographicCamera) {
      const halfH = Math.max(1, this._orthoHeight || 100) / 2;
      this.camera.left = -halfH * aspect; this.camera.right = halfH * aspect;
      this.camera.top = halfH; this.camera.bottom = -halfH;
    } else this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.schedulePartTextures();
  }
  syncOrthoFrustum() {
    if (!this.camera || !this.camera.isOrthographicCamera) return;
    const [w,h] = viewportSize(this), halfH = Math.max(1, this._orthoHeight || 100) / 2;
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
    this.resize();
    this.controls.update();
  }

  // 绕盒心水平转盒（钉桌面）：枢轴=盒心，位置随动补偿使盒心原地不漂；d 为增量弧度
  turnBox(d) {
    this.requestRender();
    if (!this.boxRoot || !d) return;
    this.boxRoot.updateWorldMatrix(true, false);
    const c = this._centerL ? this.boxRoot.localToWorld(this._centerL.clone()) : new this.T.Vector3();
    const p = this.boxRoot.position, dx = p.x - c.x, dz = p.z - c.z;
    const cos = Math.cos(d), sin = Math.sin(d);
    p.x = c.x + dx * cos + dz * sin; p.z = c.z - dx * sin + dz * cos; // 绕 Y 轴旋转矩阵 [cos,sin;-sin,cos]
    this.boxRoot.rotation.y += d;
    const simple = this.folder && !this.folder.hasEmb && !this._partTextureMode && !this._windowRims?.length && !this.siblings?.length;
    if (!simple && this.props.interactive && this.lightingBudget?.shadowSamples>1 && (this._tnDrag || this.props.spin!=='1')) this._turning=true;
    this.schedulePartTextures();
  }

  build(reliefPanels) {
    this.partTextures?.dispose();this.partTextures=null;
    const T = this.T;
    if (this.boxRoot) {
      disposeRopeAppearance(this.boxRoot);
      this.motionRoot.remove(this.boxRoot);
      this.boxRoot.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.userData.accessory === 'rope-preview') o.material?.dispose(); });
    }
    const L = this.num('l', 80), W = this.num('w', 40), H = this.num('h', 120);
    const t = Math.max(0.2, this.num('t', 0.45)); // 下限 0.2：art200(t=0.22) 薄纸在 3D 里保持真实厚度
    this._dims = { L, W, H, t };
    const sbb = (this.baked && this.baked.atlasSbb) || this.props.sbb || [0, 0, 100, 100];
    this.folder = new Folder(T, sbb, (this.baked || {}).innerUV);
    this.folder.reliefPanels=reliefPanels;
    this.folder.hasEmb = !!(this.baked?.hasSurfaceRelief || (this.props.embOn === '1' && (this.baked || this._lastBakeInput || {}).hasEmb !== false));
    this.folder._dims = this._dims;
    const {tpl, parameterValues, sourceGeometry}=this.props;
    this.pieces = makePieces(tpl || 'rte', L, W, H, t, this.num('glue', 14), parameterValues, sourceGeometry);
    this.boxRoot = this.folder.build(this.pieces, t, this.faceMat, this.coreMat);
    this._windowRims = windowRimsOf(this.pieces);
    this.studio?.setContactRegion(this._windowRims.length ? () => windowRegionsOf(this._windowRims) : null);
    applyRopeAppearance(this.boxRoot, this.props);
    this.foldSurfaceCoverage=foldSurfaceCoverageOf(this.folder,this.pieces);
    this.props.onFoldSurfaceReady?.(this.foldSurfaceCoverage);
    this.motionRoot.add(this.boxRoot);
    if (this.studio) {
      this.studio.setHelperTarget(0, H * 0.35, 0); // 灯位 helper 的指向/拖拽球心跟随盒高
      this.studio.setShadowBounds(L, W, H); // 按盒体尺寸收紧阴影相机，保持接触处解析度
    }
  }

  // 装配 0% 是未裱纸的灰板。审稿展开单独显示实际纸件，复用原图集、工艺通道和点选坐标。
  clearReviewPaper(){
    if(!this.reviewPaper)return;
    const {root,assembly}=this.reviewPaper;
    root.removeFromParent();
    for(const mesh of root.children)mesh.geometry.dispose();
    assembly.visible=true;
    this.reviewPaper=null;
  }
  showReviewSheets(){
    const T=this.T,root=new T.Group(),[sx,sy,ex,ey]=this.folder.sbb;
    for(const part of this.props.sourceGeometry.rigidProduction.parts){
      if(part.kind==='insert')continue;
      const {x,y,w,h,outline}=part;
      const geo=outline?new T.ShapeGeometry(new T.Shape(outline.map(([u,v])=>new T.Vector2(u-w/2,h/2-v)))):new T.PlaneGeometry(w,h);
      const {uv,position}=geo.attributes;
      for(let i=0;i<uv.count;i++){
        const px=x+w/2+position.getX(i),py=y+h/2-position.getY(i);
        uv.setXY(i,(px-sx)/(ex-sx),1-(py-sy)/(ey-sy));
      }
      const mesh=new T.Mesh(geo,this.faceMat);
      mesh.rotation.x=-Math.PI/2;
      mesh.position.set(x+w/2,.5,y+h/2);
      mesh.userData.sourcePanelId=part.id;
      root.add(mesh);
    }
    const center=new T.Box3().setFromObject(root).getCenter(new T.Vector3());
    root.position.set(-center.x,0,-center.z);
    this.motionRoot.add(root);
    this.boxRoot.visible=false;
    this.reviewPaper={root,assembly:this.boxRoot};
  }
  attachPartTextures(){
    const mode=this._partTextureMode,input=this._lastBakeInput;
    this.partTextures?.dispose();this.partTextures=null;
    this.clearReviewPaper();
    if(!this.boxRoot||!this.folder)return;
    if(showReviewPaper(this.props))this.showReviewSheets();
    if(!mode||!input)return;
    // 服务器预览不下发构件，由 DTO 携带同源 samplingPanels。
    const extra=this.pieces.flatMap(pc=>pc.samplingPanels||[]);
    const samplingPanels=mode.fiberCarton?[...input.panels,...extra]:input.panels;
    this.partTextures=new PartTextures({previewBake:this._previewBake,root:this.reviewPaper?.root||this.boxRoot,input,samplingPanels,globalBounds:this.folder.sbb,globalInner:this.folder.innerUV,faceMaterial:this.faceMat,maxEdge:this.renderer.capabilities.maxTextureSize,minimumPixelsPerMm:mode.minimumPixelsPerMm,
      onChange:()=>{if(!this._disposed){this.applyFlags();this.renderer.domElement.dataset.previewTextures=JSON.stringify(this.partTextures?.stats());}},onError:e=>this.props.onPreviewError?.(e)});
    this.schedulePartTextures();
  }

  // 图集烘焙：图层/工艺/基材变化时重烘（防抖由 update 控制）
  canUpdateInk(p) {
    return p.interactive && p.surfaceKey && p.surfaceKey === this._surfaceKey && this.baked?.ink
      && !p.layers.some(l => l.kind === 'layout') && !this.partTextures?.running
      && !this.partTextures?.resources().some(e => !e.baked.ink || e.baked.directionalSampling);
  }
  updateInk(layers) {
    const input=this._lastBakeInput={...this._lastBakeInput,layers};
    this.baked=repaintInk(this.baked,input);
    this._tex.map.needsUpdate=true;
    this.partTextures?.updateInk(input);
    this.requestRender(true);
  }
  rebake(rebuild = false) {
    this.partTextures?.dispose();this.partTextures=null;
    this.requestRender();
    const p = this.props;
    if (!p.layers || !p.sbb) return;
    const input = {
      materialParameters: p.materialParameters, materialSources: p.materialSources, materialFx: p.materialFx, layers: p.layers, panels: p.panels, sbb: p.sbb, bleed: +p.bleed || 0, paperId: p.paper || 'coated-white', filmId: p.film || 'none',
      grainStrength: this.num('grainStrength', 0.45), grainScale: this.num('grainScale', 8),
      filmClearcoat: this.num('filmClearcoat', NaN), filmClearcoatRoughness: this.num('filmClearcoatRoughness', NaN),
      uvClearcoat: this.num('uvClearcoat', 1), uvRoughness: this.num('uvRoughness', 0.05), foilRoughness: this.num('foilRoughness', 0.22),
      iridescence: this.num('iridescence', 0), holoStrength: p.holoStrength, foilColor: p.foilColor || '#ffdb91', silverColor: p.silverColor || '#faf7f2', holoColor: p.holoColor || '#edf1f6', holoRainbow: this.num('holoRainbow', 0),
      paperTint: p.paperTint || '',
      foilOn: p.foilOn === '1', suvOn: p.suvOn === '1', glossOn: p.glossOn === '1', embOn: p.embOn === '1', holoOn: p.holoOn === '1',
      glossRoughness: this.num('glossRoughness', 0.08),
      embDepth: this.num('embDepth', 0.3), embSharpness: this.num('embSharpness', 0.85), embDir: p.embDir || 'up', embBoost: p.embBoost === '1'
    };
    this._lastBakeInput = input;
    const fiberPanels=p.materialParameters?.paperOptics3d==='fiber'&&(p.tpl?.startsWith('paper-bag-')||(p.tpl==='rigid-lid-base'&&!p.sourceGeometry?.rigidProduction));
    const fiberCarton=fiberTuckCarton(p),perPart=!!p.sourceGeometry?.rigidProduction||fiberPanels||fiberCarton;
    // Opt-in fibre surfaces retain the old full-sheet sampling floor.
    const minimumPixelsPerMm=fiberPanels||fiberCarton?Math.min(8,4096/(Math.max(input.sbb[2]-input.sbb[0],input.sbb[3]-input.sbb[1])+2*Math.max(2,input.bleed))):0;
    // 管式彩盒保留完整全局图集；未命中、预算淘汰或来源未绑定时不降低原采样。
    const sheet = perPart&&!fiberCarton?{...input,maxTextureEdge:fiberPanels?2048:1024}:input;
    const mode=perPart?{fiberCarton,minimumPixelsPerMm}:null;
    this._bakeController?.abort();
    this._previewBake=null;
    this._pendingSheet=null;
    this._draftSheet=false;
    if(!p.interactive || p.materialParameters?.paperOptics3d!=='fiber' || typeof Worker==='undefined'){
      this.installSheet(bakeAtlas(sheet),rebuild,mode);
      return;
    }
    const controller=this._bakeController=new AbortController();
    this._previewBake=previewBaker(controller.signal);
    this._draftSheet=true;
    this.installSheet(draftAtlas(sheet),rebuild,null);
    this._pendingSheet=this._previewBake(sheet).then(async baked=>{
      if(controller.signal.aborted)return;
      const textures=makeAtlasTextures(baked);
      // Upload large channels separately, keeping the draft visible until all are ready.
      for(const key of ['map','normal','normalCoat','metal','rough','cc','ccR','sheen']){
        await new Promise(requestAnimationFrame);
        if(controller.signal.aborted){disposeTextures(textures);return;}
        if(textures[key])this.renderer.initTexture(textures[key]);
      }
      this._draftSheet=false;
      this.installSheet(baked,false,mode,textures);
    });
    this._pendingSheet.catch(error=>{
      if(!controller.signal.aborted)this.props.onPreviewError?.(error);
    });
  }

  installSheet(baked,rebuild,mode,textures=makeAtlasTextures(baked)) {
    const p=this.props;
    this._partTextureMode=mode;
    this._surfaceKey = p.surfaceKey;
    this.baked = baked;
    const old = this._tex;
    this._tex = textures;
    disposeTextures(old);
    // 压纹有无变化 → 可能需要重建高细分网格
    const needEmb = baked.hasSurfaceRelief || (p.embOn === '1' && baked.hasEmb);
    const reliefPanels=needEmb && p.sourceGeometry?.trayFit && baked.relief
      ? reliefPanelIds(p.panels,baked,p.t) : undefined;
    const reliefMoved=reliefPanels?.join()!==this.folder?.reliefPanels?.join();
    const atlasChanged = !this.folder || baked.atlasSbb.some((v, i) => Math.abs(v - this.folder.sbb[i]) > 1e-7);
    if (rebuild || atlasChanged || reliefMoved || (this.folder && !!this.folder.hasEmb !== !!needEmb)) {
      // 改动工艺也可能重建细分网格，盒型未变时保留转盒角度与平移。
      const previous=!rebuild && this.boxRoot;
      this.build(reliefPanels);
        if (previous) {
          this.boxRoot.rotation.copy(previous.rotation);
          this.boxRoot.position.copy(previous.position);
        }
        this.applyFold();
    }
    this.attachPartTextures();
    this.applyFlags();
    this.schedulePartTextures();
  }
  schedulePartTextures() {
    for(const item of this.siblings||[])item.schedulePartTextures();
    if(!this.partTextures||this._disposed)return;
    // A drag often revisits the same faces. Keep the current set, then sample
    // the final view once. Continuous automatic rotation still updates in flight.
    if(this._dt && this.props.spin==='1')return;
    clearTimeout(this._dt);
    if(this._detailFrame)cancelAnimationFrame(this._detailFrame);
    this._dt=setTimeout(()=>{
      this._detailFrame=requestAnimationFrame(()=>{
        this._dt=null;this._detailFrame=null;
        this.partTextures?.updateView(this.host?.camera||this.camera,this.renderer);
      });
    },this.props.spin==='1'?400:120);
  }
  endTurn(){
    if(!this._turning)return;
    this._turning=false;
    this.requestRender();
  }
  applyFlags(additional=[]) {
    this.requestRender();
    if (!this._tex) return;
    const appearance={
      materialSources: this.props.materialSources, paperId: this.props.paper || 'coated-white', filmId: this.props.film || 'none',
      roughness: this.num('surfaceRoughness', 0.48), filmRoughnessFactor: this.num('filmRoughnessFactor', 1), filmSheen: this.num('filmSheen', 0),
      foilMetalness: this.num('foilMetalness', 1), iridescence: this.num('iridescence', 0), holoStrength: this.props.holoStrength, holoSpan: this.num('holoSpan', 0.5), embNormalStrength: this.num('embNormalStrength', 1), embDisplacementStrength: this.num('embDisplacementStrength', 1)
    };
    const windowLight=(!this.props.check||this.props.check==='art') && this.folder?.windowLight;
    if(this.coreMat)applyCoreMaterial(this.coreMat,appearance.paperId,appearance.materialSources,windowLight,!!this.props.sourceGeometry?.rigidProduction?.fit?.kind);
    const resources=[{material:this.faceMat,tex:this._tex,baked:this.baked},...(this.partTextures?.resources()||[]),...additional];
    const contactShadow=this._windowRims?.length&&this.studio?.contactUniforms||null;
    const areaLights=this.studio?.areaLightCount?.()||0, requestedShadows=this.studio?.requestedShadowSamples?.()??this.studio?.shadowSampleCount??1;
    let shadowSamples=requestedShadows;
    for(const {material,tex,baked} of resources){applyFaceMaterial(material,appearance,tex,{
      areaLights, contactShadow, windowLight, hasSurfaceRelief: baked?.hasSurfaceRelief, heightfield: !!baked?.relief, localMaterials: baked?.localMaterials, check: this.props.check || 'art',
      embOn: this.props.embOn === '1', hasEmb: baked?.hasEmb,
      embDepth: this.num('embDepth', 0.3), embBoost: this.props.embBoost === '1', embDir: this.props.embDir || 'up'
    });
    const budget=materialSamplerBudget(material,{maxTextures:this.renderer.capabilities.maxTextures,shadowSamples:requestedShadows,environment:!!this.scene.environment,areaLights,contactShadow:!!contactShadow});
    if(!budget.supported)throw Error(budget.warning);
    material.userData.samplerBudget=budget;shadowSamples=Math.min(shadowSamples,budget.shadowSamples);
    if(material===this.faceMat)this.samplerBudget=budget;
    }
    const owner=this.host||this;
    this.modelShadowBudget=shadowSamples;
    if (owner.siblings) {
      shadowSamples=Math.min(owner.modelShadowBudget,...owner.siblings.map(model=>model.modelShadowBudget??shadowSamples));
      owner.lightingBudget.shadowSamples=shadowSamples;
    }
    this.studio?.setShadowSampleBudget(shadowSamples);
    this.lightingBudget={areaLights,requestedShadowSamples:requestedShadows,shadowSamples,materials:resources.map(r=>({budget:r.material.userData.samplerBudget,zeroClearcoatOmitted:r.material.userData.zeroClearcoatOmitted}))};
  }
  updateFilm() {
    const controls={
      filmClearcoat: this.num('filmClearcoat', NaN), filmClearcoatRoughness: this.num('filmClearcoatRoughness', NaN),
      uvClearcoat: this.num('uvClearcoat', 1), uvRoughness: this.num('uvRoughness', 0.05)
    };
    this.partTextures?.updateFilm(this.props.film||'none',controls);
    if (this.baked?.localMaterials || !this.baked || !this._tex) return;
    paintFilmChannels(this.baked, this.props.film || 'none', controls);
    this._tex.cc.needsUpdate = true; this._tex.ccR.needsUpdate = true;
  }
  applyToneMapping() {
    if (!this.renderer) return;
    this.renderer.toneMapping = { agx: THREE.AgXToneMapping, neutral: THREE.NeutralToneMapping, linear: THREE.LinearToneMapping }[this.props.toneMapping] || THREE.ACESFilmicToneMapping;
    if (this.faceMat) this.faceMat.needsUpdate = true;
    for (const entry of this.partTextures?.resources() || []) entry.material.needsUpdate = true;
    if (this.coreMat) this.coreMat.needsUpdate = true;
  }
  // 审稿的正背面以模型原始朝向为准。与临时画布一起保留编辑时的摆放和取景。
  enterReview() {
    const {boxRoot,camera,controls}=this;
    this._editorPose={
      rotation:boxRoot.rotation.clone(), position:boxRoot.position.clone(), tilt:this._displayRotationX,
      eye:camera.position.clone(), target:controls.target.clone(), zoom:camera.zoom,
      height:this._orthoHeight, mode:this._mode
    };
    if (this._mode) this.setMode('rotate');
    this._displayRotationX=null;
    boxRoot.rotation.set(0,0,0);
    boxRoot.position.set(0,0,0);
    this.applyFold();
  }
  // A temporary review choice never changes the saved assembly or its artwork.
  isolateTray(part) {
    let focus;
    for(const piece of this.pieces||[])if(piece.rigidProduction?.fit||piece.caseProduction){
      const id=piece.asm?'lid':'base';
      piece.pg.visible=!part||part===id;
      if(part===id)focus=piece.pg;
    }
    return focus;
  }
  exitReview() {
    this.isolateTray();
    const pose=this._editorPose;
    this._editorPose=null;
    stopCameraMotion(this);
    this.switchCamera(this.props.cameraType);
    if (!pose) return this.frame();
    if (pose.mode) this.setMode(pose.mode);
    this._displayRotationX=pose.tilt;
    this.boxRoot.rotation.copy(pose.rotation);
    this.boxRoot.position.copy(pose.position);
    this._orthoHeight=pose.height;
    this.camera.zoom=pose.zoom;
    this.camera.position.copy(pose.eye);
    this.controls.target.copy(pose.target);
    this.resize();
    this.controls.update();
  }
  // 计数盒的使用摆放只作用于展示根节点；刀版与各折叠轴不变。
  get lyingDown() { return !!this._displayRotationX; }
  setDisplayRotationX(angle) {
    this._displayRotationX = angle;
    if (!this.boxRoot) return;
    this.boxRoot.rotation.set(angle || 0, 0, 0); this.boxRoot.position.y = 0;
    this.applyFold(); this.frame();
  }
  applyFold() {
    this.requestRender();
    if (!this.folder) return;
    this.schedulePartTextures();
    this.folder._dims = this._dims;
    this.folder.applyFold(this.pieces, this.num('fold', 0), this.props.opening);
    const finish=this.pieces?.[0]?.moonFanFinishing;
    if(finish&&this._displayRotationX==null&&this.boxRoot)this.boxRoot.position.y=finish.enabled&&this.num('fold',0)>=99.9?finish.coverMm:0;
    if((this.stageGround || this.props.tpl==='rigid-lid-base'||this.props.sourceGeometry?.rigidProduction?.fit) && this._displayRotationX==null && this.boxRoot)groundVisibleObject(this.T,this.boxRoot);
    if (this._displayRotationX != null && this.boxRoot) {
      this.boxRoot.rotation.set(this._displayRotationX, 0, 0); this.boxRoot.position.y = 0;
      this.boxRoot.updateWorldMatrix(true, true);
      const bounds = new this.T.Box3().setFromObject(this.boxRoot);
      this.boxRoot.position.y = .5 - bounds.min.y;
      this.boxRoot.updateWorldMatrix(true, true);
    }
  }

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
    const requestedSamples = this.num('shadowSamples', 5);
    const shadowSamples = [1, 2, 3, 4, 5, 7].includes(requestedSamples) ? requestedSamples : 5; // 实际材质组装后按 GPU sampler 预算调整；保留调用方指定的单样本检查模式。
    this.studio = setupStudio(this.renderer, this.scene, shadowSamples);
    this.setEnvironment(this.props.environment || 'studio_small_08');
    this.studio.setLights(this.props.lightsSpec);
    this.studio.setHelpersVisible(this.props.lightEdit === '1');
    this.studio.setHelperSelected(this.props.selLight || null);
    this.studio.updateHelpers();
    this.applyStudioControls();
    this.applyFlags();
  }

  setEnvironment(id) {
    this.requestRender();
    this._environmentReady = false;
    const pending = this._environment = this.studio.setEnvironment(id);
    Promise.resolve(pending).then(() => {
      if (this._disposed || pending !== this._environment) return;
      this._environmentReady = true;
      this.requestRender();
    }, error => { if (!this._disposed) this.props.onPreviewError?.(error); });
  }

  // 地面场景切换：none 时只有 lighting.js 的透明阴影承接网
  setStage(id) {
    this.requestRender();
    if (this.stageGround) {
      this.scene.remove(this.stageGround);
      if (this.stageGround.userData.dispose) this.stageGround.userData.dispose();
      this.stageGround = null;
    }
    const g = makeStageGround(id || 'none', this.renderer, () => this.requestRender(), this.props?.backgroundColor);
    if (g) {
      this.stageGround = g; this.scene.add(g);
      if(this.boxRoot && this._displayRotationX==null)groundVisibleObject(this.T,this.boxRoot);
    }
  }

  setMode(m) {
    this._mode = m;
    const T = this.T;
    this.controls.mouseButtons.LEFT = m === 'rotate' ? T.MOUSE.ROTATE : m === 'pan' ? T.MOUSE.PAN : -1;
    this.renderer.domElement.style.cursor = m === 'move' || m === 'turn' ? 'grab' : m === 'pan' ? 'all-scroll' : 'default';
    Object.entries(this._modeBtns).forEach(pair => {
      const on = pair[0] === m;
      pair[1].setAttribute('aria-pressed', String(on));
    });
  }
  // spin 开启时 boxRoot.rotation.y 被持续驱动，回正按钮禁用
  syncTurnReset() {
    if (!this._turnResetBtn) return;
    const off = this.props.spin === '1';
    this._turnResetBtn.disabled = off;
    this._turnResetBtn.style.opacity = off ? '0.4' : '1';
    this._turnResetBtn.style.cursor = off ? 'default' : 'pointer';
  }
  // Keep the established composition while it fits. A narrow viewport may
  // require a longer lens-to-subject distance, including for flat dielines.
  containFrame(bounds, position, target, span) {
    if (!this.el && !this.props.photoFrame) return span;
    const [w,h] = viewportSize(this);
    const view = viewAngles({camera:{position},controls:{target}});
    const fit = projectedFrame(bounds,w/h,this.camera.fov,{...view,fill:.84});
    const distance = position.distanceTo(target);
    this._naturalFrame = null;
    if (span != null ? span < fit.span : distance < fit.distance) {
      // A temporary narrow fit must be reversible when the panel widens.
      this._naturalFrame = {
        eye:position.clone(), target:target.clone(),
        height:span ?? 2*distance*Math.tan(THREE.MathUtils.degToRad(this.camera.fov)/2)
      };
      target.copy(fit.target);
      position.copy(target).addScaledVector(fit.eye,Math.max(fit.distance,distance));
      if (span != null) span=fit.span;
    }
    this.extendCameraRange(position.distanceTo(target),bounds);
    return span;
  }
  extendCameraRange(distance,bounds) {
    this.controls.maxDistance = Math.max(5000,distance*1.01);
    const far = Math.max(9000,distance+bounds.getSize(new THREE.Vector3()).length()+200);
    if (this.camera.far !== far) {
      this.camera.far = far;
      this.camera.updateProjectionMatrix();
    }
  }
  fitCurrentView(natural) {
    if (!this.boxRoot) return;
    if (natural) {
      this.camera.position.copy(natural.eye);
      this.controls.target.copy(natural.target);
      if (this.camera.isOrthographicCamera) {
        this._orthoHeight = natural.height;
        this.camera.zoom = 1;
        this.syncOrthoFrustum();
      }
    }
    const bounds = new THREE.Box3().setFromObject(this.boxRoot);
    const span = this.camera.isOrthographicCamera ? this._orthoHeight/this.camera.zoom : null;
    const safe = this.containFrame(bounds,this.camera.position,this.controls.target,span);
    if (span != null && span !== safe) {
      this._orthoHeight = safe;
      this.camera.zoom = 1;
      this.syncOrthoFrustum();
    }
    this.controls.update();
  }
  setView(v) {
    this._manualCamera = false;
    this._fitGoal = null;
    const rr = this._fitR || 300, hh = this._fitH || 60, t2 = this.controls.target;
    const iso = rr * 1.2 / Math.sqrt(3);
    const p = { front: [0, hh * 0.1, rr], side: [rr, hh * 0.1, 0], top: [0, rr, 0.01], iso: [iso, iso, iso] }[v];
    if (!p) return;
    this.camera.position.set(t2.x + p[0], t2.y + p[1], t2.z + p[2]);
    if (assortmentOf(this.props.tpl)?.opening && this.num('fold',0)===100) this.frame(false,true);
    else this.fitCurrentView();
  }
  frame(smooth = false, keepView = false) {
    if(!this.boxRoot)return;
    this._manualCamera = false;
    if (this.props.reviewShot) {
      const views=reviewViewsOf(this.props);
      const {view,part}=this.props.reviewShot;
      const focus=this.isolateTray(view==='内侧'?part:null);
      const sleeve=part==='lid'&&this.props.sourceGeometry?.rigidProduction?.fit?.kind==='sleeve';
      return setProductView(this,focus?{...views.内侧,elevation:sleeve?9:64,azimuth:sleeve?12:20}:views[view]||views.成盒,focus);
    }
    this._naturalFrame = null;
    this.requestRender();
    const T = this.T;
    const bb = new T.Box3().setFromObject(this.boxRoot);
    const c = bb.getCenter(new T.Vector3()), sz = bb.getSize(new T.Vector3());
    this.boxRoot.updateWorldMatrix(true, true);
    this._centerL = this.boxRoot.worldToLocal(c.clone()); // 盒心（局部坐标）——转盒/spin 的旋转枢轴，折叠或换型后随 frame 刷新
    const boxX = this.boxRoot.position.x - c.x, boxZ = this.boxRoot.position.z - c.z;
    const rr = Math.max(sz.x, sz.z, sz.y * 2, 60);
    const tubeHero = this.props.tpl === 'cyl' || this.props.tpl === 'hex';
    const wrapProof=!!this.props.sourceGeometry?.rigidProduction?.fit;
    const pair = wrapProof || !!assortmentOf(this.props.tpl)?.opening;
    const topHero = pair || this.props.tpl === 'mailer' || this.props.tpl === 'fefco-0427' || this.props.tpl === 'fefco-0409' || this.props.tpl === 'corrugated-retail-display' || this.props.tpl === 'pillow' || this.props.tpl.startsWith('rigid-');
    const lowTopHero = topHero && sz.y <= Math.max(sz.x, sz.z) * 0.65;
    const FIT = 2; // 取景放宽一倍：盒子约占画面半高（占满全屏太大，2026-08 验收反馈）
    const fitR = rr * (lowTopHero ? 1.85 : 1.1) * FIT;
    this._fitR = fitR; this._fitH = sz.y; this._stageExtent=Math.max(sz.x,sz.y,sz.z);
    const camera = this.props.tpl === 'custom-moon-fan'
      ? new T.Vector3(rr * 1.05 * FIT, rr * 1.25 * FIT, rr * .95 * FIT)
      : lowTopHero
      ? new T.Vector3(fitR * 0.9, fitR * 0.54, fitR * 0.9)
      : new T.Vector3(rr * 0.95 * FIT * (tubeHero ? -1 : 1), rr * (topHero ? 1.05 : 0.7) * FIT, rr * 0.95 * FIT * (tubeHero ? -1 : 1));
    const target = new T.Vector3(0, Math.max(sz.y * (lowTopHero ? 0.3 : 0.4), lowTopHero ? 10 : 15), 0);
    let orthoHeight = this.camera.isOrthographicCamera
      ? Math.max(60, 2 * camera.distanceTo(target) * Math.tan(T.MathUtils.degToRad(clamp(this.num('fov', 35), 16, 46)) / 2))
      : null;
    // 双件盒横移会改变长宽比。保留手动视向，按当前投影重新留白。
    if (pair && this.num('fold',0)===100) {
      const [w,h]=viewportSize(this);
      const view=keepView?viewAngles(this):wrapProof?{azimuth:28,elevation:36}:{azimuth:-19,elevation:48};
      const {eye,span,distance}=projectedFrame(bb,w/h,this.camera.fov,{...view,fill:.68});
      target.y=c.y;
      camera.copy(target).addScaledVector(eye,distance);
      if(this.camera.isOrthographicCamera)orthoHeight=span;
      this.extendCameraRange(distance,bb);
    } else if (!this.props.photoFrame) {
      // The goal recenters the model on the stage, so the same translation
      // must be applied to its world bounds before projecting the corners.
      bb.translate(new T.Vector3(-c.x,0,-c.z));
      orthoHeight=this.containFrame(bb,camera,target,orthoHeight);
    }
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
  async arrangeCartons(others,gapMm) {
    const group=new THREE.Group(),roots=[this.boxRoot];
    this.siblings=[];
    await Promise.all(others.map(p=>loadLayerFonts(p.layers)));
    for (const props of others) {
      if(this._disposed)return;
      const model=new BoxEngine(this.el,{...props,interactive:false},this);
      this.siblings.push(model);
      model.rebake(true);
      roots.push(model.boxRoot);
      await new Promise(requestAnimationFrame);
    }
    if(this._disposed)return;
    this.motionRoot.add(group);
    const bounds=roots.map(root=>new THREE.Box3().setFromObject(root,true));
    const widths=bounds.map(b=>b.max.x-b.min.x);
    let x=-(widths.reduce((a,b)=>a+b,0)+gapMm*(roots.length-1))/2;
    roots.forEach((root,i)=>{
      const {min,max}=bounds[i];
      group.add(root);
      root.position.x+=x-min.x;
      root.position.y-=min.y;
      root.position.z-=(min.z+max.z)/2;
      x+=widths[i]+gapMm;
    });
    this.boxRoot=group;
    this._windowRims.push(...this.siblings.flatMap(m=>m._windowRims));
    this.studio.setContactRegion(this._windowRims.length ? ()=>windowRegionsOf(this._windowRims) : null);
    const size=new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
    this._displaySpan=Math.max(size.x,size.y,size.z);
    this._centerL=new THREE.Vector3(0,size.y/2,0);
    this.studio.setShadowBounds(size.x,size.z,size.y);
    this.studio.setHelperTarget(0,size.y*.35,0);
    this.applyFlags();
  }
  async settleTextures(camera=this.camera) {
    for(const model of [this,...this.siblings||[]]){
      await model._pendingSheet;
      clearTimeout(model._dt);model._dt=null;
      if(model._detailFrame)cancelAnimationFrame(model._detailFrame);
      model.endTurn();
      if(model.lightingBudget?.shadowSamples)model.studio.setShadowSampleBudget(model.lightingBudget.shadowSamples);
      await model.partTextures?.updateView(camera,this.renderer);
    }
  }
  dispose() {
    this._disposed = true;
    if (this._contextLost) this.renderer.domElement.removeEventListener('webglcontextlost',this._contextLost);
    if (!this.host && this.renderer) releaseLightingTables(this.renderer, this.scene);
    for(const item of this.siblings||[])item.dispose();
    this._bakeController?.abort();
    this._unsubscribeLanguage?.();
    this._toolbars?.forEach(element => element.remove());
    this.stopRendering();
    this._lightEvents?.abort();
    if (this._ro) this._ro.disconnect();
    if (this._ltDown) this.el.removeEventListener('pointerdown', this._ltDown, true);
    if (this._ltUp) this.el.removeEventListener('pointerup', this._ltUp, true);
    this._ltDrag = null; this._ltClick = null;
    clearTimeout(this._bt); clearTimeout(this._poseTimer); clearTimeout(this._dt);
    if(this._detailFrame)cancelAnimationFrame(this._detailFrame);
    this.partTextures?.dispose();this.partTextures=null;
    this.clearReviewPaper();
    if(!this.host) {
      this.setStage('none');
      if (this.studio) { this.studio.dispose(); this.studio = null; }
    } else this.boxRoot?.removeFromParent();
    disposeTextures(this._tex);
    if (this.controls) this.controls.dispose();
    this.faceMat.dispose(); this.coreMat.dispose();
    disposeRopeAppearance(this.boxRoot);
    if (this.boxRoot) this.boxRoot.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.userData.accessory === 'rope-preview') o.material?.dispose(); });
    if (!this.host && this.renderer) { this.renderer.dispose(); this.renderer.forceContextLoss(); if (this.renderer.domElement.parentNode) this.renderer.domElement.parentNode.removeChild(this.renderer.domElement); }
  }
}
