// OPTIX LAB — ten guided experiments.
// goal: { key, op, value } | Array of such (all must hold) | null (manual "Next")
// set:  optional state patch applied when the step runs in Guided mode (otherwise derived from goal).

export const EXPERIMENTS = [
  {
    id: 'image-formation', title: 'How a camera lens forms an image', section: 'rays',
    objective: 'See how a converging lens bends light from each object point to a single image point, and when the image is real, inverted, enlarged or virtual.',
    setup: { rayMode: 'thin', lensType: 'convex', thinF: 100, objectDistance: 300, objectHeight: 25 },
    steps: [
      { text: 'With the object at 3f, follow the three principal rays: parallel → through F′, through the centre undeviated, and through F → parallel. Where they cross is the image: real, inverted and smaller.', goal: null },
      { text: 'Move the object to exactly 2f (200 mm). The image is now the same size as the object (m = −1).', goal: [{ key: 'objectDistance', op: '>=', value: 195 }, { key: 'objectDistance', op: '<=', value: 205 }], set: { objectDistance: 200 }, hint: 'Object distance slider → 200 mm.' },
      { text: 'Bring the object between f and 2f (e.g. 150 mm). The image moves far away and becomes magnified — like a projector.', goal: [{ key: 'objectDistance', op: '>', value: 105 }, { key: 'objectDistance', op: '<', value: 190 }], set: { objectDistance: 150 }, hint: 'Choose an object distance between 105 and 190 mm.' },
      { text: 'Move the object inside the focal length (u < f). The rays now diverge after the lens: their backward extensions meet on the object side, giving a virtual, upright, magnified image — a magnifying glass.', goal: { key: 'objectDistance', op: '<', value: 95 }, set: { objectDistance: 60 }, hint: 'Object distance below 95 mm.' },
    ],
    explanation: '1/f = 1/u + 1/v predicts every case: u > 2f → diminished real image (cameras), u = 2f → 1:1, f < u < 2f → magnified real image (projectors), u < f → v negative: a virtual image (magnifiers). Magnification m = −v/u; its sign tells you whether the image is inverted.',
    quiz: [
      { q: 'A camera photographs a distant landscape. Compared with the focal length, where does the image form?', options: ['Almost exactly at f behind the lens', 'At 2f', 'In front of the lens', 'At infinity'], answer: 0, why: 'For u → ∞, 1/v → 1/f, so v ≈ f. This is why “infinity focus” places the sensor one focal length behind the lens.' },
      { q: 'With the real-is-positive convention, m = −0.5 means…', options: ['Upright, half size', 'Inverted, half size', 'Inverted, double size', 'Virtual, half size'], answer: 1, why: 'Negative m means inverted; |m| = 0.5 means half size.' },
    ],
  },
  {
    id: 'focal-length', title: 'What happens when focal length increases?', section: 'zoom',
    objective: 'Relate focal length to field of view and subject magnification on the same sensor.',
    setup: { focalLength: 24, sensorFormat: 'FF' },
    steps: [
      { text: 'At 24 mm the diagonal field of view is about 84°: a wide view of the scene. Note the readout.', goal: null },
      { text: 'Zoom to 50 mm. The field of view narrows to about 47° and the subject is ≈ 2× larger in the frame.', goal: [{ key: 'focalLength', op: '>=', value: 49 }, { key: 'focalLength', op: '<=', value: 51 }], set: { focalLength: 50 }, hint: 'Use the 50 zoom stop.' },
      { text: 'Zoom fully to 70 mm. The view is now ≈ 34° and the subject is ≈ 2.9× larger than at 24 mm.', goal: { key: 'focalLength', op: '>=', value: 70 }, set: { focalLength: 70 }, hint: 'Push the focal length slider to 70 mm.' },
    ],
    explanation: 'Field of view = 2·atan(d / 2f) for sensor dimension d. For a distant subject, image size is proportional to f, so doubling f doubles magnification and halves (roughly) the angle of view. Perspective itself depends only on where you stand, not on the focal length.',
    quiz: [
      { q: 'Going from 35 mm to 70 mm on the same sensor, a distant subject appears…', options: ['Half as large', 'The same size', 'Twice as large', 'Four times as large'], answer: 2, why: 'Image height ≈ f·tan(θ), so it scales linearly with f.' },
      { q: 'Which change does NOT alter perspective (relative size of near and far objects)?', options: ['Walking closer', 'Changing focal length from the same position', 'Moving the background further away', 'Moving the subject'], answer: 1, why: 'Perspective depends only on camera position; focal length just crops.' },
    ],
  },
  {
    id: 'aperture-light', title: 'How does aperture affect light?', section: 'aperture',
    objective: 'Understand the f-number, the entrance pupil, and why each full stop halves the light.',
    setup: { fNumber: 2.8, focalLength: 50, bladeCount: 9 },
    steps: [
      { text: 'At f/2.8 and 50 mm the entrance pupil is D = f/N ≈ 17.9 mm. Watch the blades in the 3D view.', goal: null },
      { text: 'Stop down one full stop to f/4. D shrinks by √2 and the area — the light gathered — halves.', goal: { key: 'fNumber', op: '==', value: 4 }, set: { fNumber: 4 }, hint: 'Select f/4.' },
      { text: 'Stop down to f/11 — that is 3 more stops: only 1/16 of the light of f/2.8 reaches the sensor.', goal: { key: 'fNumber', op: '>=', value: 11 }, set: { fNumber: 11 }, hint: 'Choose f/11.' },
      { text: 'Zoom to 70 mm while keeping f/11. The pupil diameter grows (D = 70/11), but the image brightness stays the same — that is why we use f-numbers.', goal: { key: 'focalLength', op: '>=', value: 70 }, set: { focalLength: 70 } },
    ],
    explanation: 'N = f/D. Light per unit image area ∝ (D/f)² = 1/N². The standard f-number series (1.4, 2, 2.8, 4, 5.6 …) steps by √2, so each step halves the light. The f-number uses the entrance pupil — the image of the diaphragm seen through the front groups — not the physical blade opening.',
    quiz: [
      { q: 'How much less light does f/8 admit compared with f/4?', options: ['Half', 'One quarter', 'One eighth', 'The same'], answer: 1, why: '(4/8)² = 1/4: two full stops.' },
      { q: 'The “D” in N = f/D is the diameter of the…', options: ['Front element', 'Physical iris opening', 'Entrance pupil', 'Sensor diagonal'], answer: 2, why: 'The entrance pupil is the stop’s image as seen from the object side.' },
    ],
  },
  {
    id: 'focusing', title: 'How does focusing work?', section: 'focus',
    objective: 'Watch the internal focus group move and see how focus distance controls which plane is sharp.',
    setup: { focusMode: 'MF', focusDistance: 100000, fNumber: 2.8, focalLength: 50, focusPeaking: false },
    steps: [
      { text: 'Focus is at infinity: the background is sharp and the foreground blurred. G4 sits at its infinity position.', goal: null },
      { text: 'Turn on focus peaking to highlight the in-focus edges.', goal: { key: 'focusPeaking', op: '==', value: true }, set: { focusPeaking: true } },
      { text: 'Focus close (below 1.5 m) — watch G4 move inside the barrel and the sharp plane move toward the camera.', goal: { key: 'focusDistance', op: '<=', value: 1500 }, set: { focusDistance: 1200 }, hint: 'Drag Focus distance below 1.5 m.' },
      { text: 'Switch to AF-S and half-press: autofocus measures the subject and drives G4 for you.', goal: { key: 'focusMode', op: '==', value: 'AF-S' }, set: { focusMode: 'AF-S', afTarget: 'mid' } },
      { text: 'Now choose AF-C with the Moving target: focus continuously follows the subject.', goal: [{ key: 'focusMode', op: '==', value: 'AF-C' }, { key: 'afTarget', op: '==', value: 'moving' }], set: { focusMode: 'AF-C', afTarget: 'moving' } },
    ],
    explanation: 'For a closer subject, 1/v = 1/f − 1/u gives a longer image distance. Instead of moving the whole lens away from the sensor, an internal focus group changes the system power slightly so the image lands on the sensor. AF-S locks once; AF-C keeps re-measuring and re-driving the motor.',
    quiz: [
      { q: 'Why do many modern zooms use internal focusing?', options: ['It increases maximum aperture', 'Only a light group moves, so focusing is fast and the lens length stays fixed', 'It removes the need for a diaphragm', 'It doubles the focal length'], answer: 1, why: 'A small group needs little force; fast linear motors can drive it for AF-C and video.' },
      { q: 'Which AF mode should you use for a cyclist riding toward you?', options: ['MF', 'AF-S', 'AF-C', 'Any — they are equivalent'], answer: 2, why: 'AF-C continuously updates focus as the distance changes.' },
    ],
  },
  {
    id: 'background-blur', title: 'Why does the background blur?', section: 'dof',
    objective: 'Find the three levers of depth of field: aperture, focal length and distance.',
    setup: { focalLength: 35, fNumber: 8, focusDistance: 2500, midDistance: 2500, bgDistance: 9000, cocMode: 'auto', sensorFormat: 'FF' },
    steps: [
      { text: 'At 35 mm f/8 focused at 2.5 m, depth of field is deep. Note the near and far limits.', goal: null },
      { text: 'Open up to f/2.8. The blur circles of out-of-focus points grow in proportion to the pupil diameter.', goal: { key: 'fNumber', op: '<=', value: 2.8 }, set: { fNumber: 2.8 } },
      { text: 'Zoom to 70 mm at the same distance. Background blur grows roughly with f².', goal: { key: 'focalLength', op: '>=', value: 70 }, set: { focalLength: 70 } },
      { text: 'Push the background far away (≥ 30 m) and watch the blur saturate toward its maximum.', goal: { key: 'bgDistance', op: '>=', value: 30000 }, set: { bgDistance: 40000 } },
    ],
    explanation: 'A point at distance d, with focus at s, gives a blur disc b = (f² / N) · |d − s| / (d · (s − f)). Blur grows with aperture (1/N), with focal length (≈ f²) and with the separation between subject and background. The circle of confusion c sets what counts as “acceptably sharp”.',
    quiz: [
      { q: 'Which change gives the shallowest depth of field?', options: ['24 mm f/8', '70 mm f/2.8', '35 mm f/11', '50 mm f/16'], answer: 1, why: 'Long focal length and wide aperture both reduce depth of field.' },
      { q: 'Focusing at the hyperfocal distance H makes everything sharp from…', options: ['H to ∞', 'H/2 to ∞', '0 to H', 'f to H'], answer: 1, why: 'When s = H, the near limit is H/2 and the far limit is infinity.' },
    ],
  },
  {
    id: 'zoom-lens', title: 'How does a zoom lens work?', section: 'zoom',
    objective: 'Watch the zoom groups move on their cams and see the focal length change without losing focus.',
    setup: { focalLength: 24, viewMode: 'cutaway', lightPath: true },
    steps: [
      { text: 'In cutaway at 24 mm, note how close G1 and G2 are. The negative G2 dominates: wide view.', goal: { key: 'viewMode', op: '==', value: 'cutaway' }, set: { viewMode: 'cutaway' } },
      { text: 'Zoom slowly to 50 mm. G1 extends forward and the G1–G2 gap opens.', goal: { key: 'focalLength', op: '>=', value: 50 }, set: { focalLength: 50 } },
      { text: 'Continue to 70 mm. The barrel is at its longest. Check the system ray diagram: the image still lands on the sensor.', goal: { key: 'focalLength', op: '>=', value: 70 }, set: { focalLength: 70 } },
      { text: 'Open the system ray diagram in the Ray Tracing lab to compare the marginal ray paths.', goal: { key: 'rayMode', op: '==', value: 'system' }, set: { rayMode: 'system' } },
    ],
    explanation: 'Two separated thin groups have combined power P = P₁ + P₂ − d·P₁P₂. Changing the separation d changes the effective focal length. A second group (the compensator) moves on a different cam to keep the image on the sensor. This model is a paraxial five-group design, not a real manufacturer prescription.',
    quiz: [
      { q: 'In a zoom lens, the focal length is changed mainly by…', options: ['Changing the glass type', 'Changing the spacing between groups', 'Changing the aperture', 'Moving the sensor'], answer: 1, why: 'Group spacing appears directly in the combined-power equation.' },
      { q: 'Why does a second group (compensator) move during zooming?', options: ['To keep the image focused on the sensor', 'To change exposure', 'To stabilise', 'To reduce weight'], answer: 0, why: 'Without compensation the image plane would wander as focal length changes.' },
    ],
  },
  {
    id: 'sensor-capture', title: 'How does a camera sensor capture an image?', section: 'sensor',
    objective: 'Explore photosites, the Bayer filter, demosaicing and crop factor.',
    setup: { sensorFormat: 'FF', focalLength: 50 },
    steps: [
      { text: 'Look at the magnified pixel grid: each photosite records only one colour through its red, green or blue filter (RGGB).', goal: null },
      { text: 'Switch to APS-C. The smaller sensor sees only the centre of the image circle: crop factor ≈ 1.5.', goal: { key: 'sensorFormat', op: '==', value: 'APSC' }, set: { sensorFormat: 'APSC' } },
      { text: 'Try Micro Four Thirds (crop ≈ 2). A 50 mm lens now frames like a 100 mm lens on full frame.', goal: { key: 'sensorFormat', op: '==', value: 'MFT' }, set: { sensorFormat: 'MFT' } },
      { text: 'Return to full frame.', goal: { key: 'sensorFormat', op: '==', value: 'FF' }, set: { sensorFormat: 'FF' } },
    ],
    explanation: 'Photodiodes count photons, not colours. The colour filter array samples the image in a mosaic. Demosaicing interpolates the two missing channels at every site. Crop factor = 43.3 mm / sensor diagonal; equivalent focal length = f × crop. The lens itself does not change.',
    quiz: [
      { q: 'Why does a Bayer filter have twice as many green sites?', options: ['Green glass is cheaper', 'Human vision is most sensitive to green/luminance detail', 'Green light is brighter', 'To reduce noise in red'], answer: 1, why: 'Green carries most of the luminance information the eye uses for detail.' },
      { q: 'A 35 mm lens on an APS-C (1.5×) sensor gives the field of view of roughly…', options: ['23 mm', '35 mm', '52 mm', '70 mm'], answer: 2, why: '35 × 1.5 ≈ 52 mm equivalent.' },
    ],
  },
  {
    id: 'multi-element', title: 'Why do lenses contain multiple elements?', section: 'aberrations',
    objective: 'See that a single spherical lens cannot focus all rays or colours to one point, and how added elements correct it.',
    setup: { rayMode: 'spherical', abSpherical: false, abChromatic: false, aberrationCompare: false },
    steps: [
      { text: 'Turn on spherical aberration: edge rays of a spherical singlet focus closer than central rays.', goal: { key: 'abSpherical', op: '==', value: true }, set: { abSpherical: true } },
      { text: 'Enable before/after compare to see the corrected (multi-element) result next to the singlet.', goal: { key: 'aberrationCompare', op: '==', value: true }, set: { aberrationCompare: true } },
      { text: 'Inspect the lens anatomy: G2 and G5 carry aspherical surfaces and G1 a cemented achromat — each one cancels a specific error.', goal: null },
    ],
    explanation: 'A single spherical lens suffers spherical aberration, chromatic aberration, coma, astigmatism, field curvature and distortion all at once. Designers combine positive and negative elements of different glasses (and aspherical surfaces) so that the aberrations of one element cancel those of another while the total power stays the same.',
    quiz: [
      { q: 'An aspherical surface mainly helps correct…', options: ['Chromatic aberration', 'Spherical aberration and distortion', 'Vignetting', 'Sensor noise'], answer: 1, why: 'Varying curvature with height lets edge rays focus with central rays and controls distortion.' },
      { q: 'Why not simply make one very good lens element?', options: ['It would be too heavy', 'One element cannot cancel its own aberrations while keeping its power', 'Sensors need many elements', 'It is cheaper to use many'], answer: 1, why: 'Correction needs elements with opposite contributions.' },
    ],
  },
  {
    id: 'chromatic', title: 'What is chromatic aberration?', section: 'aberrations',
    objective: 'Observe dispersion: different wavelengths focus at different distances, and how an achromat fixes it.',
    setup: { rayMode: 'chromatic', abChromatic: false, aberrationCompare: false },
    steps: [
      { text: 'Enable chromatic aberration: blue light bends more than red, so it focuses closer to the lens.', goal: { key: 'abChromatic', op: '==', value: true }, set: { abChromatic: true } },
      { text: 'Look at the photo preview: coloured fringes appear at high-contrast edges.', goal: null },
      { text: 'Turn on before/after compare to see an achromatic doublet bring red and blue to a common focus.', goal: { key: 'aberrationCompare', op: '==', value: true }, set: { aberrationCompare: true } },
    ],
    explanation: 'Glass refractive index falls with wavelength (dispersion, measured by the Abbe number). A singlet therefore has a shorter focal length for blue than red — longitudinal chromatic aberration. Pairing a low-dispersion positive crown with a high-dispersion negative flint (an achromat) cancels most of it at two wavelengths.',
    quiz: [
      { q: 'In a simple positive lens, which colour focuses closest to the lens?', options: ['Red', 'Green', 'Blue', 'All the same'], answer: 2, why: 'Blue has the highest refractive index, so it is bent most.' },
      { q: 'A high Abbe number means the glass has…', options: ['High dispersion', 'Low dispersion', 'High refractive index', 'Low transmission'], answer: 1, why: 'Abbe number V = (n_d − 1)/(n_F − n_C); larger V = less dispersion.' },
    ],
  },
  {
    id: 'stabilization', title: 'How does optical image stabilization work?', section: 'stabilization',
    objective: 'Compare image motion on the sensor with and without the OIS element compensating.',
    setup: { ois: false, shakeAmplitude: 0.25, shakeFrequency: 4, focalLength: 70 },
    steps: [
      { text: 'With OIS off, watch the image dot wander on the sensor — handshake becomes image blur.', goal: null },
      { text: 'Increase the shake amplitude to see how larger angles move the image further (shift = f·tan θ).', goal: { key: 'shakeAmplitude', op: '>=', value: 0.4 }, set: { shakeAmplitude: 0.5 } },
      { text: 'Enable OIS. The gyro measures the shake and the OIS element shifts sideways to cancel it.', goal: { key: 'ois', op: '==', value: true }, set: { ois: true } },
      { text: 'Zoom to 24 mm: the same angular shake now moves the image less — wider lenses are easier to hand-hold.', goal: { key: 'focalLength', op: '<=', value: 24 }, set: { focalLength: 24 } },
    ],
    explanation: 'Image displacement on the sensor is f·tan(θ) for a shake angle θ. OIS measures angular rate with gyros, predicts the image shift and moves a decentring element by shift / sensitivity in the opposite direction. The finite bandwidth of the loop leaves a small residual, shown in the plot.',
    quiz: [
      { q: 'For the same shake angle, image motion on the sensor is largest at…', options: ['24 mm', '35 mm', '70 mm', 'It does not depend on focal length'], answer: 2, why: 'Displacement = f·tan θ grows with focal length.' },
      { q: 'Optical image stabilization can NOT compensate for…', options: ['Hand shake', 'Subject motion', 'Small camera rotations', 'Pitch and yaw'], answer: 1, why: 'OIS steadies the camera’s view; a moving subject still blurs.' },
    ],
  },
];
