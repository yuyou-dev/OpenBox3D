import { materialToStorePatch } from '../materials/presets.js';
import { previewKeysOf } from '../dieline/previewParameters.js';

// 主工作台与 Agent 材质检查使用同一组真实引擎输入。
export function previewPropsOf(s, m, ctx) {
  return {
    l: s.L, w: s.W, h: s.H, t: m.t, tpl: s.tpl, fold: s.fold, opening: s.opening, glue: s.glue,
    parameterValues: s.parameterValues || {}, ...previewKeysOf(s.tpl, s.parameterValues), sourceGeometry: ctx.g,
    materialSources: s.materialSources, materialFx: s.fx, paper: s.paper3d, film: s.film3d, paperTint: s.paperTint3d, materialParameters: materialToStorePatch(s),
    layers: s.layers, panels: ctx.g.panels, sbb: ctx.g.sbb, bleed: s.bleed, sbbKey: ctx.sbbKey, bakeKey: ctx.bakeKey, atlasKey: ctx.atlasKey, surfaceKey: ctx.surfaceKey,
    foilOn: s.fx.foil !== false ? '1' : '0', suvOn: s.fx.suv !== false ? '1' : '0', glossOn: s.fx.gloss !== false ? '1' : '0', embOn: s.fx.emb !== false ? '1' : '0', holoOn: s.fx.holo !== false ? '1' : '0',
    spin: s.spin ? '1' : '0', naturalMotion: s.naturalMotion === true, check: s.check,
    studio: s.studio3d, environment: s.environment3d, stage: s.stage3d, exposure: s.expo3d,
    environmentIntensity: s.envIntensity3d, environmentRotation: s.envRotation3d,
    backgroundShown: s.showEnvironmentBackground ? '1' : '0', backgroundMode: s.backgroundMode3d, backgroundColor: s.backgroundColor3d, backgroundBlur: s.backgroundBlur3d,
    domeSpec: s.domeSpec3d, cameraType: s.cameraProjection3d, fov: s.fov3d, lightsSpec: s.lightsSpec3d,
    shadowSoftness: s.shadowSoftness3d, shadowOpacity: s.shadowOpacity3d,
    ropeWeave3d: s.ropeWeave3d, ropeColor3d: s.ropeColor3d, ropeRoughness3d: s.ropeRoughness3d, ropeWeavePitch3d: s.ropeWeavePitch3d, ropeWeaveStrength3d: s.ropeWeaveStrength3d,
    surfaceRoughness: s.surfaceRoughness, grainStrength: s.grainStrength, grainScale: s.grainScale,
    filmClearcoat: s.filmClearcoat3d, filmClearcoatRoughness: s.filmClearcoatRoughness3d, filmRoughnessFactor: s.filmRoughnessFactor3d, filmSheen: s.filmSheen3d,
    foilMetalness: s.foilMetalness3d, foilRoughness: s.foilRoughness3d, foilColor: s.foilColor3d, silverColor: s.silverColor3d,
    holoColor: s.holoColor3d, iridescence: s.iridescence3d, holoStrength: s.holoStrength3d, holoSpan: s.holoSpan3d, holoRainbow: s.holoRainbow3d,
    uvClearcoat: s.uvClearcoat3d, uvRoughness: s.uvRoughness3d, glossRoughness: s.glossRoughness3d,
    embNormalStrength: s.embNormalStrength3d, embDisplacementStrength: s.embDisplacementStrength3d, toneMapping: s.toneMapping3d,
    embDepth: String(s.embDepth), embSharpness: s.embSharpness3d, embDir: s.embDir, embBoost: s.embBoost ? '1' : '0'
  };
}
