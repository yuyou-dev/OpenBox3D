// Only alpha masks with solid vector paints can be recoloured without changing coverage.
// Complex masks keep the existing, explicitly diagnosed raster fallback.
export function vectorMaskLayout(layout, color = '#000000') {
  const copy = structuredClone(layout);
  let supported = true;
  const visit = el => {
    if (['image','linearGradient','radialGradient','filter','mask'].includes(el.tag)) supported = false;
    const attrs = el.attrs || {};
    if (attrs.style || attrs.filter || attrs.mask) supported = false;
    for (const key of ['fill','stroke']) if (attrs[key] != null) {
      if (/url\(|currentColor/i.test(attrs[key])) supported = false;
      else if (!['none','transparent'].includes(attrs[key])) {
        const paint=attrs[key],alpha=/^#[\da-f]{8}$/i.test(paint)?paint.slice(7):/^#[\da-f]{4}$/i.test(paint)?paint[4].repeat(2):'';
        attrs[key] = color+alpha;
      }
    }
    for (const child of el.children || []) visit(child);
  };
  copy.snapshot.elements.forEach(visit);
  copy.snapshot.elements = [{tag:'g',attrs:{fill:color},children:copy.snapshot.elements}];
  return supported ? copy : null;
}
