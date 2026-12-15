// One per open project. The detached canvas stops drawing and expires even
// if the user stays in the artwork editor.
export function createPreviewSlot() {
  let engine, timer;
  function clear() {
    clearTimeout(timer);
    engine?.dispose();
    engine = null;
  }
  return {
    clear,
    keep(value) {
      clear();
      if (!value.pausePreview()) { value.dispose(); return; }
      engine = value;
      timer = setTimeout(clear, 30_000);
    },
    take() {
      clearTimeout(timer);
      const value = engine;
      engine = null;
      if (value?.previewError || value?.renderer.getContext().isContextLost()) { value.dispose(); return null; }
      return value;
    }
  };
}
