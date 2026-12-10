// OPTIX LAB — shared PBR materials + procedural textures for the camera rig.
// One instance per CameraRig; every mesh reuses these (no per-mesh materials except temporary highlight clones).
import * as THREE from 'three';
import { canvasTexture } from './Geometry.js';

function noise(ctx, w, h, base, amp, density = 1) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  const n = Math.floor(w * h * 0.12 * density);
  for (let i = 0; i < n; i++) {
    const v = Math.floor(128 + (Math.random() - 0.5) * 2 * amp);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1.2, 1.2);
  }
}

export function createMaterials() {
  // Cutaway plane keeps points with −x + constant ≥ 0. constant = 50 → nothing clipped; 0 → the x > 0 half is
  // removed and the cut face (x = 0) opens toward +x — so every view that shows internals looks from +x.
  const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 50);
  const clip = [clipPlane];

  const tex = {
    bodyRough: canvasTexture(256, 256, (c, w, h) => noise(c, w, h, '#8a8a8a', 26), { srgb: false, repeat: [3, 3] }),
    gripBump: canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#808080'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) { // pebbled leatherette
        const x = Math.random() * w, y = Math.random() * h, r = 1.5 + Math.random() * 2.5;
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, '#c8c8c8'); g.addColorStop(1, 'rgba(128,128,128,0)');
        c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      }
    }, { srgb: false, repeat: [4, 4] }),
    brushed: canvasTexture(512, 64, (c, w, h) => {
      c.fillStyle = '#7a7a7a'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { const v = 100 + Math.random() * 60; c.strokeStyle = `rgba(${v},${v},${v},0.5)`; const y = Math.random() * h; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + (Math.random() - 0.5) * 2); c.stroke(); }
    }, { srgb: false, repeat: [1, 1] }),
  };

  const m = {};
  // Housing (clipped in cutaway, x-ray in ghost mode)
  m.body = new THREE.MeshPhysicalMaterial({ color: 0x1b1d22, metalness: 0.55, roughness: 0.42, roughnessMap: tex.bodyRough, clearcoat: 0.35, clearcoatRoughness: 0.5 });
  m.grip = new THREE.MeshStandardMaterial({ color: 0x121316, metalness: 0.0, roughness: 0.88, bumpMap: tex.gripBump, bumpScale: 1.2 });
  m.barrel = new THREE.MeshPhysicalMaterial({ color: 0x17181c, metalness: 0.5, roughness: 0.38, roughnessMap: tex.bodyRough, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  m.barrelInner = new THREE.MeshStandardMaterial({ color: 0x060607, metalness: 0.1, roughness: 0.95 }); // flocked interior
  m.rubber = new THREE.MeshStandardMaterial({ color: 0x0e0f11, metalness: 0.0, roughness: 0.78 });
  m.satin = new THREE.MeshStandardMaterial({ color: 0x25272c, metalness: 0.7, roughness: 0.3 });
  m.hood = new THREE.MeshStandardMaterial({ color: 0x101114, metalness: 0.2, roughness: 0.62, side: THREE.DoubleSide });
  m.zoomCam = new THREE.MeshPhysicalMaterial({ color: 0x3a6a80, metalness: 0.2, roughness: 0.35, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });

  // Machined / metallic parts (not x-rayed)
  m.chrome = new THREE.MeshStandardMaterial({ color: 0xd8dde3, metalness: 1.0, roughness: 0.16, metalnessMap: null, roughnessMap: tex.brushed });
  m.aluminium = new THREE.MeshStandardMaterial({ color: 0x9aa1aa, metalness: 1.0, roughness: 0.32 });
  m.gold = new THREE.MeshStandardMaterial({ color: 0xffc35a, metalness: 1.0, roughness: 0.22 });
  m.copper = new THREE.MeshStandardMaterial({ color: 0xc8703a, metalness: 1.0, roughness: 0.3 });
  m.magnet = new THREE.MeshStandardMaterial({ color: 0x3b3e44, metalness: 0.8, roughness: 0.45 });
  m.blade = new THREE.MeshPhysicalMaterial({ color: 0x141518, metalness: 0.6, roughness: 0.48, clearcoat: 0.4, clearcoatRoughness: 0.35, side: THREE.DoubleSide });
  m.redDot = new THREE.MeshStandardMaterial({ color: 0xff3b2f, emissive: 0x5a0a05, roughness: 0.4 });
  m.white = new THREE.MeshStandardMaterial({ color: 0xe8ecf2, roughness: 0.5 });
  m.screen = new THREE.MeshPhysicalMaterial({ color: 0x050608, metalness: 0.1, roughness: 0.06, clearcoat: 1, emissive: 0x061218, emissiveIntensity: 0.6 });
  m.cap = new THREE.MeshStandardMaterial({ color: 0xb9c2cc, metalness: 0.85, roughness: 0.38, side: THREE.DoubleSide, emissive: 0x0a2a33, emissiveIntensity: 0.4 });
  m.sensorPkg = new THREE.MeshStandardMaterial({ color: 0x2a2621, metalness: 0.2, roughness: 0.7 });
  m.sensor = new THREE.MeshPhysicalMaterial({
    color: 0x0b0d18, metalness: 0.35, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05,
    iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessRange: [180, 620],
    emissive: 0x00d8ff, emissiveIntensity: 0.0,
  });
  m.shutter = new THREE.MeshStandardMaterial({ color: 0x0a0a0b, metalness: 0.5, roughness: 0.5 });

  // Optical glass families (paraxial colours are artistic hints of the glass type, not measured data)
  const glass = (ior, tint, irid = 0.35) => new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.03, transmission: 1, thickness: 0.6, ior,
    attenuationColor: new THREE.Color(tint), attenuationDistance: 5, specularIntensity: 1,
    iridescence: irid, iridescenceIOR: 1.38, iridescenceThicknessRange: [220, 420], envMapIntensity: 1.3,
    transparent: false,
  });
  m.glassCrown = glass(1.52, 0xe6fbff);
  m.glassFlint = glass(1.75, 0xfff6e0);
  m.glassED = glass(1.50, 0xeafff2);
  m.glassAsph = glass(1.69, 0xf1ecff, 0.45);
  m.glassProtect = glass(1.52, 0xffffff, 0.55);

  const housing = [m.body, m.grip, m.barrel, m.barrelInner, m.rubber, m.satin, m.hood];
  const clipped = [...housing, m.chrome, m.aluminium, m.gold, m.screen, m.sensorPkg, m.shutter, m.zoomCam, m.copper, m.magnet, m.white, m.redDot];
  for (const mat of clipped) { mat.clippingPlanes = clip; mat.clipShadows = true; if (housing.includes(mat)) mat.side = THREE.DoubleSide; }
  const ghostState = new Map(housing.map(mat => [mat, { transparent: mat.transparent, opacity: mat.opacity, depthWrite: mat.depthWrite }]));

  return {
    m, tex, clipPlane, housing,
    setGhost(on) {
      for (const mat of housing) {
        const s = ghostState.get(mat);
        mat.transparent = on ? true : s.transparent;
        mat.opacity = on ? 0.1 : s.opacity;
        mat.depthWrite = on ? false : s.depthWrite;
        mat.needsUpdate = true;
      }
    },
    dispose() {
      Object.values(m).forEach(x => x.dispose());
      Object.values(tex).forEach(t => t && t.dispose());
    },
  };
}
