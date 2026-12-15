import {bakeAtlas} from './bake.js';

// One sequential bake queue per preview. Only temporary pixel copies leave the DOM.
export function previewBaker(signal) {
  let disabled = typeof Worker === 'undefined';
  function compute(input) {
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL('./paperOptics.worker.js', import.meta.url), {type:'module'});
      const stop = () => {
        signal.removeEventListener('abort', abort);
        worker.terminate();
      };
      const abort = () => { stop(); reject(signal.reason); };
      signal.addEventListener('abort', abort, {once:true});
      worker.onmessage = ({data}) => { stop(); resolve(data); };
      worker.onerror = event => { stop(); reject(new Error(event.message)); };
      try {
        worker.postMessage(input, Object.values(input).filter(ArrayBuffer.isView).map(view => view.buffer));
      } catch (error) { stop(); reject(error); }
    });
  }
  const yieldFrame = async () => {
    await new Promise(requestAnimationFrame);
    signal.throwIfAborted();
  };
  return async input => {
    signal.throwIfAborted();
    if (disabled || input.materialParameters?.paperOptics3d !== 'fiber') return bakeAtlas(input);
    try {
      await yieldFrame();
      return await bakeAtlas(input, {computeOptics:compute, yieldFrame});
    } catch (error) {
      signal.throwIfAborted();
      disabled = true;
      console.warn('纸纹后台计算不可用，改用同步烘焙', error);
      return bakeAtlas(input);
    }
  };
}
