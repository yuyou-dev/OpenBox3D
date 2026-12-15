import {normalizeManufacturing,manufacturingMaterialOf} from '../manufacturing/materialProfile.js';
import {structureParameterPatch} from '../dieline/parameterChanges.js';

// Keep the whole reflow inside store staging so later artwork edits are replayed
// and opening another project cancels the pending material change.
export function applyMaterialRecord(store,draft) {
  return store.set(state=>{
    const manufacturing=normalizeManufacturing({schemaVersion:1,material:draft,reviews:state.manufacturing?.reviews||[]});
    const patch=structureParameterPatch(state,{manufacturing},manufacturingMaterialOf(state).t,manufacturingMaterialOf({...state,manufacturing}).t);
    if(patch.parameterError)throw Error(patch.parameterError);
    return patch;
  });
}
