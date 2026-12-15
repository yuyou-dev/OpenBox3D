import {LOCAL_BLENDER} from '../config/runtime.js';
import {Box3,Vector3} from 'three';
import {generateBoxGLB} from './gltfExport.js';

// Positions and the projected fiducials are still in design millimetres.
// The model receives one 0.001 conversion at the GLB root.
export function studioShot(engine, camera=engine.camera) {
  const {studio,scene,boxRoot,renderer,props,stageGround}=engine;
  camera.updateMatrixWorld();
  const ortho=camera.isOrthographicCamera;
  const aspect=ortho?(camera.right-camera.left)/(camera.top-camera.bottom):camera.aspect;
  const box=new Box3().setFromObject(boxRoot,true),points=[];
  for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
    const p=new Vector3(x,y,z).project(camera);
    if(p.z<1)points.push([x,y,z,p.x,p.y]);
  }
  return {
    version:1,...studio.shotLighting(),stage:!!stageGround,points,
    camera:{world:camera.matrixWorld.toArray(),aspect,...(ortho?
      {height:(camera.top-camera.bottom)/camera.zoom}:{fov:camera.getEffectiveFOV()})},
    environment:props.environment,rotation:scene.environmentRotation.y,intensity:scene.environmentIntensity,
    toneMapping:props.toneMapping,exposure:renderer.toneMappingExposure,background:props.backgroundColor,transparent:!stageGround && props.backgroundShown!=='1'
  };
}

export async function photograph(engine,signal) {
  if(!engine?.ready || engine._bt || engine._fitGoal || engine.props.spin==='1' || engine.props.naturalMotion)
    throw Error('请先停下旋转或晃动，等待画面稳定后再拍摄。');
  if(engine.props.check && engine.props.check!=='art')throw Error('请切回成品视图再拍摄。');
  const key=engine.props.bakeKey;
  await engine.studio.environmentReady;
  await engine.settleTextures();
  signal.throwIfAborted();
  if(engine._disposed || engine._bt || engine.props.bakeKey!==key)throw Error('图稿已变化，请重新拍摄。');
  if(!engine.progressive)engine.renderFrame();
  return renderStudioFrame(engine,engine.camera,signal);
}

// The inspection renderer already settled its own camera and may have a
// temporary high-density panel atlas. Do not refit or resample that frame.
export async function renderStudioFrame(engine,camera,signal) {
  if (!LOCAL_BLENDER) throw Error('请下载工程文件并在本机工作台中调用 Blender。');
  const shot=studioShot(engine,camera);
  const background=engine.scene.background;
  const plate=background.isColor?background.getStyle():background.image;
  const {buffer}=await generateBoxGLB(engine,{meters:true,shot});
  if(buffer.byteLength>100*1024*1024)throw Error('摄影模型超过 100 MB。请减少同框数量或贴图尺寸。');
  const res=await fetch('/api/blender/render',{method:'POST',headers:{'Content-Type':'application/octet-stream'},signal,body:buffer});
  if(!res.ok)throw Error((await res.json()).error||'本机渲染失败');
  const error=res.headers.get('X-Box3D-Projection-Error');
  if(error===null)throw Error('本机 Blender 没有返回镜头核对结果。');
  let image=await res.blob();
  if(shot.transparent){
    // Cycles supplies the product and its shadow catcher. Keep the exact
    // unlit flat colour or gradient used in the viewport behind the alpha.
    const photo=await createImageBitmap(image);
    const c=document.createElement('canvas');
    c.width=photo.width;c.height=photo.height;
    const g=c.getContext('2d');
    if(typeof plate==='string'){g.fillStyle=plate;g.fillRect(0,0,c.width,c.height);}
    else g.drawImage(plate,0,0,c.width,c.height);
    g.drawImage(photo,0,0);photo.close();
    image=await new Promise(resolve=>c.toBlob(resolve));
  }
  return {image,projectionError:+error};
}
