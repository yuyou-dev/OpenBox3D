import {useMemo} from 'react';
import {artworkZoneWarningsOf} from '../manufacturing/overlays.js';

export function useArtworkWarnings(s,graph,g){
  return useMemo(()=>artworkZoneWarningsOf(s,graph,g),[s.layers,graph,g]);
}
