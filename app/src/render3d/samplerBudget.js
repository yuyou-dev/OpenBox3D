import { ShaderChunk } from 'three';

// A reused Texture still consumes a sampler per uniform in Three. Only alias
// declarations in the GLSL when the same actual texture is bound to both slots.
const shared = [
  ['clearcoatNormalMap', 'normalMap', 'clearcoat_pars_fragment'],
  ['iridescenceMap', 'metalnessMap', 'iridescence_pars_fragment'],
  ['iridescenceThicknessMap', 'metalnessMap', 'iridescence_pars_fragment']
];
export function atlasSamplerAliases(material) {
  return shared.filter(([from, to]) => material[from] && material[from] === material[to]);
}
export function shareAtlasSamplers(shader, aliases) {
  for (const chunk of new Set(aliases.map(row => row[2]))) {
    let source = ShaderChunk[chunk];
    for (const [from, , name] of aliases) if (name === chunk) source = source.replace(new RegExp(`uniform\\s+sampler2D\\s+${from}\\s*;`), '');
    shader.fragmentShader = shader.fragmentShader.replace(`#include <${chunk}>`, source);
  }
  shader.fragmentShader = aliases.map(([from, to]) => `#define ${from} ${to}`).join('\n') + '\n' + shader.fragmentShader;
}
// Window-liner contact shadow: one extra light-space depth map fitted to the
// actual cutout region. Receivers inside it replace the coarse whole-bag shadow
// of lights in the same soft-source cone; a band blends back at its border.
const CONTACT_VERTEX = `
#ifdef USE_SHADOWMAP
  box3dContactCoord = box3dContactMatrix * ( worldPosition + vec4( inverseTransformDirection( transformedNormal, viewMatrix ) * box3dContactNormalBias, 0.0 ) );
#endif`;
const CONTACT_FRAGMENT = `
#ifdef USE_SHADOWMAP
  float box3dContactWeight = 0.0, box3dContactVis = 1.0;
  vec3 box3dContactViewDir = normalize( ( viewMatrix * vec4( box3dContactWorldDir, 0.0 ) ).xyz );
  if ( box3dContactEnabled > 0.5 && receiveShadow ) {
    vec3 c = box3dContactCoord.xyz / box3dContactCoord.w;
    vec2 edge = min( c.xy, 1.0 - c.xy ) / box3dContactBand;
    if ( c.z >= 0.0 && c.z <= 1.0 && min( edge.x, edge.y ) > 0.0 ) {
      box3dContactWeight = smoothstep( 0.0, 1.0, min( min( edge.x, edge.y ), 1.0 ) );
      box3dContactVis = getShadow( box3dContactMap, box3dContactMapSize, box3dContactIntensity, box3dContactBias, 1.0, box3dContactCoord );
    }
  }
#endif`;
export const CONTACT_SHADOW_KEYS = ['box3dContactMap', 'box3dContactMatrix', 'box3dContactNormalBias', 'box3dContactBias', 'box3dContactMapSize', 'box3dContactIntensity', 'box3dContactWorldDir', 'box3dContactCos', 'box3dContactEnabled', 'box3dContactBand'];
function installContactShadow(shader, uniforms) {
  for (const key of CONTACT_SHADOW_KEYS) shader.uniforms[key] = uniforms[key];
  shader.vertexShader = 'uniform mat4 box3dContactMatrix;\nuniform float box3dContactNormalBias;\nvarying vec4 box3dContactCoord;\n' + shader.vertexShader
    .replace('#include <shadowmap_vertex>', '#include <shadowmap_vertex>' + CONTACT_VERTEX);
  const shadowLine = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
  const begin = ShaderChunk.lights_fragment_begin.replace(shadowLine, shadowLine + `
    if ( box3dContactWeight > 0.0 && dot( directionalLight.direction, box3dContactViewDir ) > box3dContactCos ) directLight.color = mix( directLight.color, directionalLight.color * box3dContactVis, box3dContactWeight );`);
  shader.fragmentShader = `uniform sampler2DShadow box3dContactMap;
uniform vec2 box3dContactMapSize, box3dContactBand;
uniform float box3dContactBias, box3dContactIntensity, box3dContactCos, box3dContactEnabled;
uniform vec3 box3dContactWorldDir;
varying vec4 box3dContactCoord;
` + shader.fragmentShader.replace('#include <lights_fragment_begin>', CONTACT_FRAGMENT + begin);
}

// Three caches the uniforms created on first compile even after a geometry
// rebuild. Keep the slots stable while the mesh changes. Drop the old
// program only when adding/removing the aperture variant.
export function bindWindowLight(material,light) {
  const bound=material._windowLight;
  if (bound && light) {
    bound.frame.value=light.frame.value;
    bound.aperture.value=light.aperture.value;
  } else if (bound || light) {
    material.dispose();
    material._windowLight=light ? {frame:{...light.frame},aperture:{...light.aperture}} : null;
  }
  return material._windowLight;
}

// Attenuate only rays seen through the actual opening. Inner flaps can
// present either face or their cut edge to the camera. Test the sight line
// against the aperture plane in view space, in units of the hole radius.
export function installWindowLight(shader,windowLight) {
  shader.uniforms.box3dWindowFrame=windowLight.frame;
  shader.uniforms.box3dOpening=windowLight.aperture;
  const common=`uniform mat4 box3dWindowFrame;
uniform vec4 box3dOpening;
varying vec3 box3dApertureRay;
`;
  shader.vertexShader=common+shader.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    vec3 openingWorld = ( box3dWindowFrame * vec4( box3dOpening.xy, 0., 1. ) ).xyz;
    vec3 localRay = openingWorld - ( modelMatrix * vec4( transformed, 1. ) ).xyz;
    box3dApertureRay = mat3( viewMatrix ) * localRay / box3dOpening.z;`);
  shader.fragmentShader=common+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 ray = box3dApertureRay;
    vec3 axis = mat3( viewMatrix ) * box3dWindowFrame[2].xyz;
    vec3 eye = isOrthographic ? vec3( 0., 0., 1. ) : normalize( vViewPosition );
    float cosine = dot( eye, axis );
    float projected = dot( ray, axis );
    vec3 offset = ray * cosine - eye * projected;
    if ( box3dOpening.w > 0. && projected > 0. && cosine > 0. && dot( offset, offset ) <= cosine * cosine * 1.01 ) {
      float d2 = max( dot( ray, ray ), 1e-5 );
      float facing = max( 0., dot( ray, nonPerturbedNormal ) );
      float sky = clamp( projected * facing / ( d2 * ( 1. + d2 ) ), 0., 1. );
      float depthWeight = smoothstep( 0., 0.1, projected );
      outgoingLight *= mix( 1., 0.085 + 0.915 * sky, depthWeight * box3dOpening.w );
    }
    #include <opaque_fragment>`);
}

export function installAtlasSamplerSharing(material, { relativeInk = false, physicalTangents = false, stableAreaFrame = false, contactShadow = null, windowLight = null } = {}) {
  windowLight=bindWindowLight(material,windowLight);
  material.onBeforeCompile = shader => {
    shareAtlasSamplers(shader, atlasSamplerAliases(material));
    if (relativeInk) {
      // 旧全局图保留原纸面乘数和字节。B 是纸/箔相对值，G-B 是墨面绝对值。
      const source = ShaderChunk.roughnessmap_fragment.replace('roughnessFactor *= texelRoughness.g;',
        'roughnessFactor = roughness * texelRoughness.b + (texelRoughness.g - texelRoughness.b);');
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', source);
    }
    if (contactShadow) installContactShadow(shader, contactShadow);
    if (windowLight) installWindowLight(shader,windowLight);
    if (stableAreaFrame) {
      // At V == N the native LTC tangent collapses and loses the entire area
      // contribution. At this isotropic endpoint any orthogonal basis is valid.
      const source = ShaderChunk.lights_physical_pars_fragment.replace(
        'T1 = normalize( V - N * dot( V, N ) );',
        `vec3 basisDelta = V - N * dot( V, N );
        T1 = dot( basisDelta, basisDelta ) > 1e-12 ? normalize( basisDelta ) : normalize( cross( N, abs( N.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 0.0, 1.0, 0.0 ) ) );`
      );
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', source);
    }
    if (physicalTangents) {
      // Physical-mm normal maps already contain metric slopes. Three's shared
      // max-axis scale would attenuate one slope on a rectangular UV atlas.
      // Both the base and clearcoat paths call this same tangent-frame function.
      const source = ShaderChunk.normalmap_pars_fragment.replace(
        'return mat3( T * scale, B * scale, N );',
        `float lengthT = dot( T, T ), lengthB = dot( B, B );
        float scaleT = ( lengthT == 0.0 ) ? 0.0 : inversesqrt( lengthT );
        float scaleB = ( lengthB == 0.0 ) ? 0.0 : inversesqrt( lengthB );
        return mat3( T * scaleT, B * scaleB, N );`
      );
      shader.fragmentShader = shader.fragmentShader.replace('#include <normalmap_pars_fragment>', source);
    }
  };
  material.customProgramCacheKey = () => 'box3d-atlas-samplers-v1:' + atlasSamplerAliases(material).map(([from, to]) => `${from}=${to}`).join(',') + (relativeInk ? ':ink-roughness' : '') + (physicalTangents ? ':physical-tbn-v1' : '') + (stableAreaFrame ? ':stable-ltc-v1' : '') + (contactShadow ? ':contact-shadow-v1' : '') + (windowLight ? ':window-light-v2' : '');
}
export function materialSamplerBudget(material, { maxTextures = 16, shadowSamples = 5, environment = true, areaLights = 0, contactShadow = false } = {}) {
  const fields = ['map', 'roughnessMap', 'metalnessMap', 'normalMap', 'emissiveMap',
    ...(material.clearcoat > 0 ? ['clearcoatMap', 'clearcoatRoughnessMap', 'clearcoatNormalMap'] : []),
    ...(material.iridescence > 0 ? ['iridescenceMap', 'iridescenceThicknessMap'] : []),
    ...(material.sheen > 0 ? ['sheenColorMap', 'sheenRoughnessMap'] : [])];
  const aliases = atlasSamplerAliases(material).filter(([from]) => fields.includes(from));
  // r184's physical BRDF LUT and transmission scene buffer are implicit samplers.
  const ltcSamplers = areaLights > 0 ? 2 : 0;
  const fragmentSamplers = fields.filter(key => material[key]).length - aliases.length + (environment ? 1 : 0) + 1 + (material.transmission > 0 ? 1 : 0) + ltcSamplers + (contactShadow ? 1 : 0);
  const vertexSamplers = material.displacementMap ? 1 : 0;
  // Stay within Three's allocator limit as well as each GLSL stage's limit.
  const capacity = maxTextures - fragmentSamplers - vertexSamplers, supported = capacity >= (shadowSamples > 0 ? 1 : 0);
  const allowedShadows = Math.max(0, Math.min(shadowSamples, capacity));
  return { maxTextures, fragmentSamplers, vertexSamplers, ltcSamplers, supported, requestedShadowSamples: shadowSamples, shadowSamples: allowedShadows,
    totalSamplers: fragmentSamplers + vertexSamplers + allowedShadows, aliases: aliases.map(([from, to]) => ({ from, to })),
    policy: allowedShadows < shadowSamples ? 'shared-atlas-samplers-and-fewer-shadow-samples' : 'shared-atlas-samplers',
    warning: !supported ? `当前灯光与完整材质需要至少 ${fragmentSamplers + vertexSamplers + (shadowSamples > 0 ? 1 : 0)} 个纹理单元，设备仅支持 ${maxTextures} 个。` : allowedShadows < shadowSamples ? `保留全部材质效果；阴影采样从 ${shadowSamples} 调整为 ${allowedShadows}，以适配 ${maxTextures} 个纹理单元。` : null };
}
export function setShadowSamples(lights, { count, intensity, visible }) {
  lights.forEach((light, index) => { light.castShadow = visible && index < count; light.visible = visible && index < count; light.intensity = count ? intensity / count : 0; });
}
