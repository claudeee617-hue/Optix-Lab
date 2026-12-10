// OPTIX LAB — procedural full-frame mirrorless camera body ("OPTIX OX-1", original design).
// World units: 1 = 10 mm. Sensor plane z = 0, optical axis +Z, lens mount face at z ≈ 1.7 (≈ 18 mm flange).
import * as THREE from 'three';
import { roundedRectShape, latheSolid, capGeometry, knurledDial, canvasTexture } from './Geometry.js';

const FLANGE = 1.7;

/**
 * build({ mats, reg }) → { root, parts }
 * reg(id, object3d, primary=false) registers a component.
 */
export function buildBody({ mats, reg, cutCaps }) {
  const m = mats.m;
  const root = new THREE.Group();
  root.name = 'CameraBody';

  // ---------------- main shell (rounded extruded box with lens throat) ----------------
  const bodyGroup = new THREE.Group();
  const shape = roundedRectShape(13.5, 8.2, 1.0, 0, -0.2);
  const throat = new THREE.Path(); throat.absarc(0, 0, 2.78, 0, Math.PI * 2, true);
  shape.holes.push(throat);
  const shellGeo = new THREE.ExtrudeGeometry(shape, { depth: 5.0, bevelEnabled: true, bevelThickness: 0.28, bevelSize: 0.28, bevelSegments: 5, curveSegments: 40 });
  const shell = new THREE.Mesh(shellGeo, m.body);
  shell.position.z = FLANGE - 0.35 - 0.28 - 5.0; // front face (incl. bevel) ≈ z 1.35
  shell.castShadow = true; shell.receiveShadow = true;
  bodyGroup.add(shell);

  // dark throat liner so the mount tunnel reads as a deep black chamber
  const liner = new THREE.Mesh(latheSolid([[2.62, -0.4], [2.79, -0.4], [2.79, 1.34], [2.62, 1.34]], { segments: 64, bevel: 0 }), m.barrelInner);
  bodyGroup.add(liner);

  // rear LCD + frame
  const lcdFrame = new THREE.Mesh(new THREE.ExtrudeGeometry(roundedRectShape(8.0, 5.3, 0.35, 0.9, -0.65), { depth: 0.18, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 }), m.satin);
  lcdFrame.position.z = -4.15 - 0.2;
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(7.3, 4.75), m.screen);
  lcd.position.set(0.9, -0.65, -4.15 - 0.26);
  lcd.rotation.y = Math.PI;
  bodyGroup.add(lcdFrame, lcd);

  // rear buttons (small satin domes)
  const btnGeo = new THREE.CylinderGeometry(0.28, 0.3, 0.14, 28);
  btnGeo.rotateX(Math.PI / 2);
  for (const [x, y] of [[-4.7, 1.9], [-4.7, 0.6], [-4.7, -0.7], [-4.7, -2.0], [5.3, 2.8], [-3.6, 3.0]]) {
    const b = new THREE.Mesh(btnGeo, m.satin); b.position.set(x, y, -4.15 - 0.12); bodyGroup.add(b);
  }
  // rear control wheel
  const wheel = new THREE.Mesh(knurledDial(0.75, 0.16, 40, 0.03), m.satin);
  wheel.rotation.x = Math.PI / 2; wheel.position.set(-5.2, -1.5, -4.26);
  bodyGroup.add(wheel);

  // strap lugs
  const lugGeo = new THREE.TorusGeometry(0.28, 0.07, 10, 24);
  for (const sx of [-1, 1]) { const l = new THREE.Mesh(lugGeo, m.chrome); l.position.set(sx * 6.95, 3.0, -1.3); l.rotation.y = Math.PI / 2; bodyGroup.add(l); }

  // branding plate on the EVF hump front (original OPTIX wordmark)
  const brandTex = canvasTexture(512, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.font = '700 84px "Helvetica Neue", Arial, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.letterSpacing = '18px';
    c.fillStyle = 'rgba(0,0,0,0.85)'; c.fillText('OPTIX', w / 2 + 2, h / 2 + 3);  // engraved shadow
    c.fillStyle = '#c9ced6'; c.fillText('OPTIX', w / 2, h / 2);
  });
  const brandMat = new THREE.MeshStandardMaterial({ map: brandTex, transparent: true, metalness: 0.6, roughness: 0.35, depthWrite: false });
  brandMat.clippingPlanes = [mats.clipPlane];
  const brand = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), brandMat);
  brand.position.set(0, 4.55, 0.86);
  brand.userData.ownMaterial = true;
  bodyGroup.add(brand);
  const modelTex = canvasTexture(256, 64, (c, w, h) => {
    c.font = '600 38px "Helvetica Neue", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#ff8a2a'; c.fillText('OX·1', w / 2, h / 2);
  });
  const modelMat = new THREE.MeshBasicMaterial({ map: modelTex, transparent: true, depthWrite: false });
  modelMat.clippingPlanes = [mats.clipPlane];
  const model = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.25), modelMat);
  model.position.set(4.6, 3.2, 1.36);
  model.userData.ownMaterial = true;
  bodyGroup.add(model);
  reg('body', bodyGroup, true);
  root.add(bodyGroup);

  // ---------------- grip (deep sculpted, pebbled rubber) ----------------
  const gripShape = new THREE.Shape();
  // top-view outline in (x, −z)
  const gp = [[-3.7, -1.2], [-4.0, -2.6], [-4.6, -3.5], [-5.6, -3.85], [-6.6, -3.5], [-7.1, -2.4], [-7.15, -0.8], [-7.1, 2.5], [-6.6, 3.6], [-5.2, 3.5], [-4.2, 0.5]];
  gripShape.moveTo(gp[0][0], gp[0][1]);
  gripShape.splineThru(gp.slice(1).map(p => new THREE.Vector2(p[0], p[1])));
  gripShape.closePath();
  const gripGeo = new THREE.ExtrudeGeometry(gripShape, { depth: 7.5, bevelEnabled: true, bevelThickness: 0.45, bevelSize: 0.35, bevelSegments: 6, curveSegments: 48 });
  gripGeo.rotateX(-Math.PI / 2);  // local (a,b,c) → world (a, c, −b): b = −z
  const grip = new THREE.Mesh(gripGeo, m.grip);
  grip.position.y = -4.05;
  grip.castShadow = true;
  const gripGroup = new THREE.Group(); gripGroup.add(grip);
  // grip top plate (satin metal cap)
  const gripCap = new THREE.Mesh(new THREE.ExtrudeGeometry(gripShape, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.3, bevelSegments: 3, curveSegments: 48 }).rotateX(-Math.PI / 2), m.body);
  gripCap.position.y = 3.75;
  gripGroup.add(gripCap);
  reg('grip', gripGroup, true);
  root.add(gripGroup);

  // ---------------- EVF hump + eyecup ----------------
  const evf = new THREE.Group();
  const hs = new THREE.Shape();
  hs.moveTo(-2.7, 3.6); hs.lineTo(2.7, 3.6); hs.lineTo(1.75, 5.35); hs.quadraticCurveTo(1.6, 5.55, 1.3, 5.55);
  hs.lineTo(-1.3, 5.55); hs.quadraticCurveTo(-1.6, 5.55, -1.75, 5.35); hs.closePath();
  const hump = new THREE.Mesh(new THREE.ExtrudeGeometry(hs, { depth: 4.6, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.22, bevelSegments: 5 }), m.body);
  hump.position.z = -4.0;
  hump.castShadow = true;
  const eyecup = new THREE.Mesh(new THREE.ExtrudeGeometry(roundedRectShape(3.7, 2.1, 0.6, 0, 4.35), { depth: 0.85, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.15, bevelSegments: 4 }), m.rubber);
  eyecup.position.z = -4.0 - 0.25 - 0.85 - 0.15;
  const eyeGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.2), m.screen);
  eyeGlass.position.set(0, 4.35, eyecup.position.z - 0.16); eyeGlass.rotation.y = Math.PI;
  evf.add(hump, eyecup, eyeGlass);
  reg('evf', evf, true);
  root.add(evf);

  // ---------------- top controls ----------------
  const top = new THREE.Group();
  const modeDial = new THREE.Mesh(knurledDial(0.95, 0.55, 48, 0.045), m.satin);
  modeDial.position.set(4.4, 4.2, -1.6);
  const modeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.04, 48), m.aluminium);
  modeCap.position.set(4.4, 4.49, -1.6);
  const evDial = new THREE.Mesh(knurledDial(0.8, 0.45, 40, 0.04), m.satin);
  evDial.position.set(2.7, 4.12, -2.9);
  const cmdDial = new THREE.Mesh(knurledDial(0.75, 0.22, 36, 0.035), m.satin);
  cmdDial.position.set(-5.2, 4.06, -2.6);
  const shutterRing = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.11, 16, 40), m.aluminium);
  shutterRing.rotation.x = Math.PI / 2; shutterRing.position.set(-5.5, 4.05, 1.7);
  const shutterBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.22, 32), m.chrome);
  shutterBtn.position.set(-5.5, 4.12, 1.7);
  const recBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 24), m.redDot);
  recBtn.position.set(-4.3, 4.0, 0.2);
  const shoe = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 1.8), m.chrome);
  shoe.position.set(0, 5.86, -1.6);
  const shoeBase = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 2.0), m.satin);
  shoeBase.position.set(0, 5.76, -1.6);
  [modeDial, modeCap, evDial, cmdDial, shutterRing, shutterBtn, recBtn, shoe, shoeBase].forEach(o => { o.castShadow = true; top.add(o); });
  reg('topControls', top, true);
  root.add(top);

  // ---------------- body mount (bayonet) ----------------
  const mount = new THREE.Group();
  const mountProf = [[2.78, 1.25], [3.2, 1.25], [3.2, 1.68], [2.78, 1.68]];
  const ring = new THREE.Mesh(latheSolid(mountProf, { segments: 96, bevel: 0.03 }), m.chrome);
  mount.add(ring);
  cutCaps(mount, mountProf);
  const lugGeo2 = new THREE.BoxGeometry(1.25, 0.18, 0.12);
  const lugs = new THREE.InstancedMesh(lugGeo2, m.chrome, 3);
  const tmp = new THREE.Object3D();
  [30, 150, 270].forEach((a, i) => {
    const r = a * Math.PI / 180;
    tmp.position.set(Math.cos(r) * 2.66, Math.sin(r) * 2.66, 1.62);
    tmp.rotation.set(0, 0, r + Math.PI / 2);
    tmp.updateMatrix(); lugs.setMatrixAt(i, tmp.matrix);
  });
  mount.add(lugs);
  const release = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.2, 28).rotateX(Math.PI / 2), m.satin);
  release.position.set(3.8, -1.5, 1.4);
  mount.add(release);
  reg('mount', mount, true);
  root.add(mount);

  // ---------------- electronic contacts (gold pads) ----------------
  const contacts = new THREE.Group();
  const carrier = new THREE.Mesh(latheSolid([[2.3, 1.15], [2.62, 1.15], [2.62, 1.3], [2.3, 1.3]], { segments: 48, phiStart: Math.PI * 0.12, phiLength: Math.PI * 0.76, bevel: 0.01 }), m.shutter);
  // phi ∈ [0.12π, 0.88π] ↔ α ∈ [−68°, +68°]; rotate −90° so the arc sits at the bottom of the throat
  carrier.rotation.z = -Math.PI / 2;
  const padGeo = new THREE.BoxGeometry(0.13, 0.2, 0.05);
  const pads = new THREE.InstancedMesh(padGeo, m.gold, 11);
  for (let i = 0; i < 11; i++) {
    const a = (-120 + i * 6) * Math.PI / 180;
    tmp.position.set(Math.cos(a) * 2.46, Math.sin(a) * 2.46, 1.32);
    tmp.rotation.set(0, 0, a + Math.PI / 2);
    tmp.updateMatrix(); pads.setMatrixAt(i, tmp.matrix);
  }
  contacts.add(carrier, pads);
  reg('contacts', contacts, true);
  root.add(contacts);

  // ---------------- sensor ----------------
  const sensor = new THREE.Group();
  const pkg = new THREE.Mesh(new THREE.BoxGeometry(5.0, 4.0, 0.25), m.sensorPkg);
  pkg.position.z = -0.16;
  const die = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.4, 0.04), m.sensor);
  die.position.z = 0.0;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.8, 0.03), m.gold);
  frame.position.z = -0.03;
  sensor.add(pkg, frame, die);
  // active-area outline (set by setSensorFormat)
  const outlineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1, -1, 0), new THREE.Vector3(1, -1, 0), new THREE.Vector3(1, 1, 0), new THREE.Vector3(-1, 1, 0)]);
  const outline = new THREE.LineLoop(outlineGeo, new THREE.LineBasicMaterial({ color: 0x37d7ff, transparent: true, opacity: 0.95 }));
  outline.position.z = 0.03; outline.userData.noPick = true;
  const areaMat = new THREE.MeshBasicMaterial({ color: 0x37d7ff, transparent: true, opacity: 0.1, depthWrite: false });
  const area = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), areaMat);
  area.position.z = 0.025; area.userData.noPick = true;
  sensor.add(outline, area);
  reg('sensor', sensor, true);
  root.add(sensor);

  // ---------------- focal-plane shutter (curtain retracted below the sensor) ----------------
  const shutter = new THREE.Group();
  const slats = new THREE.InstancedMesh(new THREE.BoxGeometry(4.1, 0.42, 0.02), m.shutter, 8);
  for (let i = 0; i < 8; i++) { tmp.position.set(0, -1.55 - i * 0.12, 0.32 + i * 0.006); tmp.rotation.set(0, 0, 0); tmp.updateMatrix(); slats.setMatrixAt(i, tmp.matrix); }
  const shFrame = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.25, 0.12), m.satin);
  shFrame.position.set(0, -2.75, 0.3);
  shutter.add(slats, shFrame);
  reg('shutter', shutter, true);
  root.add(shutter);

  return {
    root,
    parts: { bodyGroup, gripGroup, evf, top, mount, contacts, sensor, shutter },
    sensorOutline: outline, sensorArea: area, sensorDie: die,
    setSensorArea(wmm, hmm) {
      const w = wmm / 10, h = hmm / 10;
      outline.scale.set(w / 2, h / 2, 1);
      area.scale.set(w / 2, h / 2, 1);
    },
    disposeOwn() { [brandMat, modelMat, areaMat, outline.material].forEach(x => { x.map && x.map.dispose(); x.dispose(); }); },
  };
}
