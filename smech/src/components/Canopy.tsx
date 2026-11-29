import { memo } from 'react';

/** A slim cockpit rim, kept outside the combat view and the sight. */
export default memo(function Canopy() {
  // Leave the lower edge open so the HUD floats over the actual scene.
  const aperture = 'M96 18H1344L1425 95V803L1363 861V900H77V861L15 803V95Z';
  const outerBevel = 'M92 14H1348L1429 91V807L1367 865V900H73V865L11 807V91Z';
  return (
    <svg className="cp-canopy" aria-hidden="true" viewBox="0 0 1440 900" preserveAspectRatio="none">
      <defs>
        <linearGradient id="canopy-rim" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#141e28" />
          <stop offset=".45" stopColor="#080d12" />
          <stop offset="1" stopColor="#0b1218" />
        </linearGradient>
        <linearGradient id="canopy-glass-sheen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a8d8ff" stopOpacity=".055" />
          <stop offset=".16" stopColor="#d8f0ff" stopOpacity=".018" />
          <stop offset=".22" stopColor="#ffffff" stopOpacity="0" />
          <stop offset=".78" stopColor="#ffffff" stopOpacity="0" />
          <stop offset=".9" stopColor="#9ec8e8" stopOpacity=".024" />
          <stop offset="1" stopColor="#7db0d8" stopOpacity=".05" />
        </linearGradient>
        <clipPath id="canopy-aperture-clip">
          <path d={aperture} />
        </clipPath>
      </defs>
      {/* Subtle polarized armoured-glass sheen restricted to corners/edges */}
      <rect width="1440" height="900" fill="url(#canopy-glass-sheen)" clipPath="url(#canopy-aperture-clip)" />
      {/* Armored canopy frame */}
      <path d={`M0 0H1440V900H0Z ${aperture}`} fill="url(#canopy-rim)" fillRule="evenodd" />
      <path d={outerBevel} fill="none" stroke="#26353e" strokeWidth="1" opacity=".7" vectorEffect="non-scaling-stroke" />
      <path d={aperture} fill="none" stroke="#5a6e76" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      <path
        d={aperture}
        fill="none"
        stroke="var(--cp-accent)"
        opacity=".34"
        strokeWidth=".75"
        vectorEffect="non-scaling-stroke"
      />
      {/* Corner strut gusset plates & fasteners */}
      <path d="M0 35H84L99 20H0ZM1440 35H1356L1341 20H1440Z" fill="#1d2a30" opacity=".68" />
      <g fill="#536872" opacity=".7">
        <circle cx="32" cy="27" r="2.2" />
        <circle cx="64" cy="27" r="2.2" />
        <circle cx="1408" cy="27" r="2.2" />
        <circle cx="1376" cy="27" r="2.2" />
        <circle cx="30" cy="838" r="2.2" />
        <circle cx="1410" cy="838" r="2.2" />
      </g>
      {/* Overhead visor housing + optical bezel ticks */}
      <path d="M553 0H887L873 10H567Z" fill="#1c2930" />
      <path
        d="M602 10H649M791 10H838"
        stroke="var(--cp-accent)"
        opacity=".58"
        strokeWidth="1.1"
        vectorEffect="non-scaling-stroke"
      />
      {/* Faint top-glass optical pitch/bearing ticks */}
      <path
        d="M240 24V30M360 24V28M480 24V30M960 24V30M1080 24V28M1200 24V30"
        stroke="var(--cp-accent)"
        opacity=".22"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      {/* Lower corner illuminated trim */}
      <path
        d="M16 789V803L76 860H109M1424 789V803L1364 860H1331"
        fill="none"
        stroke="var(--cp-accent)"
        opacity=".32"
        strokeWidth="1.1"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
});
