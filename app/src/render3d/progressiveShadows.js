import * as T from 'three';

// Accumulate the antialiased preview after tone mapping. Decode display RGB
// before averaging, then encode once. Background and material settings stay intact.
export function shadowAccumulator(width,height) {
  const frame=new T.FramebufferTexture(width,height);
  const sum=new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,depthBuffer:false});
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const add=new T.ShaderMaterial({
    uniforms:{frame:{value:frame}},depthTest:false,depthWrite:false,
    transparent:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D frame;
      void main(){gl_FragColor=sRGBTransferEOTF(texelFetch(frame,ivec2(gl_FragCoord.xy),0));}`
  });
  const resolve=new T.MeshBasicMaterial({map:sum.texture,depthTest:false,depthWrite:false,toneMapped:false});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),add);
  quad.frustumCulled=false;scene.add(quad);
  return {
    width,height,
    draw(renderer,index) {
      renderer.copyFramebufferToTexture(frame);
      const clear=renderer.autoClear;
      try {
        renderer.setRenderTarget(sum);
        renderer.autoClear=false;
        if(!index)renderer.getContext().clearBufferfv(renderer.getContext().COLOR,0,[0,0,0,0]);
        quad.material=add;renderer.render(scene,camera);
      } finally {
        renderer.autoClear=clear;
        renderer.setRenderTarget(null);
      }
      quad.material=resolve;resolve.color.setScalar(1/(index+1));
      renderer.render(scene,camera);
    },
    dispose(){frame.dispose();sum.dispose();add.dispose();resolve.dispose();quad.geometry.dispose();}
  };
}
