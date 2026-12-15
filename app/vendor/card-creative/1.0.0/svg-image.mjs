// Inline SVG image transport works without blob: permission in MCP App sandboxes.
export const svgImageURL=svg=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);

// Embedded hosts can leave decode() pending for SVGs that have already loaded.
// A load event is sufficient to draw these local images to canvas.
export function loadSvgImage(svg,{timeoutMs=15000}={}) {
  return new Promise((resolve,reject)=>{
    const image=new Image();
    const finish=error=>{
      clearTimeout(timer);image.onload=image.onerror=null;
      if(error)reject(error);else resolve(image);
    };
    const timer=setTimeout(()=>finish(new Error('SVG 贴图加载超时，请重试材质加载')),timeoutMs);
    image.onload=()=>finish();
    image.onerror=()=>finish(new Error('SVG 贴图加载失败'));
    image.src=svgImageURL(svg);
  });
}
