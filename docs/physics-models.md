# OPTIX LAB physics models and limitations

This guide describes the supplied source modules. It distinguishes equations that are calculated from visual effects intended to teach a concept.

## Unit conventions

- Lengths are generally in millimetres (mm).
- Angles are radians internally. The stabilisation UI exposes shake amplitude in degrees; `StabilizationModel.js` converts it to radians.
- Shutter duration is in seconds; colour temperature is in kelvin (K); shake frequency is in hertz (Hz).
- Sensor-format dimensions are nominal active-area sizes; actual manufacturers' active dimensions vary.

## Thin lens — `ThinLensModel.js`

The Gaussian thin-lens equation is used with a real-is-positive convention:

\[\frac{1}{f}=\frac{1}{u}+\frac{1}{v},\qquad m=-\frac{v}{u}.\]

A positive focal length denotes a converging lens; a negative focal length denotes a diverging lens. Real objects have positive object distance. Positive image distance indicates a real image on the outgoing-light side; negative indicates a virtual image. The construction rays are paraxial and idealised. The model excludes thickness, dispersion and aberrations.

## ABCD ray transfer — `RayTracer.js`

The ray state is `[y, u]`, where `y` is ray height in mm and `u` is paraxial slope in radians. Translation and thin-lens matrices are multiplied in optical order. The system is paraxial, uses zero-thickness lenses and does not calculate aberrations.

## Reference zoom — `ZoomDesign.js`

The 24–70 mm model uses five illustrative thin groups. Front-group positions are solved numerically so first-order effective focal length and infinity-focus image plane match the requested configuration. The focusing group adjusts to focus an axial object. This is not a real manufacturer prescription, not a full thick-element lens and not an image-quality solver.

## Depth of field — `DepthOfField.js`

The module calculates hyperfocal distance, near/far limits, circle-of-confusion blur and in-focus classification. It assumes a thin lens, unit entrance-pupil magnification and omits diffraction. Focus distance is measured from the sensor in the UI; the model approximates it from the lens and documents the resulting small-distance error.

## Exposure — `ExposureModel.js`

EV100, exposure offsets, relative transmission, white-balance gains and motion-blur length are calculated using documented simplified relationships. The visible noise value is a heuristic, not a sensor read-noise or photon-noise model. No RAW sensor saturation pipeline is implemented.

## Sensor — `SensorModel.js`

The module contains nominal sensor dimensions, crop factor, infinity-focus rectilinear field of view, equivalent focal length, pixel pitch, RGGB Bayer sampling and bilinear demosaicing. FOV excludes distortion and close-focus image-distance effects. Pixel pitch assumes square photosites across the nominal active area.

## Aberrations — `AberrationModel.js`

The code includes wavelength-dependent refractive-index helpers and spherical-surface Snell-law traces for a singlet. Other previews, including distortion, vignetting and flare, use simplified educational effects. Do not describe them as a complete multi-element commercial-lens solver or calibrated optical measurements. Glass constants and valid ranges should be checked against the source comments before extending this model.

### Sequential surface ray tracer — `SurfaceRayTracer.js`

The engineering Surface Optics lab uses a separate 3D vector ray state `(x, y, z, dx, dy, dz)` and sequential plane/spherical interfaces. For a spherical surface the ray/sphere quadratic is solved at the vertex-side intersection; the transmitted direction is calculated with vector Snell refraction. Each surface has a signed radius, clear semi-aperture and refractive index after the interface. The tracer reports missed intersections, aperture clipping, total internal reflection and reversed rays explicitly.

The included SCHOTT material data use the published three-term Sellmeier equation:

`n²(λ) = 1 + Σ[Bᵢ λ² / (λ² − Cᵢ)]`, with λ in micrometres in the equation.

- SCHOTT N-BK7: `B = [1.03961212, 0.231792344, 1.01046945]`, `C = [0.00600069867, 0.0200179144, 103.560653]`. Official source: [SCHOTT N-BK7 product data](https://us.shop.schott.com/advanced-optics/en/Optical-Glass/SCHOTT-N-BK7/c/glass-SCHOTT%20N-BK7%C2%AE) and [N-BK7 data sheet](https://shop.schott.com/medias/schott-datasheet-n-bk7-eng.pdf).
- SCHOTT N-SF5: `B = [1.524818890, 0.187085527, 1.427290150]`, `C = [0.011254756, 0.0588995392, 129.14167500]`. Official source: [SCHOTT N-SF5 product data](https://us.shop.schott.com/advanced-optics/en/Optical-Glass/N-SF5/c/glass-N-SF5) and [SCHOTT optical glass collection data sheets](https://www.schott.com/en-gb/products/optical-glass/-/media/Project/OnEx/Products/O/optical-glass/Downloads/schott-optical-glass-collection-datasheets-english-may2019.pdf?rev=5358bb64e13a44f2b37f5065490509af).

The calculation window is deliberately restricted to **404.7–1970.1 nm**, the shared tabulated range used for both materials in this application; the UI rejects extrapolation. Representative `n_d` regression values are approximately 1.5167984 for N-BK7 and 1.6727030 for N-SF5 at 587.6 nm. The stored Sellmeier coefficients and displayed SCHOTT product metadata were checked on 10 December 2026. See the links above for current primary data and revisions.

The geometric spot metric is the radial RMS of the sampled ray intercepts on the chosen sensor plane. Chromatic best focus is the minimum RMS among a finite list of sensor-plane positions; the reported spread is therefore a discrete sampled estimate, not a continuous optimizer. It is **not** a diffraction PSF or MTF. These algorithms omit coatings, reflection losses, polarisation, bulk absorption, thermal effects, tolerances, aspheres, cemented constructions, non-sequential stray light and a full commercial lens prescription.

## Stabilisation — `StabilizationModel.js`

Shake is a deterministic sum of sinusoids. Image shift uses `f·tan(θ)`. The OIS controller is a first-order estimator/actuator approximation with a clamp on element travel. It has no gyro noise, drift, camera translation or full real-world PID/Kalman implementation.

## Accuracy gates for future analysis

A new optical surface, dispersion material, spot diagram, aberration plot, MTF or PSF panel must have a defined mathematical pipeline, provenance for material data, visible units and assumptions, numeric reference cases and regression tests. A decorative curve or animation must not be labelled as a measured or prescription-grade result.
