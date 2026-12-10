// OPTIX LAB — ThinLensModel.js
// Gaussian thin-lens equation in the "real-is-positive" sign convention:
//   1/f = 1/u + 1/v,   m = −v/u
//   u > 0 : real object to the LEFT of the lens (light travels left → right)
//   v > 0 : real image to the RIGHT of the lens;  v < 0 : virtual image on the object side
//   f > 0 : converging (convex);  f < 0 : diverging (concave)
//   m < 0 : inverted image;  |m| > 1 : enlarged
// APPROXIMATION: ideal thin lens in air, paraxial rays, no aberrations.

/**
 * Solve the thin-lens equation.
 * @param {{f:number, u:number, h?:number}} p  f focal length (mm, signed), u object distance (mm, > 0 real object), h object height (mm, optional)
 * @returns {{v:number, m:number, imageType:'real'|'virtual'|'none', orientation:'inverted'|'upright', power:number, imageHeight:number}}
 *   v = f·u/(u − f). u = f (object at the focal point) → image at infinity: imageType 'none', v = Infinity, m = Infinity.
 *   power in dioptres = 1000 / f(mm).
 */
export function solveThinLens({ f, u, h = 1 }) {
  const power = 1000 / f;
  if (Math.abs(u - f) < 1e-9 * Math.max(1, Math.abs(f))) {
    return { v: Infinity, m: Infinity, imageType: 'none', orientation: 'upright', power, imageHeight: Infinity };
  }
  const v = (f * u) / (u - f);
  const m = -v / u;
  return {
    v, m,
    imageType: v > 0 ? 'real' : 'virtual',
    orientation: m < 0 ? 'inverted' : 'upright',
    power,
    imageHeight: m * h,
  };
}

const seg = (x1, y1, x2, y2, virtual = false) => ({ x1, y1, x2, y2, virtual });

/**
 * The three classic construction ("principal") rays from the tip of an object arrow.
 * Lens at x = 0, optical axis y = 0, object arrow from (−u, 0) to (−u, h).
 * @param {{f:number, u:number, h:number, extentRight?:number}} p extentRight = x (mm) where real rays are cut off on the right.
 * @returns {{kind:'parallel'|'chief'|'focal', segments:{x1:number,y1:number,x2:number,y2:number,virtual:boolean}[]}[]}
 *   - 'parallel': enters parallel to the axis, leaves through (or as if from) the back focal point F' (x = f).
 *   - 'chief':    passes undeviated through the lens centre.
 *   - 'focal':    enters through (or aimed at) the front focal point F (x = −f), leaves parallel to the axis.
 *   Segments with virtual:true are dashed backward extensions locating a virtual image or a diverging lens' focal point.
 */
export function principalRays({ f, u, h, extentRight }) {
  const sol = solveThinLens({ f, u, h });
  const XR = extentRight ?? Math.max(2 * Math.abs(f), sol.imageType === 'real' ? sol.v * 1.25 : 0, u);
  const virt = sol.imageType === 'virtual';
  const xImg = sol.v, yImg = sol.imageHeight;
  const out = [];

  // 1) parallel ray: (−u,h) → (0,h), then slope −h/f
  {
    const s = -h / f;
    const segs = [seg(-u, h, 0, h), seg(0, h, XR, h + s * XR)];
    if (f < 0) segs.push(seg(0, h, virt ? Math.min(xImg, f) : f, h + s * (virt ? Math.min(xImg, f) : f), true));
    else if (virt) segs.push(seg(0, h, xImg, yImg, true));
    out.push({ kind: 'parallel', segments: segs });
  }
  // 2) chief ray: straight through the centre, slope −h/u
  {
    const s = -h / u;
    const segs = [seg(-u, h, XR, h + s * XR)];
    if (virt && xImg < -u) segs.push(seg(-u, h, xImg, yImg, true));
    out.push({ kind: 'chief', segments: segs });
  }
  // 3) focal ray: line through tip and front focal point F at (−f, 0); emerges parallel at y_L = h·f/(f − u)
  if (sol.imageType !== 'none') {
    const yL = (h * f) / (f - u);
    const segs = [seg(-u, h, 0, yL), seg(0, yL, XR, yL)];
    if (virt) segs.push(seg(0, yL, xImg, yL, true));
    if (f < 0) segs.push(seg(0, yL, -f, 0, true));            // aimed-at far focal point (virtual)
    if (f > 0 && u < f) segs.push(seg(-f, 0, -u, h, true));    // comes "as if from" F behind the object
    out.push({ kind: 'focal', segments: segs });
  }
  return out;
}

/**
 * Marginal rays from the axial object point to the lens rim (radius `rim`), useful for showing the light cone.
 * @returns {{kind:'marginal', segments:object[]}[]}
 */
export function marginalRays({ f, u, rim, extentRight }) {
  const sol = solveThinLens({ f, u, h: 0 });
  const XR = extentRight ?? Math.max(2 * Math.abs(f), sol.imageType === 'real' ? sol.v * 1.25 : 0);
  return [rim, -rim].map(r => {
    const uIn = r / u, uOut = uIn - r / f;
    const segs = [seg(-u, 0, 0, r), seg(0, r, XR, r + uOut * XR)];
    if (sol.imageType === 'virtual') segs.push(seg(0, r, sol.v, 0, true));
    return { kind: 'marginal', segments: segs };
  });
}
