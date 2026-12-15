import {matchesStoredImage} from '../assets/assets.js';
import {manufacturingInputKey} from '../manufacturing/materialProfile.js';

// A portable import can keep inline pixels in the editor after save has stored
// the same bytes by digest. Verify this specific substitution without uploading.
export async function matchSavedAssets(state, project) {
  const layers = [...state.layers];
  let changed = false;
  for (const [index, layer] of layers.entries()) {
    const saved = project.design.layers[index];
    if (saved?.id !== layer.id || !await matchesStoredImage(layer.imgSrc,saved.imgSrc)) continue;
    layers[index] = {...layer, imgSrc:saved.imgSrc};
    changed = true;
  }
  if (!changed) return state;
  const next = {...state,layers};
  if (state.manufacturing) {
    const before = manufacturingInputKey(state), after = manufacturingInputKey(next);
    next.manufacturing = {...state.manufacturing, reviews:state.manufacturing.reviews.map(r=>
      r.inputKey === before ? {...r,inputKey:after} : r)};
  }
  return next;
}
