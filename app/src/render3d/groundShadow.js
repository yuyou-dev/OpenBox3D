import { ShadowMaterial, Vector3, Vector4 } from 'three';

// The lights sample one emitter. Average their visibility instead of multiplying
// it, and filter each sample over its share of the source. These are the same
// depth maps used for the box. Only the transparent receiver uses this shader.
const groundMask = /* glsl */`
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_PCF)
uniform vec3 box3dSource;
uniform vec4 box3dGround[NUM_DIR_LIGHT_SHADOWS];

float groundVisibility(sampler2DShadow map, DirectionalLightShadow light, vec4 projected, vec4 scale, float phase) {
  vec3 q = projected.xyz / projected.w;
  q.z += light.shadowBias;
  if (any(lessThan(q.xy, vec2(0.))) || any(greaterThan(q, vec3(1.)))) return 1.;
  float phi = interleavedGradientNoise(gl_FragCoord.xy) * PI2 + phase;

  // Probe a thin slab along the sloped ground plane in light space. A raised
  // lid can cast a wide shadow but cannot stamp a contact edge on the ground.
  float contact = 0.;
  for (int j=0; j<6; ++j) {
    vec2 mm = vogelDiskSample(j, 6, phase + .1*phi) * (.5 + .5*float(j));
    vec2 uv = q.xy + mm*scale.xy;
    float floorZ = q.z + mm.y*scale.w*scale.z;
    contact += texture(map,vec3(uv, floorZ - 3.*scale.z)) - texture(map,vec3(uv, floorZ + scale.z));
  }

  // Estimate blocker distance with comparison taps. Search near the centre
  // first to retain the short penumbra where the carton touches the surface.
  float reach = box3dSource.x * length(vec2(1., scale.w));
  vec2 cone = min(vec2(.24), scale.xy * reach * box3dSource.y);
  float weight = 0., distanceSum = 0.;
  for (int j=0; j<4; ++j) {
    vec2 uv = q.xy + vogelDiskSample(j, 4, phi)*cone*float(j)*.27;
    float blocked = (4.-float(j)) * (1.-texture(map,vec3(uv,q.z)));
    float halfWay = .5 * (1.-texture(map,vec3(uv,q.z-.5*reach*scale.z)));
    float quarter = .25 * (1.-texture(map,vec3(uv,q.z-(halfWay+.25)*reach*scale.z)));
    weight += blocked;
    distanceSum += blocked * (halfWay + quarter + .125);
  }

  vec2 radius = max(1.5/light.shadowMapSize, cone * (weight > 0. ? distanceSum/weight : 1.));
  float lit = 0.;
  for (int j=0; j<12; ++j) {
    lit += texture(map,vec3(q.xy + vogelDiskSample(j,12,phi)*radius, q.z));
  }
  return mix(1., max(0.,lit/12.-contact*.18), light.shadowIntensity);
}
#endif

float getShadowMask() {
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    if (!receiveShadow) return 1.;
    float visibility = 0.;
    DirectionalLightShadow light;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
      light = directionalLightShadows[ i ];
      #if defined(SHADOWMAP_TYPE_PCF)
        visibility += groundVisibility(directionalShadowMap[ i ], light, vDirectionalShadowCoord[ i ], box3dGround[ i ], box3dSource.z + float(UNROLLED_LOOP_INDEX)*1.85);
      #else
        visibility += getShadow(directionalShadowMap[ i ], light.shadowMapSize, light.shadowIntensity, light.shadowBias, light.shadowRadius, vDirectionalShadowCoord[ i ]);
      #endif
    }
    #pragma unroll_loop_end
    return visibility / float(NUM_DIR_LIGHT_SHADOWS);
  #else
    return 1.;
  #endif
}`;

export function groundShadowMaterial(samples) {
  const mat = new ShadowMaterial({ opacity:.23, depthWrite:false });
  const source = new Vector3(), maps = Array.from({length:samples}, () => new Vector4());
  mat.onBeforeCompile = shader => {
    shader.uniforms.box3dSource = {value:source};
    shader.uniforms.box3dGround = {value:maps};
    shader.fragmentShader = shader.fragmentShader.replace('#include <shadowmask_pars_fragment>', groundMask);
  };
  mat.customProgramCacheKey = () => 'box3d-ground-shadow-v2';
  mat.userData.updateGround = (lights,height,spread,phase) => {
    source.set(height,spread,phase);
    lights.forEach(({position,shadow},i) => {
      const {left,right,bottom,top,near,far} = shadow.camera;
      // UV and depth per mm, and the slope of the receiver in this camera.
      const slope = Math.hypot(position.x,position.z)/Math.max(.1*position.length(),position.y);
      maps[i].set(1/(right-left),1/(top-bottom),1/(far-near),slope);
    });
  };
  return mat;
}
