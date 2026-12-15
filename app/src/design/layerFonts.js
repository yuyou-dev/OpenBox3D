// A loaded FontFaceSet does not mean the unicode ranges used by a canvas
// have been requested. Load the actual glyphs before baking a permanent map.
export function loadLayerFonts(layers=[], fonts=globalThis.document?.fonts) {
  const text=layers.filter(l=>l.kind==='text' && l.visible!==false && l.content);
  if(!text.length)return;
  // The offline @napi-rs/canvas adapter registers its fonts before rendering.
  if (!fonts.load) return fonts.ready;
  return Promise.all(text
    .map(l=>fonts.load(`${l.weight||400} 16px "${l.font||'Noto Sans SC'}"`,l.content)));
}
