// OPTIX LAB — component encyclopaedia, keyed by the fixed component ids (CONTRACTS §5).
// Values marked "typical" are representative of the class of lens/camera, not a specific product.

const RAW = {
  body: {
    name: 'Camera Body', category: 'Housing',
    function: 'Rigid magnesium-alloy chassis that holds the sensor, shutter, processor and battery in precise alignment with the lens mount.',
    details: 'The body’s main optical job is to keep the sensor plane exactly at the flange focal distance behind the mount and parallel to it, so the lens forms its image where the sensor is.',
    properties: [['Format', 'Full-frame mirrorless'], ['Chassis', 'Mg alloy (typical)'], ['Flange distance', '≈ 18 mm (typical mirrorless)'], ['Sealing', 'Gasketed seams (typical)']],
  },
  grip: {
    name: 'Hand Grip', category: 'Housing',
    function: 'Ergonomic grip that houses the battery and lets the camera be held steadily — the first line of defence against camera shake.',
    details: 'A firm grip lowers the angular shake that stabilisation must correct.',
    properties: [['Contains', 'Battery compartment'], ['Surface', 'Textured elastomer']],
  },
  evf: {
    name: 'Electronic Viewfinder', category: 'Electronics',
    function: 'Small high-resolution display viewed through a magnifying eyepiece. Shows the live sensor image with exposure and focus aids such as focus peaking.',
    details: 'Because a mirrorless camera has no reflex mirror, what you see is the processed sensor output — exposure, white balance and depth of field preview are all live.',
    properties: [['Panel', 'OLED micro-display (typical)'], ['Eyepiece', 'Multi-element magnifier'], ['Magnification', '≈ 0.75× (typical)']],
  },
  topControls: {
    name: 'Top Controls', category: 'Mechanical',
    function: 'Shutter button, command dials and mode dial. Half-pressing the shutter starts autofocus (AF-S locks, AF-C keeps tracking).',
    properties: [['Shutter button', 'Two-stage (AF / release)'], ['Dials', 'Front + rear command, mode']],
  },
  mount: {
    name: 'Lens Mount', category: 'Mechanical',
    function: 'Precision bayonet that locks the lens to the body and sets the distance between the lens and the sensor (flange focal distance).',
    details: 'A tolerance of a few micrometres matters: if the flange distance is wrong, infinity focus and the focus scale are shifted.',
    properties: [['Type', 'Bayonet, 3 lugs (typical)'], ['Material', 'Stainless steel / brass'], ['Throat diameter', '≈ 46–55 mm (typical)']],
  },
  contacts: {
    name: 'Electronic Contacts', category: 'Electronics',
    function: 'Gold-plated pins that carry power and data between body and lens: aperture commands, focus motor drive, OIS data, and lens identification.',
    properties: [['Pins', '10–12 (typical)'], ['Signals', 'Power, clock, data, detect']],
  },
  sensor: {
    name: 'Image Sensor', category: 'Imaging',
    function: 'CMOS array of millions of photodiodes that convert the optical image into electric charge. A Bayer colour filter array gives each photosite one colour.',
    details: 'The sensor plane is the image plane of the whole optical system: every lens group moves so that the image lands exactly here.',
    properties: [['Size', '36 × 24 mm (full frame)'], ['Pixel pitch', '≈ 6 µm @ 24 MP (typical)'], ['CFA', 'Bayer RGGB'], ['Cover glass', 'IR-cut + low-pass stack']],
    opticalPathOrder: 'last — image plane',
  },
  shutter: {
    name: 'Focal-Plane Shutter', category: 'Mechanical',
    function: 'Pair of curtains just in front of the sensor that controls exposure time — one side of the exposure triangle.',
    details: 'At short exposure times the second curtain starts before the first finishes, so a slit travels across the sensor.',
    properties: [['Type', 'Vertical-travel focal-plane'], ['Range', '30 s – 1/8000 s (typical)'], ['Flash sync', '≈ 1/250 s (typical)']],
  },
  barrel: {
    name: 'Lens Barrel', category: 'Housing',
    function: 'Structural tubes that hold every optical group centred on the optical axis and guide the moving groups.',
    details: 'Concentric fixed and rotating tubes; helicoids and cam slots translate ring rotation into precise axial movement.',
    properties: [['Material', 'Engineering polycarbonate + aluminium (typical)'], ['Centring tolerance', '≈ 10 µm (typical)']],
  },
  hood: {
    name: 'Lens Hood', category: 'Accessory',
    function: 'Blocks bright light from outside the field of view, reducing veiling flare and ghost reflections and improving contrast.',
    details: 'Petal shapes follow the rectangular frame corners at the widest focal length so they do not vignette.',
    properties: [['Shape', 'Petal'], ['Interior', 'Flocked / matte black']],
  },
  zoomRing: {
    name: 'Zoom Ring', category: 'Mechanical',
    function: 'Rotating ring that turns the cam barrel, moving the zoom groups along the optical axis to change focal length from 24 to 70 mm.',
    properties: [['Rotation', '≈ 70–90° (typical)'], ['Range', '24–70 mm']],
  },
  focusRing: {
    name: 'Focus Ring', category: 'Mechanical',
    function: 'Electronic “focus-by-wire” ring: its rotation is read by an encoder and the camera drives the focus motor accordingly.',
    properties: [['Coupling', 'Electronic (focus-by-wire)'], ['Range', '0.38 m – ∞']],
  },
  markings: {
    name: 'Lens Markings', category: 'Information',
    function: 'Focal-length scale and specification text. The index mark shows the current focal length set by the zoom ring.',
    properties: [['Engraved', '24 · 28 · 35 · 50 · 70'], ['Spec', '24–70 mm 1:2.8']],
  },
  frontGlass: {
    name: 'Front Protective Element', category: 'Optics',
    function: 'Large front surface that collects light from the scene. Coated against reflections, water and fingerprints.',
    details: 'In this educational model it is shown as the first surface of G1; real lenses often use a weak meniscus here.',
    properties: [['Coating', 'Multi-layer AR + fluorine (typical)'], ['Diameter', '≈ 82 mm filter thread (typical)']],
    opticalPathOrder: 1,
  },
  G1: {
    name: 'G1 — Front Positive Group', category: 'Optics',
    function: 'Converging group that gathers light and forms the first intermediate image. It extends forward when zooming toward 70 mm.',
    details: 'Contains a cemented achromatic doublet (crown + flint) to cancel longitudinal colour, plus a positive meniscus.',
    properties: [['Power', 'Positive'], ['Elements', '3 (typical)'], ['Includes', 'Cemented achromat'], ['Glass', 'Low-dispersion crown, Abbe ≈ 80 (typical)']],
    opticalPathOrder: 2,
  },
  G2: {
    name: 'G2 — Variator (Negative Group)', category: 'Optics',
    function: 'Diverging group whose spacing from G1 sets the focal length. Moving G1 and G2 apart lengthens the effective focal length.',
    details: 'Usually contains an aspherical element to correct the strong distortion and spherical aberration produced at the wide end.',
    properties: [['Power', 'Negative'], ['Elements', '4 (typical)'], ['Includes', 'Aspherical surface'], ['Role', 'Main zoom variator']],
    opticalPathOrder: 3,
  },
  G3: {
    name: 'G3 — Relay Positive Group', category: 'Optics',
    function: 'Strong positive group right after the diaphragm that converges the beam toward the sensor. It contains the OIS element.',
    details: 'Placing a group close to the stop lets it correct spherical aberration and coma with little effect on distortion.',
    properties: [['Power', 'Positive'], ['Elements', '3 (typical)'], ['Includes', 'Aspheric + OIS element']],
    opticalPathOrder: 5,
  },
  ois: {
    name: 'OIS Element', category: 'Optics',
    function: 'Light lens element that shifts sideways, driven by voice-coil actuators and gyro sensors, so the image stays still on the sensor as the camera shakes.',
    details: 'A lateral shift of a decentred element bends the beam by an angle opposite to the shake. The ratio of image shift to element shift is called the decentring sensitivity.',
    properties: [['Actuator', 'Voice-coil (VCM) ×2 axes'], ['Sensors', '2-axis gyro + Hall position'], ['Stroke', '≈ ±0.5 mm (typical)'], ['Benefit', '≈ 4–5 stops (typical)']],
    opticalPathOrder: '5 (inside G3)',
  },
  stop: {
    name: 'Aperture Diaphragm (Stop)', category: 'Optics',
    function: 'Physical opening that limits the bundle of rays passing through the lens — it sets the f-number and therefore brightness and depth of field.',
    details: 'Seen from the front through G1 and G2, the stop’s image is the entrance pupil. The f-number is defined as N = f / D, where D is the entrance pupil diameter, not the physical opening.',
    properties: [['Range', 'f/2.8 – f/22'], ['Drive', 'Stepper motor (typical)'], ['Position', 'Between G2 and G3']],
    opticalPathOrder: 4,
  },
  blades: {
    name: 'Iris Blades', category: 'Mechanical',
    function: 'Thin overlapping blades that pivot together on an actuator ring to form a near-circular opening of variable size.',
    details: 'Rounded blades keep the opening circular when stopped down, which gives round out-of-focus highlights. Odd blade counts create as many diffraction spikes as blades.',
    properties: [['Count', '9 (default, configurable)'], ['Material', 'Blackened steel / carbon (typical)'], ['Shape', 'Curved (rounded)']],
    opticalPathOrder: '4 (forms the stop)',
  },
  G4: {
    name: 'G4 — Focus Group', category: 'Optics',
    function: 'Light inner group that moves along the axis to focus (internal focusing). Moving it places the image of nearer subjects onto the sensor.',
    details: 'Internal focusing keeps the lens length fixed and lets a small, fast linear motor focus quickly and quietly.',
    properties: [['Power', 'Positive'], ['Elements', '2 (typical)'], ['Travel', 'A few mm (MFD → ∞)'], ['Drive', 'Linear motor']],
    opticalPathOrder: 6,
  },
  G5: {
    name: 'G5 — Rear Group', category: 'Optics',
    function: 'Rear corrector that flattens the field and controls the angle at which rays arrive at the sensor, so corners stay sharp and bright.',
    details: 'Digital sensors with micro-lenses prefer rays near normal incidence (near-telecentric), otherwise colour shading and vignetting increase.',
    properties: [['Power', 'Weak (field flattener)'], ['Elements', '2 (typical)'], ['Includes', 'Aspherical surface']],
    opticalPathOrder: 7,
  },
  focusMotor: {
    name: 'Focus Motor', category: 'Electronics',
    function: 'Linear actuator that drives the G4 focus group, controlled by the camera’s autofocus system.',
    details: 'Linear motors are fast enough for continuous AF tracking (AF-C) and silent enough for video.',
    properties: [['Type', 'Linear / voice-coil (typical)'], ['Feedback', 'Optical or magnetic encoder'], ['Response', '≈ ms-scale steps (typical)']],
  },
  zoomCam: {
    name: 'Zoom Cam Barrel', category: 'Mechanical',
    function: 'Tube with precisely machined helical slots. Pins on each zoom group ride in the slots, so rotating the zoom ring moves each group by a different, non-linear amount.',
    details: 'The cam profiles are computed from the optical design so the image stays focused on the sensor at every focal length (the compensator movement).',
    properties: [['Slots', 'One per moving group'], ['Material', 'Aluminium or reinforced polymer (typical)']],
  },
};

/** COMPONENTS[id] includes its own id for convenience (Inspector path strip). */
export const COMPONENTS = Object.fromEntries(Object.entries(RAW).map(([id, v]) => [id, { id, ...v }]));
export const COMPONENT_IDS = Object.keys(COMPONENTS);
