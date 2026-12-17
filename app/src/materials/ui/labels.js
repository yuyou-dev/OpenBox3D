import { t } from '../../ui/language.js';
import { PAPER_PRESETS, FILM_PRESETS } from '../substrates.js';

// Localize the editor without changing the material schema or stored values.
const surfaceNames = {
  '铜版纸（光铜）':'Gloss coated', 哑粉纸:'Matte coated', 白卡纸:'White card', 灰底白板纸:'Gray-back board',
  白底白板纸:'White-back board', '胶版纸 / 道林':'Offset', '象牙卡（米白）':'Ivory', 超感纸:'High-touch',
  艺术棉纸:'Cotton', 自然牛皮卡:'Kraft', 白牛皮纸:'White kraft', 黑卡纸:'Black card', '彩色卡纸（可调色）':'Tinted card',
  银卡纸:'Silver board', 金卡纸:'Gold board', 镭射卡纸:'Holographic board', '珠光纸（星彩）':'Pearlescent',
  触感纸:'Soft touch', 莱妮纹纸:'Linen', '刚古纸（水纹）':'Laid', 皮纹纸:'Leather grain', '硫酸纸（牛油纸）':'Vellum',
  涂布白卡:'Coated card', '铜版 / 粉纸':'Coated paper', 珠光白卡:'Pearl board', 银卡:'Silver card',
  无膜:'No film', 亮膜:'Gloss', 哑膜:'Matte', 触感膜:'Soft touch', 防刮哑膜:'Scuff-resistant matte', 镭射膜:'Holographic'
};
export const surfaceLabel = name => t(name, surfaceNames[name] || name);

const notes = {
  texture: 'Preview the depth and spacing of a raised pattern.',
  sanding: 'Add a fine grain and diffuse reflections in the selected area.',
  flock: 'Preview the color, texture and sheen of flocking.',
  luminous: 'Preview the glow. Confirm production settings with your supplier.',
  thermal: 'Preview ink colors at different temperatures.',
  none: 'Keep the artwork colors without adding a finish plate.',
  foil: 'Gold foil follows the layer shape.',
  silver: 'Silver foil follows the layer shape.',
  uv: 'Apply a clear UV coating within the layer shape.',
  gloss: 'Adjust gloss within the layer shape.',
  'emboss-up': 'Raise the layer shape. Depth is a preview setting.',
  'emboss-down': 'Recess the layer shape. Depth is a preview setting.',
  holo: 'The colors shift with the viewing angle.'
};
export const finishNote = finish => finish && t(finish.note, notes[finish.id]);

const fields = {
  ropeWeave3d: ['Cord finish', 'Keep the original cord, use a smooth surface or simulate a braid. This affects tubular handles only.'],
  ropeColor3d: ['Cord color', 'Applies to smooth and braided cords.'],
  ropeRoughness3d: ['Cord roughness', 'Controls how widely the cord scatters light. The original finish keeps its own roughness.'],
  ropeWeavePitch3d: ['Braid spacing', 'Distance between repeats along the cord. Diameter and cut length stay the same.'],
  ropeWeaveStrength3d: ['Braid strength', 'Adjust the shading of the strands while keeping the cord outline.'],
  paperOptics3d: ['Surface model', 'Fiber mode adds irregular paper fibers, grain under foil and separate coating detail. The relief height stays the same.'],
  foilSubstrate3d: ['Paper texture under foil', 'In fiber mode, adjust how much paper grain shows through the foil.'],
  uvTexture3d: ['UV texture', 'Simulate surface texture in fiber mode. Coating thickness and plate coverage stay the same.'],
  texPattern3d: ['Texture pattern', 'The pattern repeats continuously across the flat sheet.'],
  texDepth3d: ['Texture depth', 'Preview the height difference between peaks and valleys. Confirm tooling separately.'],
  texScale3d: ['Repeat distance', 'Distance between repeats of the texture.'],
  sandRoughness3d: ['Matte roughness', 'Adjust light scattering only where the finish applies.'],
  sandGrain3d: ['Grain intensity', 'Adjust the apparent height and shading of individual grains.'],
  flockColor3d: ['Flock color', 'Preview the color of the flocked area.'],
  flockSheen3d: ['Flock sheen', 'Adjust the sheen independently of fiber density.'],
  lumColor3d: ['Glow color', 'Preview the glow. Verify its spectrum and duration with your supplier.'],
  lumStrength3d: ['Glow intensity', 'Adjust the on-screen brightness. Actual brightness and afterglow require testing.'],
  thermColdColor3d: ['Cold color', 'Preview the ink in its cold state.'],
  thermHotColor3d: ['Hot color', 'Preview the ink in its hot state.'],
  thermState3d: ['Ink state', 'Blend from cold (0) to hot (1). This scale is independent of temperature units.'],
  paper3d: ['Paper type', 'Select the surface texture and core appearance. Structural thickness stays the same.'],
  paperTint3d: ['Paper color', 'Override the paper color in the artwork and preview, or restore the paper default.'],
  surfaceRoughness: ['Surface roughness', 'Lower values produce sharper reflections.'],
  grainStrength: ['Paper grain', 'Adjust the strength of the surface texture independently of relief depth.'],
  grainScale: ['Grain spacing', 'Distance over which the paper texture repeats.'],
  film3d: ['Film type', 'Choose a film while keeping the paper and finishes.'],
  filmClearcoat3d: ['Clear coat intensity', 'Adjust reflections from the clear coat.'],
  filmClearcoatRoughness3d: ['Clear coat roughness', 'Higher values spread the highlights.'],
  filmRoughnessFactor3d: ['Roughness multiplier', 'Multiply paper roughness across the entire surface.'],
  filmSheen3d: ['Film sheen', 'Adjust the soft sheen of the film.'],
  foilColor3d: ['Gold foil color', 'Preview the tint of the gold foil.'],
  silverColor3d: ['Silver foil color', 'Preview the tint of the silver foil.'],
  holoColor3d: ['Holographic base color', 'Set the metallic color beneath the iridescence.'],
  holoRoughness3d: ['Holographic roughness', 'The layer value is absolute. The surface multiplier scales the project default.'],
  holoMetalness3d: ['Holographic metalness', 'Adjust metallic reflections without adding a silver foil plate.'],
  foilMetalness3d: ['Foil metalness', 'Adjust the strength of metallic reflections.'],
  foilRoughness3d: ['Foil roughness', 'Lower values sharpen reflections. The surface multiplier scales only the project default.'],
  iridescence3d: ['Foil iridescence', 'Adjust color shifts while keeping the current foil type.'],
  holoStrength3d: ['Iridescence intensity', 'Adjust how strongly the colors shift with the viewing angle.'],
  holoSpan3d: ['Color range', 'Adjust the range of simulated interference colors independently of the physical film thickness.'],
  holoRainbow3d: ['Static rainbow', 'Add a fixed rainbow pattern beneath the changing colors.'],
  uvClearcoat3d: ['UV gloss intensity', 'Adjust the strength of reflections in the spot UV area.'],
  uvRoughness3d: ['UV roughness', 'Adjust the spread of highlights in the spot UV area.'],
  glossRoughness3d: ['Spot gloss roughness', 'Adjust light scattering within the gloss area.'],
  embSharpness3d: ['Legacy edge sharpness', 'Control pixel blur in the legacy model.'],
  embNormalStrength3d: ['Legacy normal strength', 'Enhance fine highlights in the legacy model.'],
  embDisplacementStrength3d: ['Legacy displacement', 'Scale the geometric displacement in the legacy preview.'],
  embDepth: ['Target relief height', 'The height field uses this target in millimeters. Legacy mode applies a multiplier. Confirm die depth separately.'],
  embBoost: ['Legacy 3× preview', 'Triple the legacy preview for inspection. Plate coverage stays the same.'],
  embModel3d: ['Relief model', 'Keep the legacy appearance or use a height field measured in millimeters.'],
  embEdgeWidth3d: ['Edge width', 'Distance from the outline to the flat part of the relief.'],
  embProfile3d: ['Edge profile', 'Choose a rounded transition or a straight bevel.'],
  embHeightSource3d: ['Height source', 'Outline follows the shape. Grayscale maps black to zero and white to full height. Use alpha for coverage. Overlapping layers replace earlier heights.'],
  embPolish3d: ['Polishing', 'Reduce surface roughness in the relief area.'],
  embRound3d: ['Board rounding', 'Smooth sharp ridges to simulate how the board bends. Larger values (Gaussian σ) can lower the peak on fine lines. Set to 0 to turn off.']
};

export function parameterText(spec) {
  const [label, description] = fields[spec.key];
  return {label: t(spec.label, label), description: t(spec.description, description)};
}

const options = {
  ropeWeave3d: {legacy:['保持原附件','Original cord'], smooth:['光滑提绳','Smooth cord'], braided:['编织提绳','Braided cord']},
  paperOptics3d: {legacy:['旧版兼容','Legacy'], fiber:['非周期纤维与涂层','Fibers and coatings']},
  embModel3d: {legacy:['旧版兼容','Legacy'], heightfield:['毫米高度场','Height field (mm)']},
  embProfile3d: {smooth:['平滑柔边','Smooth'], bevel:['线性斜面','Linear bevel']},
  embHeightSource3d: {outline:['轮廓剖面','Outline'], luminance:['灰度高度图','Grayscale height map']}
};

export function parameterOption(key, value) {
  if (key === 'paper3d' || key === 'film3d') {
    const presets = key === 'paper3d' ? PAPER_PRESETS : FILM_PRESETS;
    return surfaceLabel(presets.find(p => p.id === value).name);
  }
  const label = options[key]?.[value];
  return label ? t(...label) : value;
}
