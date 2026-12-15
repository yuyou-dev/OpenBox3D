// Embedded hosts can report loaded fonts while fonts.ready remains pending.
export function waitForFonts(fonts,{timeoutMs=15000}={}) {
  if(fonts.status==='loaded')return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const finish=error=>{
      clearInterval(poll);clearTimeout(timeout);
      fonts.removeEventListener('loadingdone',check);
      fonts.removeEventListener('loadingerror',check);
      if(error)reject(error);else resolve();
    };
    const check=()=>{if(fonts.status==='loaded')finish();};
    const poll=setInterval(check,50);
    const timeout=setTimeout(()=>finish(fonts.status==='loaded'?null:new Error('字体准备超时，请重试材质加载')),timeoutMs);
    fonts.addEventListener('loadingdone',check);
    fonts.addEventListener('loadingerror',check);
  });
}
