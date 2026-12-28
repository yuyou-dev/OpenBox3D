import {hasWrapTabs} from '../dieline/rigidWrapDesign.js';
import {viewportSize} from './photoFrame.js';
import {Box3,Vector3,MathUtils} from 'three';

export const productViews={
  shelf:{azimuth:0,elevation:0,ortho:true},
  angle:{azimuth:24,elevation:16},
  hero:{azimuth:17,elevation:13},
  back:{azimuth:180,elevation:3,ortho:true},
  overhead:{azimuth:0,elevation:75,ortho:true}
};

// Frame the projected corners instead of using a bounding sphere. The same
// margin works for an upright perfume carton, a low tray or a row of cartons.
export function projectedFrame(bounds,aspect,fov,{azimuth,elevation,fill=.78}) {
  const target=bounds.getCenter(new Vector3());
  const az=MathUtils.degToRad(azimuth),el=MathUtils.degToRad(elevation);
  const eye=new Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el));
  const right=new Vector3(Math.cos(az),0,-Math.sin(az)),up=new Vector3().crossVectors(eye,right);
  const tan=Math.tan(MathUtils.degToRad((fov||32)/2));
  let span=0,distance=0;
  for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
    const p=new Vector3(x,y,z).sub(target);
    const h=Math.max(Math.abs(p.dot(right))/aspect,Math.abs(p.dot(up)))/fill;
    span=Math.max(span,h*2);
    distance=Math.max(distance,p.dot(eye)+h/tan);
  }
  return {target,eye,span,distance};
}

export function fitProductCamera(root,camera,aspect,view) {
  root.updateWorldMatrix(true,true);
  const {target,eye,span,distance}=projectedFrame(new Box3().setFromObject(root,true),aspect,camera.fov,view);
  camera.zoom=1;
  if(camera.isOrthographicCamera){
    Object.assign(camera,{left:-span*aspect/2,right:span*aspect/2,top:span/2,bottom:-span/2});
  } else camera.aspect=aspect;
  camera.position.copy(target).addScaledVector(eye,distance);
  camera.lookAt(target);
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  return {target,span,distance};
}
export function viewAngles({camera,controls}) {
  const eye=camera.position.clone().sub(controls.target).normalize();
  return {azimuth:MathUtils.radToDeg(Math.atan2(eye.x,eye.z)),elevation:MathUtils.radToDeg(Math.asin(eye.y))};
}

// A shortcut during an orbit must not inherit the last drag's easing.
export function stopCameraMotion(engine) {
  const {controls}=engine;
  const damping=controls.enableDamping;
  controls.enableDamping=false;controls.update();controls.enableDamping=damping;
  engine._fitGoal=null;
}

export function setProductView(engine,view,root=engine.reviewPaper?.root||engine.boxRoot) {
  const shot=view==='fit'?{...viewAngles(engine),ortho:engine.camera.isOrthographicCamera}:typeof view==='string'?productViews[view]:view;
  stopCameraMotion(engine);
  engine.switchCamera(shot.ortho?'orthographic':'perspective');
  const [w,h]=viewportSize(engine);
  const {target,span}=fitProductCamera(root,engine.camera,w/h,shot);
  engine._orthoHeight=span;
  engine.controls.target.copy(target);
  engine.controls.update();
  engine.requestRender();
}

export const reviewViews = {
  成盒:{azimuth:22,elevation:13,fill:.81},
  正面:{azimuth:0,elevation:0,fill:.84,ortho:true},
  侧面:{azimuth:90,elevation:0,fill:.84,ortho:true},
  背面:{azimuth:180,elevation:0,fill:.84,ortho:true},
  近景:{azimuth:8,elevation:4,fill:1.32},
  展开:{azimuth:0,elevation:89.99,fill:.83,ortho:true}
};

const rigidReviewViews = {
  成盒:reviewViews.成盒, 正面:reviewViews.正面,
  左侧:{...reviewViews.侧面,azimuth:-90}, 右侧:reviewViews.侧面, 背面:reviewViews.背面,
  顶面:reviewViews.展开, 底面:{...reviewViews.展开,elevation:-89.99},
  内侧:{...reviewViews.展开,elevation:78}, 近景:reviewViews.近景, 展开:reviewViews.展开
};
export const reviewViewsOf = s => hasWrapTabs(s) ? rigidReviewViews : reviewViews;
