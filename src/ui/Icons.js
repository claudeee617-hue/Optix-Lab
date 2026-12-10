// OPTIX LAB — inline SVG icon set (original line icons, 24×24, currentColor stroke)
const P = {
  overview: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>',
  camera: '<path d="M3 8.5A1.5 1.5 0 0 1 4.5 7H8l1.5-2h5L16 7h3.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.6"/>',
  explorer: '<path d="M3 8.5A1.5 1.5 0 0 1 4.5 7H8l1.5-2h5L16 7h3.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.6"/>',
  anatomy: '<rect x="3" y="8" width="3" height="8" rx="1"/><path d="M9 6c1.4 2 1.4 10 0 12M12.5 6c-1.2 2-1.2 10 0 12M16 7c1 1.6 1 8.4 0 10"/><rect x="19" y="9" width="2" height="6" rx=".6"/>',
  rays: '<path d="M2 7h7l6 5h7M2 17h7l6-5"/><ellipse cx="9" cy="12" rx="1.6" ry="7"/>',
  aperture: '<circle cx="12" cy="12" r="9"/><path d="M12 3l3.5 6.2M21 12l-7.1.2M16.5 19.8l-3.7-6M7.5 19.8l3.4-6.3M3 12l7.2-.1M7.5 4.2l3.6 6.1"/>',
  focus: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><circle cx="12" cy="12" r="3"/>',
  zoom: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M8 10.5h5M10.5 8v5"/>',
  dof: '<path d="M3 18l4-9 4 9M11 18l3-6 3 6M17 18l2-4 2 4"/><path d="M2 21h20"/>',
  bokeh: '<circle cx="7" cy="9" r="3.5"/><circle cx="16" cy="7" r="2.5"/><circle cx="15" cy="16" r="4"/><circle cx="6.5" cy="17.5" r="1.8"/>',
  sensor: '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16"/>',
  stabilization: '<path d="M3 12c2-4 4 4 6 0s4 4 6 0 4 4 6 0"/><rect x="8" y="7" width="8" height="10" rx="1.5" opacity=".45"/>',
  aberrations: '<path d="M3 12h4"/><ellipse cx="9" cy="12" rx="1.5" ry="7"/><path d="M11 6l9 5.2M11 12h9M11 18l9-5.2"/>',
  experiments: '<path d="M9 3h6M10 3v6L4.5 18.5A1.6 1.6 0 0 0 5.9 21h12.2a1.6 1.6 0 0 0 1.4-2.5L14 9V3"/><path d="M7 15h10"/>',
  about: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  play: '<path d="M7 5l12 7-12 7z" fill="currentColor"/>',
  pause: '<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/>',
  reset: '<path d="M4 4v6h6"/><path d="M5.5 15a7.5 7.5 0 1 0 1.8-7.8L4 10"/>',
  screenshot: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r=".4" fill="currentColor"/>',
  download: '<path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v3h16v-3"/>',
  upload: '<path d="M12 16V4m0 0 4 4m-4-4-4 4M4 17v3h16v-3"/>',
  fullscreen: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  ghost: '<path d="M5 20V10a7 7 0 0 1 14 0v10l-2.3-1.6L14.3 20 12 18.4 9.7 20l-2.4-1.6z"/><circle cx="9.5" cy="10.5" r=".9" fill="currentColor"/><circle cx="14.5" cy="10.5" r=".9" fill="currentColor"/>',
  labels: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.3"/>',
  light: '<path d="M2 6l9 4M2 12h9M2 18l9-4"/><path d="M11 6v12" stroke-width="2.2"/><path d="M13 12h3l5-4M16 12l5 4"/>',
  presets: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  chevronLeft: '<path d="M15 5l-7 7 7 7"/>',
  chevronRight: '<path d="M9 5l7 7-7 7"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  sliders: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="#0d1117"/><circle cx="15" cy="12" r="2" fill="#0d1117"/><circle cx="7" cy="18" r="2" fill="#0d1117"/>',
  explode: '<rect x="9" y="9" width="6" height="6" rx="1"/><path d="M4 4l3 3M20 4l-3 3M4 20l3-3M20 20l-3-3"/>',
  cutaway: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 4v16" stroke-dasharray="2 2"/><path d="M12 4h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6z" fill="currentColor" opacity=".25"/>',
  assembled: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 21h7M9.5 17h5"/>',
};

// aliases used by sections.js
P.lens = P.anatomy;
P.photo = '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="16" cy="9" r="1.6"/>';
P.ois = P.stabilization;
P.aberration = P.aberrations;
P.flask = P.experiments;

export function icon(name, cls = '') {
  const body = P[name] || P.info;
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export const ICON_NAMES = Object.keys(P);

/** Original OPTIX LAB mark: a 7-blade iris inside a ring. */
export function logoMark(cls = 'brand-mark') {
  let blades = '';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 360;
    blades += `<path d="M20 20 L20 6.5 A13.5 13.5 0 0 1 30.6 11.6 Z" transform="rotate(${a.toFixed(2)} 20 20)" fill="url(#om-g)" stroke="#07090c" stroke-width=".7" opacity="${(0.55 + 0.45 * ((i % 2) ? 0.6 : 1)).toFixed(2)}"/>`;
  }
  return `<svg class="${cls}" viewBox="0 0 40 40" aria-hidden="true">
    <defs>
      <linearGradient id="om-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#37d7ff"/><stop offset="1" stop-color="#3b82ff"/></linearGradient>
      <radialGradient id="om-c" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd18a"/><stop offset=".6" stop-color="#ff9a3c"/><stop offset="1" stop-color="#ff7a2f" stop-opacity="0"/></radialGradient>
    </defs>
    <circle cx="20" cy="20" r="18.5" fill="#0b1016" stroke="#2a3644" stroke-width="1"/>
    <circle cx="20" cy="20" r="16" fill="none" stroke="#37d7ff" stroke-opacity=".45" stroke-width=".8"/>
    ${blades}
    <circle cx="20" cy="20" r="4.2" fill="#05080b"/>
    <circle cx="20" cy="20" r="2.6" fill="url(#om-c)"/>
  </svg>`;
}
